import { useEffect, useState } from 'react';
import type { Profile } from '../App';
import { fetchDailyMissions, type DailyMission } from '../lib/data';

interface Props {
  profile: Profile;
}

export function Missions({ profile: _profile }: Props) {
  const [missions, setMissions] = useState<DailyMission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDailyMissions().then((m) => {
      setMissions(m);
      setLoading(false);
    });
  }, []);

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-title">🎯 Kunlik vazifalar</div>
        <div className="page-sub">Har kuni yangilanadi. Bajarib bonus XP oling.</div>
      </div>
      <div className="card">
        {loading && <div className="text-dim small">Yuklanmoqda...</div>}
        {!loading && missions.length === 0 && <div className="text-dim small">Vazifalar topilmadi.</div>}
        <div className="col">
          {missions.map((m) => (
            <div key={m.id} className={`mission ${m.done ? 'done' : ''}`}>
              <span className="icon">{m.type === 'boss' ? '⚔️' : '💪'}</span>
              <div className="body">
                <div className="title">{m.label}</div>
                <div className="sub">{m.progress} / {m.target} · +{m.bonus_xp} XP</div>
                <div className="progress">
                  <div className="progress-fill" style={{ width: `${(m.progress / m.target) * 100}%` }} />
                </div>
              </div>
              {m.done && <span className="badge badge-green">✓ Tayyor</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
