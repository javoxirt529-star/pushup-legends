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

export type Difficulty = 'Oson' | "O'rta" | 'Qiyin' | 'Ekstremal' | 'Afsona';

export interface DifficultyInfo {
  label: Difficulty;
  color: string;
  order: number;
}

const DIFFICULTY_MAP: Record<Difficulty, DifficultyInfo> = {
  Oson: { label: 'Oson', color: '#4ade80', order: 0 },
  "O'rta": { label: "O'rta", color: '#facc15', order: 1 },
  Qiyin: { label: 'Qiyin', color: '#fb923c', order: 2 },
  Ekstremal: { label: 'Ekstremal', color: '#f43f5e', order: 3 },
  Afsona: { label: 'Afsona', color: '#a78bfa', order: 4 }
};

export function getDifficulty(d: Difficulty): DifficultyInfo {
  return DIFFICULTY_MAP[d] ?? DIFFICULTY_MAP['Oson'];
}

export const DIFFICULTIES: Difficulty[] = ['Oson', "O'rta", 'Qiyin', 'Ekstremal', 'Afsona'];

export interface Boss {
  id: number;
  name: string;
  hp: number;
  xp: number;
  unlockLevel: number;
  emoji: string;
  difficulty: Difficulty;
  lore: string;
  timeLimit: number;
  reward: number;
}

