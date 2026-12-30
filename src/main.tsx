import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AdminStatsScreen } from './components/AdminStatsScreen.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

function isAdminStatsPath(pathname: string): boolean {
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  return cleaned === '/admin-stats';
}

function Root() {
  const [showAdmin, setShowAdmin] = useState(() => isAdminStatsPath(window.location.pathname));

  useEffect(() => {
    const onPopState = () => {
      setShowAdmin(isAdminStatsPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleBackToApp = useCallback(() => {
    window.history.pushState({}, '', '/');
    setShowAdmin(false);
  }, []);

  if (showAdmin) {
    return <AdminStatsScreen onBackToApp={handleBackToApp} />;
  }

  return <App />;
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <Root />
  </ErrorBoundary>
);
