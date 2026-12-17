import { useId } from 'react';

interface RiskScoreCircularGaugeProps {
  animatedProb: number;
  targetProb: number;
  riskTier: 'High' | 'Elevated' | 'Low';
  alertThreshold?: number;
  recalcTick: number;
}

const SIZE = 168;
const CENTER = SIZE / 2;
const RADIUS = 66;
const STROKE_WIDTH = 11;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
// 270-degree open-bottom arc (starts at 135deg bottom-left, sweeps clockwise 270deg to bottom-right)
const ARC_DEGREES = 270;
const ARC_LENGTH = CIRCUMFERENCE * (ARC_DEGREES / 360);

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

export function RiskScoreCircularGauge({
  animatedProb,
  targetProb,
  riskTier,
  alertThreshold = 0.55,
  recalcTick,
}: RiskScoreCircularGaugeProps) {
  const filterId = useId();
  const clampedPct = Math.max(0, Math.min(100, animatedProb * 100));
  const filledLength = ARC_LENGTH * (clampedPct / 100);
  const dashOffset = ARC_LENGTH - filledLength;

  const palette =
    riskTier === 'High'
      ? {
          stroke: '#b91c1c',
          glow: 'rgba(185, 28, 28, 0.35)',
          textClass: 'text-red-700',
          tierName: 'High Risk',
        }
      : riskTier === 'Elevated'
        ? {
            stroke: '#d97706',
            glow: 'rgba(217, 119, 6, 0.32)',
            textClass: 'text-amber-700',
            tierName: 'Moderate Risk',
          }
        : {
            stroke: '#0f766e',
            glow: 'rgba(15, 118, 110, 0.30)',
            textClass: 'text-teal-800',
            tierName: 'Low Risk',
          };

  // Angle helper for 270deg arc starting at +135deg clockwise
  const pctToAngle = (pct: number) => 135 + (Math.max(0, Math.min(100, pct)) / 100) * 270;

  const moderateTickInner = polarToCartesian(CENTER, CENTER, RADIUS - 8, pctToAngle(34));
  const moderateTickOuter = polarToCartesian(CENTER, CENTER, RADIUS + 8, pctToAngle(34));

  const alertPct = Math.round(alertThreshold * 100);
  const alertTickInner = polarToCartesian(CENTER, CENTER, RADIUS - 8, pctToAngle(alertPct));
  const alertTickOuter = polarToCartesian(CENTER, CENTER, RADIUS + 8, pctToAngle(alertPct));

  const tipPoint = polarToCartesian(CENTER, CENTER, RADIUS, pctToAngle(clampedPct));

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Number((targetProb * 100).toFixed(1))}
      aria-label="Computed 30-day readmission probability circular gauge"
    >
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="overflow-visible select-none"
      >
        <defs>
          <filter id={filterId} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow
              dx="0"
              dy="0"
              stdDeviation="3.5"
              floodColor={palette.glow}
            />
          </filter>
        </defs>

        {/* Subtle outer reference notches every 25% */}
        {[0, 25, 50, 75, 100].map((tick) => {
          const p1 = polarToCartesian(CENTER, CENTER, RADIUS + 9, pctToAngle(tick));
          const p2 = polarToCartesian(CENTER, CENTER, RADIUS + 12, pctToAngle(tick));
          return (
            <line
              key={tick}
              x1={p1.x}
              y1={p1.y}
              x2={p2.x}
              y2={p2.y}
              stroke="#cbd5e1"
              strokeWidth={1.5}
              strokeLinecap="round"
            />
          );
        })}

        {/* Track Arc (rotated 135deg so stroke-dasharray sweeps cleanly across bottom gap) */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
          strokeDasharray={`${ARC_LENGTH} ${CIRCUMFERENCE}`}
          transform={`rotate(135 ${CENTER} ${CENTER})`}
        />

        {/* Animated Value Arc */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          fill="none"
          stroke={palette.stroke}
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
          strokeDasharray={`${ARC_LENGTH} ${CIRCUMFERENCE}`}
          strokeDashoffset={dashOffset}
          transform={`rotate(135 ${CENTER} ${CENTER})`}
          filter={`url(#${filterId})`}
          className="transition-[stroke-dashoffset,stroke] duration-500 ease-out motion-reduce:transition-none"
        />

        {/* 34% Follow-Up Threshold Tick */}
        <line
          x1={moderateTickInner.x}
          y1={moderateTickInner.y}
          x2={moderateTickOuter.x}
          y2={moderateTickOuter.y}
          stroke="#d97706"
          strokeWidth={2}
          strokeLinecap="round"
        />

        {/* High-Risk / Alert Threshold Tick */}
        <line
          x1={alertTickInner.x}
          y1={alertTickInner.y}
          x2={alertTickOuter.x}
          y2={alertTickOuter.y}
          stroke="#b91c1c"
          strokeWidth={2}
          strokeLinecap="round"
        />

        {/* Glowing Active Needle Dot */}
        <circle
          cx={tipPoint.x}
          cy={tipPoint.y}
          r={4.5}
          fill="#ffffff"
          stroke={palette.stroke}
          strokeWidth={2.5}
          className="transition-all duration-300 ease-out motion-reduce:transition-none"
        />
      </svg>

      {/* Center Readout Overlay */}
      <div
        key={recalcTick}
        className="absolute inset-0 flex flex-col items-center justify-center text-center pt-1 pointer-events-none animate-risk-recalc"
      >
        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
          30d Risk
        </span>
        <span className={`text-2xl font-bold font-mono tabular-nums leading-tight ${palette.textClass}`}>
          {clampedPct.toFixed(1)}%
        </span>
        <span className={`text-[11px] font-semibold mt-0.5 ${palette.textClass}`}>
          {palette.tierName}
        </span>
      </div>
    </div>
  );
}