export const BOSSES: Boss[] = [
  { id: 1, name: 'SOYA', hp: 10, xp: 100, unlockLevel: 1, emoji: '🌑', difficulty: 'Oson', lore: 'Tundagi birinchi soya. Zaif, lekin ehtiyot bo\'l.', timeLimit: 90, reward: 5 },
  { id: 13, name: 'KURAKCHI', hp: 12, xp: 120, unlockLevel: 2, emoji: '🍂', difficulty: 'Oson', lore: 'Tushdagi kurakchi. Yengil dushman.', timeLimit: 90, reward: 6 },
  { id: 2, name: 'SKELET', hp: 15, xp: 150, unlockLevel: 3, emoji: '💀', difficulty: 'Oson', lore: 'Suyaklar qichqiradi. Tez harakat qil.', timeLimit: 85, reward: 8 },
  { id: 14, name: 'TUZ JANGCHISI', hp: 18, xp: 170, unlockLevel: 4, emoji: '🧂', difficulty: 'Oson', lore: 'Tuzdan yasalgan jangchi. Suvdan qo\'rq.', timeLimit: 85, reward: 9 },
  { id: 3, name: 'TEMIR DEV', hp: 25, xp: 250, unlockLevel: 5, emoji: '🗿', difficulty: "O'rta", lore: 'Temir tanasi og\'ir, lekin sekin.', timeLimit: 80, reward: 14 },
  { id: 15, name: 'LOY GOLEMI', hp: 22, xp: 220, unlockLevel: 6, emoji: '🟤', difficulty: 'Oson', lore: 'Loy tanasi qattiq, lekin mo\'rt.', timeLimit: 82, reward: 11 },
  { id: 16, name: "BUG' SHOHI", hp: 24, xp: 230, unlockLevel: 7, emoji: '💨', difficulty: 'Oson', lore: 'Tuman ichida yashiringan shoh.', timeLimit: 80, reward: 12 },
  { id: 4, name: 'ZOMBI KING', hp: 30, xp: 350, unlockLevel: 8, emoji: '🧟', difficulty: "O'rta", lore: 'Marotilgan podshoh. Yoqimsiz hid.', timeLimit: 75, reward: 18 },
  { id: 17, name: "O'RMON RUHI", hp: 28, xp: 300, unlockLevel: 9, emoji: '🌲', difficulty: "O'rta", lore: 'O\'rmon chuqurligidan kelgan ruh.', timeLimit: 78, reward: 16 },
  { id: 18, name: 'QORA SHER', hp: 32, xp: 380, unlockLevel: 10, emoji: '🦁', difficulty: "O'rta", lore: 'Junglining qora sheri. Tez va jirkang.', timeLimit: 75, reward: 20 },
  { id: 19, name: 'JINS SEHRGAR', hp: 35, xp: 420, unlockLevel: 11, emoji: '🔵', difficulty: "O'rta", lore: 'Jinsdan kuch oluvchi sehrli jonzot.', timeLimit: 72, reward: 22 },
  { id: 5, name: 'AFSONAVIY JANGCHI', hp: 40, xp: 500, unlockLevel: 12, emoji: '⚔️', difficulty: "O'rta", lore: 'Bir paytlar afsona, endi xira.', timeLimit: 70, reward: 25 },
  { id: 20, name: 'TOSH MAKBARASI', hp: 42, xp: 560, unlockLevel: 14, emoji: '🏔️', difficulty: "O'rta", lore: 'Tosh ichida uxlayotgan azaliy.', timeLimit: 70, reward: 28 },
  { id: 21, name: 'SUVIQ JON', hp: 45, xp: 600, unlockLevel: 15, emoji: '💧', difficulty: "O'rta", lore: 'Suvqon jonzot. Leydan chiqadi.', timeLimit: 68, reward: 30 },
  { id: 6, name: 'OLOV AJDARHO', hp: 50, xp: 700, unlockLevel: 16, emoji: '🐉', difficulty: 'Qiyin', lore: 'Olqova aylangan. Nafasi kuydiradi.', timeLimit: 70, reward: 35 },
  { id: 22, name: 'AZHDARHO', hp: 52, xp: 780, unlockLevel: 18, emoji: '🐲', difficulty: 'Qiyin', lore: 'Yetti boshli ajdarho.', timeLimit: 65, reward: 40 },
  { id: 23, name: 'BUYABITIKCHI', hp: 55, xp: 850, unlockLevel: 19, emoji: '🕷️', difficulty: 'Qiyin', lore: 'Bitta ko\'zi yopilgan dev.', timeLimit: 62, reward: 44 },
  { id: 7, name: 'MUZ SHOHI', hp: 60, xp: 900, unlockLevel: 20, emoji: '❄️', difficulty: 'Qiyin', lore: 'Muzliklarda hukmron. So\'vgini muzlatadi.', timeLimit: 65, reward: 45 },
  { id: 24, name: 'QON SHERI', hp: 63, xp: 1000, unlockLevel: 22, emoji: '🩸', difficulty: 'Qiyin', lore: 'Qon ichgan sher. G\'azabi qaynar.', timeLimit: 60, reward: 52 },
  { id: 25, name: 'ABYUS DEV', hp: 68, xp: 1100, unlockLevel: 24, emoji: '⬛', difficulty: 'Qiyin', lore: 'Abys chuqurligidan kelgan dev.', timeLimit: 58, reward: 58 },
  { id: 8, name: "QORONG'I SEHRGAR", hp: 70, xp: 1200, unlockLevel: 25, emoji: '🔮', difficulty: 'Qiyin', lore: 'Zulmatdan kuch oladi.', timeLimit: 60, reward: 60 },
  { id: 26, name: 'SAYYORA VOYASI', hp: 75, xp: 1400, unlockLevel: 28, emoji: '🪐', difficulty: 'Ekstremal', lore: 'Halok bo\'lgan sayyora ruhi.', timeLimit: 55, reward: 72 },
  { id: 9, name: 'TITAN', hp: 80, xp: 1600, unlockLevel: 30, emoji: '💪', difficulty: 'Ekstremal', lore: 'Koloss hajmli. Yerga yaqin turing.', timeLimit: 60, reward: 80 },
  { id: 27, name: 'VAQT KOHI', hp: 82, xp: 1700, unlockLevel: 32, emoji: '⏳', difficulty: 'Ekstremal', lore: 'Vaqt bo\'g\'inini boshqaradi.', timeLimit: 55, reward: 88 },
  { id: 28, name: 'KOHLING KOHI', hp: 85, xp: 1900, unlockLevel: 34, emoji: '🌌', difficulty: 'Ekstremal', lore: 'Soha bilan bir xil kuch.', timeLimit: 52, reward: 95 },
  { id: 10, name: 'JAHANNAM LORDI', hp: 90, xp: 2200, unlockLevel: 36, emoji: '🔥', difficulty: 'Ekstremal', lore: 'Do\'zax ostonasidan kelgan.', timeLimit: 55, reward: 110 },
  { id: 29, name: 'AFSONA QORI', hp: 95, xp: 2600, unlockLevel: 40, emoji: '🌠', difficulty: 'Afsona', lore: 'Uzoq galaktikadan kelgan.', timeLimit: 50, reward: 130 },
  { id: 11, name: 'XUDOLAR QOTILI', hp: 100, xp: 3000, unlockLevel: 42, emoji: '⚡', difficulty: 'Afsona', lore: 'Xudolarni yo\'qotgan qotil.', timeLimit: 50, reward: 150 },
  { id: 30, name: 'KOHI AFSONA', hp: 108, xp: 3600, unlockLevel: 46, emoji: '🏆', difficulty: 'Afsona', lore: 'Afsonalar afsonasi.', timeLimit: 48, reward: 180 },
  { id: 12, name: 'ULTIMATE BOSS', hp: 120, xp: 5000, unlockLevel: 50, emoji: '👑', difficulty: 'Afsona', lore: 'Barcha afsonalarning oxiri.', timeLimit: 45, reward: 200 }
];

export function getBoss(id: number): Boss | undefined {
  return BOSSES.find((b) => b.id === id);
}

export function isBossUnlocked(boss: Boss, level: number): boolean {
  return level >= boss.unlockLevel;
}

export function bossesByDifficulty(diff: Difficulty): Boss[] {
  return BOSSES.filter((b) => b.difficulty === diff);
}
