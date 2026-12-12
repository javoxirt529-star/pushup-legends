import { useEffect, useRef, useState } from 'react';
import type { Profile } from '../App';
import { supabase } from '../lib/supabase';
import { Camera } from '../Camera';
import { useToast } from '../components/Toast';

interface Props {
  profile: Profile;
  onCurrencyGain: (n: number) => void;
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
  time_limit_seconds: number | null;
  status: string;
  created_by: string;
  winner_id: string | null;
}

interface DuelState {
  duel: DuelInfo;
  players: DuelPlayer[];
  remaining: number | null;
}

type View = 'menu' | 'room';

const TIME_OPTIONS: { label: string; value: number | null }[] = [
  { label: '30s', value: 30 },
  { label: '1 daq', value: 60 },
  { label: '2 daq', value: 120 },
  { label: '5 daq', value: 300 },
  { label: 'Cheksiz', value: null }
];

export function Duels({ profile, onCurrencyGain }: Props) {
  const toast = useToast();
  const [view, setView] = useState<View>('menu');
  const [duelId, setDuelId] = useState<string | null>(null);
  const [state, setState] = useState<DuelState | null>(null);
  const [targetInput, setTargetInput] = useState<string>('20');
  const [timeLimit, setTimeLimit] = useState<number | null>(60);
  const [joinCode, setJoinCode] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [presence, setPresence] = useState<number>(1);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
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
    if (data) {
      const s = data as DuelState;
      setState(s);
      if (s.remaining !== null && s.remaining !== undefined) setTimeLeft(s.remaining);
    }
  }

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

  // local countdown tick
  useEffect(() => {
    if (timeLeft === null || status !== 'live') return;
    const iv = setInterval(() => {
      setTimeLeft((t) => {
        if (t === null) return null;
        if (t <= 1) {
          if (duelId) supabase.rpc('finish_duel', { p_duel_id: duelId }).then(() => fetchState(duelId));
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [timeLeft, status, duelId]);

  // start countdown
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
    const t = Math.max(5, Math.min(500, parseInt(targetInput || '0', 10) || 0));
    if (t < 5 || t > 500) {
      toast('Maqsad 5 dan 500 gacha bo\'lishi kerak', 'error');
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.rpc('create_duel', {
      p_target_reps: t,
      p_time_limit_seconds: timeLimit,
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
    const d = data as { reps: number; target: number; won: boolean; currency?: number; expired?: boolean };
    if (d.won) {
      toast('G\'ALABA! Siz yutdingiz! +100 XP', 'success', '🏆');
      if (d.currency && d.currency > 0) {
        onCurrencyGain(d.currency);
        toast(`+${d.currency} YADRO`, 'success', '💎');
      }
    }
    fetchState(duelId);
  }

  function handleLeave() {
    setDuelId(null);
    setState(null);
    setView('menu');
    setCountdown(null);
    setTimeLeft(null);
  }

  if (view === 'room' && duel) {
    const finished = status === 'finished';
    const iWon = winnerId === profile.id;
    const tl = duel.time_limit_seconds;
    const showTimer = status === 'live' && tl !== null && timeLeft !== null;
    const warn = showTimer && timeLeft <= 10;
    const mm = timeLeft !== null ? Math.floor(timeLeft / 60) : 0;
    const ss = timeLeft !== null ? String(timeLeft % 60).padStart(2, '0') : '00';
    return (
      <div className="page">
        <div className="page-head">
          <button className="btn btn-ghost btn-sm" onClick={handleLeave}>← Chiqish</button>
          <div className="page-title mt-12">🤝 Duel xonasi</div>
          <div className="page-sub">
            Kod: <b className="text-orange" style={{ letterSpacing: 3 }}>{duel.code}</b> · Maqsad: {duel.target_reps} rep
            {tl ? ` · Vaqt: ${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}` : ' · Cheksiz'} · <span className="presence">onlayn: {presence}</span>
          </div>
        </div>

        {countdown !== null && (
          <div className="card text-center" style={{ padding: 30 }}>
            <div className="counter-big glow-pulse">{countdown === 0 ? 'BOSHQA!' : countdown}</div>
          </div>
        )}

        {showTimer && (
          <div className="card mb-18 text-center">
            <div className={`timer-display ${warn ? 'warn' : ''}`} style={{ fontSize: 32 }}>{mm}:{ss}</div>
          </div>
        )}

        {finished && (
          <div className={`battle-notice ${iWon ? 'win' : 'lose'}`}>
            {iWon ? '🏆 SIZ YUTDINGIZ! +100 XP' : winnerId ? '😭 Afsus, siz yutqazdingiz' : '🤝 Durang!'}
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
                    <span className="name">@{p.username}{isMe && <span className="badge badge-muted" style={{ marginLeft: 8 }}>Siz</span>}{winnerId === p.user_id && <span className="badge badge-green" style={{ marginLeft: 8 }}>👑 G'olib</span>}</span>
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
          <div className="field">
            <label>Maqsad (5-500 rep)</label>
            <input
              className="input"
              type="number"
              min={5}
              max={500}
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              placeholder="20"
            />
            <div className="row wrap mt-12">
              {[10, 20, 50, 100].map((n) => (
                <button
                  key={n}
                  className={`btn btn-sm ${targetInput === String(n) ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setTargetInput(String(n))}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label>Vaqt chegarasi</label>
            <div className="row wrap">
              {TIME_OPTIONS.map((o) => (
                <button
                  key={o.label}
                  className={`btn btn-sm ${timeLimit === o.value ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setTimeLimit(o.value)}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <button className="btn btn-primary btn-block" disabled={busy} onClick={handleCreate}>
            {busy ? 'Yaratilmoqda...' : 'XONA YARATISH'}
          </button>
        </div>

        <div className="card">
          <div className="card-title"><span>🔑</span> Kod bilan qo'shilish</div>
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
          <div className="hint mt-12">Do'stingizdan 6 xarfli duel kodini so'rang.</div>
        </div>
      </div>

      <div className="card mt-18 text-center">
        <div className="text-dim small">
          Duel g'olibi <b className="text-orange">+100 XP</b> va <b className="text-orange">YADRO</b> oladi (maqsadga proporsional, min 10 rep).<br />
          Vaqt tugasa eng ko'p rep qilgan g'olib (durang ham hisobga olinadi).<br />
          Duel repingiz profilingizga qo'shilmaydi — faqat poyga uchun.
        </div>
      </div>
    </div>
  );
}
