import { useEffect, useRef } from 'react';
import type { SkinConfig } from '../lib/shop';

interface Props {
  config: SkinConfig;
  size?: number;
}

// Fixed demo pose (normalized 0..1)
const POSE = {
  head: { x: 0.5, y: 0.18 },
  shoulderL: { x: 0.35, y: 0.34 },
  shoulderR: { x: 0.65, y: 0.34 },
  elbowL: { x: 0.28, y: 0.5 },
  elbowR: { x: 0.72, y: 0.5 },
  wristL: { x: 0.3, y: 0.66 },
  wristR: { x: 0.7, y: 0.66 },
  hipL: { x: 0.4, y: 0.66 },
  hipR: { x: 0.6, y: 0.66 },
  kneeL: { x: 0.42, y: 0.82 },
  kneeR: { x: 0.58, y: 0.82 },
  ankleL: { x: 0.44, y: 0.96 },
  ankleR: { x: 0.56, y: 0.96 }
};

const BONES: [keyof typeof POSE, keyof typeof POSE][] = [
  ['shoulderL', 'shoulderR'],
  ['shoulderL', 'elbowL'], ['elbowL', 'wristL'],
  ['shoulderR', 'elbowR'], ['elbowR', 'wristR'],
  ['shoulderL', 'hipL'], ['shoulderR', 'hipR'],
  ['hipL', 'hipR'],
  ['hipL', 'kneeL'], ['kneeL', 'ankleL'],
  ['hipR', 'kneeR'], ['kneeR', 'ankleR']
];

const JOINTS: (keyof typeof POSE)[] = ['shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR', 'hipL', 'hipR', 'kneeL', 'kneeR'];

export function SkeletonPreview({ config, size = 120 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cfgRef = useRef(config);
  cfgRef.current = config;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);
    let raf = 0;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const skin = cfgRef.current;
      const w = size;
      const h = size;
      ctx.clearRect(0, 0, w, h);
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
      ctx.shadowBlur =
        skin.animation === 'pulse' ? skin.glow + Math.sin(t / 300) * 3 : skin.glow;

      for (const [a, b] of BONES) {
        const pa = POSE[a];
        const pb = POSE[b];
        ctx.beginPath();
        ctx.moveTo(pa.x * w, pa.y * h);
        ctx.lineTo(pb.x * w, pb.y * h);
        ctx.stroke();
      }

      ctx.fillStyle = skin.jointColor;
      ctx.shadowBlur = skin.glow + 2;
      for (const j of JOINTS) {
        const p = POSE[j];
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, skin.jointRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      // head
      ctx.beginPath();
      ctx.arc(POSE.head.x * w, POSE.head.y * h, skin.jointRadius + 2, 0, Math.PI * 2);
      ctx.fill();
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [size]);

  return <canvas ref={canvasRef} style={{ width: size, height: size }} />;
}
