interface Props {
  size?: number;
  className?: string;
}

/** YADRO currency icon - CSS/SVG crystal with gradient + glow + shimmer */
export function CurrencyIcon({ size = 20, className = '' }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={`currency-icon ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="yadroGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffb46b" />
          <stop offset="50%" stopColor="#ff8a2b" />
          <stop offset="100%" stopColor="#ff5a1f" />
        </linearGradient>
        <filter id="yadroGlow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter="url(#yadroGlow)">
        <path
          d="M12 2 L20 9 L12 22 L4 9 Z"
          fill="url(#yadroGrad)"
          stroke="#fff3e6"
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
        <path d="M12 2 L12 22 M4 9 L20 9" stroke="#fff3e6" strokeWidth="0.4" opacity="0.5" />
      </g>
    </svg>
  );
}
