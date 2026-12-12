import { useEffect, useState } from 'preact/hooks';
import { db } from '../lib/db';
import { getSupabase } from '../lib/supabase';
import { newId } from '../lib/format';
import { Icon } from '../components/Icon';

export interface OnlineStore {
  id: string;
  name: string;
  active: boolean;
}

const SETTINGS_KEY = 'online_stores';

const DEFAULT_STORES: OnlineStore[] = [
  { id: 'store-shopee', name: 'Shopee', active: true },
  { id: 'store-tokopedia', name: 'Tokopedia', active: true },
  { id: 'store-tiktok', name: 'TikTok Shop', active: true },
  { id: 'store-whatsapp', name: 'WhatsApp', active: true },
];

const PRESET_NAMES = ['Shopee', 'Tokopedia', 'TikTok Shop', 'WhatsApp', 'GrabFood', 'GoFood', 'Lazada'];

async function saveStores(list: OnlineStore[]): Promise<void> {
  const value = JSON.stringify(list);
  await db.settings.put({ key: SETTINGS_KEY, value });
  if (navigator.onLine) {
    try {
      const supabase = getSupabase();
      await supabase.from('settings').upsert({ key: SETTINGS_KEY, value }, { onConflict: 'key' });
    } catch {
      // Abaikan jika offline / gagal sync sementara
    }
  }
}

