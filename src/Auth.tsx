import { useEffect, useState, type FormEvent } from 'react';
import { supabase, configured } from './lib/supabase';

type Mode = 'login' | 'register' | 'forgot' | 'reset';

const USERNAME_RE = /^[a-z0-9_]{3,16}$/;
const PASSWORD_MIN = 8;

/** Map Supabase error messages to Uzbek. */
function uzError(err: { message?: string } | null): string {
  const m = (err?.message || '').toLowerCase();
  if (m.includes('invalid login')) return "Email yoki parol noto'g'ri.";
  if (m.includes('user already registered')) return 'Bu email allaqachon ro\'yxatdan o\'tgan.';
  if (m.includes('password should be at least')) return 'Parol kamida 8 ta belgi bo\'lishi kerak.';
  if (m.includes('unable to validate email')) return 'Email noto\'g\'ri formatda.';
  if (m.includes('rate limit')) return 'Juda ko\'p urinish. Birozdan keyin urinib ko\'ring.';
  if (m.includes('expired')) return 'Havolaning muddati tugagan. Qayta so\'rang.';
  if (m.includes('email not confirmed')) return 'Email tasdiqlanmagan. Emailingizni tekshiring.';
  return 'Xatolik yuz berdi. Qaytadan urinib ko\'ring.';
}

function validateUsername(u: string): string | null {
  if (u.length < 3) return 'Username kamida 3 ta belgi bo\'lishi kerak.';
  if (u.length > 16) return 'Username ko\'pi bilan 16 ta belgi.';
  if (!USERNAME_RE.test(u)) return 'Username faqat kichik harf, raqam va _ bo\'lishi mumkin.';
  return null;
}

function validatePassword(p: string): string | null {
  if (p.length < PASSWORD_MIN) return 'Parol kamida 8 ta belgi bo\'lishi kerak.';
  return null;
}

