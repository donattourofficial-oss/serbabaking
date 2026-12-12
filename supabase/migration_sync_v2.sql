-- Migrasi sinkron v2 (aman dijalankan berulang, hanya menambah kolom/publikasi)
-- Harga kemasan (dus/karung) agar sama di semua perangkat
ALTER TABLE product_units ADD COLUMN IF NOT EXISTS buy_price  NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE product_units ADD COLUMN IF NOT EXISTS sell_price NUMERIC(14, 2) NOT NULL DEFAULT 0;

-- Info "Update / Oleh" produk agar sama di semua perangkat
ALTER TABLE products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;
ALTER TABLE products ADD COLUMN IF NOT EXISTS updated_by TEXT;

-- Realtime untuk Riwayat Aktivitas & pengaturan
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'audit_logs') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE audit_logs;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'settings') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE settings;
  END IF;
END $$;
