import type { Boss } from '../levels';
import { isBossUnlocked, getDifficulty } from '../levels';

interface Props {
  boss: Boss;
  completed: boolean;
  level: number;
  onClick?: () => void;
}

export function BossCard({ boss, completed, level, onClick }: Props) {
  const unlocked = isBossUnlocked(boss, level);
  const diff = getDifficulty(boss.difficulty);
  return (
    <button
      className={`card boss-card hoverable ${!unlocked ? 'locked' : ''} ${completed ? 'completed' : ''}`}
      onClick={onClick}
      disabled={!unlocked}
    >
      {!unlocked && <span className="lock">🔒</span>}
      <div className="emoji">{boss.emoji}</div>
      <div className="name">{boss.name}</div>
      <div className="text-center" style={{ marginBottom: 8 }}>
        <span className="diff-badge" style={{ color: diff.color }}>{diff.label}</span>
      </div>
      {unlocked ? (
        <>
          <div className="meta">
            <span>HP {boss.hp}</span>
            <span>⏱ {boss.timeLimit}s</span>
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
