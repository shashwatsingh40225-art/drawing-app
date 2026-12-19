import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { shelfKey, shelfOwner, onShelfChange, usesLocalShelf, DEVICE_READER } from '../services/readingShelf';
import { ReadingSession } from '../types/book';
import { SessionDraft, computeFrontier, recapRangeFor } from '../services/readingSessionLogic';
import { extractPdfTextRange } from '../services/pdfTextExtractor';
import { extractEpubTextRange } from '../services/epubTextExtractor';
import { isTransientRecapError, requestSessionRecap, RecapErrorCode } from '../services/geminiRecapService';
import { getBookSignedUrl } from '../services/bookService';
import { BookFormat } from '../types/book';
import { EpubCFI } from 'epubjs';

const LOCAL_STORAGE_KEY = 'kin_reading_sessions_cache';

const REMOTE_COLUMNS =
  'id,user_id,book_id,started_at,ended_at,start_page,end_page,duration_seconds,pages_read,is_meaningful,recap,recap_generated_at,recap_viewed_at,start_cfi,end_cfi,created_at,updated_at';

export interface RecapBookSource {
  filePath: string;
  title: string;
  author?: string;
  format: BookFormat;
}

export type RecapOutcome = 'ready' | 'skipped' | 'failed';

interface ReadingSessionState {
  sessionsByBookId: Record<string, ReadingSession[]>;
  generatingIds: Record<string, boolean>;

  fetchSessions: (bookId: string) => Promise<ReadingSession[]>;
  getFrontier: (bookId: string, endPage?: number | null, endCfi?: string | null) => number;
  /** Records a finished session. Local persistence is synchronous; the remote write follows. */
  saveFinishedSession: (draft: SessionDraft) => ReadingSession;
  /** Manual correction. Clamped to [1, maxPage]; a changed range invalidates the recap. */
  updateSessionBoundaries: (sessionId: string, startPage: number, endPage: number, maxPage: number, format: BookFormat) => Promise<ReadingSession | null>;
  generateRecap: (sessionId: string, book: RecapBookSource, options?: { force?: boolean }) => Promise<RecapOutcome>;
  markRecapViewed: (sessionId: string) => void;
  deleteSession: (sessionId: string) => Promise<void>;
}

function loadLocalSessions(): Record<string, ReadingSession[]> {
  try {
    const owner = shelfOwner();
    const raw = localStorage.getItem(shelfKey(LOCAL_STORAGE_KEY)) ??
      (owner === DEVICE_READER ? null : localStorage.getItem(LOCAL_STORAGE_KEY));
    return Object.fromEntries(Object.entries<ReadingSession[]>(JSON.parse(raw || '{}')).map(
      ([id, list]) => [id, Array.isArray(list) ? list.filter(s => s?.user_id === owner) : []]
    ));
  } catch {
    return {};
  }
}

function saveLocalSessions(data: Record<string, ReadingSession[]>) {
  try {
    localStorage.setItem(shelfKey(LOCAL_STORAGE_KEY), JSON.stringify(data));
  } catch (err) {
    console.warn('Could not persist reading sessions to localStorage:', err);
  }
}

function isLiveUser(): boolean {
  return !usesLocalShelf();
}

const byEndedDesc = (a: ReadingSession, b: ReadingSession) => Date.parse(b.ended_at) - Date.parse(a.ended_at);

function toRemoteRow(s: ReadingSession, userId: string) {
  return {
    id: s.id,
    user_id: userId,
    book_id: s.book_id,
    started_at: s.started_at,
    ended_at: s.ended_at,
    start_page: s.start_page,
    end_page: s.end_page,
    duration_seconds: s.duration_seconds,
    pages_read: s.pages_read,
    is_meaningful: s.is_meaningful,
    recap: s.recap,
    recap_generated_at: s.recap_generated_at,
    recap_viewed_at: s.recap_viewed_at,
    start_cfi: s.start_cfi ?? null,
    end_cfi: s.end_cfi ?? null,
    updated_at: s.updated_at,
  };
}

