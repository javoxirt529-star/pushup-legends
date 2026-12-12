import { supabase } from './supabase';

const DB_NAME = 'pushup-legends';
const STORE = 'pending_reps';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB yo\'q'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

export interface QueuedRep {
  id: string;
  reps: number;
  boss_id: number | null;
  session_id: string | null;
  ts: string;
}

export async function queueRep(rep: Omit<QueuedRep, 'id' | 'ts'>): Promise<void> {
  try {
    const db = await openDB();
    const item: QueuedRep = {
      ...rep,
      id: crypto.randomUUID(),
      ts: new Date().toISOString()
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).add(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // fall back to localStorage if IndexedDB unavailable
    const arr = readLocal();
    arr.push({ ...rep, id: crypto.randomUUID(), ts: new Date().toISOString() });
    writeLocal(arr);
  }
}

export async function getAllPending(): Promise<QueuedRep[]> {
  try {
    const db = await openDB();
    return await new Promise<QueuedRep[]>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result as QueuedRep[]);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readLocal();
  }
}

export async function clearPending(): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    writeLocal([]);
  }
  localStorage.removeItem('pl_pending_count');
}

export async function pendingCount(): Promise<number> {
  const all = await getAllPending();
  return all.length;
}

// ---------- localStorage fallback ----------
const LS_KEY = 'pl_pending_reps';
function readLocal(): QueuedRep[] {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || '[]') as QueuedRep[];
  } catch {
    return [];
  }
}
function writeLocal(arr: QueuedRep[]): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(arr));
  } catch {
    // ignore quota errors
  }
}

// ---------- connectivity ----------
export function isOnline(): boolean {
  return typeof navigator !== 'undefined' ? navigator.onLine : true;
}

export function onConnectivityChange(cb: (online: boolean) => void): () => void {
  const on = () => cb(true);
  const off = () => cb(false);
  window.addEventListener('online', on);
  window.addEventListener('offline', off);
  return () => {
    window.removeEventListener('online', on);
    window.removeEventListener('offline', off);
  };
}

// ---------- record rep (online or queue) ----------
export interface RepResult {
  xp: number;
  pushups: number;
  level: number;
  old_level: number;
  leveled_up: boolean;
  boss_defeated: boolean;
  boss_id: number | null;
  boss_xp: number;
  boss_hp: number;
  session_reps: number;
  streak: number;
  bonus_xp: number;
  offline: boolean;
  time_expired: boolean;
  currency: number;
  error?: string;
}

const OFFLINE_PLACEHOLDER: RepResult = {
  xp: 5,
  pushups: 1,
  level: 0,
  old_level: 0,
  leveled_up: false,
  boss_defeated: false,
  boss_id: null,
  boss_xp: 0,
  boss_hp: 0,
  session_reps: 0,
  streak: 0,
  bonus_xp: 0,
  offline: true,
  time_expired: false,
  currency: 0
};

export async function recordRep(opts: { bossId?: number | null; sessionId?: string | null } = {}): Promise<RepResult> {
  const bossId = opts.bossId ?? null;
  const sessionId = opts.sessionId ?? null;

  if (!isOnline()) {
    await queueRep({ reps: 1, boss_id: bossId, session_id: sessionId });
    return { ...OFFLINE_PLACEHOLDER, boss_id: bossId };
  }

  try {
    const { data, error } = await supabase.rpc('record_rep', {
      p_boss_id: bossId,
      p_session_id: sessionId
    });
    if (error || !data) {
      await queueRep({ reps: 1, boss_id: bossId, session_id: sessionId });
      return { ...OFFLINE_PLACEHOLDER, boss_id: bossId, error: error?.message };
    }
    const d = data as Record<string, unknown>;
    return {
      xp: Number(d.xp ?? 0),
      pushups: Number(d.pushups ?? 0),
      level: Number(d.level ?? 0),
      old_level: Number(d.old_level ?? 0),
      leveled_up: Boolean(d.leveled_up),
      boss_defeated: Boolean(d.boss_defeated),
      boss_id: (d.boss_id as number | null) ?? null,
      boss_xp: Number(d.boss_xp ?? 0),
      boss_hp: Number(d.boss_hp ?? 0),
      session_reps: Number(d.session_reps ?? 0),
      streak: Number(d.streak ?? 0),
      bonus_xp: Number(d.bonus_xp ?? 0),
      offline: false,
      time_expired: Boolean(d.time_expired),
      currency: Number(d.currency ?? 0)
    };
  } catch {
    await queueRep({ reps: 1, boss_id: bossId, session_id: sessionId });
    return { ...OFFLINE_PLACEHOLDER, boss_id: bossId };
  }
}

// ---------- sync pending batch ----------
export interface SyncResult {
  accepted: number;
  rejected: number;
  xp_gained: number;
  level: number;
}

export async function syncPending(): Promise<SyncResult | null> {
  const pending = await getAllPending();
  if (pending.length === 0) return null;
  const batch = pending.map((p) => ({
    reps: p.reps,
    boss_id: p.boss_id,
    session_id: p.session_id,
    ts: p.ts
  }));
  const { data, error } = await supabase.rpc('sync_offline_reps', { p_batch: batch });
  if (error || !data) return null;
  await clearPending();
  const d = data as Record<string, unknown>;
  return {
    accepted: Number(d.accepted ?? 0),
    rejected: Number(d.rejected ?? 0),
    xp_gained: Number(d.xp_gained ?? 0),
    level: Number(d.level ?? 0)
  };
}
