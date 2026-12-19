import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ReaderPageStripProps {
  currentPage: number;
  totalPages: number;
  labelOverride?: string;
  chapter?: string;
  atStart: boolean;
  atEnd: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

/** Keep position legible and give readers a real alternative to invisible tap zones. */
export function ReaderPageStrip({ currentPage, totalPages, labelOverride, chapter, atStart, atEnd, onPrevious, onNext }: ReaderPageStripProps) {
  return (
    <nav className="rr-pagebar" aria-label="Page navigation">
      <button className="rr-control" type="button" disabled={atStart} onClick={onPrevious} aria-label="Previous page"><ChevronLeft size={18} /></button>
      <div className="rr-position">
        {chapter && <strong title={chapter}>{chapter}</strong>}
        <span>{labelOverride ?? `Page ${currentPage} of ${totalPages || 1}`}</span>
      </div>
      <button className="rr-control" type="button" disabled={atEnd} onClick={onNext} aria-label="Next page"><ChevronRight size={18} /></button>
    </nav>
  );
}
