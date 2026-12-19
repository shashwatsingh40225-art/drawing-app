import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Bookmark as BookmarkIcon, SlidersHorizontal } from 'lucide-react';
import './reading-room.css';

interface ReaderToolbarProps {
  bookTitle: string;
  bookId: string;
  isBookmarked: boolean;
  canBookmark?: boolean;
  hasUnreadRecap?: boolean;
  toolsOpen: boolean;
  onToggleBookmark: () => void;
  onOpenTools: () => void;
}

/** Stable controls: no window-width JS and no separate mobile interaction model. */
export function ReaderToolbar({ bookTitle, bookId, isBookmarked, canBookmark = true, hasUnreadRecap, toolsOpen,
  onToggleBookmark, onOpenTools }: ReaderToolbarProps) {
  const backToDetails = useLocation().state?.fromBookDetails === true && Boolean(bookId);
  const returnLabel = backToDetails ? 'Return to book details' : 'Return to library';
  return (
    <header className="rr-toolbar" aria-label="Reading controls">
      <Link className="rr-control rr-back" to={backToDetails ? `/library/${bookId}` : '/library'} aria-label={returnLabel} title={returnLabel}>
        <ArrowLeft size={18} aria-hidden="true" />
      </Link>
      <div className="rr-heading">
        <span className="rr-kicker">Kin <i aria-hidden="true">/</i> Reading room</span>
        <strong title={bookTitle}>{bookTitle}</strong>
      </div>
      <button type="button" className="rr-control" onClick={onToggleBookmark} disabled={!canBookmark} aria-label="Bookmark this page" aria-pressed={isBookmarked} title="Bookmark this page (B)">
        <BookmarkIcon size={17} aria-hidden="true" fill={isBookmarked ? 'currentColor' : 'none'} />
        <span>{isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
      </button>
      <button type="button" className="rr-control rr-tools" onClick={onOpenTools} aria-expanded={toolsOpen} aria-label="Tools" title="Tools">
        <SlidersHorizontal size={17} aria-hidden="true" /><span>Tools</span>
        {hasUnreadRecap && <i className="rr-notice" title="Unread recap" />}
      </button>
    </header>
  );
}
