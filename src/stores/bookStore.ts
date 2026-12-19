import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { Book } from '../types/book';
import { readingSamples } from '../data/readingSamples';
import { shelfOwner, shelfKey, usesLocalShelf as isDemoArtist, readShelfRows, onShelfChange } from '../services/readingShelf';

// Browser-only shelves retain their own imports, starting with two readable Kin editions.
const DEMO_STORAGE_KEY = 'kin_books_demo_cache';
// Real accounts' offline cache of their own synced books — never seeded with demo content.
const REAL_CACHE_KEY = 'kin_books_cache';

interface BookState {
  books: Book[];
  loading: boolean;
  error: string | null;
  fetchBooks: () => Promise<void>;
  addBook: (book: Omit<Book, 'id' | 'user_id' | 'upload_date' | 'updated_at' | 'deleted_at'>) => Promise<Book | null>;
  updateBook: (id: string, updates: Partial<Book>) => Promise<void>;
  softDeleteBook: (id: string) => Promise<void>;
  restoreBook: (id: string) => Promise<void>;
  getBookById: (id: string) => Book | undefined;
}

function loadDemoBooks(): Book[] {
  const owner = shelfOwner();
  const saved = readShelfRows<Book>(DEMO_STORAGE_KEY);
  const present = new Set(saved.map(book => book.id));
  return [...saved.filter(book => !['book-seed-01', 'book-seed-02'].includes(book.id)),
    ...readingSamples.filter(book => !present.has(book.id)).map(book => ({ ...book, user_id: owner }))];
}
function saveDemoBooks(books: Book[]) {
  // Device imports must not report success if there is no persistent shelf entry.
  localStorage.setItem(shelfKey(DEMO_STORAGE_KEY), JSON.stringify(books));
}
function loadCachedBooks() { return readShelfRows<Book>(REAL_CACHE_KEY); }
function saveCachedBooks(books: Book[]) {
  try { localStorage.setItem(shelfKey(REAL_CACHE_KEY), JSON.stringify(books)); }
  catch { /* Cloud records remain authoritative when browser storage is full. */ }
}

