interface SparklineProps {
  values: number[];
  color?: string;
  height?: number;
  label: string;
  className?: string;
}

/** Línea simple de tendencia (sin ejes). */
export function Sparkline({ values, color = "var(--primary)", height = 56, label, className }: SparklineProps) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const width = 100;
  const points = values.map((v, i) => {
    const x = (i / (values.length - 1)) * width;
    const y = height - 4 - ((v - min) / range) * (height - 8);
    return [x, y] as const;
  });
  const path = points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const area = `${path} L${width},${height} L0,${height} Z`;
  const [lx, ly] = points.at(-1)!;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className={className} style={{ height }} role="img" aria-label={label}>
      <path d={area} style={{ fill: `color-mix(in oklab, ${color} 14%, transparent)` }} />
      <path d={path} fill="none" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" style={{ stroke: color }} />
      <circle cx={lx} cy={ly} r={2.5} style={{ fill: color }} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
