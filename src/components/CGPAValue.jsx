import { AlertTriangle } from 'lucide-react';

export default function CGPAValue({ value, className = '' }) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return <span className={`cgpa-missing ${className}`}>CGPA unavailable</span>;
  const belowTarget = numeric < 8;
  return (
    <span className={`cgpa-value ${belowTarget ? 'cgpa-below-target' : ''} ${className}`}>
      {belowTarget && <AlertTriangle size={13} aria-hidden="true" />}
      <span>{numeric.toFixed(1)}</span>
      {belowTarget && <span className="sr-only"> below the 8.0 academic attention threshold</span>}
    </span>
  );
}
