import { useEffect, useState } from 'react';
import type { Profile, Page } from '../App';
import { getLevelInfo, getRank, BOSSES } from '../levels';
import { fetchDailyMissions, fetchUserAchievements, type DailyMission } from '../lib/data';
import { ACHIEVEMENTS } from '../achievements';
import { CurrencyIcon } from '../components/CurrencyIcon';
import type { Wallet } from '../lib/wallet';

interface Props {
  profile: Profile;
  onNavigate: (p: Page) => void;
  wallet: Wallet | null;
}

export function Home({ profile, onNavigate, wallet }: Props) {
  const info = getLevelInfo(profile.xp);
  const rank = getRank(info.level);
  const [missions, setMissions] = useState<DailyMission[]>([]);
  const [achIds, setAchIds] = useState<string[]>([]);

  useEffect(() => {
    fetchDailyMissions().then(setMissions);
    fetchUserAchievements().then(setAchIds);
  }, [profile]);

  const nextBoss = BOSSES.find((b) => !profile.completed.includes(b.id) && info.level >= b.unlockLevel) ?? null;
  const bossWins = profile.completed.length;

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-title">Salom, {profile.full_name.split(' ')[0]}! 👋</div>
        <div className="page-sub">Bugun o'zingni yeng. Afsonaga aylan.</div>
      </div>

      <div className="grid grid-4 mb-18">
        <div className="card stat">
          <div className="stat-row"><span className="label">XP</span><span className="icon">⚡</span></div>
          <div className="value">{profile.xp.toLocaleString()}</div>
        </div>
        <div className="card stat">
          <div className="stat-row"><span className="label">Daraja</span><span className="icon">⭐</span></div>
          <div className="value">{info.level}</div>
        </div>
        <div className="card stat">
          <div className="stat-row"><span className="label">Push-up</span><span className="icon">💪</span></div>
          <div className="value">{profile.pushups.toLocaleString()}</div>
        </div>
        <div className="card stat">
          <div className="stat-row"><span className="label">Boss g'alabalari</span><span className="icon">🏆</span></div>
          <div className="value">{bossWins}</div>
        </div>
        <div className="card stat">
          <div className="stat-row"><span className="label">YADRO</span><CurrencyIcon size={20} /></div>
          <div className="value" style={{ color: 'var(--orange-soft)' }}>{wallet?.balance ?? 0}</div>
        </div>
      </div>

      <div className="grid grid-2 mb-18">
        <div className="card level-panel">
          <div className="card-title"><span>📊</span> Daraja paneli</div>
          <div className="rank-row">
            <span className="rank-icon">{rank.icon}</span>
            <div>
              <div className="rank-title">{rank.title}</div>
              <div className="rank-level">{info.level}-daraja · {info.maxed ? 'MAKSIMAL' : `${info.current} / ${info.needed} XP`}</div>
            </div>
          </div>
          <div>
            <div className="xpbar">
              <div className="xpbar-fill" style={{ width: `${info.progress}%` }} />
            </div>
            <div className="xpbar-text">
              <span><b>{info.current}</b> / {info.needed} XP</span>
              <span>{Math.round(info.progress)}%</span>
            </div>
          </div>
          <div className="row wrap">
            <span className="badge">🔥 Seriya: {profile.streak} kun</span>
            <span className="badge badge-muted">Eng yaxshi: {profile.best_streak}</span>
          </div>
        </div>

        <div className="card">
          <div className="card-title"><span>🎯</span> Keyingi boss</div>
          {nextBoss ? (
            <>
              <div className="text-center" style={{ fontSize: 56 }}>{nextBoss.emoji}</div>
              <div className="text-center" style={{ fontWeight: 800, fontSize: 18, margin: '8px 0' }}>{nextBoss.name}</div>
              <div className="row between center">
                <span className="text-dim small">HP {nextBoss.hp}</span>
                <span className="text-orange" style={{ fontWeight: 700 }}>+{nextBoss.xp} XP</span>
              </div>
              <button className="btn btn-primary btn-block mt-12" onClick={() => onNavigate('battles')}>
                JANGGA KIRISH ⚔️
              </button>
            </>
          ) : (
            <div className="text-center text-dim">
              <div style={{ fontSize: 48, marginBottom: 8 }}>🐉</div>
              Hamma bosslar mag'lub etildi! Siz AFSONASIZ!
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-title"><span>🎯</span> Kunlik vazifalar</div>
          <div className="col">
            {missions.length === 0 && <div className="text-dim small">Yuklanmoqda...</div>}
            {missions.slice(0, 4).map((m) => (
              <div key={m.id} className={`mission ${m.done ? 'done' : ''}`}>
                <span className="icon">{m.type === 'boss' ? '⚔️' : '💪'}</span>
                <div className="body">
                  <div className="title">{m.label}</div>
                  <div className="sub">{m.progress} / {m.target} · +{m.bonus_xp} XP</div>
                  <div className="progress"><div className="progress-fill" style={{ width: `${(m.progress / m.target) * 100}%` }} /></div>
                </div>
              </div>
            ))}
          </div>
          <button className="btn btn-ghost btn-block btn-sm mt-12" onClick={() => onNavigate('missions')}>Hammasini ko'rish</button>
        </div>

        <div className="card">
          <div className="card-title"><span>🏆</span> Yutuqlar ({achIds.length}/{ACHIEVEMENTS.length})</div>
          <div className="ach-grid">
            {ACHIEVEMENTS.slice(0, 6).map((a) => (
              <div key={a.id} className={`ach ${achIds.includes(a.id) ? '' : 'locked'}`}>
                <span className="emoji">{a.emoji}</span>
                <span className="title">{a.title}</span>
              </div>
            ))}
          </div>
          <button className="btn btn-ghost btn-block btn-sm mt-12" onClick={() => onNavigate('achievements')}>Hammasini ko'rish</button>
        </div>
      </div>
    </div>
  );
}
