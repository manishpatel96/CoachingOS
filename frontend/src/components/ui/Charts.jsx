import React, { useState } from 'react';

export function MiniSparkline({ data = [10, 14, 12, 18, 16, 22], color = '#2563eb', height = 30, width = 80 }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - 4 - ((v - min) / range) * (height - 8);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const areaPts = `0,${height} ${pts} ${width},${height}`;
  const gradId = `sp-${color.replace('#', '')}-${width}`;

  return (
    <svg width={width} height={height} className="overflow-visible">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon fill={`url(#${gradId})`} points={areaPts} />
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
      {data.length > 0 && (
        <circle
          cx={width}
          cy={height - 4 - ((data[data.length - 1] - min) / range) * (height - 8)}
          r="3"
          fill={color}
          stroke="#ffffff"
          strokeWidth="1.5"
        />
      )}
    </svg>
  );
}

export function StackedBarChart({
  data = [],
  series = [],
  height = 205,
  formatTotal = (v) => v,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!data.length) {
    return <div className="flex h-44 items-center justify-center text-xs text-slate-400">No chart data available</div>;
  }

  const maxTotal = Math.max(
    ...data.map((d) => series.reduce((acc, s) => acc + Number(d[s.key] || 0), 0)),
    1
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-4 mb-3">
        {series.map((s) => (
          <div key={s.key} className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <span className="h-2.5 w-2.5 rounded-sm shadow-2xs" style={{ backgroundColor: s.color }} />
            <span>{s.label}</span>
          </div>
        ))}
      </div>
      <div className="relative flex items-end justify-between gap-2.5 pt-6 border-b border-slate-100" style={{ height }}>
        {data.map((d, idx) => {
          const total = series.reduce((acc, s) => acc + Number(d[s.key] || 0), 0);
          const barHeightPct = Math.max(10, (total / maxTotal) * 84);
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={idx}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="relative flex-1 flex flex-col items-center h-full justify-end cursor-pointer"
            >
              {isHovered && (
                <div className="absolute -top-2 z-20 rounded-xl bg-slate-900 text-white px-2.5 py-1.5 text-[10px] shadow-xl whitespace-nowrap animate-scale-in pointer-events-none">
                  <div className="font-bold border-b border-slate-700 pb-0.5 mb-0.5">{d.label}</div>
                  {series.map((s) => (
                    <div key={s.key} className="flex items-center justify-between gap-3">
                      <span className="text-slate-300">{s.label}:</span>
                      <span className="font-semibold">{d[s.key] || 0}</span>
                    </div>
                  ))}
                </div>
              )}

              <span
                className={`text-[10px] font-bold mb-1 transition-colors ${
                  isHovered ? 'text-blue-600' : 'text-slate-600'
                }`}
              >
                {formatTotal(total)}
              </span>

              <div
                className={`w-full max-w-[46px] flex flex-col-reverse rounded-t-lg overflow-hidden animate-bar-grow transition-all duration-200 ${
                  isHovered ? 'scale-105 shadow-md ring-2 ring-blue-500/20' : ''
                }`}
                style={{
                  height: `${barHeightPct}%`,
                  animationDelay: `${idx * 55}ms`,
                }}
              >
                {series.map((s) => {
                  const val = Number(d[s.key] || 0);
                  const segPct = total > 0 ? (val / total) * 100 : 0;
                  return (
                    <div
                      key={s.key}
                      style={{
                        height: `${segPct}%`,
                        backgroundColor: s.color,
                      }}
                      className="w-full flex items-center justify-center text-[9px] font-semibold text-white/95 transition-opacity hover:opacity-90"
                    >
                      {segPct > 22 ? val : ''}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 mt-2.5">
        {data.map((d, idx) => (
          <div
            key={idx}
            className={`flex-1 text-center text-[10px] font-medium truncate transition-colors ${
              hoveredIdx === idx ? 'text-blue-700 font-semibold' : 'text-slate-500'
            }`}
          >
            {d.label}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ComboBarLineChart({ data = [], height = 195 }) {
  const [hovered, setHovered] = useState(null);

  if (!data.length) {
    return <div className="flex h-44 items-center justify-center text-xs text-slate-400">No enrollment data</div>;
  }

  const maxBar = Math.max(...data.map((d) => Number(d.newAdmissions || 0)), 1);
  const maxLine = Math.max(...data.map((d) => Number(d.totalStudents || 0)), 1);
  const w = 420;
  const h = height - 28;

  const linePoints = data.map((d, i) => {
    const x = ((i + 0.5) / data.length) * w;
    const y = h - 22 - (Number(d.totalStudents || 0) / maxLine) * (h - 52);
    return { x, y, val: d.totalStudents, month: d.month, newAdm: d.newAdmissions };
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-gradient-to-t from-blue-600 to-indigo-500" />
            New Admissions
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-slate-800 inline-block" />
            Total Students
          </span>
        </div>
        {hovered !== null && linePoints[hovered] && (
          <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
            {linePoints[hovered].month}: +{linePoints[hovered].newAdm} new • {linePoints[hovered].val} total
          </span>
        )}
      </div>
      <svg viewBox={`0 0 ${w} ${height}`} className="w-full h-44 overflow-visible">
        <defs>
          <linearGradient id="comboBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" />
            <stop offset="100%" stopColor="#3b82f6" />
          </linearGradient>
        </defs>
        {data.map((d, i) => {
          const slotW = w / data.length;
          const barW = Math.min(36, slotW * 0.48);
          const barH = Math.max(10, (Number(d.newAdmissions || 0) / maxBar) * (h * 0.55));
          const x = i * slotW + (slotW - barW) / 2;
          const y = h - barH;
          const active = hovered === i;
          return (
            <g
              key={i}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
              className="cursor-pointer"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx="6"
                fill="url(#comboBarGrad)"
                opacity={active ? 1 : 0.86}
                className="transition-all duration-150"
              />
              <text
                x={x + barW / 2}
                y={y + barH / 2 + 3}
                textAnchor="middle"
                fill="#ffffff"
                fontSize="10"
                fontWeight="700"
              >
                {d.newAdmissions}
              </text>
              <text
                x={x + barW / 2}
                y={height - 4}
                textAnchor="middle"
                fill={active ? '#1d4ed8' : '#64748b'}
                fontSize="10"
                fontWeight={active ? '700' : '500'}
              >
                {d.month}
              </text>
            </g>
          );
        })}
        {linePoints.length > 1 && (
          <polyline
            fill="none"
            stroke="#0f172a"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={linePoints.map((p) => `${p.x},${p.y}`).join(' ')}
          />
        )}
        {linePoints.map((p, i) => (
          <g key={i}>
            <circle
              cx={p.x}
              cy={p.y}
              r={hovered === i ? '5' : '3.5'}
              fill="#0f172a"
              stroke="#ffffff"
              strokeWidth="1.5"
              className="transition-all duration-150"
            />
            <text x={p.x} y={p.y - 9} textAnchor="middle" fill="#0f172a" fontSize="10" fontWeight="700">
              {p.val}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
