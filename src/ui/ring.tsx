import { STEPS, type Step } from "@/core/types";

/**
 * The mark of the app and the progress of a reel, in one: four arcs, one per step.
 * The arc for `closing` draws itself in.
 */
export function Ring({
  done,
  closing,
  width = 10,
  className = "size-10",
  children,
}: {
  done: readonly Step[];
  closing?: Step;
  /** Stroke, on a ring 100 across. */
  width?: number;
  className?: string;
  children?: React.ReactNode;
}) {
  const r = 50 - width / 2;
  // Round caps reach past an arc's ends, so leave room for them and a sliver of air.
  const cap = (width / (2 * Math.PI * r)) * 100;
  const arc = 25 - cap - 2.4;
  return (
    <span className={`relative grid shrink-0 place-items-center ${className}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 -rotate-90">
        {STEPS.map((s, i) => (
          <g key={s} transform={`rotate(${i * 90 + ((25 - arc) / 2) * 3.6} 50 50)`}>
            {[false, true].map((filled) =>
              filled && !done.includes(s) ? null : (
                <circle
                  key={String(filled)}
                  cx="50"
                  cy="50"
                  r={r}
                  pathLength={100}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={width}
                  strokeLinecap="round"
                  strokeDasharray={`${arc} 200`}
                  className={filled ? (s === closing ? "ring-draw" : "") : "opacity-15"}
                />
              ),
            )}
          </g>
        ))}
      </svg>
      {children && <span className="relative">{children}</span>}
    </span>
  );
}

export function Logo({ large = false }: { large?: boolean }) {
  return (
    <Ring done={STEPS} width={13} className={large ? "size-18" : "size-9"}>
      <svg viewBox="0 0 24 24" aria-hidden="true" className={`block fill-current ${large ? "size-7" : "size-3.5"}`}>
        <path d="M6 4.5v15q0 1.5 1.3.7l12-7.5q1-.7 0-1.4l-12-7.5Q6 3 6 4.5z" />
      </svg>
    </Ring>
  );
}
