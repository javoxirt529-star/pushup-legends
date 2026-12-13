import { useEffect, useState } from 'react';
import type { Profile } from '../App';
import { supabase } from '../lib/supabase';
import { EmptyState } from '../components/EmptyState';

interface Props {
  profile: Profile;
}

interface LBRow {
  username: string;
  xp: number;
  level: number;
}

export function Ranking({ profile }: Props) {
  const [tab, setTab] = useState<'all' | 'weekly'>('all');
  const [rows, setRows] = useState<LBRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    supabase
      .rpc('get_leaderboard', { p_period: tab })
      .then(({ data }) => {
        setRows((data as LBRow[] | null) ?? []);
        setLoading(false);
      });
  }, [tab]);

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-title">📊 Reyting</div>
        <div className="page-sub">Eng kuchli 50 jangchi.</div>
      </div>

      <div className="tabs">
        <button className={`tab ${tab === 'all' ? 'active' : ''}`} onClick={() => setTab('all')}>Umumiy</button>
        <button className={`tab ${tab === 'weekly' ? 'active' : ''}`} onClick={() => setTab('weekly')}>Haftalik</button>
      </div>

      <div className="card">
        {loading && (
          <div className="col">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="lb-row">
                <div className="skeleton" style={{ width: 28, height: 18, borderRadius: 4 }} />
                <div className="skeleton" style={{ width: '40%', height: 16, borderRadius: 4 }} />
                <div className="skeleton" style={{ width: 50, height: 16, borderRadius: 4, marginLeft: 'auto' }} />
                <div className="skeleton" style={{ width: 40, height: 14, borderRadius: 4 }} />
              </div>
            ))}
          </div>
        )}
        {!loading && rows.length === 0 && (
          <EmptyState emoji="📊" title="Reyting bo'sh" sub="Hozircha ma'lumot yo'q. Push-up qiling va ro'yxatga kiring!" />
        )}
          {!loading && rows.map((r, i) => {
          const rankClass = i === 0 ? 'top1' : i === 1 ? 'top2' : i === 2 ? 'top3' : '';
          const me = r.username === profile.username;
          return (
            <div key={r.username} className={`lb-row ${me ? 'me' : ''}`}>
              <span className={`lb-rank ${rankClass}`}>{i + 1}</span>
              <span className="lb-user">{r.username}{me && <span className="badge badge-muted" style={{ marginLeft: 8 }}>Siz</span>}</span>
              <span className="lb-xp">{r.xp.toLocaleString()} XP</span>
              <span className="lb-level">{r.level}-daraja</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