export const useReadingSessionStore = create<ReadingSessionState>((set, get) => {
  const find = (sessionId: string): ReadingSession | undefined => {
    for (const list of Object.values(get().sessionsByBookId)) {
      const found = list.find((s) => s.id === sessionId);
      if (found) return found;
    }
    return undefined;
  };

  const writeList = (bookId: string, list: ReadingSession[]) => {
    const next = { ...get().sessionsByBookId, [bookId]: list.slice().sort(byEndedDesc) };
    set({ sessionsByBookId: next });
    saveLocalSessions(next);
  };

  const patch = (sessionId: string, changes: Partial<ReadingSession>): ReadingSession | null => {
    const current = find(sessionId);
    if (!current) return null;
    const updated = { ...current, ...changes };
    writeList(
      current.book_id,
      (get().sessionsByBookId[current.book_id] ?? []).map((s) => (s.id === sessionId ? updated : s))
    );
    return updated;
  };

  const setGenerating = (sessionId: string, on: boolean) => {
    const next = { ...get().generatingIds };
    if (on) next[sessionId] = true;
    else delete next[sessionId];
    set({ generatingIds: next });
  };

  const syncing = new Map<string, Promise<boolean>>();
  const performSync = async (sessionId: string): Promise<boolean> => {
    if (!isLiveUser()) return false;
    try {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId || userId !== shelfOwner()) return false;
      // A boundary edit may land while an earlier upsert is in flight. Keep syncing the latest
      // local version instead of clearing its pending flag after the stale write completes.
      for (let attempt = 0; attempt < 5; attempt++) {
        const session = find(sessionId);
        if (!session || session.user_id !== userId) return false;
        const snapshot = JSON.stringify(toRemoteRow(session, userId));
        const { error } = await supabase.from('reading_sessions').upsert(toRemoteRow(session, userId));
        if (error) {
          console.warn('Reading session not synced yet (will retry):', error.message);
          return false;
        }
        const latest = find(sessionId);
        if (!latest) return false;
        if (JSON.stringify(toRemoteRow(latest, userId)) === snapshot) {
          patch(sessionId, { sync_pending: false });
          return true;
        }
      }
      return false;
    } catch {
      return false;
    }
  };
  const syncSession = (sessionId: string): Promise<boolean> => {
    const existing = syncing.get(sessionId);
    if (existing) return existing;
    const promise = performSync(sessionId).finally(() => syncing.delete(sessionId));
    syncing.set(sessionId, promise);
    return promise;
  };

  return {
    sessionsByBookId: loadLocalSessions(),
    generatingIds: {},

    fetchSessions: async (bookId) => {
      const owner = shelfOwner();
      const local = get().sessionsByBookId[bookId] ?? [];
      if (!isLiveUser()) return local;

      try {
        const { data, error } = await supabase
          .from('reading_sessions')
          .select(REMOTE_COLUMNS)
          .eq('book_id', bookId)
          .order('ended_at', { ascending: false });
        if (owner !== shelfOwner()) return [];
        if (error || !data) {
          if (error) console.warn('Could not fetch reading sessions, using local copy:', error.message);
          return local;
        }

        const localById = new Map(local.map((s) => [s.id, s]));
        const serverIds = new Set<string>();
        const merged: ReadingSession[] = (data as ReadingSession[]).map((row) => {
          serverIds.add(row.id);
          const mine = localById.get(row.id);
          if (mine?.sync_pending) {
            void syncSession(row.id);
            return mine;
          }
          const sameRange = mine && mine.start_page === row.start_page && mine.end_page === row.end_page &&
            (mine.start_cfi ?? null) === (row.start_cfi ?? null) && (mine.end_cfi ?? null) === (row.end_cfi ?? null);
          return {
            ...row,
            // Keep local knowledge the server may not have received yet.
            recap: row.recap ?? (sameRange ? mine.recap : null),
            recap_generated_at: row.recap_generated_at ?? (sameRange ? mine.recap_generated_at : null),
            recap_viewed_at: row.recap_viewed_at ?? mine?.recap_viewed_at ?? null,
            end_cfi: row.end_cfi ?? (sameRange ? mine.end_cfi : null) ?? null,
            start_cfi: row.start_cfi ?? (sameRange ? mine.start_cfi : null) ?? null,
            recap_error: sameRange ? mine.recap_error ?? null : null,
            recap_error_code: sameRange ? mine.recap_error_code ?? null : null,
            sync_pending: false,
          };
        });
        const unsynced = local.filter((s) => s.sync_pending && !serverIds.has(s.id));
        writeList(bookId, [...merged, ...unsynced]);
        unsynced.forEach((s) => void syncSession(s.id));
        return get().sessionsByBookId[bookId] ?? [];
      } catch {
        return local;
      }
    },

    getFrontier: (bookId, endPage, endCfi) => {
      const sessions = get().sessionsByBookId[bookId] ?? [];
      const frontier = computeFrontier(sessions);
      if (!endCfi || endPage !== frontier) return frontier;
      const furthest = sessions.filter((s) => s.is_meaningful && s.end_page === frontier);
      if (furthest.length === 0 || furthest.some((s) => !s.end_cfi)) return frontier;
      try {
        const cfi = new EpubCFI();
        return furthest.every((s) => cfi.compare(endCfi, s.end_cfi as string) > 0) ? frontier - 1 : frontier;
      } catch {
        return frontier;
      }
    },

    saveFinishedSession: (draft) => {
      const now = new Date().toISOString();
      const live = isLiveUser();
      const existing = find(draft.id);
      const rangeUnchanged = existing && existing.start_page === draft.startPage && existing.end_page === draft.endPage;

      const session: ReadingSession = {
        id: draft.id,
        user_id: shelfOwner(),
        book_id: draft.bookId,
        started_at: draft.startedAt,
        ended_at: draft.endedAt,
        start_page: draft.startPage,
        end_page: draft.endPage,
        duration_seconds: draft.activeSeconds,
        pages_read: draft.pagesCovered,
        is_meaningful: draft.isMeaningful,
        recap: rangeUnchanged ? existing.recap : null,
        recap_generated_at: rangeUnchanged ? existing.recap_generated_at : null,
        recap_viewed_at: rangeUnchanged ? existing.recap_viewed_at : null,
        start_cfi: draft.startCfi ?? (rangeUnchanged ? existing.start_cfi ?? null : null),
        end_cfi: draft.endCfi ?? (rangeUnchanged ? existing.end_cfi ?? null : null),
        recap_error: null,
        recap_error_code: null,
        created_at: existing?.created_at ?? now,
        updated_at: now,
        sync_pending: live,
      };

      const others = (get().sessionsByBookId[draft.bookId] ?? []).filter((s) => s.id !== draft.id);
      writeList(draft.bookId, [session, ...others]);
      if (live) void syncSession(session.id);
      return session;
    },

    updateSessionBoundaries: async (sessionId, startPage, endPage, maxPage, format) => {
      const current = find(sessionId);
      if (!current) return null;
      const start = Math.max(1, Math.floor(startPage));
      const end = Math.min(Math.floor(maxPage), Math.floor(endPage));
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end) return null;
      if (format === 'epub' && end !== current.end_page) return null;
      if (start === current.start_page && end === current.end_page) return current;

      const now = new Date().toISOString();
      const updated = patch(sessionId, {
        start_page: start,
        end_page: end,
        pages_read: end - start + 1,
        // An explicit correction means the reader wants a recap for these pages.
        is_meaningful: true,
        recap: null,
        recap_generated_at: null,
        recap_viewed_at: null,
        // A manually corrected end page no longer matches wherever end_cfi pointed.
        end_cfi: format === 'epub' ? current.end_cfi ?? null : null,
        start_cfi: format === 'epub' && start === current.start_page ? current.start_cfi ?? null : null,
        recap_error: null,
        recap_error_code: null,
        updated_at: now,
      });
      if (!updated || !isLiveUser()) return updated;

      if (updated.sync_pending) {
        await syncSession(sessionId);
      } else {
        const { error } = await supabase
          .from('reading_sessions')
          .update({
            start_page: start,
            end_page: end,
            pages_read: end - start + 1,
            is_meaningful: true,
            recap: null,
            recap_generated_at: null,
            recap_viewed_at: null,
            start_cfi: format === 'epub' && start === current.start_page ? current.start_cfi ?? null : null,
            end_cfi: format === 'epub' ? current.end_cfi ?? null : null,
            updated_at: now,
          })
          .eq('id', sessionId);
        if (error) patch(sessionId, { sync_pending: true });
      }
      return find(sessionId) ?? updated;
    },

    generateRecap: async (sessionId, book, options = {}) => {
      const session = find(sessionId);
      if (!session || !session.is_meaningful) return 'skipped';
      if (session.recap) return 'ready';
      if (get().generatingIds[sessionId]) return 'skipped';
      const priorCode = session.recap_error_code as RecapErrorCode | 'extraction_failed' | 'unsupported' | null | undefined;
      if (!options.force && priorCode && !isTransientRecapError(priorCode as RecapErrorCode)) return 'failed';

      const live = isLiveUser();
      const { start_page, end_page, start_cfi, end_cfi } = session;
      const stillSameRange = () => {
        const current = find(sessionId);
        return Boolean(current && current.start_page === start_page && current.end_page === end_page &&
          (current.start_cfi ?? null) === (start_cfi ?? null) && (current.end_cfi ?? null) === (end_cfi ?? null));
      };
      const fail = (code: string, message: string): RecapOutcome => {
        // Without an account the endpoint can never authorise; don't retry on every open.
        const effectiveCode = !live && code === 'unauthenticated' ? 'unsupported' : code;
        if (stillSameRange()) patch(sessionId, { recap_error: message, recap_error_code: effectiveCode });
        return 'failed';
      };

      // Local reading never sends an excerpt, title, or file to the recap service.
      if (!live) return fail('unsupported', 'Online recaps are unavailable for device-only books.');
      setGenerating(sessionId, true);
      try {
        let accessToken: string | undefined;
        if (live) {
          if (session.sync_pending && !(await syncSession(sessionId))) {
            return fail('network', 'This session has not reached the server yet.');
          }
          accessToken = (await supabase.auth.getSession()).data.session?.access_token;
          if (!accessToken) return fail('unauthenticated', 'Sign in again to see recaps.');
        }

        const range = recapRangeFor(start_page, end_page);
        const fileUrl = await getBookSignedUrl(book.filePath);
        if (!fileUrl) return fail('network', "Couldn't reach this book's file.");
        let extraction;
        try {
          extraction = book.format === 'epub'
            ? await extractEpubTextRange(fileUrl, range.startPage, range.endPage,
                range.startPage === start_page ? session.start_cfi : null,
                range.endPage === end_page ? session.end_cfi : null)
            : await extractPdfTextRange(fileUrl, range.startPage, range.endPage);
        } finally {
          if (fileUrl.startsWith('blob:') && fileUrl !== book.filePath) URL.revokeObjectURL(fileUrl);
        }
        // No text means no recap — never a guess.
        if (!extraction.success) return fail('extraction_failed', extraction.error ?? 'No readable text on these pages.');
        if (!stillSameRange()) return 'skipped';

        const result = await requestSessionRecap(
          {
            sessionId,
            bookTitle: book.title,
            author: book.author,
            startPage: range.startPage,
            endPage: range.endPage,
            format: book.format,
            startCfi: book.format === 'epub' ? start_cfi : null,
            endCfi: book.format === 'epub' ? end_cfi : null,
            pages: extraction.pages,
          },
          accessToken
        );
        if (!result.success || !result.recap) {
          return fail(result.code ?? 'unavailable', result.error ?? 'The recap is unavailable right now.');
        }
        // The reader may have corrected the pages while this was running.
        if (!stillSameRange()) return 'skipped';

        const generatedAt = result.generatedAt ?? new Date().toISOString();
        if (live && !result.stored) {
          let update = supabase
            .from('reading_sessions')
            .update({ recap: result.recap, recap_generated_at: generatedAt, updated_at: generatedAt })
            .eq('id', sessionId)
            .eq('start_page', start_page)
            .eq('end_page', end_page);
          update = start_cfi ? update.eq('start_cfi', start_cfi) : update.is('start_cfi', null);
          update = end_cfi ? update.eq('end_cfi', end_cfi) : update.is('end_cfi', null);
          const { data, error } = await update.select('id');
          if (error || data?.length !== 1) {
            return fail('network', 'Could not save this recap. Please try again.');
          }
        }
        patch(sessionId, {
          recap: result.recap,
          recap_generated_at: generatedAt,
          recap_error: null,
          recap_error_code: null,
          updated_at: generatedAt,
        });
        return 'ready';
      } catch (err) {
        console.warn('Recap generation failed:', err);
        return fail('unavailable', 'The recap is unavailable right now.');
      } finally {
        setGenerating(sessionId, false);
      }
    },

    markRecapViewed: (sessionId) => {
      const now = new Date().toISOString();
      const updated = patch(sessionId, { recap_viewed_at: now });
      if (!updated || !isLiveUser() || updated.sync_pending) return;
      void supabase
        .from('reading_sessions')
        .update({ recap_viewed_at: now })
        .eq('id', sessionId)
        .then(({ error }) => {
          if (error) patch(sessionId, { sync_pending: true });
        });
    },

    deleteSession: async (sessionId) => {
      const current = find(sessionId);
      if (!current) return;
      writeList(
        current.book_id,
        (get().sessionsByBookId[current.book_id] ?? []).filter((s) => s.id !== sessionId)
      );
      if (!isLiveUser()) return;
      const { error } = await supabase.from('reading_sessions').delete().eq('id', sessionId);
      if (error) console.warn('Failed to delete reading session remotely:', error.message);
    },
  };
});

onShelfChange(() => useReadingSessionStore.setState({ sessionsByBookId: loadLocalSessions(), generatingIds: {} }));
