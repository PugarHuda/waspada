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

const HANDSET = "M-52 -10 Q0 -40 52 -10 L58 14 Q60 24 50 24 H30 Q22 24 21 15 L20 6 Q0 -4 -20 6 L-21 15 Q-22 24 -30 24 H-50 Q-60 24 -58 14 Z";

/** The phone cord. It pulls straight as the caller pushes, and snaps if the code gets out. */
export function Cord({ pressure, snapped = false, phone = false }: { pressure: number; snapped?: boolean; phone?: boolean }) {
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
    <svg className="cord" viewBox={`-90 -34 ${W + 180} 164`} role="img" aria-label={label} data-tight={pressure > 0.6 || snapped}>
      <path ref={left} className="coil" />
      <path ref={right} className="coil" />
      <path className="handset caller-end" d={HANDSET} transform="translate(-30 26) rotate(-68)" />
      {phone
        ? <path className="coil" d={`M${W + 19} 44 C${W + 24} 0 ${W - 45} 20 ${W - 45} -22`} />
        : <path className="handset" d={HANDSET} transform={`translate(${W + 32} 26) rotate(68)`} />}
    </svg>
  );
}
