import { useEffect, useRef, useState } from 'react';
import { PoseLandmarker, FilesetResolver, type NormalizedLandmark } from '@mediapipe/tasks-vision';
import { fetchEquippedSkin, DEFAULT_SKIN, type SkinConfig } from './lib/shop';

// ---------- tuning constants ----------
const MIN_VIS = 0.3;
const DOWN_ANGLE = 100;
const UP_ANGLE = 150;
const STRAIGHT_ANGLE = 150;
const MAX_BODY_TILT = 35;
const MIN_SHOULDER_DROP = 0.04;
const MIN_REP_MS = 600;
const FRAME_GAP_MS = 66; // ~15 FPS
const SMOOTH_FRAMES = 4;

// MediaPipe pose landmark indices
const LS = 11; // left shoulder
const RS = 12; // right shoulder
const LE = 13; // left elbow
const RE = 14; // right elbow
const LW = 15; // left wrist
const RW = 16; // right wrist
const LH = 23; // left hip
const RH = 24; // right hip
const LK = 25; // left knee
const RK = 26; // right knee
const LA = 27; // left ankle
const RA = 28; // right ankle

const SKELETON: [number, number][] = [
  [LS, RS], [LS, LE], [LE, LW], [RS, RE], [RE, RW],
  [LS, LH], [RS, RH], [LH, RH], [LH, LK], [LK, LA],
  [RH, RK], [RK, RA]
];

interface CameraProps {
  onPushup?: () => void;
}

