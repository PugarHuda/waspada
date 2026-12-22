/** A rotary dial with ten holes. As a score, each lit hole is worth ten points. */
export function Dial({ score, size = 100 }: { score?: number; size?: number }) {
  const lit = score === undefined ? 0 : Math.round(score / 10);
  return (
    <g transform={`scale(${size / 100})`}>
      <circle r="100" className="dial-plate" />
      {Array.from({ length: 10 }, (_, i) => {
        const a = ((-60 - i * 30) * Math.PI) / 180;
        const x = 73 * Math.cos(a), y = 73 * Math.sin(a);
        return (
          <g key={i} className={i < lit ? "hole lit" : "hole"} style={{ transitionDelay: `${i * 70}ms` }}>
            <circle cx={x} cy={y} r="16" />
            {score === undefined && <text x={x} y={y + 6} textAnchor="middle">{(i + 1) % 10}</text>}
          </g>
        );
      })}
      <circle r="42" className="dial-hub" />
      <path d="M62 62 L82 82" className="dial-stop" />
    </g>
  );
}

export function ScoreDial({ score }: { score: number }) {
  return (
    <svg className="score-dial" viewBox="-104 -104 208 208" role="img" aria-label={`Score: ${score} out of 100`}>
      <Dial score={score} />
      <text y="17" textAnchor="middle" className="score-number">{score}</text>
    </svg>
  );
}

/** The wall phone, off the hook. Its handset hangs at the far end of the cord. */
export function WallPhone() {
  return (
    <svg className="phone" viewBox="0 0 300 372" aria-hidden="true">
      <path className="phone-hook" d="M58 52 V22 q0 -12 12 -12 h16 q12 0 12 12 V52 M202 52 V22 q0 -12 12 -12 h16 q12 0 12 12 V52" />
      <rect className="phone-body" x="14" y="46" width="272" height="318" rx="46" />
      <rect className="phone-lip" x="44" y="72" width="212" height="16" rx="8" />
      <g transform="translate(150 206)"><Dial /></g>
      <rect className="phone-card" x="98" y="322" width="104" height="24" rx="5" />
      <text className="phone-label" x="150" y="339" textAnchor="middle">Waspada</text>
    </svg>
  );
}
