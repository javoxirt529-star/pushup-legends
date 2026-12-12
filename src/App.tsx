import { useEffect, useState, useCallback } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { Auth } from './Auth';
import { ToastProvider } from './components/Toast';
import { Sidebar } from './components/Sidebar';
import { BottomNav } from './components/BottomNav';
import { OfflineBanner } from './components/OfflineBanner';
import { InstallPrompt } from './components/InstallPrompt';
import { Home } from './pages/Home';
import { Battles } from './pages/Battles';
import { Ranking } from './pages/Ranking';
import { Profile } from './pages/Profile';
import { Missions } from './pages/Missions';
import { Achievements } from './pages/Achievements';
import { Duels } from './pages/Duels';
import { Admin } from './pages/Admin';
import { syncPending, onConnectivityChange } from './lib/offline';

export interface Profile {
  id: string;
  full_name: string;
  username: string;
  xp: number;
  pushups: number;
  completed: number[];
  best_streak: number;
  streak: number;
  last_active_date: string | null;
  last_rep_at: string | null;
  is_admin: boolean;
  banned: boolean;
  anomaly_flags: number;
  created_at: string;
}

export type Page = 'home' | 'battles' | 'ranking' | 'duels' | 'profile' | 'missions' | 'achievements' | 'admin';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState(false);
  const [page, setPage] = useState<Page>('home');

  const loadProfile = useCallback(async (uid: string) => {
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    setProfile((data as Profile | null) ?? null);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) {
        loadProfile(data.session.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setRecovery(event === 'PASSWORD_RECOVERY');
      if (s) {
        loadProfile(s.user.id);
      } else {
        setProfile(null);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [loadProfile]);

  // sync pending reps when connection returns
  useEffect(() => {
    const off = onConnectivityChange((online) => {
      if (online && session) {
        syncPending().then(() => loadProfile(session.user.id));
      }
    });
    return off;
  }, [session, loadProfile]);

  const refresh = useCallback(async () => {
    if (session) await loadProfile(session.user.id);
  }, [session, loadProfile]);

  function handleLogout() {
    supabase.auth.signOut();
    setProfile(null);
    setPage('home');
  }

  let content;
  if (loading) {
    content = <LoadingScreen text="Yuklanmoqda..." />;
  } else if (!session || recovery) {
    content = <Auth />;
  } else if (!profile) {
    content = <LoadingScreen text="Profil yuklanmoqda..." />;
  } else if (profile.banned) {
    content = <BannedScreen onLogout={handleLogout} />;
  } else {
    content = (
      <div className="app-shell">
        <Sidebar page={page} onNavigate={setPage} isAdmin={profile.is_admin} />
        <main className="main">
          <OfflineBanner />
          <InstallPrompt />
          {page === 'home' && <Home profile={profile} onNavigate={setPage} />}
          {page === 'battles' && <Battles profile={profile} refresh={refresh} />}
          {page === 'ranking' && <Ranking profile={profile} />}
          {page === 'duels' && <Duels profile={profile} />}
          {page === 'profile' && <Profile profile={profile} refresh={refresh} onLogout={handleLogout} />}
          {page === 'missions' && <Missions profile={profile} />}
          {page === 'achievements' && <Achievements profile={profile} />}
          {page === 'admin' && profile.is_admin && <Admin profile={profile} />}
        </main>
        <BottomNav page={page} onNavigate={setPage} />
      </div>
    );
  }

  return <ToastProvider>{content}</ToastProvider>;
}

function LoadingScreen({ text }: { text: string }) {
  return (
    <div className="setup-wrap">
      <div className="card text-center" style={{ padding: 30 }}>
        <div style={{ fontSize: 40, marginBottom: 12 }}>⏳</div>
        <div className="text-dim">{text}</div>
      </div>
    </div>
  );
}

function BannedScreen({ onLogout }: { onLogout: () => void }) {
  return (
    <div className="setup-wrap">
      <div className="card text-center" style={{ padding: 30, maxWidth: 420 }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>🚫</div>
        <h2 style={{ fontWeight: 800, marginBottom: 8 }}>Hisob bloklangan</h2>
        <div className="text-dim small mb-18">
          Hisobingiz administrator tomonidan bloklangan. Batafsil ma'lumot uchun qo'llab-quvvatlashga murojaat qiling.
        </div>
        <button className="btn btn-ghost btn-block" onClick={onLogout}>Chiqish</button>
      </div>
    </div>
  );
}
