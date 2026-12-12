import type { Boss } from '../levels';
import { isBossUnlocked } from '../levels';

interface Props {
  boss: Boss;
  completed: boolean;
  level: number;
  onClick?: () => void;
}

export function BossCard({ boss, completed, level, onClick }: Props) {
  const unlocked = isBossUnlocked(boss, level);
  return (
    <button
      className={`card boss-card hoverable ${!unlocked ? 'locked' : ''} ${completed ? 'completed' : ''}`}
      onClick={onClick}
      disabled={!unlocked}
    >
      {!unlocked && <span className="lock">🔒</span>}
      <div className="emoji">{boss.emoji}</div>
      <div className="name">{boss.name}</div>
      {unlocked ? (
        <>
          <div className="meta">
            <span>HP {boss.hp}</span>
            <span>+{boss.xp} XP</span>
          </div>
          <div className="hpbar">
            <div className="hpbar-fill" style={{ width: completed ? '100%' : '0%' }} />
          </div>
        </>
      ) : (
        <div className="lock-label">LEVEL {boss.unlockLevel} KERAK</div>
      )}
    </button>
  );
}