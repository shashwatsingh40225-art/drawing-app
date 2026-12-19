// Fake IndexedDB transactions isolate the contract from installed browser versions.
// The production-entry Playwright checks also import and reload real EPUB/PDF files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/utils/localPdfCache.ts'], bundle: true, write: false, format: 'esm',
});
const api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));

test('device cache commits portable document bytes, opens legacy Blob rows and reports failed writes', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const records = new Map();
  let abortNextWrite = false;
  let closeCount = 0;
  const db = {
    close() { closeCount++; },
    transaction(storeName, mode) {
      assert.equal(storeName, 'pdfs');
      const tx = {
        objectStore() {
          return {
            put(value, key) {
              assert.equal(mode, 'readwrite');
              // Deliberately reject File/Blob object storage, like incompatible runtimes.
              if (value instanceof Blob) throw new DOMException('Blob cloning unavailable', 'DataCloneError');
              const operation = { result: key, error: null };
              queueMicrotask(() => {
                if (abortNextWrite) {
                  abortNextWrite = false;
                  tx.error = new DOMException('Storage is full', 'QuotaExceededError');
                  tx.onabort();
                } else {
                  records.set(key, structuredClone(value));
                  tx.oncomplete();
                }
              });
              return operation;
            },
            get(key) {
              assert.equal(mode, 'readonly');
              queueMicrotask(() => tx.oncomplete());
              return { result: records.get(key), error: null };
            },
            delete(key) {
              assert.equal(mode, 'readwrite');
              queueMicrotask(() => { records.delete(key); tx.oncomplete(); });
              return { result: undefined, error: null };
            },
          };
        }
      };
      return tx;
    }
  };
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: {
    open(name, version) {
      assert.equal(name, 'kin_pdf_store');
      assert.equal(version, 1); // Keep the installed database and its v1 books.
      const req = { result: db };
      queueMicrotask(() => req.onsuccess());
      return req;
    }
  } });
  try {
    const bytes = new Uint8Array([0, 37, 80, 255]);
    const source = new File([bytes], 'unknown.book');
    await api.savePDFToLocalCache('new', source, 'application/pdf');
    assert.equal(records.get('new').type, 'application/pdf');
    assert.ok(records.get('new').bytes instanceof ArrayBuffer);
    const reopened = await api.getPDFFromLocalCache('new');
    assert.equal(reopened.type, 'application/pdf');
    assert.deepEqual(new Uint8Array(await reopened.arrayBuffer()), bytes);

    const legacy = new Blob(['EPUB saved before the cache format changed'], { type: 'application/epub+zip' });
    records.set('legacy', legacy);
    assert.equal(await api.getPDFFromLocalCache('legacy'), legacy);
    records.set('invalid', { bytes: 'not a buffer', type: 'application/pdf' });
    assert.equal(await api.getPDFFromLocalCache('invalid'), null);

    abortNextWrite = true;
    await assert.rejects(api.savePDFToLocalCache('uncommitted', source), { name: 'QuotaExceededError' });
    assert.equal(records.has('uncommitted'), false);
    await api.deletePDFFromLocalCache('new');
    assert.equal(await api.getPDFFromLocalCache('new'), null);
    assert.equal(closeCount, 7);
  } finally {
    if (original) Object.defineProperty(globalThis, 'indexedDB', original);
    else delete globalThis.indexedDB;
  }
});
