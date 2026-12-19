import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { EpubSearchResult } from '../components/reader/EpubViewport';

interface MatchPart { itemIndex: number; start: number; end: number }
export interface PdfSearchResult {
  page: number;
  excerpt: string;
  parts: MatchPart[];
}
export type BookSearchResult = PdfSearchResult | EpubSearchResult;
export const SEARCH_LIMIT = 80;
export class BookSearchError extends Error {}

type TextItem = { str?: string; hasEOL?: boolean; width?: number; transform?: number[] };
interface Segment { itemIndex: number; start: number; end: number }
interface IndexedPage { text: string; segments: Segment[] }
type SearchableDocument = Pick<PDFDocumentProxy, 'getPage' | 'numPages'>;

// pdf.js emits explicit spaces for most gaps and hasEOL for line ends. A font/style
// switch can split a word across items, so blindly joining every item with a space
// breaks real words. Infer a separator only when the coordinates indicate a gap.
export function indexPdfPage(items: TextItem[]): IndexedPage {
  let text = '';
  const segments: Segment[] = [];
  let previous: TextItem | undefined;
  items.forEach((item, itemIndex) => {
    if (typeof item.str !== 'string') return;
    if (!item.str) { if (item.hasEOL) text += ' '; return; }
    if (previous?.transform && item.transform && !/\s$/.test(text) && !/^\s/.test(item.str)) {
      const [a,b,,,x,y] = previous.transform;
      const next = item.transform;
      const scale = Math.hypot(a,b) || 1;
      // Only infer geometry on horizontal, left-to-right runs.
      if (a > 0 && Math.abs(b) < 0.01 && next[0] > 0 && Math.abs(next[1]) < 0.01 &&
          (Math.abs(y-next[5]) > scale * 0.65 || next[4]-x-(previous.width || 0) > scale * 0.17)) text += ' ';
    }
    const start = text.length;
    text += item.str;
    segments.push({ itemIndex, start, end: text.length });
    if (item.hasEOL) text += ' ';
    previous = item;
  });
  return { text, segments };
}

function queryPattern(term: string): RegExp {
  const words = term.trim().split(/\s+/).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(words.join('\\s+'), 'giu');
}

export function findInPdfPage(index: IndexedPage, query: string, page: number, limit: number): PdfSearchResult[] {
  if (!query.trim() || limit <= 0) return [];
  const pattern = queryPattern(query);
  const results: PdfSearchResult[] = [];
  let match: RegExpExecArray | null;
  let firstSegment = 0;
  while (results.length < limit && (match = pattern.exec(index.text))) {
    const start = match.index, end = start + match[0].length;
    while (index.segments[firstSegment]?.end <= start) ++firstSegment;
    const parts: MatchPart[] = [];
    for (let i = firstSegment; i < index.segments.length; i++) {
      const s = index.segments[i];
      if (s.start >= end) break;
      parts.push({ itemIndex: s.itemIndex, start: Math.max(s.start, start) - s.start, end: Math.min(end, s.end) - s.start });
    }
    const left = Math.max(0, start - 36), right = Math.min(index.text.length, end + 62);
    results.push({ page, parts, excerpt: (left ? '…' : '') +
      index.text.slice(left,right).replace(/\s+/g, ' ').trim() + (right < index.text.length ? '…' : '') });
  }
  return results;
}

// In memory, scoped to the currently open PDF. Never fetch the file again, upload its text,
// or keep an entire large book's extracted text in storage. A capped cache speeds repeat finds.
export function createPdfFinder(doc: SearchableDocument) {
  const cache = new Map<number, IndexedPage>();
  let cost = 0;
  const size = ({text,segments}: IndexedPage) => text.length + segments.length * 24;
  return async (term: string, signal?: AbortSignal): Promise<PdfSearchResult[]> => {
    if (!term.trim()) return [];
    const check = () => { if (signal?.aborted) throw new DOMException('Search cancelled', 'AbortError'); };
    const hits: PdfSearchResult[] = [];
    let readable = false;
    for (let page = 1; page <= doc.numPages && hits.length < SEARCH_LIMIT; ++page) {
      check();
      let index = cache.get(page);
      if (!index) {
        const pageProxy = await doc.getPage(page);
        check();
        const {items} = await pageProxy.getTextContent();
        check();
        index = indexPdfPage(items.map(item => 'str' in item ? item : {}));
        const n = size(index);
        if (n <= 1_000_000) {
          while (cache.size && (cost + n > 1_000_000 || cache.size >= 150)) {
            const first = cache.keys().next().value!;
            cost -= size(cache.get(first)!);
            cache.delete(first);
          }
          cache.set(page, index); cost += n;
        }
      }
      if (index.text.trim()) readable = true;
      hits.push(...findInPdfPage(index,term,page,SEARCH_LIMIT - hits.length));
    }
    if (!readable) throw new BookSearchError('This PDF has no searchable text. An image-only scan needs OCR before its words can be found.');
    return hits;
  };
}

// react-pdf's customTextRenderer accepts HTML, not React nodes. Escape every book-provided
// character before inserting our single, fixed mark element around the matched text.
export function markedPdfText(str: string, part?: MatchPart): string {
  const escape = (s: string) => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  if (!part) return escape(str);
  return escape(str.slice(0,part.start)) + '<mark class="kin-pdf-hit">' + escape(str.slice(part.start,part.end)) +
    '</mark>' + escape(str.slice(part.end));
}

export function fittedPdfWidth(width: number, height: number, aspect: number): number {
  return Math.max(1, Math.floor(Math.min(width, height * aspect)));
}

export interface PdfOutlineItem { title: string; page: number; depth: number }
type OutlineDoc = Pick<PDFDocumentProxy, 'getOutline' | 'getDestination' | 'getPageIndex' | 'numPages'>;
interface OutlineNode { title?: string; dest?: string | unknown[] | null; items?: OutlineNode[] }
export async function readPdfOutline(doc: OutlineDoc, signal?: AbortSignal): Promise<PdfOutlineItem[]> {
  const roots = await doc.getOutline();
  const out: PdfOutlineItem[] = [];
  const stack = [{ nodes: (roots || []) as OutlineNode[], at: 0 }];
  let examined = 0;
  while (stack.length && examined < 1000) {
    if (signal?.aborted) throw new DOMException('Closed contents', 'AbortError');
    const frame = stack[stack.length - 1];
    if (frame.at >= frame.nodes.length) { stack.pop(); continue; }
    const node = frame.nodes[frame.at++];
    examined++;
    if (!node) continue;
    const title = node.title?.trim();
    if (title && node.dest) {
      try {
        const dest = typeof node.dest === 'string' ? await doc.getDestination(node.dest) : node.dest;
        const ref = dest?.[0];
        const pageIndex = typeof ref === 'number' ? ref : ref && typeof ref === 'object' && 'num' in ref && 'gen' in ref
          ? await doc.getPageIndex(ref as Parameters<OutlineDoc['getPageIndex']>[0]) : -1;
        if (Number.isInteger(pageIndex) && pageIndex >= 0 && pageIndex < doc.numPages)
          out.push({ title, page: pageIndex + 1, depth: Math.min(3,stack.length - 1) });
      } catch { /* One broken internal destination shouldn't discard the rest of the contents. */ }
    }
    if (Array.isArray(node.items) && node.items.length) stack.push({nodes: node.items, at: 0});
  }
  return out;
}