export function KelolaJualanOnlinePage() {
  const [stores, setStores] = useState<OnlineStore[]>([]);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [loading, setLoading] = useState(true);

  const loadStores = async () => {
    const local = await db.settings.get(SETTINGS_KEY);
    if (local?.value) {
      try {
        const parsed = JSON.parse(local.value) as OnlineStore[];
        if (Array.isArray(parsed)) {
          setStores(parsed);
          setLoading(false);
          return;
        }
      } catch {
        // fallback ke default
      }
    }

    if (navigator.onLine) {
      try {
        const supabase = getSupabase();
        const { data } = await supabase
          .from('settings')
          .select('value')
          .eq('key', SETTINGS_KEY)
          .maybeSingle();
        if (data?.value) {
          const parsed = JSON.parse(data.value) as OnlineStore[];
          if (Array.isArray(parsed)) {
            await db.settings.put({ key: SETTINGS_KEY, value: data.value });
            setStores(parsed);
            setLoading(false);
            return;
          }
        }
      } catch {
        // fallback ke default
      }
    }

    setStores(DEFAULT_STORES);
    await saveStores(DEFAULT_STORES);
    setLoading(false);
  };

  useEffect(() => {
    loadStores();
    const onSynced = () => { loadStores(); };
    window.addEventListener('serbabaking:synced', onSynced);
    return () => window.removeEventListener('serbabaking:synced', onSynced);
  }, []);

  const handleAdd = async (nameToAdd: string) => {
    const trimmed = nameToAdd.trim();
    if (!trimmed) return;
    if (stores.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      setNewName('');
      return;
    }
    const next = [...stores, { id: newId(), name: trimmed, active: true }];
    setStores(next);
    setNewName('');
    await saveStores(next);
  };

  const handleToggle = async (id: string) => {
    const next = stores.map((s) => (s.id === id ? { ...s, active: !s.active } : s));
    setStores(next);
    await saveStores(next);
  };

  const handleDelete = async (s: OnlineStore) => {
    if (!confirm(`Hapus toko online "${s.name}"?`)) return;
    const next = stores.filter((x) => x.id !== s.id);
    setStores(next);
    await saveStores(next);
  };

  const startEdit = (s: OnlineStore) => {
    setEditingId(s.id);
    setEditName(s.name);
  };

  const handleSaveEdit = async () => {
    if (!editingId) return;
    const trimmed = editName.trim();
    if (!trimmed) return;
    if (stores.some((s) => s.id !== editingId && s.name.toLowerCase() === trimmed.toLowerCase())) {
      return;
    }
    const next = stores.map((s) => (s.id === editingId ? { ...s, name: trimmed } : s));
    setStores(next);
    setEditingId(null);
    setEditName('');
    await saveStores(next);
  };

  const unusedPresets = PRESET_NAMES.filter(
    (p) => !stores.some((s) => s.name.toLowerCase() === p.toLowerCase())
  );

  return (
    <div class="space-y-4 pb-6">
      {/* Info Header */}
      <div class="bg-white rounded-2xl border border-stone-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-4 flex items-start gap-3">
        <div class="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
          <Icon name="chart" className="w-5 h-5" />
        </div>
        <div class="min-w-0">
          <h2 class="text-sm font-extrabold text-stone-900">Daftar Toko / Platform Online</h2>
          <p class="text-xs text-stone-500 mt-0.5 leading-relaxed">
            Atur toko online yang aktif (Shopee, Tokopedia, TikTok Shop, WhatsApp, dll.). Daftar ini akan dipakai sebagai pilihan di menu <strong>Barang Keluar → Penjualan Online</strong>.
          </p>
        </div>
      </div>

      {/* Form Tambah Toko Online */}
      <div class="bg-white rounded-2xl border border-stone-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] p-4 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAdd(newName);
          }}
          class="flex gap-2"
        >
          <input
            type="text"
            value={newName}
            onInput={(e) => setNewName((e.target as HTMLInputElement).value)}
            placeholder="Tambah nama toko / platform (misal: Shopee)..."
            class="flex-1 min-h-[44px] px-3.5 rounded-xl bg-stone-50 border border-stone-200 text-sm font-semibold text-stone-900 focus:bg-white focus:outline-none focus:border-amber-600"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            class="min-h-[44px] px-4 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            <Icon name="plus" className="w-4 h-4" />
            <span>Tambah</span>
          </button>
        </form>

        {unusedPresets.length > 0 && (
          <div class="flex flex-wrap gap-1.5">
            {unusedPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleAdd(preset)}
                class="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 cursor-pointer transition"
              >
                + {preset}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Daftar Toko */}
      <div class="space-y-2">
        <div class="px-1 text-xs font-bold text-stone-500">
          Toko Terdaftar ({stores.length})
        </div>

        {loading ? (
          <div class="bg-white rounded-2xl border border-stone-100 p-6 text-center text-xs text-stone-400">
            Memuat daftar toko...
          </div>
        ) : stores.length === 0 ? (
          <div class="bg-white rounded-2xl border border-stone-100 p-6 text-center text-xs text-stone-400">
            Belum ada toko online terdaftar. Tambahkan di atas.
          </div>
        ) : (
          stores.map((s) => (
            <div
              key={s.id}
              class="bg-white rounded-2xl border border-stone-100 shadow-[0_1px_3px_rgba(0,0,0,0.05)] px-4 py-3 flex items-center justify-between gap-2"
            >
              {editingId === s.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSaveEdit();
                  }}
                  class="flex-1 flex items-center gap-2 min-w-0"
                >
                  <input
                    type="text"
                    value={editName}
                    onInput={(e) => setEditName((e.target as HTMLInputElement).value)}
                    autoFocus
                    class="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl bg-stone-50 border border-amber-400 text-sm font-semibold text-stone-900 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!editName.trim()}
                    class="px-3 min-h-[38px] rounded-xl bg-amber-700 text-white text-xs font-bold cursor-pointer shrink-0 disabled:opacity-40"
                  >
                    Simpan
                  </button>
                  <button
                    type="button"
                    onClick={() => { setEditingId(null); setEditName(''); }}
                    class="px-2.5 min-h-[38px] rounded-xl bg-stone-100 text-stone-600 text-xs font-bold cursor-pointer shrink-0"
                  >
                    Batal
                  </button>
                </form>
              ) : (
                <>
                  <div class="min-w-0 flex items-center gap-2.5">
                    <div class={`w-2.5 h-2.5 rounded-full shrink-0 ${s.active ? 'bg-emerald-500' : 'bg-stone-300'}`} />
                    <span class={`text-sm font-bold truncate ${s.active ? 'text-stone-900' : 'text-stone-400 line-through'}`}>
                      {s.name}
                    </span>
                  </div>

                  <div class="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggle(s.id)}
                      class={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition ${
                        s.active
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                          : 'bg-stone-100 text-stone-500 border border-stone-200 hover:bg-stone-200'
                      }`}
                    >
                      {s.active ? 'Aktif' : 'Nonaktif'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(s)}
                      aria-label={`Edit ${s.name}`}
                      class="w-8 h-8 rounded-xl bg-stone-100 text-stone-600 hover:bg-stone-200 flex items-center justify-center cursor-pointer transition"
                    >
                      <Icon name="edit" className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(s)}
                      aria-label={`Hapus ${s.name}`}
                      class="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-100 flex items-center justify-center cursor-pointer transition"
                    >
                      <Icon name="trash" className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
