import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bookmark as BookmarkIcon, Pencil, Trash2 } from 'lucide-react';
import { useBookStore } from '../stores/bookStore';
import { useBookmarkStore } from '../stores/bookmarkStore';
import { useReadingProgressStore } from '../stores/readingProgressStore';
import { useToastStore } from '../stores/toastStore';
import { BookJacket } from '../components/library/BookJacket';
import { formatDate } from '../utils/dates';

export function BookDetailScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { books, loading, fetchBooks, updateBook, softDeleteBook } = useBookStore();
  const { getProgress, fetchProgress } = useReadingProgressStore();
  const { getBookmarks, fetchBookmarks } = useBookmarkStore();
  const showToast = useToastStore(s => s.showToast);
  const book = books.find(b => b.id === id);
  const bookmarks = getBookmarks(id);
  const progress = getProgress(id);
  const [editing, setEditing] = useState(false);
  const [working, setWorking] = useState(false);
  const [loadedId, setLoadedId] = useState('');
  const confirm = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let alive = true;
    void fetchBooks().finally(() => { if (alive) setLoadedId(id); });
    void fetchProgress(id); void fetchBookmarks(id);
    setEditing(false);
    return () => { alive = false; };
  }, [id, fetchBooks, fetchProgress, fetchBookmarks]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const field = (key: string) => String(data.get(key) || '').trim();
    if (!field('title')) { showToast({ type: 'error', message: 'Give this book a title.' }); return; }
    setWorking(true);
    try {
      await updateBook(id, { title: field('title'), author: field('author'), description: field('description'), tags: [...new Set(field('tags').split(',').map(x => x.trim().toLowerCase()).filter(Boolean))] });
      setEditing(false); showToast({ type: 'success', message: 'Book details saved.' });
    } catch { showToast({ type: 'error', message: 'Could not save your changes.' }); }
    finally { setWorking(false); }
  }
  async function remove() {
    setWorking(true);
    try { await softDeleteBook(id); confirm.current?.close(); navigate('/library', { replace: true }); }
    catch { showToast({ type: 'error', message: 'Could not remove this book.' }); }
    finally { setWorking(false); }
  }
  return <div className="kr-frame kr-detail">
    <Link className="kr-back" to="/library"><ArrowLeft size={16}/> Back to Library</Link>
    {!book ? <div role="status" className="kr-empty">{loading || loadedId !== id ? 'Opening this book…' : 'This book is not on your shelf.'}</div> : <>
      <div className="kr-detail-grid"><div className="kr-detail-art"><BookJacket book={book} hero/></div><div className="kr-detail-copy">
        <div className="kr-eyebrow">{book.format.toUpperCase()} {book.id.startsWith('kin-sample-') ? ' · Kin sample' : ' · Book details'}</div>
        <h1>{book.title}</h1>{book.author && <p className="kr-author">{book.author}</p>}
        {book.description && <p className="kr-summary">{book.description}</p>}
        <div className="kr-detail-buttons"><Link className="kr-button kr-primary" to={'/reader/' + id} state={{fromBookDetails:true}}>{progress ? 'Resume reading' : 'Open in reader'} <ArrowRight size={16}/></Link>
          <button className="kr-button kr-outline" aria-expanded={editing} onClick={() => setEditing(!editing)}><Pencil size={15}/>{editing ? 'Cancel edit' : 'Edit details'}</button></div>
      </div></div>
      {editing && <form key={id} className="kr-edit" onSubmit={save}><h2>Edit book details</h2>
        <label>Title<input name="title" defaultValue={book.title} required autoFocus/></label>
        <label>Author<input name="author" defaultValue={book.author}/></label>
        <label>Tags, separated by commas<input name="tags" defaultValue={book.tags.join(', ')}/></label>
        <label>Description<textarea name="description" rows={3} defaultValue={book.description}/></label>
        <div className="kr-detail-buttons"><button className="kr-button kr-primary" disabled={working}>Save changes</button><button type="button" className="kr-button kr-outline" onClick={() => setEditing(false)}>Cancel</button></div></form>}
      <dl className="kr-facts"><div><dt>Your place</dt><dd>{progress ? (book.format === 'epub' ? 'Section ' : 'Page ') + progress.current_page : 'Not started'}</dd></div>
        <div><dt>Length</dt><dd>{book.page_count ? book.page_count + (book.format === 'epub' ? ' sections' : ' pages') : 'Not yet measured'}</dd></div>
        <div><dt>File</dt><dd>{book.file_size_bytes < 1048576 ? Math.max(1,Math.round(book.file_size_bytes / 1024)) + ' KB' : (book.file_size_bytes / 1048576).toFixed(1) + ' MB'}</dd></div>
        <div><dt>{progress ? 'Last read' : 'Added'}</dt><dd>{formatDate(progress?.last_read_at || book.upload_date)}</dd></div></dl>
      {book.tags.length > 0 && <p className="kr-tags">{book.tags.map(tag => <span key={tag}>#{tag}</span>)}</p>}
      <section className="kr-saved"><h2>Saved places <small>{bookmarks.length}</small></h2>
        {bookmarks.length ? <ul>{bookmarks.map(b => <li key={b.id}><Link to={'/reader/' + id + '?' + new URLSearchParams({page: String(b.page_number), ...(b.epub_cfi ? {cfi:b.epub_cfi} : {})})} state={{fromBookDetails:true}}><BookmarkIcon size={17}/><span>{b.label || 'Bookmark'}</span><small>{book.format === 'epub' ? 'Section ' : 'Page '}{b.page_number}</small><ArrowRight size={15}/></Link></li>)}</ul> : <p>Bookmark a place in the reader to find it here.</p>}</section>
      <button className="kr-remove" onClick={() => confirm.current?.showModal()}><Trash2 size={15}/> Remove from library</button>
      <dialog ref={confirm} className="kr-confirm" aria-labelledby="remove-book-title"><h2 id="remove-book-title">Remove this book?</h2><p>“{book.title}” will no longer appear on this shelf.</p>
        <div className="kr-detail-buttons"><button className="kr-button kr-outline" onClick={() => confirm.current?.close()} autoFocus>Keep book</button><button className="kr-button kr-primary" disabled={working} onClick={() => void remove()}>Remove book</button></div></dialog>
    </>}
  </div>;
}
