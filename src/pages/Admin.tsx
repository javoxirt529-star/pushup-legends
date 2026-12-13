import { useEffect, useState } from 'react';
import type { Profile } from '../App';
import { useToast } from '../components/Toast';
import {
  adminDashboard,
  adminListUsers,
  adminUpdateUser,
  adminBan,
  adminDeleteUser,
  adminResetProgress,
  adminAdjustCurrency,
  adminGrantItem,
  adminRevokeItem,
  fetchAdminLog,
  type AdminUser,
  type DashboardStats,
  type AdminLogEntry
} from '../lib/admin';
import { fetchShopCatalog, type ShopItem } from '../lib/shop';
import { getLevelInfo } from '../levels';
import { CurrencyIcon } from '../components/CurrencyIcon';

interface Props {
  profile: Profile;
}

export function Admin({ profile }: Props) {
  const toast = useToast();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [logEntries, setLogEntries] = useState<AdminLogEntry[]>([]);
  const [skins, setSkins] = useState<ShopItem[]>([]);

  async function loadStats() {
    try {
      const s = await adminDashboard();
      setStats(s);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  async function loadLog() {
    const l = await fetchAdminLog();
    setLogEntries(l);
  }

  async function loadUsers() {
    setLoading(true);
    try {
      const { users, total } = await adminListUsers(q, page);
      setUsers(users);
      setTotal(total);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadStats();
    loadLog();
    fetchShopCatalog().then((c) => setSkins(c.filter((s) => s.kind === 'skeleton_skin')));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      loadUsers();
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  async function refreshAll() {
    await Promise.all([loadStats(), loadUsers(), loadLog()]);
  }

  async function handleBan(u: AdminUser, banned: boolean) {
    try {
      await adminBan(u.id, banned);
      toast(banned ? 'Foydalanuvchi bloklandi' : 'Blok olib tashlandi', 'success');
      await refreshAll();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  async function handleReset(u: AdminUser) {
    if (!confirm(`${u.username} progressini reset qilasizmi?`)) return;
    try {
      await adminResetProgress(u.id);
      toast('Progress reset qilindi', 'success');
      await refreshAll();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  async function handleDelete(u: AdminUser) {
    if (!confirm(`${u.username} ni o'chirasizmi? Bu qaytarib bo'lmaydi!`)) return;
    try {
      await adminDeleteUser(u.id);
      toast("Foydalanuvchi o'chirildi", 'success');
      setSelected(null);
      await refreshAll();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-title">🛡️ Admin panel</div>
        <div className="page-sub">Salom, {profile.full_name} · Faqat adminlar uchun</div>
      </div>

      {stats && (
        <>
          <div className="grid grid-3 mb-18">
            <div className="card stat">
              <div className="label">Jami foydalanuvchilar</div>
              <div className="value">{stats.total_users.toLocaleString()}</div>
            </div>
            <div className="card stat">
              <div className="label">Bugun faol</div>
              <div className="value">{stats.active_today.toLocaleString()}</div>
            </div>
            <div className="card stat">
              <div className="label">Jami push-up</div>
              <div className="value">{stats.total_reps.toLocaleString()}</div>
            </div>
          </div>

          {stats.flagged.length > 0 && (
            <div className="card mb-18">
              <div className="card-title"><span>🚩</span> Flaglangan hisoblar ({stats.flagged.length})</div>
              <div className="col">
                {stats.flagged.map((u) => (
                  <div key={u.id} className="lb-row" style={{ gridTemplateColumns: '1fr 80px 60px' }}>
                    <span className="lb-user">@{u.username}</span>
                    <span className="text-orange" style={{ fontWeight: 700 }}>{u.anomaly_flags} bayroq</span>
                    <button className="btn btn-ghost btn-sm" onClick={() => setSelected(u)}>Ko'rish</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div className="card mb-18">
        <div className="field">
          <input
            className="input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Username yoki ism bo'yicha qidirish..."
          />
        </div>
        {loading && <div className="text-dim small">Yuklanmoqda...</div>}
        {!loading && users.length === 0 && <div className="text-dim small">Foydalanuvchilar topilmadi.</div>}
        {users.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Foydalanuvchi</th>
                  <th>XP</th>
                  <th>Daraja</th>
                  <th>Push-up</th>
                  <th>Holat</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>@{u.username}</div>
                      <div className="tiny text-dim">{u.full_name}</div>
                    </td>
                    <td>{u.xp.toLocaleString()}</td>
                    <td>{getLevelInfo(u.xp).level}</td>
                    <td>{u.pushups.toLocaleString()}</td>
                    <td>
                      {u.banned && <span className="badge badge-muted">🚫 Ban</span>}
                      {u.is_admin && <span className="badge badge-green">🛡️ Admin</span>}
                      {u.anomaly_flags > 0 && <span className="badge" style={{ color: 'var(--gold)' }}>🚩 {u.anomaly_flags}</span>}
                      {!u.banned && !u.is_admin && u.anomaly_flags === 0 && <span className="tiny text-dim">Faol</span>}
                    </td>
                    <td>
                      <div className="row">
                        <button className="btn btn-ghost btn-sm" onClick={() => setSelected(u)}>✏️</button>
                        {!u.banned ? (
                          <button className="btn btn-ghost btn-sm" onClick={() => handleBan(u, true)}>🚫</button>
                        ) : (
                          <button className="btn btn-ghost btn-sm" onClick={() => handleBan(u, false)}>✅</button>
                        )}
                        <button className="btn btn-ghost btn-sm" onClick={() => handleReset(u)}>🔄</button>
                        <button className="btn btn-danger btn-sm" onClick={() => handleDelete(u)}>🗑️</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="row between center mt-12">
          <span className="tiny text-dim">Jami: {total}</span>
          <div className="row">
            <button className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Oldingi</button>
            <span className="tiny text-dim" style={{ padding: '0 8px' }}>{page}</span>
            <button className="btn btn-ghost btn-sm" disabled={users.length < 50} onClick={() => setPage((p) => p + 1)}>Keyingi →</button>
          </div>
        </div>
      </div>

      {logEntries.length > 0 && (
        <div className="card mb-18">
          <div className="card-title"><span>📜</span> Admin harakatlari (oxirgi 50)</div>
          <div className="col">
            {logEntries.slice(0, 15).map((l) => (
              <div key={l.id} className="ledger-row">
                <span className="reason">{l.action}{l.details ? ` · ${l.details}` : ''}</span>
                <span className="time">{new Date(l.created_at).toLocaleString('uz')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {selected && (
        <EditPanel
          user={selected}
          skins={skins}
          onClose={() => setSelected(null)}
          onSaved={() => {
            setSelected(null);
            refreshAll();
          }}
        />
      )}
    </div>
  );
}

interface EditProps {
  user: AdminUser;
  skins: ShopItem[];
  onClose: () => void;
  onSaved: () => void;
}

function EditPanel({ user, skins, onClose, onSaved }: EditProps) {
  const toast = useToast();
  const [fullName, setFullName] = useState(user.full_name);
  const [username, setUsername] = useState(user.username);
  const [xp, setXp] = useState(user.xp);
  const [pushups, setPushups] = useState(user.pushups);
  const [saving, setSaving] = useState(false);
  const [yadroAmount, setYadroAmount] = useState<number>(50);
  const [yadroMode, setYadroMode] = useState<'add' | 'subtract' | 'set'>('add');
  const [yadroNote, setYadroNote] = useState<string>('');
  const [yadroBusy, setYadroBusy] = useState(false);
  const [grantSkin, setGrantSkin] = useState<number>(skins[1]?.id ?? 2);
  const [itemBusy, setItemBusy] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      await adminUpdateUser({
        id: user.id,
        xp: Math.max(0, Math.floor(xp)),
        pushups: Math.max(0, Math.floor(pushups)),
        full_name: fullName.trim(),
        username: username.trim().toLowerCase()
      });
      toast('Foydalanuvchi yangilandi', 'success');
      onSaved();
    } catch (e) {
      const msg = (e as Error).message;
      if (msg.includes('23505') || msg.includes('band')) toast('Bu username band', 'error');
      else toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleYadro() {
    if (yadroAmount < 0) { toast('Manfiy bo\'lmasin', 'error'); return; }
    setYadroBusy(true);
    try {
      const balance = await adminAdjustCurrency(user.id, yadroMode, Math.floor(yadroAmount), yadroNote);
      toast(`YADRO ${yadroMode === 'set' ? 'o\'rnatildi' : yadroMode === 'add' ? 'qo\'shildi' : 'ayirildi'}. Balans: ${balance}`, 'success', '💎');
      setYadroNote('');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setYadroBusy(false);
    }
  }

  async function handleGrant() {
    setItemBusy(true);
    try {
      await adminGrantItem(user.id, grantSkin);
      const sk = skins.find((s) => s.id === grantSkin);
      toast(`${sk?.name ?? 'Skin'} berildi`, 'success', '🎁');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setItemBusy(false);
    }
  }

  async function handleRevoke() {
    setItemBusy(true);
    try {
      await adminRevokeItem(user.id, grantSkin);
      const sk = skins.find((s) => s.id === grantSkin);
      toast(`${sk?.name ?? 'Skin'} olib tashlandi`, 'success', '🗑️');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setItemBusy(false);
    }
  }

  return (
    <div className="setup-wrap" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 90, placeItems: 'center', padding: 20, overflow: 'auto' }}>
      <div className="card" style={{ maxWidth: 480, width: '100%' }}>
        <div className="row between center mb-18">
          <div className="card-title" style={{ marginBottom: 0 }}>✏️ @{user.username}</div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>✕</button>
        </div>
        <div className="field">
          <label>To'liq ism</label>
          <input className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={60} />
        </div>
        <div className="field">
          <label>Username</label>
          <input className="input" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} maxLength={16} />
        </div>
        <div className="grid grid-2">
          <div className="field">
            <label>XP</label>
            <input className="input" type="number" value={xp} onChange={(e) => setXp(Number(e.target.value))} />
            <div className="hint">Daraja: {getLevelInfo(Math.max(0, Math.floor(xp))).level}</div>
          </div>
          <div className="field">
            <label>Push-up</label>
            <input className="input" type="number" value={pushups} onChange={(e) => setPushups(Number(e.target.value))} />
          </div>
        </div>
        <button className="btn btn-primary btn-block" disabled={saving} onClick={handleSave}>
          {saving ? 'Saqlanmoqda...' : 'Saqlash'}
        </button>

        <div className="section-label">YADRO balansi</div>
        <div className="field">
          <label>Miqdor</label>
          <input className="input" type="number" min={0} value={yadroAmount} onChange={(e) => setYadroAmount(Number(e.target.value))} />
        </div>
        <div className="row wrap mb-12">
          {(['add', 'subtract', 'set'] as const).map((m) => (
            <button
              key={m}
              className={`btn btn-sm ${yadroMode === m ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setYadroMode(m)}
            >
              {m === 'add' ? '+ Qo\'shish' : m === 'subtract' ? '- Ayirish' : '= O\'rnatish'}
            </button>
          ))}
        </div>
        <div className="field">
          <input className="input" value={yadroNote} onChange={(e) => setYadroNote(e.target.value)} placeholder="Izoh (ixtiyoriy)" maxLength={100} />
        </div>
        <button className="btn btn-ghost btn-block" disabled={yadroBusy} onClick={handleYadro}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {yadroBusy ? '...' : <>{yadroAmount} <CurrencyIcon size={16} /> berish</>}
          </span>
        </button>

        <div className="section-label">Skin berish</div>
        <div className="field">
          <select className="input" value={grantSkin} onChange={(e) => setGrantSkin(Number(e.target.value))}>
            {skins.map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({s.rarity})</option>
            ))}
          </select>
        </div>
        <button className="btn btn-ghost btn-block" disabled={itemBusy} onClick={handleGrant}>
          {itemBusy ? '...' : '🎁 Skin berish'}
        </button>
        <button className="btn btn-danger btn-block btn-sm mt-12" disabled={itemBusy} onClick={handleRevoke}>
          {itemBusy ? '...' : '🗑 Skin olib tashlash'}
        </button>
      </div>
    </div>
  );
}
