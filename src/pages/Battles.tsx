import { useEffect, useRef, useState } from 'react';
import type { Profile } from '../App';
import {
  BOSSES,
  getLevelInfo,
  getDifficulty,
  DIFFICULTIES,
  type Boss,
  type Difficulty
} from '../levels';
import { BossCard } from '../components/BossCard';
import { Camera } from '../Camera';
import { recordRep, type RepResult } from '../lib/offline';
import { useToast } from '../components/Toast';
import { supabase } from '../lib/supabase';
import { EmptyState } from '../components/EmptyState';

type Phase = 'loading' | 'fighting' | 'won' | 'lost';

interface Props {
  profile: Profile;
  refresh: () => Promise<void>;
  onCurrencyGain: (n: number) => void;
}

export function Battles({ profile, refresh, onCurrencyGain }: Props) {
  const info = getLevelInfo(profile.xp);
  const [selected, setSelected] = useState<Boss | null>(null);
  const [filter, setFilter] = useState<Difficulty | 'all'>('all');

  if (selected) {
    return (
      <Arena
        boss={selected}
        profile={profile}
        refresh={refresh}
        onCurrencyGain={onCurrencyGain}
        onBack={() => setSelected(null)}
      />
    );
  }

  const filtered = filter === 'all' ? BOSSES : BOSSES.filter((b) => b.difficulty === filter);

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-title">⚔️ Janglar</div>
        <div className="page-sub">30 ta boss · Daraja {info.level}</div>
      </div>

      <div className="chip-row">
        <button className={`chip ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>Hammasi</button>
        {DIFFICULTIES.map((d) => {
          const di = getDifficulty(d);
          const active = filter === d;
          return (
            <button
              key={d}
              className={`chip ${active ? 'active' : ''}`}
              onClick={() => setFilter(d)}
              style={active ? {} : { color: di.color, borderColor: di.color + '55' }}
            >
              {di.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState emoji="🔮" title="Bu toifada boss yo'q" />
      ) : (
        <div className="grid grid-auto">
          {filtered.map((b) => (
            <BossCard
              key={b.id}
              boss={b}
              completed={profile.completed.includes(b.id)}
              level={info.level}
              onClick={() => setSelected(b)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface ArenaProps {
  boss: Boss;
  profile: Profile;
  refresh: () => Promise<void>;
  onCurrencyGain: (n: number) => void;
  onBack: () => void;
}

function Arena({ boss, profile, refresh, onCurrencyGain, onBack }: ArenaProps) {
  const toast = useToast();
  const diff = getDifficulty(boss.difficulty);
  const alreadyCompleted = profile.completed.includes(boss.id);
  const isPractice = alreadyCompleted;

  const [phase, setPhase] = useState<Phase>('loading');
  const [sessionReps, setSessionReps] = useState(0);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [timeLimit, setTimeLimit] = useState(boss.timeLimit);
  const [timeLeft, setTimeLeft] = useState(boss.timeLimit);
  const refreshingRef = useRef(false);
  const [adminPushing, setAdminPushing] = useState(false);

  // init session (real battle only; practice skips timer)
  useEffect(() => {
    if (isPractice) {
      setPhase('fighting');
      return;
    }
    let cancelled = false;
    setPhase('loading');
    async function init() {
      try {
        const { data: ex } = await supabase.rpc('get_boss_session', { p_boss_id: boss.id });
        if (cancelled) return;
        if (ex) {
          const e = ex as { session_id: string; deadline: string; time_limit: number; remaining: number };
          setSessionId(e.session_id);
          setDeadline(Date.parse(e.deadline));
          setTimeLimit(e.time_limit);
          setTimeLeft(e.remaining);
          setPhase('fighting');
          return;
        }
        const { data, error } = await supabase.rpc('start_boss_session', { p_boss_id: boss.id });
        if (cancelled) return;
        if (error || !data) {
          toast('Jang boshlanmadi', 'error');
          return;
        }
        const d = data as { session_id: string; deadline: string; time_limit: number };
        setSessionId(d.session_id);
        setDeadline(Date.parse(d.deadline));
        setTimeLimit(d.time_limit);
        setTimeLeft(d.time_limit);
        setPhase('fighting');
      } catch {
        if (!cancelled) toast('Jang boshlanmadi', 'error');
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [boss, isPractice]);

  // timer countdown
  useEffect(() => {
    if (!deadline || phase !== 'fighting' || isPractice) return;
    const tick = () => {
      const left = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
      setTimeLeft(left);
      if (left <= 0) {
        setPhase('lost');
        if (sessionId) {
          supabase.rpc('end_boss_session', { p_session_id: sessionId, p_status: 'lost' }).then(() => refresh());
        }
      }
    };
    tick();
    const iv = setInterval(tick, 500);
    return () => clearInterval(iv);
  }, [deadline, phase, sessionId, isPractice, refresh]);

  async function handlePushup() {
    if (phase !== 'fighting') return;
    const sid = isPractice ? null : sessionId;
    let res: RepResult;
    try {
      res = await recordRep({ bossId: boss.id, sessionId: sid });
    } catch {
      return;
    }

    if (res.time_expired) {
      setPhase('lost');
      return;
    }

    setSessionReps(res.session_reps);

    if (res.boss_defeated) {
      setPhase('won');
      toast(`G'ALABA! ${boss.name} mag'lub etildi!`, 'success', '🏆');
      toast(`+${res.boss_xp} XP`, 'success', '⚡');
    }
    if (res.currency > 0) {
      onCurrencyGain(res.currency);
      toast(`+${res.currency} YADRO`, 'success', '💎');
    }
    if (res.leveled_up) {
      toast(`YANGI DARAJA! ${res.old_level} → ${res.level}`, 'levelup', '⭐');
    }
    if (res.offline) {
      toast("Offlayn — rep navbatga qo'shildi", 'success', '📡');
    }
    if (!refreshingRef.current) {
      refreshingRef.current = true;
      try {
        await refresh();
      } finally {
        refreshingRef.current = false;
      }
    }
  }

  async function handleAdminPush(n: number) {
    if (phase !== 'fighting') return;
    setAdminPushing(true);
    const sid = isPractice ? null : sessionId;
    let lastRes: RepResult | null = null;
    for (let i = 0; i < n; i++) {
      try {
        const res = await recordRep({ bossId: boss.id, sessionId: sid });
        lastRes = res;
        setSessionReps(res.session_reps);
        if (res.boss_defeated) {
          setPhase('won');
          toast(`G'ALABA! ${boss.name} mag'lub etildi!`, 'success', '🏆');
          toast(`+${res.boss_xp} XP`, 'success', '⚡');
          break;
        }
        if (res.time_expired) {
          setPhase('lost');
          break;
        }
      } catch {
        break;
      }
    }
    if (lastRes?.currency && lastRes.currency > 0) {
      onCurrencyGain(lastRes.currency);
      toast(`+${lastRes.currency} YADRO`, 'success', '💎');
    }
    if (lastRes?.leveled_up) {
      toast(`YANGI DARAJA! ${lastRes.old_level} → ${lastRes.level}`, 'levelup', '⭐');
    }
    setAdminPushing(false);
    if (!refreshingRef.current) {
      refreshingRef.current = true;
      try { await refresh(); } finally { refreshingRef.current = false; }
    }
  }

  function retry() {
    setSessionReps(0);
    setPhase('loading');
    setDeadline(null);
    if (isPractice) {
      setPhase('fighting');
      return;
    }
    supabase.rpc('start_boss_session', { p_boss_id: boss.id }).then(({ data }) => {
      if (!data) {
        setPhase('fighting');
        return;
      }
      const d = data as { session_id: string; deadline: string; time_limit: number };
      setSessionId(d.session_id);
      setDeadline(Date.parse(d.deadline));
      setTimeLimit(d.time_limit);
      setTimeLeft(d.time_limit);
      setPhase('fighting');
    });
  }

  const hpLeft = Math.max(0, boss.hp - sessionReps);
  const hpPct = Math.min(100, (sessionReps / boss.hp) * 100);
  const timePct = Math.min(100, (timeLeft / timeLimit) * 100);
  const warn = timeLeft <= 10 && phase === 'fighting' && !isPractice;
  const mm = Math.floor(timeLeft / 60);
  const ss = String(timeLeft % 60).padStart(2, '0');

  return (
    <div className="page">
      <div className="page-head">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>← Bosslar</button>
        <div className="page-title mt-12">{boss.emoji} {boss.name}</div>
        <div className="row center wrap mt-12" style={{ gap: 8 }}>
          <span className="diff-badge" style={{ color: diff.color }}>{diff.label}</span>
          {isPractice && <span className="badge badge-muted">Mashq rejimi</span>}
          <span className="badge badge-muted">HP {boss.hp}</span>
          <span className="badge badge-muted">+{boss.xp} XP</span>
        </div>
      </div>

      <div className="card mb-18">
        <div className="lore">{boss.lore}</div>
      </div>

      {phase === 'won' && (
        <div className="battle-notice win">🏆 G'ALABA! {boss.name} mag'lub etildi!</div>
      )}
      {phase === 'lost' && (
        <div className="battle-notice lose">⏰ Vaqt tugadi! {boss.name} g'alaba qozondi. Qayta urining!</div>
      )}

      {!isPractice && phase === 'fighting' && (
        <div className="card mb-18">
          <div className="row between center mb-12">
            <span className="text-dim small">Vaqt</span>
            <span className="tiny text-dim">{mm}:{ss} / {Math.floor(timeLimit/60)}:{String(timeLimit%60).padStart(2,'0')}</span>
          </div>
          <div className={`timer-display ${warn ? 'warn' : ''}`}>{mm}:{ss}</div>
          <div className="timer-bar mt-12">
            <div className="timer-bar-fill" style={{ width: `${timePct}%` }} />
          </div>
        </div>
      )}

      <div className="arena">
        <div className="card arena-boss">
          <div className="emoji">{boss.emoji}</div>
          <div className="name">{boss.name}</div>
          <div className="big-hpbar mt-12">
            <div className="big-hpbar-fill" style={{ width: `${100 - hpPct}%` }} />
          </div>
          <div className="row between center mt-12">
            <span className="text-dim small">HP: {hpLeft} / {boss.hp}</span>
            <span className="text-orange" style={{ fontWeight: 700 }}>+{boss.xp} XP</span>
          </div>
        </div>

        <div className="card">
          {phase === 'loading' ? (
            <EmptyState emoji="⏳" title="Jang tayyorlanmoqda..." />
          ) : phase === 'fighting' ? (
            <Camera onPushup={handlePushup} />
          ) : (
            <EmptyState
              emoji={phase === 'won' ? '🏆' : '⏰'}
              title={phase === 'won' ? 'Jang yakunlandi' : 'Vaqt tugadi'}
              sub={phase === 'won' ? 'Bonus XP oldingiz!' : 'Qayta urinish qiling!'}
              action={<button className="btn btn-primary mt-12" onClick={retry}>QAYTA URINISH 🔄</button>}
            />
          )}
        </div>
      </div>

      <div className="card mt-18 text-center">
        <div className="text-dim small">Bu jangdagi push-up</div>
        <div className="counter-big">{sessionReps}</div>
        {profile.is_admin && phase === 'fighting' && (
          <div className="row center wrap mt-12" style={{ gap: 8 }}>
            <span className="tiny text-dim">Admin:</span>
            <button className="btn btn-ghost btn-sm" disabled={adminPushing} onClick={() => handleAdminPush(1)}>+1</button>
            <button className="btn btn-ghost btn-sm" disabled={adminPushing} onClick={() => handleAdminPush(5)}>+5</button>
            <button className="btn btn-ghost btn-sm" disabled={adminPushing} onClick={() => handleAdminPush(10)}>+10</button>
          </div>
        )}
      </div>

      {(phase === 'won' || phase === 'lost') && (
        <div className="row mt-18">
          <button className="btn btn-primary flex-1" onClick={retry}>QAYTA URINISH 🔄</button>
          <button className="btn btn-ghost flex-1" onClick={onBack}>Bosslarga qaytish</button>
        </div>
      )}
    </div>
  );
}
