import type { Book } from '../../types/book';

function colorIndex(value: string) {
  return Array.from(value).reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 0) % 4;
}

/** First-party artwork is reserved for Kin editions; a user's missing cover is a typographic binding. */
export function BookJacket({ book, hero = false }: { book: Book; hero?: boolean }) {
  const isQuiet = book.id === 'kin-sample-quiet-hours';
  const isGuide = book.id === 'kin-sample-field-guide';
  const cover = book.cover_thumbnail_path || book.cover_image_path;
  return <div aria-hidden="true" className={`kr-jacket kr-binding-${isQuiet ? 0 : isGuide ? 1 : colorIndex(book.title)} ${hero ? 'kr-display-jacket' : ''}`}>
    <div className="kr-jacket-inner">
      <span className="kr-imprint">{isQuiet || isGuide ? 'Kin editions' : book.format.toUpperCase()}</span>
      <strong>{book.title}</strong>
      {isQuiet || isGuide ? <img className="kr-plate" src={isQuiet ? '/brand/reading-bird.webp' : '/brand/reading-crane.webp'} alt=""/> :
        <div className="kr-jacket-rings"><i/><i/><i/></div>}
      <small>{book.author || 'Personal library'}</small>
    </div>
    {cover && !isQuiet && !isGuide && <img className="kr-real-cover" alt="" src={cover} onError={e => { e.currentTarget.hidden = true; }}/>}
  </div>;
}
