import { useEffect, useState, useCallback } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { Auth } from './Auth';
import { ToastProvider } from './components/Toast';
import { Sidebar } from './components/Sidebar';
import { BottomNav } from './components/BottomNav';
import { OfflineBanner } from './components/OfflineBanner';
import { InstallPrompt } from './components/InstallPrompt';
import { CurrencyIcon } from './components/CurrencyIcon';
import { Home } from './pages/Home';
import { Battles } from './pages/Battles';
import { Ranking } from './pages/Ranking';
import { Shop } from './pages/Shop';
import { Profile } from './pages/Profile';
import { Missions } from './pages/Missions';
import { Achievements } from './pages/Achievements';
import { Duels } from './pages/Duels';
import { Admin } from './pages/Admin';
import { syncPending, onConnectivityChange } from './lib/offline';
import { fetchWallet, type Wallet } from './lib/wallet';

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

export type Page = 'home' | 'battles' | 'ranking' | 'duels' | 'shop' | 'profile' | 'missions' | 'achievements' | 'admin';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState(false);
  const [page, setPage] = useState<Page>('home');
  const [currencyGain, setCurrencyGain] = useState<number | null>(null);

  const loadProfile = useCallback(async (uid: string) => {
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    setProfile((data as Profile | null) ?? null);
  }, []);

  const loadWallet = useCallback(async (uid: string) => {
    const w = await fetchWallet(uid);
    setWallet(w);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) {
        Promise.all([loadProfile(data.session.user.id), loadWallet(data.session.user.id)]).finally(() =>
          setLoading(false)
        );
      } else {
        setLoading(false);
      }
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setRecovery(event === 'PASSWORD_RECOVERY');
      if (s) {
        loadProfile(s.user.id);
        loadWallet(s.user.id);
      } else {
        setProfile(null);
        setWallet(null);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [loadProfile, loadWallet]);

  useEffect(() => {
    const off = onConnectivityChange((online) => {
      if (online && session) {
        syncPending().then(() => {
          loadProfile(session.user.id);
          loadWallet(session.user.id);
        });
      }
    });
    return off;
  }, [session, loadProfile, loadWallet]);

  const refresh = useCallback(
    async () => {
      if (session) {
        await Promise.all([loadProfile(session.user.id), loadWallet(session.user.id)]);
      }
    },
    [session, loadProfile, loadWallet]
  );

  const showCurrencyGain = useCallback((n: number) => {
    if (n > 0) setCurrencyGain(n);
  }, []);

  useEffect(() => {
    if (currencyGain === null) return;
    const t = setTimeout(() => setCurrencyGain(null), 1700);
    return () => clearTimeout(t);
  }, [currencyGain]);

  function handleLogout() {
    supabase.auth.signOut();
    setProfile(null);
    setWallet(null);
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
        <Sidebar page={page} onNavigate={setPage} isAdmin={profile.is_admin} wallet={wallet} />
        <main className="main">
          <div className="mobile-wallet-bar">
            <div className="wallet-badge">
              <CurrencyIcon size={18} />
              <span className="amount">{wallet?.balance ?? 0}</span>
              <span className="label">YADRO</span>
            </div>
          </div>
          <OfflineBanner />
          <InstallPrompt />
          {page === 'home' && <Home profile={profile} onNavigate={setPage} wallet={wallet} />}
          {page === 'battles' && (
            <Battles profile={profile} refresh={refresh} onCurrencyGain={showCurrencyGain} />
          )}
          {page === 'ranking' && <Ranking profile={profile} />}
          {page === 'shop' && <Shop profile={profile} wallet={wallet} refresh={refresh} />}
          {page === 'duels' && <Duels profile={profile} onCurrencyGain={showCurrencyGain} />}
          {page === 'profile' && (
            <Profile profile={profile} refresh={refresh} onLogout={handleLogout} wallet={wallet} />
          )}
          {page === 'missions' && <Missions profile={profile} />}
          {page === 'achievements' && <Achievements profile={profile} />}
          {page === 'admin' && profile.is_admin && <Admin profile={profile} />}
        </main>
        <BottomNav page={page} onNavigate={setPage} />
        {currencyGain !== null && (
          <div className="currency-gain">
            <CurrencyIcon size={22} />
            +{currencyGain} YADRO
          </div>
        )}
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
