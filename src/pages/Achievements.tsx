import { useEffect, useState } from 'react';
import type { Profile } from '../App';
import { fetchUserAchievements } from '../lib/data';
import { ACHIEVEMENTS } from '../achievements';

interface Props {
  profile: Profile;
}

export function Achievements({ profile: _profile }: Props) {
  const [achIds, setAchIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUserAchievements().then((a) => {
      setAchIds(a);
      setLoading(false);
    });
  }, []);

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-title">🏆 Yutuqlar</div>
        <div className="page-sub">{achIds.length} / {ACHIEVEMENTS.length} ochilgan</div>
      </div>
      <div className="card">
        {loading && <div className="text-dim small">Yuklanmoqda...</div>}
        <div className="ach-grid">
          {ACHIEVEMENTS.map((a) => (
            <div key={a.id} className={`ach ${achIds.includes(a.id) ? '' : 'locked'}`}>
              <span className="emoji">{a.emoji}</span>
              <span className="title">{a.title}</span>
              {achIds.includes(a.id)
                ? <span className="badge badge-green tiny">✓ Ochiq</span>
                : <span className="badge badge-muted tiny">🔒 Yopiq</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
