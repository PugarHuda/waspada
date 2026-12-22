import { useEffect, useRef } from "react";

const W = 1000;
const LOOPS = 30;

function coil(from: number, to: number, tension: number, droop: number) {
  const radius = 21 * (1 - tension) + 1.2;
  const steps = Math.round(LOOPS * 14 * (to - from));
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps;
    const angle = t * LOOPS * Math.PI * 2;
    const sag = Math.sin(t * Math.PI) * 26 * (1 - tension) + droop * Math.abs(i / steps - (from === 0 ? 0 : 1)) ** 2;
    d += `${i ? "L" : "M"}${(t * W + radius * 1.1 * Math.cos(angle)).toFixed(1)} ${(46 + sag + radius * Math.sin(angle)).toFixed(1)}`;
  }
  return d;
}

/** The phone cord. It pulls straight as the caller pushes, and snaps if the code gets out. */
export function Cord({ pressure, snapped = false }: { pressure: number; snapped?: boolean }) {
  const left = useRef<SVGPathElement>(null);
  const right = useRef<SVGPathElement>(null);
  const shown = useRef(pressure);

  useEffect(() => {
    const from = shown.current;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const began = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const t = still ? 1 : Math.min(1, (now - began) / 700);
      const eased = 1 - (1 - t) ** 3;
      const p = from + (pressure - from) * eased;
      shown.current = p;
      if (snapped) {
        left.current?.setAttribute("d", coil(0, 0.43, 0.45, 70 * eased));
        right.current?.setAttribute("d", coil(0.57, 1, 0.45, 70 * eased));
      } else {
        left.current?.setAttribute("d", coil(0, 1, p, 0));
        right.current?.setAttribute("d", "");
      }
      if (t < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [pressure, snapped]);

  const label = snapped ? "The cord has snapped: the code got out." : `Pressure from the caller: ${Math.round(pressure * 100)}%`;
  return (
    <svg className="cord" viewBox={`-30 0 ${W + 60} 130`} role="img" aria-label={label} data-tight={pressure > 0.6 || snapped}>
      <path ref={left} />
      <path ref={right} />
    </svg>
  );
}
