import { useState } from 'react';
import type { PdpSeries } from '../data/analyticsData';
import { CALIBRATION_CURVE } from '../data/analyticsData';

interface ShapItem {
  label: string;
  valueDisplay: string;
  deltaPct: number;
}

export function ShapWaterfallChart({
  baseRatePct = 14.6,
  finalProbPct,
  items,
}: {
  baseRatePct?: number;
  finalProbPct: number;
  items: ShapItem[];
}) {
  const maxAbs = Math.max(8, ...items.map((i) => Math.abs(i.deltaPct)));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-slate-500 pb-2 border-b border-slate-200">
        <span>Base Network Rate: <strong className="font-mono text-slate-800 tabular-nums">{baseRatePct.toFixed(1)}%</strong></span>
        <span>Calibrated Prediction: <strong className="font-mono text-slate-900 tabular-nums">{finalProbPct.toFixed(1)}%</strong></span>
      </div>
      <div className="space-y-2.5">
        {items.slice(0, 7).map((item) => {
          const isPositive = item.deltaPct >= 0;
          const widthPct = Math.min(100, (Math.abs(item.deltaPct) / maxAbs) * 100);
          return (
            <div key={item.label} className="grid grid-cols-12 items-center gap-3 text-xs">
              <div className="col-span-5 min-w-0">
                <div className="font-medium text-slate-800 truncate">{item.label}</div>
                <div className="text-slate-500 truncate font-mono text-[11px]">{item.valueDisplay}</div>
              </div>
              <div className="col-span-5 flex items-center">
                <div className="w-full h-5 bg-slate-100 rounded relative flex items-center overflow-hidden">
                  <div className="w-1/2 h-full flex justify-end border-r border-slate-300">
                    {!isPositive && (
                      <div
                        className="h-full bg-teal-700 rounded-l transition-all duration-200"
                        style={{ width: `${widthPct}%` }}
                      />
                    )}
                  </div>
                  <div className="w-1/2 h-full flex justify-start">
                    {isPositive && (
                      <div
                        className="h-full bg-red-600 rounded-r transition-all duration-200"
                        style={{ width: `${widthPct}%` }}
                      />
                    )}
                  </div>
                </div>
              </div>
              <div
                className={`col-span-2 text-right font-mono tabular-nums font-medium ${
                  isPositive ? 'text-red-700' : 'text-teal-800'
                }`}
              >
                {isPositive ? '+' : ''}
                {item.deltaPct.toFixed(1)} pp
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-[11px] text-slate-500">
        <span>Teal bars decrease readmission probability</span>
        <span>Crimson bars increase readmission probability</span>
      </div>
    </div>
  );
}

export function PdpCurveChart({ series }: { series: PdpSeries }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const width = 560;
  const height = 240;
  const pad = { top: 20, right: 24, bottom: 36, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const minY = 0;
  const maxY = 0.44;
  const n = series.points.length;

  const xPos = (i: number) => pad.left + (i / Math.max(1, n - 1)) * plotW;
  const yPos = (val: number) => pad.top + (1 - (val - minY) / (maxY - minY)) * plotH;

  const meanPath = series.points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(p.meanProb).toFixed(1)}`)
    .join(' ');

  const bandPath = [
    ...series.points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(p.highBand).toFixed(1)}`),
    ...series.points
      .slice()
      .reverse()
      .map((p, ri) => {
        const i = n - 1 - ri;
        return `L ${xPos(i).toFixed(1)} ${yPos(p.lowBand).toFixed(1)}`;
      }),
    'Z',
  ].join(' ');

  const activePoint = hoveredIdx !== null ? series.points[hoveredIdx] : null;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-slate-600">
          Predicted 30-Day Risk vs {series.label}
        </span>
        {activePoint ? (
          <span className="text-xs font-mono tabular-nums text-teal-800">
            At {activePoint.xLabel}: {(activePoint.meanProb * 100).toFixed(1)}% (ICE IQR {(activePoint.lowBand * 100).toFixed(1)}%–{(activePoint.highBand * 100).toFixed(1)}%)
          </span>
        ) : (
          <span className="text-xs text-slate-500">Hover points to inspect ICE 10th–90th band</span>
        )}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
        {[0.1, 0.2, 0.3, 0.4].map((tick) => {
          const y = yPos(tick);
          return (
            <g key={tick}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#e2e8f0" strokeWidth={1} />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[10px] font-mono"
              >
                {(tick * 100).toFixed(0)}%
              </text>
            </g>
          );
        })}
        {/* Base rate reference */}
        <line
          x1={pad.left}
          x2={width - pad.right}
          y1={yPos(0.146)}
          y2={yPos(0.146)}
          stroke="#94a3b8"
          strokeDasharray="4 4"
          strokeWidth={1}
        />
        <path d={bandPath} fill="#0f766e" fillOpacity={0.12} />
        <path d={meanPath} fill="none" stroke="#0f766e" strokeWidth={2.5} strokeLinejoin="round" />

        {series.points.map((p, i) => {
          const cx = xPos(i);
          const cy = yPos(p.meanProb);
          const isHovered = hoveredIdx === i;
          return (
            <g
              key={p.xLabel}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle cx={cx} cy={cy} r={14} fill="transparent" />
              <circle
                cx={cx}
                cy={cy}
                r={isHovered ? 5.5 : 3.5}
                fill={isHovered ? '#0f766e' : '#ffffff'}
                stroke="#0f766e"
                strokeWidth={2}
              />
              <text
                x={cx}
                y={height - 12}
                textAnchor="middle"
                className="fill-slate-600 text-[10px] font-mono"
              >
                {p.xLabel}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function PrecisionRecallChart() {
  const width = 520;
  const height = 240;
  const pad = { top: 20, right: 20, bottom: 36, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xPos = (recall: number) => pad.left + recall * plotW;
  const yPos = (prec: number) => pad.top + (1 - prec) * plotH;

  const curves = [
    {
      name: 'Tuned LightGBM (PR-AUC 0.538)',
      color: '#0f766e',
      strokeW: 2.6,
      pts: [
        [0.05, 0.89],
        [0.2, 0.78],
        [0.4, 0.69],
        [0.584, 0.60],
        [0.72, 0.48],
        [0.88, 0.29],
        [1.0, 0.146],
      ],
    },
    {
      name: 'Random Forest (PR-AUC 0.456)',
      color: '#475569',
      strokeW: 1.8,
      pts: [
        [0.05, 0.82],
        [0.2, 0.71],
        [0.4, 0.64],
        [0.512, 0.60],
        [0.7, 0.41],
        [0.86, 0.24],
        [1.0, 0.146],
      ],
    },
    {
      name: 'Logistic Regression (PR-AUC 0.392)',
      color: '#94a3b8',
      strokeW: 1.6,
      pts: [
        [0.05, 0.74],
        [0.2, 0.66],
        [0.448, 0.60],
        [0.64, 0.38],
        [0.82, 0.21],
        [1.0, 0.146],
      ],
    },
    {
      name: 'Baseline Rule (PR-AUC 0.189)',
      color: '#cbd5e1',
      strokeW: 1.5,
      pts: [
        [0.05, 0.42],
        [0.241, 0.60],
        [0.45, 0.22],
        [0.75, 0.17],
        [1.0, 0.146],
      ],
    },
  ];

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
        {[0.2, 0.4, 0.6, 0.8, 1.0].map((v) => (
          <g key={v}>
            <line x1={pad.left} x2={width - pad.right} y1={yPos(v)} y2={yPos(v)} stroke="#e2e8f0" />
            <text x={pad.left - 8} y={yPos(v) + 4} textAnchor="end" className="fill-slate-500 text-[10px] font-mono">
              {(v * 100).toFixed(0)}%
            </text>
          </g>
        ))}
        {[0, 0.25, 0.5, 0.75, 1.0].map((r) => (
          <text key={r} x={xPos(r)} y={height - 12} textAnchor="middle" className="fill-slate-500 text-[10px] font-mono">
            {(r * 100).toFixed(0)}%
          </text>
        ))}
        {/* 60% Precision Constraint Line */}
        <line
          x1={pad.left}
          x2={width - pad.right}
          y1={yPos(0.6)}
          y2={yPos(0.6)}
          stroke="#d97706"
          strokeDasharray="4 4"
          strokeWidth={1.3}
        />
        <text x={width - pad.right} y={yPos(0.6) - 5} textAnchor="end" className="fill-amber-700 text-[10px] font-medium">
          60% Precision Operating Gate
        </text>
        {curves.map((c) => {
          const d = c.pts
            .map(([r, p], idx) => `${idx === 0 ? 'M' : 'L'} ${xPos(r).toFixed(1)} ${yPos(p).toFixed(1)}`)
            .join(' ');
          return <path key={c.name} d={d} fill="none" stroke={c.color} strokeWidth={c.strokeW} />;
        })}
        {/* Champion operating point */}
        <circle cx={xPos(0.584)} cy={yPos(0.6)} r={5} fill="#0f766e" stroke="#ffffff" strokeWidth={2} />
      </svg>
      <div className="flex flex-wrap gap-x-5 gap-y-1.5 mt-2 text-xs text-slate-600">
        {curves.map((c) => (
          <div key={c.name} className="flex items-center gap-1.5">
            <span className="inline-block w-3 h-0.5" style={{ backgroundColor: c.color }} />
            <span>{c.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CalibrationReliabilityChart() {
  const width = 480;
  const height = 240;
  const pad = { top: 20, right: 20, bottom: 36, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xPos = (v: number) => pad.left + v * plotW;
  const yPos = (v: number) => pad.top + (1 - v) * plotH;

  const uncalPath = CALIBRATION_CURVE.map(
    (p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(p.bin).toFixed(1)} ${yPos(p.uncalibrated).toFixed(1)}`,
  ).join(' ');

  const calPath = CALIBRATION_CURVE.map(
    (p, i) => `${i === 0 ? 'M' : 'L'} ${xPos(p.bin).toFixed(1)} ${yPos(p.calibrated).toFixed(1)}`,
  ).join(' ');

  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
        {[0.2, 0.4, 0.6, 0.8].map((t) => (
          <g key={t}>
            <line x1={pad.left} x2={width - pad.right} y1={yPos(t)} y2={yPos(t)} stroke="#e2e8f0" />
            <text x={pad.left - 8} y={yPos(t) + 4} textAnchor="end" className="fill-slate-500 text-[10px] font-mono">
              {(t * 100).toFixed(0)}%
            </text>
            <text x={xPos(t)} y={height - 12} textAnchor="middle" className="fill-slate-500 text-[10px] font-mono">
              {(t * 100).toFixed(0)}%
            </text>
          </g>
        ))}
        <line
          x1={xPos(0)}
          y1={yPos(0)}
          x2={xPos(0.9)}
          y2={yPos(0.9)}
          stroke="#94a3b8"
          strokeDasharray="4 4"
          strokeWidth={1.2}
        />
        <path d={uncalPath} fill="none" stroke="#d97706" strokeWidth={2} strokeDasharray="3 3" />
        <path d={calPath} fill="none" stroke="#0f766e" strokeWidth={2.5} />
        {CALIBRATION_CURVE.map((p) => (
          <circle key={p.bin} cx={xPos(p.bin)} cy={yPos(p.calibrated)} r={3.5} fill="#0f766e" />
        ))}
      </svg>
      <div className="flex flex-wrap gap-5 mt-2 text-xs text-slate-600">
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-4 h-0.5 bg-slate-400" />
          <span>Perfect Calibration</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-4 h-0.5 bg-amber-600" />
          <span>Uncalibrated GBDT (Thane ECE 0.041)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-4 h-0.5 bg-teal-700" />
          <span>Hospital-Stratified Isotonic (ECE &le; 0.008)</span>
        </div>
      </div>
    </div>
  );
}
