import { useEffect, useRef, useState } from 'react';
import { ArrowDownUp, ArrowRight, BookOpen, ChevronRight, Plus, Search, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { BookUploadZone } from '../components/library/BookUploadZone';
import { BookJacket } from '../components/library/BookJacket';
import { useBookStore } from '../stores/bookStore';
import { useAuthStore } from '../stores/authStore';
import { useReadingProgressStore } from '../stores/readingProgressStore';
import type { Book, BookFormat, ReadingProgress } from '../types/book';
import '../styles/reading-room.css';

function position(book: Book, p?: ReadingProgress) {
  if (!p) return 'Not started';
  const unit = book.format === 'epub' ? 'Section' : 'Page';
  const total = p.total_pages || book.page_count;
  return unit + ' ' + p.current_page + (total ? ' of ' + total : '');
}

function ImportSheet({ close }: { close: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    const el = modal.current;
    el?.showModal();
    return () => { el?.close(); };
  }, []);
  return <dialog ref={modal} aria-label="Add a book" className="kr-import" onCancel={close}>
    <BookUploadZone onCancel={close} onSuccess={book => { close(); navigate('/reader/' + book.id); }}/>
  </dialog>;
}

export function LibraryScreen() {
  const { books, loading, fetchBooks, error } = useBookStore();
  const progress = useReadingProgressStore(s => s.progressByBookId);
  const user = useAuthStore(s => s.user);
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState<BookFormat | 'all'>('all');
  const [sort, setSort] = useState('recent');
  const [adding, setAdding] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => { void fetchBooks(); }, [fetchBooks, user?.id]);
  useEffect(() => {
    const focusSearch = (e: KeyboardEvent) => {
      if (adding || e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && (e.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)))) return;
      e.preventDefault(); search.current?.focus();
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, [adding]);
  const latest = books.filter(b => progress[b.id]).sort((a,b) => progress[b.id].last_read_at.localeCompare(progress[a.id].last_read_at))[0];
  const featured = latest || books.find(b => b.id === 'kin-sample-quiet-hours') || books[0];
  const sample = featured?.id.startsWith('kin-sample-');
  const term = query.trim().toLocaleLowerCase();
  const filtered = books.filter(b => (format === 'all' || b.format === format) && [b.title,b.author,b.description,...(b.tags || [])].some(v => (v || '').toLocaleLowerCase().includes(term)))
    .sort((a,b) => sort === 'title' ? a.title.localeCompare(b.title) : sort === 'added' ? b.upload_date.localeCompare(a.upload_date) :
      (progress[b.id]?.last_read_at || b.upload_date).localeCompare(progress[a.id]?.last_read_at || a.upload_date));
  return <div className="kr-frame kr-library">
    <div className="kr-pagehead"><div><div className="kr-eyebrow"><span className="kr-dash"/> Personal library</div>
      <h1>Reading room<span>.</span></h1></div><button className="kr-button kr-primary" onClick={() => setAdding(true)}><Plus size={17}/> Add a book</button></div>
    {featured ? <section className="kr-feature" aria-label={latest ? 'Continue reading' : 'Featured book'}>
      <div className="kr-feature-text"><div className="kr-overline"><i/>{latest ? 'Continue reading' : sample ? 'A Kin sample' : 'From your shelf'}</div>
        <h2>{featured.title}</h2><p>{featured.author || featured.format.toUpperCase()}{latest && <> <span>·</span> {position(featured,progress[featured.id])}</>}</p>
        <Link className="kr-button kr-onink" to={'/reader/' + featured.id}>{latest ? 'Continue reading' : sample ? 'Open sample' : 'Start reading'} <ArrowRight size={16}/></Link>
      </div><div className="kr-stage" aria-hidden="true"><div className="kr-orbit"><i/><i/><i/></div><BookJacket book={featured} hero/><span className="kr-folio">{featured.format.toUpperCase()} &nbsp; / &nbsp; KIN</span></div>
    </section> : !loading && !error ? <section className="kr-feature kr-welcome"><div className="kr-feature-text"><div className="kr-overline"><i/> Getting started</div><h2>Your first book goes here.</h2><p>Add a PDF or EPUB to begin.</p></div><BookOpen aria-hidden="true" size={62}/></section> : null}
    <section className="kr-shelf" aria-labelledby="shelf-title">
      <div className="kr-shelf-heading"><div className="kr-shelf-title"><h2 id="shelf-title">On the shelf</h2><span>{books.length}</span></div>
        <label className="kr-search"><Search size={17} aria-hidden="true"/><input ref={search} aria-label="Search your library" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search your library"/>{query ? <button aria-label="Clear search" onClick={() => { setQuery(''); search.current?.focus(); }}><X size={15}/></button> : <kbd aria-hidden="true">/</kbd>}</label></div>
      <div className="kr-controls"><div className="kr-filters" role="group" aria-label="Book format">{(['all','epub','pdf'] as const).map(f => <button key={f} aria-pressed={format === f} onClick={() => setFormat(f)}>{f === 'all' ? 'All books' : f.toUpperCase()}</button>)}</div>
        <label className="kr-sort"><ArrowDownUp size={14} aria-hidden="true"/><select aria-label="Sort books" value={sort} onChange={e => setSort(e.target.value)}><option value="recent">Recent</option><option value="added">Date added</option><option value="title">Title A–Z</option></select></label></div>
      {filtered.length ? <ul className="kr-books">{filtered.map(book => <li key={book.id}>
        <Link className="kr-book-link" to={'/reader/' + book.id}><BookJacket book={book}/>
          <div className="kr-book-copy"><div className="kr-book-format">{book.format.toUpperCase()}{book.id.startsWith('kin-sample-') && <> <span>·</span> Sample</>}</div><h3>{book.title}</h3>{book.author && <p>{book.author}</p>}<small>{position(book,progress[book.id])}</small></div></Link>
        <Link className="kr-details" to={'/library/' + book.id} aria-label={'Details for ' + book.title} title="Book details"><ChevronRight size={19}/></Link></li>)}</ul> :
        <div className="kr-empty" role="status">{loading ? 'Opening your library…' : error ? <><p>Could not load your library.</p><button onClick={() => void fetchBooks()}>Try again</button></> : books.length ? <><h3>No matching books</h3><p>Try another title, author or tag.</p><button onClick={() => { setQuery(''); setFormat('all'); }}>Clear filters</button></> : <p>Your books will appear here after you add them.</p>}</div>}
    </section>
    {adding && <ImportSheet close={() => setAdding(false)}/>}
  </div>;
}
