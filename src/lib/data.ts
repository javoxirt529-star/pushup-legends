import { supabase } from './supabase';

export interface DailyMission {
  id: number;
  type: string;
  target: number;
  bonus_xp: number;
  label: string;
  progress: number;
  done: boolean;
}

interface MissionRow {
  id: number;
  type: string;
  target: number;
  bonus_xp: number;
  label: string;
}

interface DPRow {
  pushups: number;
  bosses_defeated: number;
}

export async function fetchDailyMissions(): Promise<DailyMission[]> {
  const today = new Date().toISOString().slice(0, 10);
  const [cfgRes, dpRes] = await Promise.all([
    supabase.from('mission_config').select('*').order('id'),
    supabase.from('daily_progress').select('pushups, bosses_defeated').eq('day', today).maybeSingle()
  ]);
  const cfg = (cfgRes.data as MissionRow[] | null) ?? [];
  const dp = dpRes.data as DPRow | null;
  const pushups = dp?.pushups ?? 0;
  const bosses = dp?.bosses_defeated ?? 0;
  return cfg.map((m) => {
    const cur = m.type === 'pushups' ? pushups : bosses;
    return {
      id: m.id,
      type: m.type,
      target: m.target,
      bonus_xp: m.bonus_xp,
      label: m.label,
      progress: Math.min(cur, m.target),
      done: cur >= m.target
    };
  });
}

export async function fetchUserAchievements(): Promise<string[]> {
  const { data } = await supabase.from('user_achievements').select('achievement_id');
  const rows = (data as { achievement_id: string }[] | null) ?? [];
  return rows.map((r) => r.achievement_id);
}
