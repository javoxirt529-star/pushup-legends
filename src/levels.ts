export const MAX_LEVEL = 50;
export const PUSHUP_XP = 5;

export function xpToNext(level: number): number {
  return 100 + (level - 1) * 50;
}

export function totalXpForLevel(level: number): number {
  const n = level - 1;
  return 100 * n + 25 * n * (n - 1);
}

export interface LevelInfo {
  level: number;
  current: number;
  needed: number;
  progress: number;
  maxed: boolean;
}

export function getLevelInfo(xp: number): LevelInfo {
  let level = 1;
  while (level < MAX_LEVEL && xp >= totalXpForLevel(level + 1)) {
    level++;
  }
  const maxed = level >= MAX_LEVEL;
  const needed = xpToNext(level);
  const base = totalXpForLevel(level);
  const current = maxed ? needed : Math.max(0, xp - base);
  const progress = maxed ? 100 : Math.min(100, (current / needed) * 100);
  return { level, current, needed, progress, maxed };
}

export interface Rank {
  title: string;
  icon: string;
}

interface RankDef {
  minLevel: number;
  title: string;
  icon: string;
}

const RANKS: RankDef[] = [
  { minLevel: 1, title: 'YANGI JANGCHI', icon: '🥉' },
  { minLevel: 5, title: 'JANGCHI', icon: '⚔️' },
  { minLevel: 10, title: 'KUCHLI JANGCHI', icon: '🔥' },
  { minLevel: 15, title: 'USTA', icon: '🎯' },
  { minLevel: 20, title: 'QAHRAMON', icon: '🏆' },
  { minLevel: 25, title: 'CHEMPION', icon: '👑' },
  { minLevel: 30, title: 'AFSONAVIY', icon: '🌟' },
  { minLevel: 35, title: 'TITAN', icon: '💪' },
  { minLevel: 40, title: 'USTOZ', icon: '🧙' },
  { minLevel: 45, title: 'SHOH', icon: '🦅' },
  { minLevel: 50, title: 'PUSHUP LEGEND', icon: '🐉' }
];

export function getRank(level: number): Rank {
  let chosen: RankDef = RANKS[0];
  for (const r of RANKS) {
    if (level >= r.minLevel) chosen = r;
  }
  return { title: chosen.title, icon: chosen.icon };
}

export interface Boss {
  id: number;
  name: string;
  hp: number;
  xp: number;
  unlockLevel: number;
  emoji: string;
}

export const BOSSES: Boss[] = [
  { id: 1, name: 'SOYA', hp: 10, xp: 100, unlockLevel: 1, emoji: '🌑' },
  { id: 2, name: 'SKELET', hp: 15, xp: 150, unlockLevel: 3, emoji: '💀' },
  { id: 3, name: 'TEMIR DEV', hp: 25, xp: 250, unlockLevel: 5, emoji: '🗿' },
  { id: 4, name: 'ZOMBI KING', hp: 30, xp: 350, unlockLevel: 8, emoji: '🧟' },
  { id: 5, name: 'AFSONAVIY JANGCHI', hp: 40, xp: 500, unlockLevel: 12, emoji: '⚔️' },
  { id: 6, name: 'OLOV AJDARHO', hp: 50, xp: 700, unlockLevel: 16, emoji: '🐉' },
  { id: 7, name: 'MUZ SHOHI', hp: 60, xp: 900, unlockLevel: 20, emoji: '❄️' },
  { id: 8, name: "QORONG'I SEHRGAR", hp: 70, xp: 1200, unlockLevel: 25, emoji: '🔮' },
  { id: 9, name: 'TITAN', hp: 80, xp: 1600, unlockLevel: 30, emoji: '💪' },
  { id: 10, name: 'JAHANNAM LORDI', hp: 90, xp: 2200, unlockLevel: 36, emoji: '🔥' },
  { id: 11, name: 'XUDOLAR QOTILI', hp: 100, xp: 3000, unlockLevel: 42, emoji: '⚡' },
  { id: 12, name: 'ULTIMATE BOSS', hp: 120, xp: 5000, unlockLevel: 50, emoji: '👑' }
];

export function getBoss(id: number): Boss | undefined {
  return BOSSES.find((b) => b.id === id);
}

export function isBossUnlocked(boss: Boss, level: number): boolean {
  return level >= boss.unlockLevel;
}
