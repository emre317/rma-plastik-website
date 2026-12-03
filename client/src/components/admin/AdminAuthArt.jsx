/*
  Signature mark for the admin sign-in screens: a technical-drawing take
  on rotational moulding itself — two counter-rotating axes, each
  carrying a mould at its ends, inside a static blueprint frame.
  Pure line art (no photo), animated, decorative only.
*/
export default function AdminAuthArt({ className = '' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 600 600"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      {/* static blueprint frame */}
      <circle className="aaaCompass" cx="300" cy="300" r="284" strokeDasharray="1.5 7" />

      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const x1 = 300 + 286 * cos;
        const y1 = 300 + 286 * sin;
        const x2 = 300 + 300 * cos;
        const y2 = 300 + 300 * sin;
        return <path key={deg} d={`M${x1},${y1} L${x2},${y2}`} className="aaaTick" />;
      })}

      {[[40, 40], [560, 40], [40, 560], [560, 560]].map(([x, y]) => (
        <g key={`${x}-${y}`} className="aaaCrop">
          <path d={`M${x - 10},${y} h20`} />
          <path d={`M${x},${y - 10} v20`} />
        </g>
      ))}

      {/* primary rotation axis */}
      <g className="algRingA">
        <circle cx="300" cy="300" r="220" className="aaaDashed" />
        <path d="M80,300 H520" className="aaaDashed" />
        {[80, 520].map((x) => (
          <g key={x} transform={`translate(${x},300)`}>
            <rect x="-11" y="-21" width="22" height="42" rx="9" className="aaaSolid" />
            <path d="M-11,-4 H11 M-11,10 H11" className="aaaSeam" />
            <circle r="2" cy="-14" className="aaaRivet" />
          </g>
        ))}
      </g>

      {/* secondary rotation axis, perpendicular, drawn as a squashed ellipse for perspective */}
      <g className="algRingB">
        <ellipse cx="300" cy="300" rx="220" ry="78" className="aaaDashed" />
        <path d="M300,222 V378" className="aaaDashed" />
        {[222, 378].map((y) => (
          <g key={y} transform={`translate(300,${y})`}>
            <rect x="-21" y="-11" width="42" height="22" rx="9" className="aaaSolid" />
            <path d="M-4,-11 V11 M10,-11 V11" className="aaaSeam" />
            <circle r="2" cx="-14" className="aaaRivet" />
          </g>
        ))}
      </g>

      {/* hub */}
      <circle cx="300" cy="300" r="11" className="aaaSolid" />
      <path d="M300,282 V318 M282,300 H318" className="aaaSolid" />
    </svg>
  );
}