export function Camera({ onPushup }: CameraProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastDetectRef = useRef<number>(0);

  // state machine refs (avoid re-renders)
  const phaseRef = useRef<'up' | 'down'>('up');
  const upShoulderYRef = useRef<number | null>(null);
  const lastRepRef = useRef<number>(0);
  const angleBufRef = useRef<number[]>([]);
  const usingLeftRef = useRef<boolean>(true);
  const skinConfigRef = useRef<SkinConfig>(DEFAULT_SKIN);

  // callback ref (never stale)
  const onPushupRef = useRef(onPushup);
  useEffect(() => {
    onPushupRef.current = onPushup;
  }, [onPushup]);

  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [status, setStatus] = useState<string>('Kamera ishga tushirilmoqda...');
  const [error, setError] = useState<string>('');
  const [repCount, setRepCount] = useState<number>(0);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const soundOnRef = useRef(soundOn);
  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  const facingRef = useRef(facing);
  useEffect(() => {
    facingRef.current = facing;
  }, [facing]);

  // ---------- load equipped skeleton skin ----------
  useEffect(() => {
    let active = true;
    fetchEquippedSkin()
      .then((cfg) => {
        if (active && cfg) skinConfigRef.current = cfg;
      })
      .catch(() => {
        // keep default
      });
    return () => {
      active = false;
    };
  }, []);

  // ---------- init landmarker ----------
  useEffect(() => {
    let cancelled = false;
    async function initLandmarker() {
      try {
        const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
        if (cancelled) return;
        const lm = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/mediapipe/pose_landmarker_full.task',
            delegate: 'CPU'
          },
          runningMode: 'VIDEO',
          numPoses: 1
        });
        if (cancelled) {
          lm.close();
          return;
        }
        landmarkerRef.current = lm;
      } catch {
        if (!cancelled) {
          setError('MediaPipe fayllari topilmadi. public/mediapipe papkasini tekshiring (Phase 8).');
        }
      }
    }
    initLandmarker();
    return () => {
      cancelled = true;
    };
  }, []);

  // ---------- camera stream ----------
  useEffect(() => {
    let active = true;
    async function startCamera() {
      setError('');
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        if (typeof window !== 'undefined' && window.isSecureContext === false) {
          setError('Kamera faqat HTTPS yoki localhost da ishlaydi. Sayt xavfsiz ulanishda emas.');
        } else {
          setError('Brauzer kameralarni qo\'llab-quvvatlamaydi.');
        }
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: facingRef.current,
            width: { ideal: 640 },
            height: { ideal: 480 }
          },
          audio: false
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
          setStatus('Push-up holatiga tushing');
        }
      } catch (e) {
        const err = e as DOMException;
        if (err.name === 'NotAllowedError') {
          setError('Kamera ruxsati berilmadi. Brauzer sozlamalarida ruxsat bering.');
        } else if (err.name === 'NotFoundError') {
          setError('Kamera topilmadi. Qurilmangizda kamera borligini tekshiring.');
        } else if (err.name === 'NotReadableError') {
          setError('Kamera boshqa dastur tomonidan band. Uni yoping va qayta urinib ko\'ring.');
        } else {
          setError('Kamera xatosi: ' + (err.message || err.name));
        }
      }
    }
    startCamera();
    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facing]);

  // ---------- detection loop ----------
  useEffect(() => {
    const loop = () => {
      rafRef.current = requestAnimationFrame(loop);
      const video = videoRef.current;
      const lm = landmarkerRef.current;
      const canvas = canvasRef.current;
      if (!video || !lm || !canvas) return;
      if (video.readyState < 2) return;
      const now = performance.now();
      if (now - lastDetectRef.current < FRAME_GAP_MS) return;
      lastDetectRef.current = now;

      let result;
      try {
        result = lm.detectForVideo(video, now);
      } catch {
        return;
      }
      const pose = result?.landmarks?.[0];
      drawSkeleton(canvas, video, pose);
      if (pose) {
        processPose(pose, now);
      }
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  // ---------- cleanup landmarker ----------
  useEffect(() => {
    return () => {
      try {
        landmarkerRef.current?.close();
      } catch {
        // ignore
      }
      landmarkerRef.current = null;
    };
  }, []);

  // ---------- geometry helpers ----------
  function angleAt(a: NormalizedLandmark, b: NormalizedLandmark, c: NormalizedLandmark): number {
    const abx = a.x - b.x;
    const aby = a.y - b.y;
    const cbx = c.x - b.x;
    const cby = c.y - b.y;
    const dot = abx * cbx + aby * cby;
    const mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
    if (mag < 1e-6) return 0;
    return Math.acos(Math.min(1, Math.max(-1, dot / mag))) * (180 / Math.PI);
  }

  function vis(lm: NormalizedLandmark[] | undefined, idx: number): number {
    return lm?.[idx]?.visibility ?? 0;
  }

  function bodyTilt(shoulder: NormalizedLandmark, hip: NormalizedLandmark): number {
    const dx = hip.x - shoulder.x;
    const dy = hip.y - shoulder.y;
    return Math.atan2(Math.abs(dy), Math.abs(dx)) * (180 / Math.PI);
  }

  // ---------- pose processing ----------
  function processPose(pose: NormalizedLandmark[], now: number) {
    // choose arm with better visibility
    const leftVis = (vis(pose, LS) + vis(pose, LE) + vis(pose, LW)) / 3;
    const rightVis = (vis(pose, RS) + vis(pose, RE) + vis(pose, RW)) / 3;
    if (leftVis < MIN_VIS && rightVis < MIN_VIS) {
      setStatus('Qo\'llar ko\'rinmayapti');
      return;
    }
    const useLeft = leftVis >= rightVis;
    usingLeftRef.current = useLeft;
    const sh = pose[useLeft ? LS : RS];
    const el = pose[useLeft ? LE : RE];
    const wr = pose[useLeft ? LW : RW];
    if (!sh || !el || !wr) return;
    if ((sh.visibility ?? 0) < MIN_VIS || (el.visibility ?? 0) < MIN_VIS) {
      setStatus('Qo\'llar aniq ko\'rinmayapti');
      return;
    }

    const hipL = pose[LH];
    const hipR = pose[RH];
    const hip = ((hipL?.visibility ?? 0) >= (hipR?.visibility ?? 0) ? hipL : hipR);
    if (!hip || (hip.visibility ?? 0) < MIN_VIS) {
      setStatus('Bel ko\'rinmayapti');
      return;
    }
    const ankle = pose[useLeft ? LA : RA];
    const knee = pose[useLeft ? LK : RK];

    // smooth elbow angle over SMOOTH_FRAMES frames
    const raw = angleAt(sh, el, wr);
    const buf = angleBufRef.current;
    buf.push(raw);
    if (buf.length > SMOOTH_FRAMES) buf.shift();
    const angle = buf.reduce((s, v) => s + v, 0) / buf.length;

    const tilt = bodyTilt(sh, hip);
    if (tilt >= MAX_BODY_TILT) {
      phaseRef.current = 'up';
      upShoulderYRef.current = null;
      angleBufRef.current = [];
      setStatus('Push-up holatiga tushing');
      return;
    }

    // shoulder-hip-ankle straightness
    let straight = true;
    if (ankle && knee && (ankle.visibility ?? 0) >= MIN_VIS) {
      const straightAngle = angleAt(sh, hip, ankle);
      if (straightAngle < STRAIGHT_ANGLE) straight = false;
    }

    const shoulderY = sh.y;

    // down phase detection
    if (phaseRef.current === 'up' && angle < DOWN_ANGLE) {
      const upY = upShoulderYRef.current;
      if (upY === null) {
        // not enough up baseline yet; record current as baseline
        upShoulderYRef.current = shoulderY;
      }
      const drop = shoulderY - (upShoulderYRef.current ?? shoulderY);
      if (drop >= MIN_SHOULDER_DROP) {
        phaseRef.current = 'down';
        setStatus('Yuqoriga ko\'tariling');
      } else {
        setStatus('To\'liq tushing');
      }
      return;
    }

    // up phase -> count rep
    if (phaseRef.current === 'down' && angle > UP_ANGLE) {
      const sinceRep = now - lastRepRef.current;
      if (!straight) {
        setStatus('Tana to\'g\'ri bo\'lsin');
        return;
      }
      if (sinceRep < MIN_REP_MS) {
        setStatus('Juda tez - biroz sekinroq');
        phaseRef.current = 'up';
        upShoulderYRef.current = shoulderY;
        return;
      }
      // count!
      phaseRef.current = 'up';
      upShoulderYRef.current = shoulderY;
      lastRepRef.current = now;
      setRepCount((c) => c + 1);
      setStatus('To\'g\'ri! +1');
      playBeep();
      try {
        navigator.vibrate?.(60);
      } catch {
        // ignore
      }
      onPushupRef.current?.();
    }
  }

  // ---------- drawing ----------
  function drawSkeleton(canvas: HTMLCanvasElement, video: HTMLVideoElement, pose: NormalizedLandmark[] | undefined) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    if (!pose) return;
    const skin = skinConfigRef.current;
    const t = performance.now();
    let strokeStyle: string | CanvasGradient = skin.stroke;
    if (skin.gradient && skin.gradient.length >= 2) {
      const g = ctx.createLinearGradient(0, 0, w, h);
      skin.gradient.forEach((c, i) => {
        g.addColorStop(i / (skin.gradient!.length - 1), c);
      });
      strokeStyle = g;
    }
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = skin.strokeWidth;
    ctx.lineCap = 'round';
    ctx.shadowColor = skin.glowColor;
    ctx.shadowBlur = skin.animation === 'pulse' ? skin.glow + Math.sin(t / 300) * 3 : skin.glow;
    for (const [a, b] of SKELETON) {
      const la = pose[a];
      const lb = pose[b];
      if (!la || !lb) continue;
      if ((la.visibility ?? 0) < MIN_VIS || (lb.visibility ?? 0) < MIN_VIS) continue;
      ctx.beginPath();
      ctx.moveTo(la.x * w, la.y * h);
      ctx.lineTo(lb.x * w, lb.y * h);
      ctx.stroke();
    }
    ctx.fillStyle = skin.jointColor;
    ctx.shadowBlur = skin.glow + 2;
    for (const idx of [LS, RS, LE, RE, LW, RW, LH, RH]) {
      const p = pose[idx];
      if (!p || (p.visibility ?? 0) < MIN_VIS) continue;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, skin.jointRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---------- sound ----------
  function playBeep() {
    if (!soundOnRef.current) return;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
      setTimeout(() => ctx.close(), 300);
    } catch {
      // ignore
    }
  }

  function toggleCamera() {
    setFacing((f) => (f === 'user' ? 'environment' : 'user'));
  }

  return (
    <div className="col">
      <div className="camera-panel">
        <video ref={videoRef} playsInline muted autoPlay />
        <canvas ref={canvasRef} className="camera-overlay" />
        <div className="framing-guide" />
        {error ? (
          <div className="cam-status" style={{ color: '#fca5a5' }}>{error}</div>
        ) : (
          <div className="cam-status">{status}</div>
        )}
        <button className="btn btn-ghost btn-sm cam-toggle" onClick={toggleCamera}>
          {facing === 'user' ? '🔄 Orqa' : '🔄 Old'}
        </button>
      </div>
      <div className="row between center">
        <div className="counter-big pop" key={repCount}>{repCount}</div>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => setSoundOn((s) => !s)}
        >
          {soundOn ? '🔊 Ovoz yoq' : '🔇 Ovoz o\'chiq'}
        </button>
      </div>
      <div className="hint text-center">Butun tana kadrga sig\'sin. Yon tomondan turing.</div>
    </div>
  );
}