export function Auth() {
  const [mode, setMode] = useState<Mode>('login');
  const [loginType, setLoginType] = useState<'email' | 'username'>('email');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  // PASSWORD_RECOVERY event -> show reset form
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setMode('reset');
        setError('');
        setInfo('');
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!configured) {
    return <SetupScreen />;
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo('');
    const fn = fullName.trim();
    if (fn.length < 2 || fn.length > 60) { setError('Ism kamida 2 ta belgi bo\'lishi kerak.'); return; }
    const un = username.trim().toLowerCase();
    const unErr = validateUsername(un);
    if (unErr) { setError(unErr); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('Email noto\'g\'ri formatda.'); return; }
    const pwErr = validatePassword(password);
    if (pwErr) { setError(pwErr); return; }
    if (password !== confirm) { setError('Parollar mos kelmadi.'); return; }

    setBusy(true);
    try {
      const { data: avail, error: rpcErr } = await supabase.rpc('username_available', { u: un });
      if (rpcErr) throw rpcErr;
      if (!avail) { setError('Bu username band.'); return; }

      const { data, error: sErr } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fn, username: un },
          emailRedirectTo: window.location.origin
        }
      });
      if (sErr) { setError(uzError(sErr)); return; }
      if (data.user && !data.session) {
        setInfo('Tasdiqlash havolasi emailingizga yuborildi. Emailingizni tekshiring.');
      } else {
        setInfo('Ro\'yxatdan o\'tdingiz! Kirish amalga oshdi.');
      }
    } catch {
      setError('Xatolik yuz berdi. Qaytadan urinib ko\'ring.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo('');
    if (password.length < 1) { setError('Parolni kiriting.'); return; }

    setBusy(true);
    try {
      if (loginType === 'email') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('Email noto\'g\'ri formatda.'); return; }
        const { error: sErr } = await supabase.auth.signInWithPassword({ email, password });
        if (sErr) setError(uzError(sErr));
      } else {
        const un = username.trim().toLowerCase();
        const unErr = validateUsername(un);
        if (unErr) { setError(unErr); return; }
        const url = import.meta.env.VITE_SUPABASE_URL;
        const res = await fetch(`${url}/functions/v1/username-login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: un, password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.error || !data.access_token) {
          setError(data.error || "Login yoki parol noto'g'ri.");
          return;
        }
        const { error: sErr } = await supabase.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token
        });
        if (sErr) setError(uzError(sErr));
      }
    } catch {
      setError('Xatolik yuz berdi. Qaytadan urinib ko\'ring.');
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('Email noto\'g\'ri formatda.'); return; }
    setBusy(true);
    try {
      const { error: sErr } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin
      });
      if (sErr) { setError(uzError(sErr)); return; }
      setInfo('Parolni tiklash havolasi emailingizga yuborildi.');
    } catch {
      setError('Xatolik yuz berdi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo('');
    const pwErr = validatePassword(password);
    if (pwErr) { setError(pwErr); return; }
    if (password !== confirm) { setError('Parollar mos kelmadi.'); return; }
    setBusy(true);
    try {
      const { error: sErr } = await supabase.auth.updateUser({ password });
      if (sErr) { setError(uzError(sErr)); return; }
      await supabase.auth.signOut();
      setInfo('Parol yangilandi! Yangi parol bilan kiring.');
      setMode('login');
      setPassword('');
      setConfirm('');
    } catch {
      setError('Xatolik yuz berdi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setError('');
    try {
      await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin }
      });
    } catch {
      setError('Google orqali kirish amalga oshmadi.');
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="badge">P</div>
          <h1>PUSHUP LEGENDS</h1>
          <div className="slogan">O'ZINGNI YENG. AFSONAGA AYLAN.</div>
        </div>

        {mode !== 'reset' && (
          <div className="auth-tabs">
            <button className={`auth-tab ${mode === 'login' ? 'active' : ''}`} onClick={() => { setMode('login'); setError(''); setInfo(''); }}>KIRISH</button>
            <button className={`auth-tab ${mode === 'register' ? 'active' : ''}`} onClick={() => { setMode('register'); setError(''); setInfo(''); }}>RO'YXAT</button>
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}
        {info && <div className="alert alert-success">{info}</div>}

        {mode === 'login' && (
          <form onSubmit={handleLogin}>
            <div className="auth-tabs" style={{ marginBottom: 14 }}>
              <button type="button" className={`auth-tab ${loginType === 'email' ? 'active' : ''}`} onClick={() => setLoginType('email')}>EMAIL</button>
              <button type="button" className={`auth-tab ${loginType === 'username' ? 'active' : ''}`} onClick={() => setLoginType('username')}>USERNAME</button>
            </div>
            {loginType === 'email' ? (
              <div className="field">
                <label>Email</label>
                <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" autoComplete="email" />
              </div>
            ) : (
              <div className="field">
                <label>Username</label>
                <input className="input" type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="jangchi_01" autoComplete="username" />
              </div>
            )}
            <div className="field">
              <label>Parol</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
            </div>
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? 'Kutilmoqda...' : 'KIRISH'}</button>
            <div className="auth-switch">
              Parolni unutdingizmi?{' '}
              <button type="button" onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}>Tiklash</button>
            </div>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister}>
            <div className="field">
              <label>To'liq ism</label>
              <input className="input" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ismingiz" autoComplete="name" />
            </div>
            <div className="field">
              <label>Username</label>
              <input className="input" type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="jangchi_01" autoComplete="username" />
              <div className="hint">3-16: kichik harf, raqam, _</div>
            </div>
            <div className="field">
              <label>Email</label>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" autoComplete="email" />
            </div>
            <div className="field">
              <label>Parol</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
            </div>
            <div className="field">
              <label>Parolni tasdiqlang</label>
              <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
            </div>
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? 'Kutilmoqda...' : "RO'YXATDAN O'TISH"}</button>
            <div className="auth-switch">
              Accountingiz bormi?{' '}
              <button type="button" onClick={() => { setMode('login'); setError(''); setInfo(''); }}>Kirish</button>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot}>
            <div className="field">
              <label>Email</label>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" autoComplete="email" />
            </div>
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? 'Kutilmoqda...' : 'HAVOLANI YUBORISH'}</button>
            <div className="auth-switch">
              <button type="button" onClick={() => { setMode('login'); setError(''); setInfo(''); }}>Kirishga qaytish</button>
            </div>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleReset}>
            <div className="alert alert-info">Yangi parolni o'rnating.</div>
            <div className="field">
              <label>Yangi parol</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
            </div>
            <div className="field">
              <label>Parolni tasdiqlang</label>
              <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
            </div>
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? 'Kutilmoqda...' : 'PAROLNI YANGILASH'}</button>
          </form>
        )}

        {mode === 'login' && (
          <>
            <div className="auth-divider">YOKI</div>
            <button className="google-btn" onClick={handleGoogle}>
              <span style={{ fontWeight: 800 }}>G</span> Google orqali kirish
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function SetupScreen() {
  return (
    <div className="setup-wrap">
      <div className="card setup-card">
        <div className="auth-brand">
          <div className="badge">P</div>
          <h1>PUSHUP LEGENDS</h1>
          <div className="slogan">SOZLAMA KERAK</div>
        </div>
        <div className="alert alert-error">
          Supabase sozlamalari topilmadi. Iltimos, loyiha papkasida <code>.env.local</code> faylini yarating:
        </div>
        <pre style={{ background: 'rgba(255,255,255,0.05)', padding: 14, borderRadius: 10, fontSize: 13, overflow: 'auto', color: 'var(--orange-soft)' }}>
{`VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>`}
        </pre>
        <div className="hint mt-12">
          Qiymatlarni Supabase Dashboard &rarr; Project Settings &rarr; API dan oling. Keyin <code>npm run dev</code> ni qayta ishga tushiring.
        </div>
      </div>
    </div>
  );
}
