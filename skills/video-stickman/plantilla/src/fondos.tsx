// Los fondos: escenas dibujadas por código con profundidad (cielo, cuerpo celeste, siluetas y suelo en perspectiva).
// Cada uno se mueve despacio con el cuadro, así el fondo nunca es una imagen quieta. `fondo` de momentos.json elige
// uno; `hacer.py --revisa` frena los que no existen.
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";

type FondoFn = (f: number, w: number, h: number) => React.ReactNode;

const L = ({ id, stops }: { id: string; stops: [number, string][] }) => (
  <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
    {stops.map(([o, c]) => (
      <stop key={o} offset={o} stopColor={c} />
    ))}
  </linearGradient>
);

/** Estrellas fijas de un cielo: posiciones deterministas por índice, para que no bailen entre cuadros. */
const estrellas = (n: number, semilla: number) =>
  Array.from({ length: n }, (_, i) => {
    const a = Math.sin(i * 127.1 + semilla * 311.7) * 43758.5453;
    const b = Math.sin(i * 269.5 + semilla * 183.3) * 28001.8384;
    const x = (a - Math.floor(a)) * 1;
    const y = (b - Math.floor(b)) * 1;
    return { x, y, r: 1 + ((i * 7 + semilla) % 3) * 0.7, p: (i % 5) * 1.3 };
  });

const marco = (children: React.ReactNode, id: string, stops: [number, string][]) => (
  <svg viewBox={`0 0 100 100`} preserveAspectRatio="xMidYMid slice" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
    <defs>
      <L id={id} stops={stops} />
    </defs>
    {children}
  </svg>
);

/** El suelo en perspectiva: dos líneas que convergen al centro y bandas que se mueven hacia el frente. */
const suelo = (y: number, color: string, lineas: number, velocidad: number, f: number) => {
  const partes: React.ReactNode[] = [];
  for (let i = 0; i < lineas; i++) {
    const p = ((f * velocidad + i / lineas) % 1);
    const yy = y + p * p * (100 - y) * 0.9;
    const ancho = 2 + p * 46;
    partes.push(<line key={i} x1={50 - ancho} y1={yy} x2={50 + ancho} y2={yy} stroke={color} strokeWidth={0.3 + p * 0.5} opacity={0.25 + p * 0.5} />);
  }
  return partes;
};

const NEON: FondoFn = (f) =>
  marco(
    <>
      <rect width="100" height="100" fill="url(#fondo-neon)" />
      {/* sol con rendijas */}
      <circle cx="50" cy="38" r="17" fill="#ffd319" />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x="33" y={40 + i * 3.4} width="34" height={1 + i * 0.7} fill="#2a0a4a" />
      ))}
      {/* montañas */}
      <path d="M0 62 L14 50 L26 60 L38 46 L52 62 L66 48 L80 61 L100 52 L100 100 L0 100 Z" fill="#1b0f3a" />
      <path d="M0 70 L20 60 L40 70 L60 58 L80 70 L100 62 L100 100 L0 100 Z" fill="#120826" />
      {suelo(66, "#ff2ea6", 9, 0.012, f)}
      <line x1="0" y1="66" x2="100" y2="66" stroke="#ff2ea6" strokeWidth="0.5" opacity="0.8" />
      <line x1="50" y1="66" x2="50" y2="100" stroke="#00e5ff" strokeWidth="0.4" opacity="0.7" />
    </>,
    "fondo-neon",
    [[0, "#2a0a4a"], [0.55, "#7b2ff2"], [0.8, "#ff2ea6"], [1, "#120826"]],
  );

const ESPACIO: FondoFn = (f) =>
  marco(
    <>
      <rect width="100" height="100" fill="url(#fondo-espacio)" />
      {estrellas(70, 3).map((s, i) => (
        <circle key={i} cx={s.x * 100} cy={s.y * 62} r={s.r * 0.35} fill="#fff" opacity={0.35 + 0.4 * Math.abs(Math.sin(f * 0.05 + s.p))} />
      ))}
      {/* planeta con anillo */}
      <circle cx="68" cy="30" r="11" fill="#e8a04c" opacity="0.95" />
      <ellipse cx="68" cy="30" rx="20" ry="4.5" fill="none" stroke="#e8a04c" strokeWidth="0.8" opacity="0.7" transform="rotate(-18 68 30)" />
      <circle cx="71" cy="27" r="2.4" fill="#c97f35" />
      <circle cx="65" cy="33" r="1.6" fill="#c97f35" />
      {/* suelo estrellado */}
      <rect x="0" y="62" width="100" height="38" fill="#0b1030" />
      {estrellas(40, 9).map((s, i) => (
        <circle key={i} cx={(s.x * 100 + f * 0.02 * ((i % 3) + 1)) % 100} cy={62 + s.y * 36} r={0.3} fill="#fff" opacity="0.6" />
      ))}
    </>,
    "fondo-espacio",
    [[0, "#05060f"], [1, "#141a3d"]],
  );

