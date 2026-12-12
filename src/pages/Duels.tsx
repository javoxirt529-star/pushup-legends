import { useEffect, useRef, useState } from 'react';
import type { Profile } from '../App';
import { supabase } from '../lib/supabase';
import { Camera } from '../Camera';
import { useToast } from '../components/Toast';

interface Props {
  profile: Profile;
}

interface DuelPlayer {
  user_id: string;
  username: string;
  reps: number;
  finished_at: string | null;
}

interface DuelInfo {
  id: string;
  code: string;
  target_reps: number;
  status: string;
  created_by: string;
  winner_id: string | null;
}

interface DuelState {
  duel: DuelInfo;
  players: DuelPlayer[];
}

type View = 'menu' | 'room';

export function Duels({ profile }: Props) {
  const toast = useToast();
  const [view, setView] = useState<View>('menu');
  const [duelId, setDuelId] = useState<string | null>(null);
  const [state, setState] = useState<DuelState | null>(null);
  const [target, setTarget] = useState<number>(20);
  const [joinCode, setJoinCode] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [presence, setPresence] = useState<number>(1);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const presRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const duel = state?.duel;
  const players = state?.players ?? [];
  const status = duel?.status ?? 'waiting';
  const isCreator = duel?.created_by === profile.id;
  const me = players.find((p) => p.user_id === profile.id);
  const myReps = me?.reps ?? 0;
  const winnerId = duel?.winner_id ?? null;

  async function fetchState(id: string) {
    const { data } = await supabase.rpc('get_duel_state', { p_duel_id: id });
    if (data) setState(data as DuelState);
  }

  // subscribe to realtime + presence
  useEffect(() => {
    if (!duelId) return;
    fetchState(duelId);

    const ch = supabase
      .channel(`duel-${duelId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'duel_players', filter: `duel_id=eq.${duelId}` },
        () => fetchState(duelId)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'duels', filter: `id=eq.${duelId}` },
        () => fetchState(duelId)
      )
      .subscribe();
    channelRef.current = ch;

    const pres = supabase.channel(`presence-${duelId}`);
    pres
      .on('presence', { event: 'sync' }, () => {
        const st = pres.presenceState();
        setPresence(Object.keys(st).length);
      })
      .subscribe(async (s) => {
        if (s === 'SUBSCRIBED') {
          await pres.track({ user_id: profile.id, username: profile.username });
        }
      });
    presRef.current = pres;

    return () => {
      supabase.removeChannel(ch);
      supabase.removeChannel(pres);
      channelRef.current = null;
      presRef.current = null;
    };
  }, [duelId, profile.id, profile.username]);

  // countdown -> start
  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      setCountdown(null);
      if (duelId && isCreator) {
        supabase.rpc('start_duel', { p_duel_id: duelId }).then(() => fetchState(duelId));
      }
      return;
    }
    const t = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [countdown, duelId, isCreator]);

  function handleStart() {
    setCountdown(3);
  }

  async function handleCreate() {
    setBusy(true);
    const { data, error } = await supabase.rpc('create_duel', {
      p_target_reps: target,
      p_boss_id: null
    });
    setBusy(false);
    if (error || !data) {
      toast('Xona yaratilmadi', 'error');
      return;
    }
    const d = data as { duel_id: string; code: string };
    setDuelId(d.duel_id);
    setView('room');
  }

  async function handleJoin() {
    const code = joinCode.trim().toUpperCase();
    if (code.length !== 6) {
      toast('Kod 6 ta harfdan iborat bo\'lishi kerak', 'error');
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.rpc('join_duel', { p_code: code });
    setBusy(false);
    if (error) {
      const msg = (error.message || '').includes('no_duel')
        ? 'Bunday duel topilmadi'
        : (error.message || '').includes('not_waiting')
        ? 'Duel allaqachon boshlangan'
        : (error.message || '').includes('full')
        ? 'Xona to\'la'
        : (error.message || '').includes('already_in')
        ? 'Siz allaqachon xonadasiz'
        : 'Qo\'shilish amalga oshmadi';
      toast(msg, 'error');
      return;
    }
    const d = data as { duel_id: string; code: string };
    setDuelId(d.duel_id);
    setJoinCode('');
    setView('room');
  }

  async function handlePushup() {
    if (!duelId || status !== 'live') return;
    const { data, error } = await supabase.rpc('duel_rep', { p_duel_id: duelId });
    if (error) return;
    const d = data as { reps: number; target: number; won: boolean };
    if (d.won) {
      toast('G\'ALABA! Siz yutdingiz! +100 XP bonus', 'success', '🏆');
    }
    fetchState(duelId);
  }

  function handleLeave() {
    setDuelId(null);
    setState(null);
    setView('menu');
    setCountdown(null);
  }

  if (view === 'room' && duel) {
    const finished = status === 'finished';
    const iWon = winnerId === profile.id;
    return (
      <div className="page">
        <div className="page-head">
          <button className="btn btn-ghost btn-sm" onClick={handleLeave}>← Chiqish</button>
          <div className="page-title mt-12">🤝 Duel xonasi</div>
          <div className="page-sub">Kod: <b className="text-orange" style={{ letterSpacing: 3 }}>{duel.code}</b> · Maqsad: {duel.target_reps} rep · <span className="presence">onlayn: {presence}</span></div>
        </div>

        {countdown !== null && (
          <div className="card text-center" style={{ padding: 30 }}>
            <div className="counter-big glow-pulse">{countdown === 0 ? 'BOSHQA!' : countdown}</div>
          </div>
        )}

        {finished && (
          <div className={`alert ${iWon ? 'alert-success' : 'alert-info'} text-center`} style={{ fontSize: 18 }}>
            {iWon ? '🏆 SIZ YUTDINGIZ! +100 XP' : winnerId ? '😭 Afsus, siz yutqazdingiz' : 'Duel yakunlandi'}
          </div>
        )}

        <div className="card mb-18">
          <div className="card-title"><span>👥</span> Ishtirokchilar ({players.length})</div>
          <div className="col">
            {players.map((p) => {
              const pct = Math.min(100, (p.reps / duel.target_reps) * 100);
              const isMe = p.user_id === profile.id;
              return (
                <div key={p.user_id} className="duel-progress">
                  <div className="duel-player">
                    <span className="name">@{p.username}{isMe && <span className="badge badge-muted" style={{ marginLeft: 8 }}>Siz</span>}{p.finished_at && <span className="badge badge-green" style={{ marginLeft: 8 }}>✓ Yakunladi</span>}</span>
                    <span className="reps">{p.reps} / {duel.target_reps}</span>
                  </div>
                  <div className="duel-bar"><div className="duel-bar-fill" style={{ width: `${pct}%` }} /></div>
                </div>
              );
            })}
            {players.length < 2 && (
              <div className="text-dim small text-center" style={{ padding: 12 }}>
                Raqib kutulmoqda. Kodni ulashing: <b className="text-orange">{duel.code}</b>
              </div>
            )}
          </div>
        </div>

        {status === 'waiting' && (
          <div className="card text-center">
            {isCreator ? (
              <button className="btn btn-primary btn-lg btn-block" disabled={players.length < 2} onClick={handleStart}>
                {players.length < 2 ? 'Raqib kutilmoqda...' : 'BOSHLASH ⚔️'}
              </button>
            ) : (
              <div className="text-dim">Yaratuvchi duelni boshlashini kuting...</div>
            )}
          </div>
        )}

        {status === 'live' && !finished && (
          <div className="card">
            <Camera onPushup={handlePushup} />
            <div className="card mt-18 text-center">
              <div className="text-dim small">Sizning pushingiz</div>
              <div className="counter-big">{myReps}</div>
            </div>
          </div>
        )}

        {finished && (
          <button className="btn btn-primary btn-block" onClick={handleLeave}>Yangi duel</button>
        )}
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-title">🤝 Duellar</div>
        <div className="page-sub">Online raqibingiz bilan push-up poygasi.</div>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-title"><span>⚔️</span> Yangi duel yaratish</div>
          <label className="field" style={{ display: 'block' }}>
            <div className="label" style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-dim)', marginBottom: 7 }}>Maqsad (rep)</div>
            <div className="row wrap">
              {[10, 20, 30, 50].map((n) => (
                <button
                  key={n}
                  className={`btn btn-sm ${target === n ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setTarget(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          </label>
          <button className="btn btn-primary btn-block" disabled={busy} onClick={handleCreate}>
            {busy ? 'Yaratilmoqda...' : 'XONA YARATISH'}
          </button>
        </div>

        <div className="card">
          <div className="card-title"><span>🔑</span> Kod bilan qo\'shilish</div>
          <div className="field">
            <input
              className="input code-input"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
              placeholder="ABC123"
              maxLength={6}
            />
          </div>
          <button className="btn btn-primary btn-block" disabled={busy || joinCode.length !== 6} onClick={handleJoin}>
            {busy ? 'Qo\'shilmoqda...' : 'QO\'SHILISH'}
          </button>
          <div className="hint mt-12">Do\'stingizdan 6 xarfli duel kodini so\'rang.</div>
        </div>
      </div>

      <div className="card mt-18 text-center">
        <div className="text-dim small">
          Duel g\'olibi <b className="text-orange">+100 XP</b> bonus oladi (server tomonidan).<br />
          Duel repingiz profilingizga qo\'shilmaydi — faqat poyga uchun.
        </div>
      </div>
    </div>
  );
}
