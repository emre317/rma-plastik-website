/*
  Hand-drawn blueprint-style sketch of a rotomoulded storage tank —
  decorative only, stands in for a stock photo on the login panel.
  Pure line art so it reads as a technical drawing, not a pasted image.
*/
export default function AdminAuthArt({ className = '' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 420 620"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle className="aaaCompass" cx="210" cy="320" r="255" strokeDasharray="1.5 7" />

      {/* corner registration marks */}
      {[[36, 40], [384, 40], [36, 580], [384, 580]].map(([x, y]) => (
        <g key={`${x}-${y}`} className="aaaCrop">
          <path d={`M${x - 10},${y} h20`} />
          <path d={`M${x},${y - 10} v20`} />
        </g>
      ))}

      {/* tank seams: front arc solid, back arc dashed */}
      {[140, 260, 360, 440].map((y, i) => (
        <g key={y}>
          <path d={`M132,${y} A78,20 0 0,0 288,${y}`} className="aaaSolid" />
          <path d={`M132,${y} A78,20 0 0,1 288,${y}`} className="aaaDashed" />
          {i === 0 && (
            <>
              <circle cx="150" cy={y - 2} r="2" className="aaaRivet" />
              <circle cx="270" cy={y - 2} r="2" className="aaaRivet" />
            </>
          )}
        </g>
      ))}

      {/* body sides */}
      <path d="M132,140 V440" className="aaaSolid" />
      <path d="M288,140 V440" className="aaaSolid" />

      {/* manhole cover */}
      <ellipse cx="172" cy="118" rx="13" ry="4.5" className="aaaSolid" />
      <path d="M172,122.5 V140" className="aaaSolid" />

      {/* ladder */}
      <path d="M252,150 V460" className="aaaSolid" />
      <path d="M270,160 V452" className="aaaSolid" />
      {Array.from({ length: 9 }, (_, i) => 168 + i * 36).map((y) => (
        <path key={y} d={`M252,${y} H270`} className="aaaSolid" />
      ))}

      {/* support frame */}
      <path d="M150,455 L108,566 H318 L270,455" className="aaaSolid" />
      <path d="M150,455 L270,455" className="aaaDashed" />
      <path d="M108,566 L318,566" className="aaaSolid" />

      {/* dimension line */}
      <path d="M132,598 V606 M288,598 V606 M132,602 H288" className="aaaDim" />

      {/* stray drafting crosses */}
      {[[60, 150], [360, 480], [70, 500]].map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x - 6},${y} h12 M${x},${y - 6} v12`} className="aaaCross" />
      ))}
    </svg>
  );
}
