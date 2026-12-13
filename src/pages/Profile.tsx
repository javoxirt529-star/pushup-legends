import { useEffect, useState } from 'react';
import type { Profile } from '../App';
import { supabase } from '../lib/supabase';
import { getLevelInfo, getRank } from '../levels';
import { fetchUserAchievements } from '../lib/data';
import { ACHIEVEMENTS } from '../achievements';
import { useToast } from '../components/Toast';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { fetchLedger, REASON_LABELS, type Wallet, type LedgerEntry } from '../lib/wallet';
import { deleteOwnAccount } from '../lib/account';

interface Props {
  profile: Profile;
  refresh: () => Promise<void>;
  onLogout: () => void;
  wallet: Wallet | null;
}

export function Profile({ profile, refresh, onLogout, wallet }: Props) {
  const toast = useToast();
  const info = getLevelInfo(profile.xp);
  const rank = getRank(info.level);
  const [fullName, setFullName] = useState(profile.full_name);
  const [username, setUsername] = useState(profile.username);
  const [saving, setSaving] = useState(false);
  const [achIds, setAchIds] = useState<string[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [deleteStep, setDeleteStep] = useState(1);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    fetchUserAchievements().then(setAchIds);
    fetchLedger(profile.id, 15).then(setLedger);
  }, [profile, wallet]);

  async function handleSave() {
    const fn = fullName.trim();
    const un = username.trim().toLowerCase();
    if (fn.length < 2 || fn.length > 60) { toast('Ism 2-60 ta belgi bo\'lishi kerak', 'error'); return; }
    if (!/^[a-z0-9_]{3,16}$/.test(un)) { toast('Username noto\'g\'ri formatda', 'error'); return; }
    setSaving(true);
    const { error } = await supabase.from('profiles').update({ full_name: fn, username: un }).eq('id', profile.id);
    setSaving(false);
    if (error) {
      if (error.code === '23505') toast('Bu username band', 'error');
      else toast('Yangilash amalga oshmadi', 'error');
      return;
    }
    toast('Profil yangilandi!', 'success');
    await refresh();
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    try {
      await deleteOwnAccount(deleteConfirm);
      toast('Hisob o\'chirildi', 'success');
      onLogout();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-title">👤 Profil</div>
      </div>

      <div className="profile-head">
        <div className="avatar">{profile.full_name.charAt(0).toUpperCase()}</div>
        <div>
          <div className="name">{profile.full_name}</div>
          <div className="handle">@{profile.username}</div>
          <div className="row wrap mt-12">
            <span className="badge">{rank.icon} {rank.title}</span>
            <span className="badge badge-muted">⭐ {info.level}-daraja</span>
            {profile.is_admin && <span className="badge badge-green">🛡️ Admin</span>}
          </div>
        </div>
      </div>

      <div className="grid grid-4 mb-18">
        <div className="card stat"><div className="label">XP</div><div className="value">{profile.xp.toLocaleString()}</div></div>
        <div className="card stat"><div className="label">Push-up</div><div className="value">{profile.pushups.toLocaleString()}</div></div>
        <div className="card stat"><div className="label">Boss g'alabalari</div><div className="value">{profile.completed.length}</div></div>
        <div className="card stat"><div className="label">Eng yaxshi seriya</div><div className="value">{profile.best_streak}</div></div>
      </div>

      <div className="card mb-18">
        <div className="card-title"><span>💎</span> YADRO hamyoni</div>
        <div className="row between center">
          <div className="row center" style={{ gap: 10 }}>
            <CurrencyIcon size={32} />
            <div>
              <div className="value" style={{ fontSize: 28, color: 'var(--orange-soft)' }}>{wallet?.balance ?? 0}</div>
              <div className="tiny text-dim">Jami topilgan: {wallet?.total_earned ?? 0}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="card mb-18">
        <div className="card-title"><span>📜</span> Oxirgi harakatlar</div>
        {ledger.length === 0 ? (
          <div className="text-dim small">Hozircha harakatlar yo'q.</div>
        ) : (
          <div className="col">
            {ledger.map((l) => (
              <div key={l.id} className="ledger-row">
                <span className={`delta ${l.delta >= 0 ? 'pos' : 'neg'}`}>{l.delta >= 0 ? '+' : ''}{l.delta}</span>
                <span className="reason">{REASON_LABELS[l.reason] ?? l.reason}</span>
                <span className="time">{new Date(l.created_at).toLocaleDateString('uz')}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card mb-18">
        <div className="card-title"><span>✏️</span> Profilni tahrirlash</div>
        <div className="field">
          <label>To'liq ism</label>
          <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={60} />
        </div>
        <div className="field">
          <label>Username</label>
          <input className="input" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} maxLength={16} />
          <div className="hint">3-16: kichik harf, raqam, _</div>
        </div>
        <button className="btn btn-primary" disabled={saving} onClick={handleSave}>{saving ? 'Saqlanmoqda...' : 'Saqlash'}</button>
      </div>

      <div className="card mb-18">
        <div className="card-title"><span>🏆</span> Yutuqlar ({achIds.length}/{ACHIEVEMENTS.length})</div>
        <div className="ach-grid">
          {ACHIEVEMENTS.map((a) => (
            <div key={a.id} className={`ach ${achIds.includes(a.id) ? '' : 'locked'}`}>
              <span className="emoji">{a.emoji}</span>
              <span className="title">{a.title}</span>
            </div>
          ))}
        </div>
      </div>

      <button className="btn btn-danger btn-block" onClick={onLogout}>Chiqish</button>

      <div className="card mt-18" style={{ borderColor: 'rgba(239,68,68,0.25)' }}>
        <div className="card-title" style={{ color: 'var(--red)' }}><span>⚠️</span> Hisobni o'chirish</div>
        <div className="text-dim small mb-12">
          Bu amal qaytarib bo'lmaydi. Barcha ma'lumotingiz (XP, YADRO, skinlar, tarix) o'chiriladi.
          Tasdiqlash uchun username ni kiriting.
        </div>
        {deleteStep === 1 ? (
          <button className="btn btn-danger btn-block btn-sm" onClick={() => setDeleteStep(2)}>
            HISOBNI O'CHIRISHNI BOSHLASH
          </button>
        ) : (
          <>
            <div className="field">
              <label>Username ni yozing: <b className="text-orange">@{profile.username}</b></label>
              <input
                className="input"
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value.toLowerCase())}
                placeholder={profile.username}
                maxLength={16}
              />
            </div>
            <div className="row">
              <button className="btn btn-ghost flex-1" disabled={deleting} onClick={() => { setDeleteStep(1); setDeleteConfirm(''); }}>
                Bekor qilish
              </button>
              <button
                className="btn btn-danger flex-1"
                disabled={deleting || deleteConfirm !== profile.username}
                onClick={handleDeleteAccount}
              >
                {deleting ? "O'chirilmoqda..." : "O'CHIRISH"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