const CIUDAD: FondoFn = (f) =>
  marco(
    <>
      <rect width="100" height="100" fill="url(#fondo-ciudad)" />
      <circle cx="72" cy="24" r="8" fill="#f4e9c8" opacity="0.9" />
      {/* dos filas de edificios */}
      {Array.from({ length: 9 }, (_, i) => {
        const h = 14 + ((i * 37) % 18);
        return <rect key={i} x={i * 12 - 2} y={66 - h} width={9} height={h} fill="#0d0a1f" opacity={0.85} />;
      })}
      {Array.from({ length: 11 }, (_, i) => {
        const h = 8 + ((i * 53) % 12);
        return <rect key={i} x={i * 10 - 1} y={66 - h} width={8} height={h} fill="#070512" />;
      })}
      {/* ventanas encendidas */}
      {Array.from({ length: 60 }, (_, i) => {
        const bx = (i * 53) % 100, by = 52 + ((i * 29) % 12);
        return <rect key={i} x={bx} y={by} width="0.8" height="1" fill="#ffd97a" opacity={0.5 + 0.4 * Math.sin(f * 0.03 + i)} />;
      })}
      <rect x="0" y="66" width="100" height="34" fill="#0a0718" />
      {suelo(66, "#4a3a8c", 8, 0.01, f)}
    </>,
    "fondo-ciudad",
    [[0, "#1a1440"], [0.6, "#4a2a6e"], [1, "#0a0718"]],
  );

const OCEANO: FondoFn = (f) =>
  marco(
    <>
      <rect width="100" height="62" fill="url(#fondo-oceano)" />
      <circle cx="30" cy="20" r="9" fill="#fff3c4" opacity="0.95" />
      {/* olas: bandas que suben y bajan */}
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          d={`M0 ${56 + i * 7} Q 12.5 ${52 + i * 7 + Math.sin(f * 0.06 + i) * 1.6} 25 ${56 + i * 7} T 50 ${56 + i * 7} T 75 ${56 + i * 7} T 100 ${56 + i * 7} V100 H0 Z`}
          fill={i % 2 ? "#0e4d6e" : "#0a3a52"}
          opacity={0.9}
        />
      ))}
      {/* espuma moviéndose */}
      {Array.from({ length: 14 }, (_, i) => {
        const x = (i * 37 + f * 0.15 * ((i % 3) + 1)) % 100;
        return <circle key={i} cx={x} cy={55 + ((i * 13) % 30)} r={0.5} fill="#bfe8ff" opacity="0.5" />;
      })}
    </>,
    "fondo-oceano",
    [[0, "#7ec8e3"], [0.6, "#2e86ab"], [1, "#0a3a52"]],
  );

const DESIERTO: FondoFn = (f) =>
  marco(
    <>
      <rect width="100" height="62" fill="url(#fondo-desierto)" />
      <circle cx="50" cy="26" r="11" fill="#ffe9b0" opacity="0.95" />
      {/* dunas */}
      <path d="M0 62 Q 25 50 50 60 T 100 58 L100 100 L0 100 Z" fill="#c97b3d" />
      <path d="M0 74 Q 30 62 60 72 T 100 70 L100 100 L0 100 Z" fill="#a85f2e" />
      <path d="M0 88 Q 40 78 70 86 T 100 84 L100 100 L0 100 Z" fill="#7d4520" />
      {/* arena moviéndose */}
      {Array.from({ length: 20 }, (_, i) => {
        const x = (i * 41 + f * 0.1 * ((i % 4) + 1)) % 100;
        return <circle key={i} cx={x} cy={66 + ((i * 17) % 30)} r={0.4} fill="#f4d9a0" opacity="0.4" />;
      })}
    </>,
    "fondo-desierto",
    [[0, "#f7d9a0"], [0.55, "#e8a35c"], [1, "#c97b3d"]],
  );

const BOSQUE: FondoFn = (f) =>
  marco(
    <>
      <rect width="100" height="62" fill="url(#fondo-bosque)" />
      {/* dos filas de árboles */}
      {Array.from({ length: 8 }, (_, i) => {
        const x = i * 14 - 3 + (i % 2) * 5;
        const h = 22 + ((i * 29) % 14);
        return (
          <g key={i} opacity={i % 2 ? 0.7 : 0.95}>
            <rect x={x} y={62 - h * 0.4} width="2.2" height={h * 0.4} fill="#0e2417" />
            <path d={`M${x - 6} ${62 - h * 0.3} L${x + 1} ${62 - h} L${x + 8} ${62 - h * 0.3} Z`} fill="#123524" />
          </g>
        );
      })}
      <rect x="0" y="62" width="100" height="38" fill="#0a1a10" />
      {Array.from({ length: 16 }, (_, i) => {
        const x = (i * 31 + f * 0.06) % 100;
        return <circle key={i} cx={x} cy={64 + ((i * 19) % 32)} r={0.5} fill="#9fe6b0" opacity="0.35" />;
      })}
      {suelo(62, "#2e5d3a", 7, 0.008, f)}
    </>,
    "fondo-bosque",
    [[0, "#bfe6c8"], [0.55, "#4d8a5f"], [1, "#0a1a10"]],
  );

