import React from 'react';
import { AuthModal } from './components/AuthModal';
import { Layout } from './components/Layout';
import { JidhrProvider, useJidhr } from './context/JidhrContext';
import { CirclesView } from './views/CirclesView';
import { PathsView } from './views/PathsView';
import { PlansView } from './views/PlansView';
import { PlusView } from './views/PlusView';
import { ProfileView } from './views/ProfileView';
import { ReaderView } from './views/ReaderView';
import { ReviewView } from './views/ReviewView';
import { AboutView, AuthActionView, PrivacyView } from './views/StaticInfoViews';
import { TodayView } from './views/TodayView';
import { VaultView } from './views/VaultView';

function AppRoutes() {
  const { route, toastMsg } = useJidhr();

  return (
    <>
      {route === 'reader' ? (
        <ReaderView />
      ) : (
        <Layout>
          {route === 'today' && <TodayView />}
          {route === 'paths' && <PathsView />}
          {route === 'vault' && <VaultView />}
          {route === 'review' && <ReviewView />}
          {route === 'circles' && <CirclesView />}
          {route === 'plans' && <PlansView />}
          {route === 'profile' && <ProfileView />}
          {route === 'plus' && <PlusView />}
          {route === 'about' && <AboutView />}
          {route === 'privacy' && <PrivacyView />}
          {route === 'auth-action' && <AuthActionView />}
        </Layout>
      )}
      <AuthModal />
      {toastMsg && (
        <div className="toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}
    </>
  );
}

export function App() {
  return (
    <JidhrProvider>
      <AppRoutes />
    </JidhrProvider>
  );
}
