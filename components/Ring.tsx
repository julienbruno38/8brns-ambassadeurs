/** Anneau de progression lumineux (value de 0 à 100), avec un contenu libre au centre. */
export default function Ring({ value, size, stroke, className = "", children }: { value: number; size: number; stroke: number; className?: string; children?: React.ReactNode }) {
  const pct = Math.max(0, Math.min(100, value));
  const c = size / 2;
  const r = c - stroke / 2;
  return (
    <div className={`ring ${className}`} style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="ring-track" cx={c} cy={c} r={r} strokeWidth={stroke} />
        {pct > 0 && <circle className="ring-value" cx={c} cy={c} r={r} strokeWidth={stroke} pathLength={100} strokeDasharray="100 100" strokeDashoffset={100 - pct} />}
      </svg>
      <div className="ring-label">{children}</div>
    </div>
  );
}
