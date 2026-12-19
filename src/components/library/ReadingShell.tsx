import type { ReactNode } from 'react';
import { BookOpen, HardDrive, LogIn, LogOut } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { isSupabaseDemoMode } from '../../lib/supabase';
import '../../styles/reading-room.css';

export function ReadingShell({ children }: { children: ReactNode }) {
  const user = useAuthStore(s => s.user);
  const signOut = useAuthStore(s => s.signOut);
  return <div className="kin-room">
    <a className="kr-skip" href="#reading-main">Skip to library</a>
    <header className="kr-mast"><div className="kr-frame kr-mast-inner">
      <Link className="kr-brand" to="/">
        <img src="/brand/logo-mark-simple-48.png" width="34" height="34" alt="" />
        <span>Kin</span><i aria-hidden="true"/><small>Reader</small>
      </Link>
      <nav aria-label="Reading room" className="kr-nav">
        <Link to="/library" className="kr-nav-library"><BookOpen size={16}/> Library</Link>
        {user ? <button onClick={() => void signOut()}><LogOut size={16}/> Sign out</button> :
          !isSupabaseDemoMode ? <Link to="/login" state={{ from: '/library' }}><LogIn size={16}/> Sign in</Link> :
            <span><HardDrive size={15}/> On this device</span>}
      </nav>
    </div></header>
    <main id="reading-main" tabIndex={-1}>{children}</main>
    <footer className="kr-frame kr-colophon"><span>Kin <b>·</b> Reading room</span><span>EPUB &amp; PDF</span></footer>
  </div>;
}