const CUARTO: FondoFn = (f) =>
  marco(
    <>
      <rect width="100" height="100" fill="url(#fondo-cuarto)" />
      {/* ventana con luz y fuera la noche */}
      <rect x="14" y="14" width="26" height="34" fill="#101a3a" />
      <rect x="14" y="14" width="26" height="34" fill="none" stroke="#3a2c1a" strokeWidth="1.4" />
      <line x1="27" y1="14" x2="27" y2="48" stroke="#3a2c1a" strokeWidth="1" />
      <line x1="14" y1="31" x2="40" y2="31" stroke="#3a2c1a" strokeWidth="1" />
      {estrellas(10, 5).map((s, i) => (
        <circle key={i} cx={14 + s.x * 26} cy={14 + s.y * 34} r={0.5} fill="#fff" opacity={0.6 + 0.3 * Math.sin(f * 0.04 + i)} />
      ))}
      {/* suelo de madera y una planta */}
      <rect x="0" y="62" width="100" height="38" fill="#3a2415" />
      {Array.from({ length: 6 }, (_, i) => (
        <line key={i} x1="0" y1={66 + i * 6} x2="100" y2={66 + i * 6} stroke="#2a1a0e" strokeWidth="0.4" opacity="0.7" />
      ))}
      <g>
        <path d={`M82 ${66 - Math.sin(f * 0.08) * 1.5} q-8 -12 -2 -22 q8 8 4 22`} fill="#2e7d4f" />
        <path d={`M86 ${66 - Math.cos(f * 0.07) * 1.5} q8 -12 2 -22 q-8 8 -4 22`} fill="#3a9d63" />
        <rect x="81" y="64" width="10" height="8" fill="#7a4a26" />
      </g>
      {/* lámpara cálida */}
      <circle cx="60" cy="22" r="7" fill="#ffd98a" opacity={0.5 + 0.1 * Math.sin(f * 0.1)} />
      <rect x="57" y="18" width="6" height="9" rx="2" fill="#5a3a1a" />
    </>,
    "fondo-cuarto",
    [[0, "#2e2016"], [1, "#1a120c"]],
  );

const ABSTRACTO: FondoFn = (f) =>
  marco(
    <>
      <rect width="100" height="100" fill="#0b0b14" />
      {[
        { x: 24, y: 26, r: 13, c: "#ff5d8f", v: 0.05 },
        { x: 70, y: 20, r: 9, c: "#4dc3ff", v: 0.07 },
        { x: 80, y: 60, r: 16, c: "#b98cff", v: 0.04 },
        { x: 20, y: 70, r: 8, c: "#ffd166", v: 0.06 },
      ].map((b, i) => (
        <g key={i} opacity={0.5 + 0.3 * Math.sin(f * b.v * 10 + i * 2)}>
          <circle cx={b.x + Math.sin(f * b.v) * 6} cy={b.y + Math.cos(f * b.v * 1.3) * 5} r={b.r} fill={b.c} opacity="0.28" />
          <circle cx={b.x + Math.sin(f * b.v) * 6} cy={b.y + Math.cos(f * b.v * 1.3) * 5} r={b.r * 0.45} fill={b.c} opacity="0.5" />
        </g>
      ))}
      <line x1="10" y1="88" x2="90" y2="88" stroke="#2a2a44" strokeWidth="0.5" />
    </>,
    "fondo-abstracto",
    [[0, "#0b0b14"], [1, "#0b0b14"]],
  );

export const FONDOS: Record<string, FondoFn> = {
  neon: NEON,
  espacio: ESPACIO,
  ciudad: CIUDAD,
  oceano: OCEANO,
  desierto: DESIERTO,
  bosque: BOSQUE,
  cuarto: CUARTO,
  abstracto: ABSTRACTO,
};

export const NOMBRES_FONDOS = Object.keys(FONDOS);

/** El fondo de la escena en el cuadro `f`, a todo el cuadro. */
export const Fondo: React.FC<{ id: string; f: number; w: number; h: number }> = ({ id, f, w, h }) => {
  const fn = FONDOS[id] ?? FONDOS.neon;
  return <div style={{ position: "absolute", inset: 0 }}>{fn(f, w, h)}</div>;
};

/** `useCurrentFrame` aquí para que el fondo sepa su cuadro sin que el padre se lo pase. */
export const FondoVivo: React.FC<{ id: string; w: number; h: number }> = ({ id, w, h }) => {
  const f = useCurrentFrame();
  return <Fondo id={id} f={f} w={w} h={h} />;
};

export { useVideoConfig };
