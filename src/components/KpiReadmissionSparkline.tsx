import { useId, useMemo, useState } from 'react';

export interface SparklinePoint {
  label: string;
  value: number;
}

export interface SparklineOverlaySeries {
  name: string;
  stroke: string;
  values: number[];
}

interface KpiReadmissionSparklineProps {
  title: string;
  points: SparklinePoint[];
  overlays?: SparklineOverlaySeries[];
  decimals?: number;
  suffix?: string;
  accentTone?: 'teal' | 'red' | 'amber' | 'slate';
  lowerIsBetter?: boolean;
}

const TONE_COLORS: Record<
  NonNullable<KpiReadmissionSparklineProps['accentTone']>,
  { stroke: string; fillTop: string; dot: string; badgeText: string }
> = {
  teal: {
    stroke: '#0f766e',
    fillTop: '#0f766e',
    dot: '#115e59',
    badgeText: 'text-teal-800',
  },
  red: {
    stroke: '#b91c1c',
    fillTop: '#dc2626',
    dot: '#991b1b',
    badgeText: 'text-red-700',
  },
  amber: {
    stroke: '#d97706',
    fillTop: '#f59e0b',
    dot: '#b45309',
    badgeText: 'text-amber-700',
  },
  slate: {
    stroke: '#334155',
    fillTop: '#475569',
    dot: '#0f172a',
    badgeText: 'text-slate-700',
  },
};

export function KpiReadmissionSparkline({
  title,
  points,
  overlays,
  decimals = 1,
  suffix = '%',
  accentTone = 'teal',
  lowerIsBetter = true,
}: KpiReadmissionSparklineProps) {
  const gradientId = useId();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 240;
  const height = 46;
  const padX = 5;
  const padY = 6;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const palette = TONE_COLORS[accentTone];

  const computed = useMemo(() => {
    if (points.length === 0) {
      return {
        min: 0,
        max: 1,
        coords: [] as { x: number; y: number; label: string; value: number }[],
        linePath: '',
        areaPath: '',
        overlayPaths: [] as { name: string; stroke: string; path: string }[],
      };
    }

    const allVals = [
      ...points.map((p) => p.value),
      ...(overlays ? overlays.flatMap((o) => o.values) : []),
    ];
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const span = Math.max(rawMax - rawMin, decimals >= 3 ? 0.005 : 0.4);
    const min = rawMin - span * 0.12;
    const max = rawMax + span * 0.12;
    const range = max - min || 1;

    const toX = (idx: number) =>
      points.length === 1
        ? padX + innerW / 2
        : padX + (idx / (points.length - 1)) * innerW;

    const toY = (val: number) => padY + (1 - (val - min) / range) * innerH;

    const coords = points.map((p, idx) => ({
      x: Number(toX(idx).toFixed(2)),
      y: Number(toY(p.value).toFixed(2)),
      label: p.label,
      value: p.value,
    }));

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
      .join(' ');

    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x} ${height - 2} L ${coords[0].x} ${
            height - 2
          } Z`
        : '';

    const overlayPaths = (overlays ?? []).map((series) => {
      const path = series.values
        .map((v, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(idx).toFixed(2)} ${toY(v).toFixed(2)}`)
        .join(' ');
      return {
        name: series.name,
        stroke: series.stroke,
        path,
      };
    });

    return { min, max, coords, linePath, areaPath, overlayPaths };
  }, [points, overlays, decimals, innerW, innerH]);

  if (points.length === 0) return null;

  const firstVal = points[0].value;
  const lastVal = points[points.length - 1].value;
  const delta = lastVal - firstVal;
  const isFavorable = lowerIsBetter ? delta <= 0 : delta >= 0;

  const activeIdx = hoverIdx !== null ? hoverIdx : points.length - 1;
  const activePoint = computed.coords[activeIdx] ?? computed.coords[computed.coords.length - 1];
  const hitWidth = innerW / Math.max(1, points.length);

  return (
    <div className="mt-3 pt-2.5 border-t border-slate-100">
      <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
        <span className="text-slate-500 truncate">{title}</span>
        <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
          <span className="text-slate-500 mr-1">{activePoint.label}:</span>
          <strong className="text-slate-900 font-semibold">
            {activePoint.value.toFixed(decimals)}
            {suffix}
          </strong>
          <span
            className={`ml-1.5 font-medium ${
              isFavorable ? 'text-teal-800' : 'text-amber-700'
            }`}
          >
            ({delta >= 0 ? '+' : ''}
            {delta.toFixed(decimals)}
            {suffix})
          </span>
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-11 overflow-visible block"
        role="img"
        aria-label={`${title} sparkline from ${points[0].label} to ${points[points.length - 1].label}`}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.fillTop} stopOpacity="0.18" />
            <stop offset="100%" stopColor={palette.fillTop} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Subtle reference mid-guide */}
        <line
          x1={padX}
          y1={height / 2}
          x2={width - padX}
          y2={height / 2}
          stroke="#e2e8f0"
          strokeWidth="0.75"
          strokeDasharray="2 2"
        />

        {/* Faint hospital overlay trajectories when showing network view */}
        {computed.overlayPaths.map((ov) => (
          <path
            key={ov.name}
            d={ov.path}
            fill="none"
            stroke={ov.stroke}
            strokeWidth="1"
            strokeOpacity="0.45"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {/* Area fill */}
        <path d={computed.areaPath} fill={`url(#${gradientId})`} />

        {/* Primary trajectory */}
        <path
          d={computed.linePath}
          fill="none"
          stroke={palette.stroke}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Active hover vertical marker */}
        <line
          x1={activePoint.x}
          y1={2}
          x2={activePoint.x}
          y2={height - 2}
          stroke="#cbd5e1"
          strokeWidth="0.9"
        />

        {/* Active point marker */}
        <circle
          cx={activePoint.x}
          cy={activePoint.y}
          r="3"
          fill="#ffffff"
          stroke={palette.dot}
          strokeWidth="1.8"
        />

        {/* Interactive monthly hover zones */}
        {computed.coords.map((coord, idx) => (
          <rect
            key={coord.label}
            x={Math.max(0, coord.x - hitWidth / 2)}
            y={0}
            width={hitWidth}
            height={height}
            fill="transparent"
            className="cursor-crosshair"
            onMouseEnter={() => setHoverIdx(idx)}
            onFocus={() => setHoverIdx(idx)}
            tabIndex={0}
            aria-label={`${coord.label}: ${coord.value.toFixed(decimals)}${suffix}`}
          />
        ))}
      </svg>

      {overlays && overlays.length > 0 ? (
        <div className="mt-1 flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-slate-500">
          {overlays.map((ov) => (
            <span key={ov.name} className="truncate">
              {ov.name}{' '}
              <span className="text-slate-700 font-medium">
                {ov.values[activeIdx].toFixed(1)}%
              </span>
            </span>
          ))}
        </div>
      ) : (
        <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400">
          <span>{points[0].label}</span>
          <span>12-mo trend</span>
          <span>{points[points.length - 1].label}</span>
        </div>
      )}
    </div>
  );
}