export const useBookStore = create<BookState>((set, get) => ({
  books: [],
  loading: false,
  error: null,

  fetchBooks: async () => {
    const owner = shelfOwner();
    set({ loading: true, error: null });

    if (isDemoArtist()) {
      const items = loadDemoBooks().filter((b) => !b.deleted_at);
      set({ books: items, loading: false });
      return;
    }

    try {
      const { data, error } = await supabase
        .from('books')
        .select('*')
        .is('deleted_at', null)
        .order('upload_date', { ascending: false });
      if (owner !== shelfOwner()) return;

      if (error) {
        console.warn('Supabase fetch books failed, using local cache:', error.message);
        const items = loadCachedBooks().filter((b) => !b.deleted_at);
        set({ books: items, loading: false });
        return;
      }

      set({ books: data ?? [], loading: false });
      saveCachedBooks(data ?? []);
    } catch (err) {
      if (owner !== shelfOwner()) return;
      const items = loadCachedBooks().filter((b) => !b.deleted_at);
      set({ books: items, loading: false });
    }
  },

  addBook: async (bookData) => {
    const owner = shelfOwner();
    const now = new Date().toISOString();
    const newId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'book-' + Date.now();

    // Ensure only valid schema columns are included
    const sanitizedBook = {
      title: bookData.title,
      author: bookData.author || '',
      description: bookData.description || '',
      file_path: bookData.file_path,
      file_size_bytes: bookData.file_size_bytes,
      format: bookData.format || 'pdf',
      page_count: bookData.page_count ?? null,
      cover_thumbnail_path: bookData.cover_thumbnail_path ?? null,
      tags: bookData.tags || [],
    };

    if (isDemoArtist()) {
      const newBook: Book = {
        ...sanitizedBook,
        id: newId,
        user_id: shelfOwner(),
        upload_date: now,
        updated_at: now,
        deleted_at: null,
      };
      const all = [newBook, ...loadDemoBooks()];
      saveDemoBooks(all);
      set({ books: [newBook, ...get().books] });
      return newBook;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (shelfOwner() !== owner || (user && user.id !== owner)) return null;
      if (!user) {
        // Fallback to local books
        const newBook: Book = {
          ...sanitizedBook,
          id: newId,
          user_id: shelfOwner(),
          upload_date: now,
          updated_at: now,
          deleted_at: null,
        };
        const all = [newBook, ...loadCachedBooks()];
        saveCachedBooks(all);
        set({ books: [newBook, ...get().books] });
        return newBook;
      }

      const { data, error } = await supabase
        .from('books')
        .insert({
          ...sanitizedBook,
          user_id: user.id,
        })
        .select()
        .single();
      if (shelfOwner() !== owner) return null;

      if (error) {
        console.warn('Supabase book insert error, saving to local cache:', error.message);
        const newBook: Book = {
          ...sanitizedBook,
          id: newId,
          user_id: user.id,
          upload_date: now,
          updated_at: now,
          deleted_at: null,
        };
        const all = [newBook, ...loadCachedBooks()];
        saveCachedBooks(all);
        set({ books: [newBook, ...get().books] });
        return newBook;
      }

      set({ books: [data, ...get().books] });
      return data;
    } catch (err) {
      if (shelfOwner() !== owner) return null;
      console.warn('Book upload exception, saving locally:', err);
      const newBook: Book = {
        ...sanitizedBook,
        id: newId,
        user_id: shelfOwner(),
        upload_date: now,
        updated_at: now,
        deleted_at: null,
      };
      const all = [newBook, ...loadCachedBooks()];
      saveCachedBooks(all);
      set({ books: [newBook, ...get().books] });
      return newBook;
    }
  },

  updateBook: async (id, updates) => {
    const owner = shelfOwner();
    const now = new Date().toISOString();

    if (isDemoArtist()) {
      const all = loadDemoBooks().map((b) =>
        b.id === id ? { ...b, ...updates, updated_at: now } : b
      );
      saveDemoBooks(all);
      set({
        books: get().books.map((b) =>
          b.id === id ? { ...b, ...updates, updated_at: now } : b
        ),
      });
      return;
    }

    try {
      const { error } = await supabase
        .from('books')
        .update({ ...updates, updated_at: now })
        .eq('id', id);
      if (shelfOwner() !== owner) return;

      if (error) {
        console.warn('Supabase update book failed, saving locally:', error.message);
        const all = loadCachedBooks().map((b) =>
          b.id === id ? { ...b, ...updates, updated_at: now } : b
        );
        saveCachedBooks(all);
      }

      set({
        books: get().books.map((b) =>
          b.id === id ? { ...b, ...updates, updated_at: now } : b
        ),
      });
    } catch (err) {
      if (shelfOwner() !== owner) return;
      console.warn('Update book error:', err);
      const all = loadCachedBooks().map((b) =>
        b.id === id ? { ...b, ...updates, updated_at: now } : b
      );
      saveCachedBooks(all);
      set({
        books: get().books.map((b) =>
          b.id === id ? { ...b, ...updates, updated_at: now } : b
        ),
      });
    }
  },

  softDeleteBook: async (id) => {
    const owner = shelfOwner();
    const now = new Date().toISOString();

    if (isDemoArtist()) {
      const all = loadDemoBooks().map((b) =>
        b.id === id ? { ...b, deleted_at: now } : b
      );
      saveDemoBooks(all);
      set({ books: get().books.filter((b) => b.id !== id) });
      return;
    }

    try {
      const { error } = await supabase
        .from('books')
        .update({ deleted_at: now })
        .eq('id', id);
      if (shelfOwner() !== owner) return;

      if (error) {
        console.warn('Delete book failed on Supabase, updating locally:', error.message);
      }

      const all = loadCachedBooks().map((b) =>
        b.id === id ? { ...b, deleted_at: now } : b
      );
      saveCachedBooks(all);
      set({ books: get().books.filter((b) => b.id !== id) });
    } catch (err) {
      if (shelfOwner() !== owner) return;
      console.warn('Delete book error:', err);
      const all = loadCachedBooks().map((b) =>
        b.id === id ? { ...b, deleted_at: now } : b
      );
      saveCachedBooks(all);
      set({ books: get().books.filter((b) => b.id !== id) });
    }
  },

  restoreBook: async (id) => {
    if (isDemoArtist()) {
      const all = loadDemoBooks().map((b) =>
        b.id === id ? { ...b, deleted_at: null } : b
      );
      saveDemoBooks(all);
      set({ books: all.filter((b) => !b.deleted_at) });
      return;
    }

    try {
      await supabase
        .from('books')
        .update({ deleted_at: null })
        .eq('id', id);
      await get().fetchBooks();
    } catch (err) {
      console.warn('Restore book error:', err);
      const all = loadCachedBooks().map((b) =>
        b.id === id ? { ...b, deleted_at: null } : b
      );
      saveCachedBooks(all);
      set({ books: all.filter((b) => !b.deleted_at) });
    }
  },

  getBookById: (id: string) => {
    return get().books.find((b) => b.id === id);
  },
}));

onShelfChange(() => useBookStore.setState({ books: [], loading: false, error: null }));
