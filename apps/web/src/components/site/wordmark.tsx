import type { CSSProperties, ReactNode } from 'react';

/*
 * El logo en vector, medido sobre las capas del banner animado (lienzo 880 x 260).
 * Las animaciones viven en app/(site)/hero.css: sin ellas, cada pieza ya está en su lugar final.
 */
const SWOOSH = 'M20.5 241.5C50 181.4 134.6 154.3 196.5 174.6C147.8 173.8 94.6 185.9 60 222.5C46.6 228.4 35 238 20.5 241.5z';
const A = 'M106 63.3L153 161.6Q138 162.3 124.7 164.2L106 121.3L78.9 179Q56.5 191.2 36.8 204.2zM133.4 189.4L161.3 183.9L185.2 234H153.3zM59 223.4L54 234H40.5Q50 230.6 59 223.4z';
const PLUS = 'M818.4 136H839V164H863V181.3H839V209H818.8V181.3H793V164H818.4z';
const STAR = 'M131.3 4L138.4 29.6L160.5 37L138.6 44.6L131.3 70.5L124.2 44.8L102 37.3L124.2 29.6z';
const CAP = 'M160.9 78H272.1V95.5H160.9z';
const LINTEL = 'M169 105H264V119H169z';
const SHAFTS = ['M184 118.5H198.5V165L184 160.6z', 'M208 118.5H223V233.5H208z', 'M233.4 118.5H248.2V233.5H233.4z'];
const LETTERS = [
  'M281 119H299V162H351V119H369V224H351V179H299V224H281z',
  'M397.7 119H472.6V136H415.5V162H462V179H415.5V206H473V224H397.7z',
  'M492 119H506.3L562.8 190V119H580V224H566L509.1 152.3V224H492z',
  'M604.9 119H679V136H623V162H669V179H623V206H679V224H604.9z',
  'M740.4 114.5L790.2 224H769.4L739.6 154.1L707.9 224H688.8z',
];
const ALL = [A, SWOOSH, CAP, LINTEL, ...SHAFTS, STAR, ...LETTERS, PLUS];

const FACETS: [string, string][] = [
  ['M131.3 37.2V4L124.2 29.6z', '#14a5ef'], ['M131.3 37.2V4L138.4 29.6z', '#1fe0f8'],
  ['M131.3 37.2H160.5L138.4 29.6z', '#10d8f8'], ['M131.3 37.2L160.5 37L138.6 44.6z', '#0073e5'],
  ['M131.3 37.2V70.5L138.6 44.6z', '#0a8fea'], ['M131.3 37.2V70.5L124.2 44.8z', '#0766bd'],
  ['M131.3 37.2L102 37.3L124.2 44.8z', '#037fe1'], ['M131.3 37.2L102 37.3L124.2 29.6z', '#0bd4f9'],
];

/** El emblema solo, por piezas y con los mismos colores, para quien lo dibuje de otra forma (`entry-art.tsx`). `along`: de dónde a dónde va el degradado. */
export const EMBLEM: { name: 'shafts' | 'lintel' | 'cap' | 'a' | 'swoosh' | 'star'; along: [number, number, number, number]; shapes: [string, string][] }[] = [
  { name: 'a', along: [106, 63, 106, 234], shapes: [[A, '#ffffff #fdfdfe #f4f5f8 #dfe4ee']] },
  { name: 'shafts', along: [215, 118, 215, 233], shapes: SHAFTS.map((d) => [d, '#01e0ff #0098ef #0089ea #00b5f7 #02c4fd #0068d6']) },
  { name: 'lintel', along: [169, 112, 264, 112], shapes: [[LINTEL, '#0296f3 #00c1fc #00f0ff #00dcfe #00b6fa #008ce8']] },
  { name: 'cap', along: [161, 87, 272, 87], shapes: [[CAP, '#0296f3 #00c1fc #00f0ff #00dcfe #00b6fa #008ce8']] },
  { name: 'swoosh', along: [20, 240, 190, 200], shapes: [[SWOOSH, '#0a5fc6 #0297f3 #03b3fc #0166d8 #0097f0 #03c6fe #01e8f8 #01b6ff #0aa2ef #4fd0f5']] },
  { name: 'star', along: [102, 4, 160.5, 70.5], shapes: FACETS },
];

