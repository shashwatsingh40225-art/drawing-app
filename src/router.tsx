import { createBrowserRouter, Navigate, useParams, useLocation } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';

function LegacySketchbookRedirect() {
  const { id } = useParams();
  const location = useLocation();
  const target = id ? `/my-art/${id}` : '/my-art';
  return <Navigate to={`${target}${location.search}${location.hash}`} replace />;
}

function LegacySketchbookEditRedirect() {
  const { id } = useParams();
  const location = useLocation();
  const target = id ? `/my-art/${id}/edit` : '/my-art';
  return <Navigate to={`${target}${location.search}${location.hash}`} replace />;
}
import { ErrorBoundary } from './components/ErrorBoundary';
import { AboutScreen } from './screens/AboutScreen';
import { LoginScreen } from './screens/LoginScreen';
import { SignUpScreen } from './screens/SignUpScreen';
import { SketchbookScreen } from './screens/SketchbookScreen';
import { PersonalArtworkDetailScreen } from './screens/PersonalArtworkDetailScreen';
import { ArtworkEditScreen } from './screens/ArtworkEditScreen';
import { UploadScreen } from './screens/UploadScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { BookDetailScreen } from './screens/BookDetailScreen';
import { lazy, Suspense } from 'react';
const ReaderScreen = lazy(() => import('./screens/ReaderScreen').then(m => ({ default: m.ReaderScreen })));
import { ArchiveScreen } from './screens/ArchiveScreen';

const ArtCollectionScreen = lazy(() => import('./screens/ArtCollectionScreen').then(m => ({ default: m.ArtCollectionScreen })));
const StudioOverview = lazy(() => import('./screens/HomeScreen').then(m => ({ default: m.HomeScreen })));

export const router = createBrowserRouter([
  {
    path: '/login',
    element: (
      <ErrorBoundary>
        <LoginScreen />
      </ErrorBoundary>
    ),
  },
  {
    path: '/signup',
    element: (
      <ErrorBoundary>
        <SignUpScreen />
      </ErrorBoundary>
    ),
  },
  {
    path: '/',
    element: (
      <ErrorBoundary>
        <AppLayout />
      </ErrorBoundary>
    ),
    children: [
      { index: true, element: <LibraryScreen /> },
      { path: 'about', element: <AboutScreen /> },
      // My Art (renamed from /sketchbook)
      { path: 'my-art', element: <SketchbookScreen /> },
      { path: 'my-art/:id', element: <PersonalArtworkDetailScreen /> },
      { path: 'my-art/:id/edit', element: <ArtworkEditScreen /> },
      // Redirect old /sketchbook paths to /my-art preserving IDs, query parameters, and hash
      { path: 'sketchbook', element: <LegacySketchbookRedirect /> },
      { path: 'sketchbook/:id', element: <LegacySketchbookRedirect /> },
      { path: 'sketchbook/:id/edit', element: <LegacySketchbookEditRedirect /> },
      // Upload
      { path: 'upload', element: <UploadScreen /> },
      // My Library (Books)
      { path: 'library', element: <LibraryScreen /> },
      { path: 'library/:id', element: <BookDetailScreen /> },
      // Book Reader — its own boundary so a crash here (e.g. a device-specific rendering
      // failure) doesn't take down the whole app shell, and shows the real error for diagnosis.
      {
        path: 'reader/:id',
        element: (
          <ErrorBoundary
            fallbackTitle="This book hit a snag"
            showDetails
            secondaryAction={{ label: 'Back to Library', href: '/library' }}
          >
            <Suspense fallback={<div role="status" className="kr-empty">Opening reader…</div>}><ReaderScreen /></Suspense>
          </ErrorBoundary>
        ),
      },
      { path: 'art', element: <Suspense fallback={<div role="status" className="kr-empty">Opening art collection…</div>}><ArtCollectionScreen /></Suspense> },
      { path: 'art/studio', element: <Suspense fallback={<div role="status" className="kr-empty">Opening studio…</div>}><StudioOverview /></Suspense> },
      { path: 'archive', element: <ArchiveScreen /> },
      { path: 'art-room/*', element: <Navigate to="/art" replace /> },
      // Redirect old /discover routes away
      { path: 'discover', element: <Navigate to="/" replace /> },
      { path: 'discover/*', element: <Navigate to="/" replace /> },
      { path: 'favorites', element: <Navigate to="/" replace /> },
      // Catch-all
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
