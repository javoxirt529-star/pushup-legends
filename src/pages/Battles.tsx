import { useEffect, useRef, useState } from 'react';
import type { Profile } from '../App';
import { BOSSES, getLevelInfo, type Boss } from '../levels';
import { BossCard } from '../components/BossCard';
import { Camera } from '../Camera';
import { recordRep, type RepResult } from '../lib/offline';
import { useToast } from '../components/Toast';

interface Props {
  profile: Profile;
  refresh: () => Promise<void>;
}

export function Battles({ profile, refresh }: Props) {
  const toast = useToast();
  const info = getLevelInfo(profile.xp);
  const [selected, setSelected] = useState<Boss | null>(null);
  const [sessionReps, setSessionReps] = useState(0);
  const sessionIdRef = useRef<string>('');
  const [victory, setVictory] = useState(false);
  const [levelUp, setLevelUp] = useState(false);
  const refreshingRef = useRef(false);

  useEffect(() => {
    if (selected) {
      setSessionReps(0);
      setVictory(false);
      setLevelUp(false);
      sessionIdRef.current = crypto.randomUUID();
    }
  }, [selected]);

  async function handlePushup() {
    if (!selected) return;
    const bossId = selected.id;
    const sid = sessionIdRef.current;
    let res: RepResult;
    try {
      res = await recordRep({ bossId, sessionId: sid });
    } catch {
      return;
    }
    setSessionReps((r) => r + 1);

    if (res.boss_defeated) {
      setVictory(true);
      toast(`G'ALABA! ${selected.name} mag'lub etildi!`, 'success', '🏆');
      toast(`+${res.boss_xp} XP bonus`, 'success', '⚡');
    }
    if (res.leveled_up) {
      setLevelUp(true);
      toast(`YANGI DARAJA! ${res.old_level} → ${res.level}`, 'levelup', '⭐');
    }
    if (res.offline) {
      toast('Offlayn — rep navbatga qo\'shildi', 'success', '📡');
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

  if (selected) {
    const completed = profile.completed.includes(selected.id);
    const hpLeft = Math.max(0, selected.hp - sessionReps);
    const hpPct = Math.min(100, (sessionReps / selected.hp) * 100);
    return (
      <div className="page">
        <div className="page-head">
          <button className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>← Bosslar</button>
          <div className="page-title mt-12">{selected.emoji} {selected.name}</div>
          <div className="page-sub">{completed ? 'Bu boss allaqachon mag\'lub etilgan (qayta jang = mashq)' : `${selected.hp} ta push-up kerak`}</div>
        </div>

        {victory && (
          <div className="alert alert-success" style={{ fontSize: 18, textAlign: 'center' }}>
            🏆 G'ALABA! +XP oldingiz!
          </div>
        )}
        {levelUp && (
          <div className="alert alert-info glow-pulse" style={{ textAlign: 'center' }}>
            ⭐ YANGI DARAJA!
          </div>
        )}

        <div className="arena">
          <div className="card arena-boss">
            <div className="emoji">{selected.emoji}</div>
            <div className="name">{selected.name}</div>
            <div className="big-hpbar mt-12">
              <div className="big-hpbar-fill" style={{ width: `${100 - hpPct}%` }} />
            </div>
            <div className="row between center mt-12">
              <span className="text-dim small">HP: {hpLeft} / {selected.hp}</span>
              <span className="text-orange" style={{ fontWeight: 700 }}>+{selected.xp} XP</span>
            </div>
          </div>

          <div className="card">
            <Camera onPushup={handlePushup} />
          </div>
        </div>

        <div className="card mt-18 text-center">
          <div className="text-dim small">Bu jangdagi push-up</div>
          <div className="counter-big">{sessionReps}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-title">⚔️ Janglar</div>
        <div className="page-sub">12 ta bossni mag'lub et. Daraja {info.level}.</div>
      </div>
      <div className="grid grid-auto">
        {BOSSES.map((b) => (
          <BossCard
            key={b.id}
            boss={b}
            completed={profile.completed.includes(b.id)}
            level={info.level}
            onClick={() => setSelected(b)}
          />
        ))}
      </div>
    </div>
  );
}