const Stops = ({ of }: { of: string }) => <>{of.split(' ').map((color, i, all) => <stop key={i} offset={i / (all.length - 1)} stopColor={color} />)}</>;
const at = (start: number, seconds: number, extra: Record<string, string> = {}) => ({ '--at': `${start}s`, '--for': `${seconds}s`, ...extra }) as CSSProperties;
const Glow = ({ x, y, rx, ry, start, turn }: { x: number; y: number; rx: number; ry: number; start: number; turn?: number }) => <ellipse transform={turn ? `rotate(${turn})` : undefined} className="hw-glow" cx={x} cy={y} rx={rx} ry={ry} fill="url(#hw-halo)" style={at(start, 0.9)} />;
const Masked = ({ to, children }: { to: number; children: ReactNode }) => <g clipPath={`url(#hw-to-${to})`}>{children}</g>;

export function Wordmark({ className }: { className?: string }) {
  return (
    <svg viewBox="13 0 857 246" className={className} aria-hidden overflow="visible">
      <defs>
        <linearGradient id="hw-white" x1="0" y1="0" x2="0" y2="1"><Stops of="#ffffff #fdfdfe #f4f5f8 #e4e7ed" /></linearGradient>
        <linearGradient id="hw-shade" x1="0" y1="0" x2="0" y2="1"><Stops of="#aeb4c0 #6d7482" /></linearGradient>
        <linearGradient id="hw-swoosh" gradientUnits="userSpaceOnUse" x1="20" y1="240" x2="190" y2="200"><Stops of="#0a5fc6 #0297f3 #03b3fc #0166d8 #0097f0 #03c6fe #01e8f8 #01b6ff #0aa2ef #4fd0f5" /></linearGradient>
        <linearGradient id="hw-beam"><Stops of="#0296f3 #00c1fc #00f0ff #00dcfe #00b6fa #008ce8" /></linearGradient>
        <linearGradient id="hw-shaft-0" x1="0" y1="0" x2="0" y2="1"><Stops of="#02c8ff #0098ef #0089ea #00c0fa #03eafe" /></linearGradient>
        <linearGradient id="hw-shaft-1" x1="0" y1="0" x2="0" y2="1"><Stops of="#01e7fe #00b8fa #008cec #00b5f7 #01dcfe #00aef8 #0078e0 #1157b7" /></linearGradient>
        <linearGradient id="hw-shaft-2" x1="0" y1="0" x2="0" y2="1"><Stops of="#01bdfd #02b0f8 #0083e7 #00b2f5 #01cbfb #009ff1 #006cd9 #1058be" /></linearGradient>
        <linearGradient id="hw-plus" x1="0.35" y1="0" x2="0.62" y2="1"><Stops of="#12e4fb #00d2fc #00b8fb #0190ee #0055cd" /></linearGradient>
        <radialGradient id="hw-core"><stop offset="0" stopColor="#eaffff" /><stop offset="1" stopColor="#7df3ff" stopOpacity="0" /></radialGradient>
        <radialGradient id="hw-halo"><stop offset="0" stopColor="#00e0ff" stopOpacity="0.7" /><stop offset="0.25" stopColor="#00dcff" stopOpacity="0.32" /><stop offset="0.6" stopColor="#00d4ff" stopOpacity="0.07" /><stop offset="1" stopColor="#00d4ff" stopOpacity="0" /></radialGradient>
        <linearGradient id="hw-ray"><stop offset="0" stopColor="#00d4ff" stopOpacity="0" /><stop offset="0.5" stopColor="#ebfcff" /><stop offset="1" stopColor="#00d4ff" stopOpacity="0" /></linearGradient>
        <linearGradient id="hw-ray-y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#00d4ff" stopOpacity="0" /><stop offset="0.5" stopColor="#ebfcff" /><stop offset="1" stopColor="#00d4ff" stopOpacity="0" /></linearGradient>
        <linearGradient id="hw-sheen" x1="0" y1="0" x2="1" y2="0.35"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.36" stopColor="#b4f0ff" stopOpacity="0.32" /><stop offset="0.5" stopColor="#fff" stopOpacity="0.9" /><stop offset="0.64" stopColor="#b4f0ff" stopOpacity="0.32" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
        {[228, 237, 240].map((y) => <clipPath key={y} id={`hw-to-${y}`}><rect x="-60" y="-60" width="1000" height={y + 60} /></clipPath>)}
        <clipPath id="hw-all">{ALL.map((d) => <path key={d} d={d} />)}</clipPath>
      </defs>

      <g className="hw-guides" stroke="#00d4ff">
        <path d="M-60 225H940" opacity="0.3" /><path d="M-20 116H900" stroke="#b4dcff" strokeDasharray="4 7" opacity="0.14" />
      </g>

      <g className="hw-far"><Glow x={100} y={203} rx={118} ry={34} turn={-24} start={0.38} /></g>
      <g className="hw-near">
        <Masked to={240}>
          <g className="hw-rise" style={at(0.18, 0.64, { '--dx': '-9px', '--dy': '41px' })}>
            <path d={A} fill="url(#hw-white)" /><path d="M106 121.3L78.9 179L75 181.2z" fill="url(#hw-shade)" />
          </g>
        </Masked>
      </g>
      <g className="hw-far">
        <path className="hw-swoosh" d={SWOOSH} fill="url(#hw-swoosh)" />
        <circle className="hw-tip" r="24" fill="url(#hw-halo)" />
      </g>
      <g className="hw-near">
        <Glow x={216} y={150} rx={104} ry={112} start={0.85} />
        <Masked to={237}>
          {SHAFTS.map((d, i) => <path key={d} className="hw-rise" d={d} fill={`url(#hw-shaft-${i})`} style={at(0.56 + i * 0.07, 0.5, { '--dy': '31px' })} />)}
        </Masked>
        <path className="hw-rise" d={LINTEL} fill="url(#hw-beam)" style={at(0.86, 0.44, { '--dy': '-30px' })} />
        <path className="hw-cap" d={CAP} fill="url(#hw-beam)" />
      </g>
      <g className="hw-far">
        <Glow x={131} y={37} rx={64} ry={64} start={0.6} />
        <g className="hw-star">
          {FACETS.map(([d, fill]) => <path key={d} d={d} fill={fill} stroke={fill} strokeWidth="0.4" />)}
          <circle cx="131.3" cy="37.2" r="8" fill="url(#hw-core)" opacity="0.8" />
        </g>
        <g className="hw-flare"><rect x="73" y="36.5" width="116" height="1.5" fill="url(#hw-ray)" /><rect x="130.6" y="-5" width="1.4" height="84" fill="url(#hw-ray-y)" /></g>
      </g>
      <g className="hw-near">
        {LETTERS.map((d, i) => (
          <Masked key={d} to={228}>
            <g className="hw-rise" style={at(0.9 + i * 0.11, 0.58, { '--dy': '44px', '--sy': '1.07' })}>
              <path d={d} fill="url(#hw-white)" />{i === 4 ? <path d="M739.6 154.1L769.4 224H773.6z" fill="url(#hw-shade)" /> : null}
            </g>
          </Masked>
        ))}
      </g>
      <g className="hw-far">
        <Glow x={828} y={172} rx={88} ry={88} start={1.4} />
        <path className="hw-plus" d={PLUS} fill="url(#hw-plus)" />
      </g>
      <g clipPath="url(#hw-all)"><rect className="hw-sheen" x="-160" y="-10" width="190" height="270" fill="url(#hw-sheen)" /></g>
    </svg>
  );
}
