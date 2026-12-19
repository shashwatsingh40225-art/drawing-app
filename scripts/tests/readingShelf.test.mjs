// Exercise the actual scoped-cache helpers without a network client or browser session.
// Module aliases replace identity and configuration only; no private fixtures are used.
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/services/readingShelf.ts'], bundle: true, write: false, format: 'esm',
  plugins: [{ name: 'test-identity', setup(build) {
    build.onResolve({ filter: /stores\/authStore|lib\/supabase/ }, ({path}) => ({ path, namespace: 'test' }));
    build.onLoad({ filter: /.*/, namespace: 'test' }, ({path}) => ({contents: path.endsWith('authStore')
      ? 'export const useAuthStore = { getState: () => ({user:globalThis.kinTestUser}) }'
      : 'export const isSupabaseDemoMode = false'}));
  } }],
});
const api = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));

test('a signed-out reader never inherits old account rows; legacy account rows migrate only to their owner', () => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const db = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => db.get(key) ?? null }});
  const a = { id:'a1',user_id:'A' }, b = { id:'b1',user_id:'B' }, device = { id:'d1',user_id:api.DEVICE_READER };
  try {
    db.set('books',JSON.stringify([a,b,device]));
    db.set('progress',JSON.stringify({a1:a,b1:b}));
    globalThis.kinTestUser = null;
    assert.deepEqual(api.readShelfRows('books'), []);
    assert.deepEqual(api.readShelfMap('progress'), {});
    assert.equal(api.usesLocalShelf(),true);
    db.set(api.shelfKey('books'), JSON.stringify([device,a]));
    assert.deepEqual(api.readShelfRows('books'),[device]);
    globalThis.kinTestUser = {id:'A'};
    assert.deepEqual(api.readShelfRows('books'),[a]);
    assert.deepEqual(api.readShelfMap('progress'),{a1:a});
    assert.equal(api.usesLocalShelf(),false);
    db.set('kin_books_cache', JSON.stringify([{...a,id:'old-position'}]));
    db.set('progress',JSON.stringify({['old-position']:{ user_id:'demo-artist-01',current_page:7 }, unknown:{user_id:'demo-artist-01'}}));
    assert.deepEqual(api.readShelfMap('progress'),{'old-position':{user_id:'A',current_page:7}});
    db.set(api.shelfKey('books'), '[]');
    assert.deepEqual(api.readShelfRows('books'),[]); // A newer empty shelf wins over old rows.
    globalThis.kinTestUser = {id:'B'};
    assert.deepEqual(api.readShelfRows('books'),[b]);
    db.set(api.shelfKey('books'), 'not json');
    assert.deepEqual(api.readShelfRows('books'),[]); // Corruption must never widen the scope.
  } finally {
    if (storage) Object.defineProperty(globalThis,'localStorage',storage); else delete globalThis.localStorage;
    delete globalThis.kinTestUser;
  }
});
