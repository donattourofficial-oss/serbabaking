/**
 * barcode.ts
 * Pencocokan barcode yang tahan salah-baca:
 * - validasi digit pengecek GTIN (EAN-8/UPC-A/EAN-13/ITF-14) → bacaan kamera yang salah ditolak
 * - normalisasi (nol di depan, UPC-A vs EAN-13 vs GTIN-14)
 * - barcode DUS (GTIN-14 berawalan 1-8) dikenali otomatis dari barcode ECERAN produk yang sama
 */

import { db } from './db';
import type { Product, ProductBarcode } from '../types/models';

const GTIN_LENGTHS = [8, 12, 13, 14];

export function isDigits(s: string): boolean {
  return /^\d+$/.test(s);
}

export function calcCheckDigit(body: string): number {
  let sum = 0;
  for (let i = body.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) {
    sum += Number(body[i]) * w;
  }
  return (10 - (sum % 10)) % 10;
}

/** true bila kode bukan GTIN (tidak bisa dinilai) atau digit pengecek-nya cocok */
export function gtinChecksumOk(code: string): boolean {
  if (!isDigits(code) || !GTIN_LENGTHS.includes(code.length)) return true;
  return calcCheckDigit(code.slice(0, -1)) === Number(code[code.length - 1]);
}

/** Varian penulisan satu barcode (nol di depan berbeda-beda) */
export function barcodeVariants(raw: string): string[] {
  const code = raw.trim();
  const set = new Set<string>();
  if (!code) return [];
  set.add(code);
  if (isDigits(code)) {
    const core = code.replace(/^0+/, '');
    if (core) {
      set.add(core);
      for (const n of GTIN_LENGTHS) {
        if (core.length <= n) set.add(core.padStart(n, '0'));
      }
    }
  } else {
    set.add(code.toUpperCase());
  }
  return [...set];
}

/** Dari barcode dus (GTIN-14 berawalan 1-8) turunkan barcode eceran (EAN-13) di dalamnya */
function innerEanVariants(raw: string): string[] {
  const code = raw.trim();
  if (!isDigits(code) || code.length > 14) return [];
  const g14 = code.padStart(14, '0');
  if (g14[0] === '0' || g14[0] === '9') return [];
  if (!gtinChecksumOk(g14)) return [];
  const body = g14.slice(1, 13);
  return barcodeVariants(body + calcCheckDigit(body));
}

/** Semua varian yang perlu dicari (untuk pencarian ke server) */
export function lookupVariants(raw: string): string[] {
  return [...new Set([...barcodeVariants(raw), ...innerEanVariants(raw)])];
}

export interface BarcodeMatch {
  product: Product;
  barcode: ProductBarcode;
  /** unit kemasan yang diwakili barcode yang di-scan */
  unitId: string;
  via: 'exact' | 'normalized' | 'pack-inferred';
}

export async function findByBarcode(raw: string): Promise<BarcodeMatch | null> {
  const code = raw.trim();
  if (!code) return null;

  const direct = await db.product_barcodes.where('barcode').anyOf(barcodeVariants(code)).toArray();
  direct.sort((a, b) => (a.barcode === code ? 0 : 1) - (b.barcode === code ? 0 : 1));
  for (const bc of direct) {
    const p = await db.products.get(bc.product_id);
    if (p && p.active) {
      return { product: p, barcode: bc, unitId: bc.unit_id, via: bc.barcode === code ? 'exact' : 'normalized' };
    }
  }

  const inner = innerEanVariants(code);
  if (inner.length > 0) {
    const rows = await db.product_barcodes.where('barcode').anyOf(inner).toArray();
    for (const bc of rows) {
      const p = await db.products.get(bc.product_id);
      if (!p || !p.active) continue;
      const units = await db.product_units.where('product_id').equals(p.id).toArray();
      const bulk = units
        .filter((u) => u.factor_to_base > 1)
        .sort((a, b) => b.factor_to_base - a.factor_to_base)[0];
      if (bulk) return { product: p, barcode: bc, unitId: bulk.unit_id, via: 'pack-inferred' };
    }
  }

  return null;
}
