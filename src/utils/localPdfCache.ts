const DB_NAME = 'kin_pdf_store';
const STORE_NAME = 'pdfs';
const DB_VERSION = 1;

interface CachedBookFile {
  bytes: ArrayBuffer;
  type: string;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB not supported in this environment'));
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Device storage is unavailable.'));
  });
}

async function transact<T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDB();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode);
      const operation = request(transaction.objectStore(STORE_NAME));
      // A successful request can still be followed by a transaction abort (e.g. quota).
      transaction.oncomplete = () => resolve(operation.result);
      transaction.onabort = () => reject(transaction.error ?? operation.error ?? new Error('Device storage did not commit.'));
    });
  } finally {
    db.close();
  }
}

export async function savePDFToLocalCache(key: string, blob: Blob, type = blob.type): Promise<void> {
  // Browsers do not consistently persist a File's backing store (notably WebKit's Blob
  // serialization). Copy the bytes before opening the transaction; awaiting inside it can
  // close a transaction early in WebKit. Keep the existing database, store and book keys.
  const file: CachedBookFile = { bytes: await blob.arrayBuffer(), type };
  await transact('readwrite', store => store.put(file, key));
}

export async function getPDFFromLocalCache(key: string): Promise<Blob | null> {
  try {
    const stored: unknown = await transact('readonly', store => store.get(key));
    // Files persisted before the format change still open without any destructive migration.
    if (stored instanceof Blob) return stored;
    if (stored && typeof stored === 'object' && 'bytes' in stored && stored.bytes instanceof ArrayBuffer &&
        'type' in stored && typeof stored.type === 'string') {
      return new Blob([stored.bytes], { type: stored.type });
    }
    return null;
  } catch {
    return null;
  }
}

export async function getPDFUrlFromLocalCache(key: string): Promise<string | null> {
  const blob = await getPDFFromLocalCache(key);
  return blob ? URL.createObjectURL(blob) : null;
}

export async function deletePDFFromLocalCache(key: string): Promise<void> {
  try {
    await transact('readwrite', store => store.delete(key));
  } catch (err) {
    console.warn('Failed to remove a device file from the local cache:', err instanceof Error ? err.name : 'UnknownError');
  }
}
