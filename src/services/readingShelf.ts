import { useAuthStore } from '../stores/authStore';
import { isSupabaseDemoMode } from '../lib/supabase';

/** Device reading is a storage scope, not an authenticated user. Never create a fake cloud session. */
export const DEVICE_READER = 'device-reader';
export const shelfOwner = () => useAuthStore.getState().user?.id ?? DEVICE_READER;
export const isDeviceOwner = (owner: string) => owner === DEVICE_READER || owner.startsWith('demo-');
export const usesLocalShelf = () => isSupabaseDemoMode || isDeviceOwner(shelfOwner());
export const shelfKey = (key: string, owner = shelfOwner()) => key + ':' + owner;

/** Pre-partition caches can only migrate positively attributed records. In particular, never
 * expose a previous login's cache on the signed-out device shelf. Old keys stay intact. */
export function readShelfRows<T extends { user_id: string }>(key: string): T[] {
  const owner = shelfOwner();
  try {
    const scoped = localStorage.getItem(shelfKey(key, owner));
    const raw = scoped ?? (owner === DEVICE_READER ? null : localStorage.getItem(key));
    const rows: unknown = raw && JSON.parse(raw);
    return Array.isArray(rows) ? rows.filter((item): item is T => item?.user_id === owner) : [];
  } catch { return []; }
}
export function readShelfMap<T extends { user_id: string }>(key: string): Record<string, T> {
  const owner = shelfOwner();
  try {
    const scoped = localStorage.getItem(shelfKey(key, owner));
    if (scoped != null) return Object.fromEntries(Object.entries<T>(JSON.parse(scoped)).filter(([, row]) => row?.user_id === owner));
    if (owner === DEVICE_READER) return {};
    const rows = Object.entries<T>(JSON.parse(localStorage.getItem(key) || '{}'));
    const ownedBookIds = new Set(readShelfRows<{ id: string; user_id: string }>(
      isDeviceOwner(owner) ? 'kin_books_demo_cache' : 'kin_books_cache'
    ).map(book => book.id));
    const migrated: Record<string,T> = {};
    for (const [bookId,row] of rows) {
      // Older versions stamped fresh offline progress "demo-artist-01" even for signed-in
      // readers. Only reattribute this placeholder if the reader's own shelf contains the book.
      if (row?.user_id === 'demo-artist-01') {
        if (ownedBookIds.has(bookId)) migrated[bookId] = { ...row, user_id: owner };
      } else if (row?.user_id === owner) migrated[bookId] = row;
    }
    return migrated;
  } catch { return {}; }
}
export function onShelfChange(hydrate: () => void) {
  useAuthStore.subscribe((next, previous) => {
    if (next.user?.id !== previous.user?.id) hydrate();
  });
}
