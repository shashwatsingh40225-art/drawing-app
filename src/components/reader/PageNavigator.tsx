import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bookmark, ChevronLeft, ChevronRight } from 'lucide-react';
import type { PdfOutlineItem } from '../../services/bookSearch';

interface Props {
  current: number; total: number; bookmarks: Set<number>;
  onSelect: (page: number) => void;
  loadOutline?: (signal?: AbortSignal) => Promise<PdfOutlineItem[]>;
}

const WINDOW = 12;
export function PageNavigator({ current, total, bookmarks, onSelect, loadOutline }: Props) {
  const max = Math.max(1,total);
  const [group, setGroup] = useState(() => Math.floor((current-1)/WINDOW));
  const [value, setValue] = useState('');
  const [outline, setOutline] = useState<PdfOutlineItem[]>([]);
  const loader = useRef(loadOutline);
  loader.current = loadOutline;
  useEffect(() => {
    const ac = new AbortController();
    loader.current?.(ac.signal).then(items => { if (!ac.signal.aborted) setOutline(items); }).catch(() => {});
    return () => ac.abort();
  }, []);
  const first = Math.min(Math.max(0, Math.ceil(max/WINDOW)-1),group)*WINDOW+1;
  const last = Math.min(max,first+WINDOW-1);
  return (
    <div className="kin-page-navigator">
      <form onSubmit={ev => { ev.preventDefault(); const n=Number(value); if (Number.isInteger(n) && n>=1 && n<=max) onSelect(n); }}>
        <label htmlFor="kin-page-number">Go to page</label>
        <div className="kin-find-line">
          <input id="kin-page-number" type="number" min={1} max={max} step={1} inputMode="numeric" required placeholder={String(current)} value={value} onChange={ev=>setValue(ev.target.value)} />
          <span>of {max}</span>
          <button type="submit" className="kin-find-action" aria-label="Go to page">Go <ArrowRight size={14}/></button>
        </div>
      </form>
      {outline.length > 0 && <section aria-label="Document outline">
        <h3>In this book</h3>
        {outline.map((item,i) => <button type="button" className="kin-outline-row" key={i} onClick={()=>onSelect(item.page)} style={{paddingInlineStart: 10+item.depth*12}}>
          <span>{item.title}</span><small>{item.page}</small>
        </button>)}
      </section>}
      <section aria-label="Page numbers">
        <div className="kin-page-range">
          <h3>Pages {first}–{last}</h3>
          <button type="button" aria-label="Previous page group" disabled={first===1} onClick={()=>setGroup(g=>g-1)}><ChevronLeft size={16}/></button>
          <button type="button" aria-label="Next page group" disabled={last>=max} onClick={()=>setGroup(g=>g+1)}><ChevronRight size={16}/></button>
        </div>
        <div className="kin-page-grid">
          {Array.from({length:last-first+1},(_,i)=>first+i).map(n=><button key={n} type="button"
            aria-label={`Page ${n}${bookmarks.has(n)?', bookmarked':''}`} aria-current={n===current?'page':undefined} onClick={()=>onSelect(n)}>
            {n}{bookmarks.has(n)&&<Bookmark size={9} aria-hidden="true" fill="currentColor"/>}
          </button>)}
        </div>
      </section>
    </div>
  );
}
