import { useRef, useState, type FormEvent } from 'react';
import { ArrowRight, BookOpen, FilePlus2, X } from 'lucide-react';
import { validatePDFFile, validateEpubFile, uploadBookFile, detectBookFormat, makeBookFileId } from '../../services/bookService';
import { DEVICE_READER, isDeviceOwner } from '../../services/readingShelf';
import { useBookStore } from '../../stores/bookStore';
import { useAuthStore } from '../../stores/authStore';
import { useToastStore } from '../../stores/toastStore';
import { deletePDFFromLocalCache } from '../../utils/localPdfCache';
import type { Book, BookFormat } from '../../types/book';
import './bookImport.css';

interface BookUploadZoneProps {
  onSuccess?: (book: Book) => void;
  onCancel?: () => void;
}

export function BookUploadZone({ onSuccess, onCancel }: BookUploadZoneProps) {
  const addBook = useBookStore(state => state.addBook);
  const user = useAuthStore(state => state.user);
  const showToast = useToastStore(state => state.showToast);
  const [picked, setPicked] = useState<{ file: File; format: BookFormat } | null>(null);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [tags, setTags] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const generation = useRef(0);
  const saving = useRef(false);
  const local = !user || isDeviceOwner(user.id);

  async function choose(file?: File) {
    if (!file || saving.current) return;
    const ticket = ++generation.current;
    setError('');
    setPicked(null);
    if (file.size > 25 * 1024 * 1024) { setError('Choose a PDF or EPUB no larger than 25 MB.'); return; }
    try {
      const detected = await detectBookFormat(file);
      const format = detected ?? (/\.epub$/i.test(file.name) ? 'epub' : 'pdf');
      // If the content signature is conclusive, a misleading extension/MIME must not reject it.
      const check = detected && !file.name.toLowerCase().endsWith('.' + format)
        ? new File([file], 'document.' + format, { type: file.type }) : file;
      const validation = await (format === 'epub' ? validateEpubFile(check) : validatePDFFile(check));
      if (ticket !== generation.current) return;
      if (!validation.valid) { setError(validation.error ?? 'Choose a readable PDF or EPUB.'); return; }
      setTitle(file.name.replace(/\.(pdf|epub)$/i, '').replace(/[_-]+/g, ' ').trim() || 'Untitled book');
      setAuthor(''); setTags(''); setDescription('');
      setPicked({ file, format });
    } catch { if (ticket === generation.current) setError('Could not read that file. Choose it again.'); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!picked || !title.trim() || saving.current) return;
    saving.current = true; setBusy(true); setError('');
    let filePath = '';
    let stage = 'file';
    const owner = user?.id ?? DEVICE_READER;
    try {
      const id = makeBookFileId();
      ({ filePath } = await uploadBookFile(owner, id, picked.file, picked.format));
      if ((useAuthStore.getState().user?.id ?? DEVICE_READER) !== owner) throw new Error('Your shelf changed. Reopen the book on the intended shelf.');
      stage = 'metadata';
      const book = await addBook({
        title: title.trim(), author: author.trim(), description: description.trim(),
        tags: tags.split(',').map(v => v.trim()).filter(Boolean), format: picked.format,
        file_path: filePath, file_size_bytes: picked.file.size, page_count: null, cover_thumbnail_path: null,
      });
      if (!book) throw new Error('Could not save the book to your library.');
      filePath = '';
      setPicked(null);
      showToast({ type: 'success', message: 'Added to your library' });
      onSuccess?.(book);
    } catch (reason) {
      if (local && filePath) await deletePDFFromLocalCache(filePath);
      // Keep details useful for browser support without exposing names, file paths or content.
      if (local) console.warn('[Kin] Local book import:', stage, reason instanceof Error ? reason.name : 'UnknownError');
      setError(reason instanceof Error && reason.message.startsWith('Your shelf changed') ? reason.message :
        local ? 'This browser could not keep the book. Check available device storage and try again.' : 'Could not add the book. Please try again.');
    } finally { saving.current = false; setBusy(false); }
  }

  return <section className="kin-book-import" aria-label="Add a book">
    <header><div><small>YOUR LIBRARY</small><h2>Add a book</h2></div>
      {onCancel && <button type="button" className="kin-import-close" disabled={busy} onClick={onCancel} aria-label="Close add book"><X size={19} /></button>}
    </header>
    <p className="kin-import-help">{local ? 'Books stay in this browser, on this device. Keep your original files.' : 'Add a PDF or EPUB to your account library.'}</p>
    {error && <p role="alert" className="kin-import-error">{error}</p>}
    {!picked ? <label className={'kin-file-picker' + (drag ? ' is-over' : '')}
      onDragOver={event => { event.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)} onDrop={event => { event.preventDefault(); setDrag(false); void choose(event.dataTransfer.files[0]); }}>
      <FilePlus2 size={30} aria-hidden="true"/><strong>Choose a file</strong><span>or drop a PDF or EPUB here · Up to 25 MB</span>
      <input type="file" aria-label="Choose PDF or EPUB" accept=".pdf,.epub,application/pdf,application/epub+zip"
        onChange={event => { void choose(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} />
    </label> : <form onSubmit={submit}>
      <div className="kin-picked-file"><BookOpen size={20}/><span>{picked.file.name}</span><button type="button" disabled={busy} onClick={() => { setPicked(null); setError(''); }}>Change</button></div>
      <label>Book title<input required value={title} onChange={e => setTitle(e.target.value)} disabled={busy} /></label>
      <details><summary>Optional book details</summary>
        <label>Author<input value={author} onChange={e => setAuthor(e.target.value)} disabled={busy} /></label>
        <label>Tags, separated by commas<input value={tags} onChange={e => setTags(e.target.value)} disabled={busy} /></label>
        <label>Description<textarea value={description} onChange={e => setDescription(e.target.value)} disabled={busy} /></label>
      </details>
      <button className="kin-import-submit" type="submit" disabled={busy || !title.trim()}>{busy ? 'Saving…' : 'Open book'} <ArrowRight size={16}/></button>
    </form>}
  </section>;
}
