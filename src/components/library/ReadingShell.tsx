import type { ReactNode } from 'react';
import { BookOpen, HardDrive, LogIn, LogOut, Palette } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { isSupabaseDemoMode } from '../../lib/supabase';
import '../../styles/reading-room.css';

export function ReadingShell({ children, active = 'reading' }: { children: ReactNode; active?: 'reading' | 'art' }) {
  const user = useAuthStore(s => s.user);
  const signOut = useAuthStore(s => s.signOut);
  return <div className="kin-room">
    <a className="kr-skip" href="#reading-main">Skip to content</a>
    <header className="kr-mast"><div className="kr-frame kr-mast-inner">
      <Link className="kr-brand" to="/">
        <img src="/brand/logo-mark-simple-48.png" width="34" height="34" alt="" />
        <span>Kin</span><i aria-hidden="true"/><small>Reader</small>
      </Link>
      <nav aria-label="Main navigation" className="kr-mast-sections">
        <Link to="/library" aria-current={active === 'reading' ? 'location' : undefined}><BookOpen size={16} aria-hidden="true"/> Reading room</Link>
        <Link to="/art" aria-current={active === 'art' ? 'page' : undefined}><Palette size={16} aria-hidden="true"/> Art collection</Link>
      </nav>
      <div className="kr-nav">
        {user ? <button onClick={() => void signOut()}><LogOut size={16} aria-hidden="true"/> Sign out</button> :
          active === 'art' ? <Link to="/my-art"><LogIn size={16} aria-hidden="true"/> Sign in</Link> :
          !isSupabaseDemoMode ? <Link to="/login" state={{ from: '/library' }}><LogIn size={16} aria-hidden="true"/> Sign in</Link> :
            <span><HardDrive size={15} aria-hidden="true"/> On this device</span>}
      </div>
    </div></header>
    <main id="reading-main" tabIndex={-1}>{children}</main>
    <footer className="kr-frame kr-colophon"><span>Kin <b>·</b> {active === 'art' ? 'Art collection' : 'Reading room'}</span><span>{active === 'art' ? 'Kin Studio' : 'EPUB & PDF'}</span></footer>
  </div>;
}
