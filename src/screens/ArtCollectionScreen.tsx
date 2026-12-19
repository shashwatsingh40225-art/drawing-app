import { ArrowRight, LockKeyhole, Palette } from 'lucide-react';
import { Link } from 'react-router-dom';
import { KIN_ARCHIVE_ASSETS } from '../data/kinArchive';
import { useAuthStore } from '../stores/authStore';

export function ArtCollectionScreen() {
  const user = useAuthStore(s => s.user);
  return <div className="kr-frame kr-library kr-art">
    <div className="kr-pagehead"><div>
      <div className="kr-eyebrow"><span className="kr-dash"/> The studio</div>
      <h1>Art collection<span>.</span></h1>
    </div></div>
    <p className="kr-art-intro">Browse Kin’s original art or return to your private drawings and collections.</p>
    <div className="kr-art-grid">
      <article className="kr-art-card kr-art-archive">
        <figure className="kr-art-print">
          <img src="/brand/illustrations/art-03-card.png" alt="Pink and orange ink drawing of a winged creature with an eye orb" width="480" height="236" />
          <figcaption>From the Kin Archive · ART–03</figcaption>
        </figure>
        <div className="kr-art-copy">
          <div className="kr-eyebrow">Public gallery · {KIN_ARCHIVE_ASSETS.length} works</div>
          <h2>Kin Archive</h2>
          <p>Meet the ink studies, strange creatures and original drawings behind Kin.</p>
          <Link className="kr-button kr-outline" to="/archive">Browse the archive <ArrowRight aria-hidden="true" size={16}/></Link>
        </div>
      </article>
      <article className="kr-art-card kr-art-private">
        <div className="kr-art-emblem" aria-hidden="true"><Palette size={37} strokeWidth={1.35}/></div>
        <div className="kr-art-copy">
          <div className="kr-eyebrow"><LockKeyhole aria-hidden="true" size={13}/> Private collection</div>
          <h2>My Art</h2>
          <p>Revisit your drawings, organise collections and add new work.{!user && ' Sign in to open your collection.'}</p>
          <Link className="kr-button kr-outline" to="/my-art">Open My Art <ArrowRight aria-hidden="true" size={16}/></Link>
          {user && <Link className="kr-art-studio" to="/art/studio">Studio overview <ArrowRight aria-hidden="true" size={14}/></Link>}
        </div>
      </article>
    </div>
  </div>;
}
