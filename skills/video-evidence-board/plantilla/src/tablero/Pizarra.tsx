// El tablero: la superficie verde azulado moteada, el mapa desgastado que la cubre (líneas de nivel
// sembradas, nombres de lugares tenues) y las capas de "filmación" — la lámpara de escritorio que deriva,
// la banda de sombra que cruza, la viñeta y el grano. Todo determinista por cuadro.
import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import { ANCHO, ALTO, FPS, T, TABLERO_ANCHO, TABLERO_ALTO, MONO, ESCALA } from "../tema";
import type { MapaPlan } from "../director/plan";
import type { VistaCamara } from "../camara";
import { azar } from "./util";

const RUIDO =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.012 0.02' numOctaves='4' seed='7'/%3E%3CfeColorMatrix values='0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0 0.5 0 0 0 0.6 0'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23n)'/%3E%3C/svg%3E\")";

const GRANO =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='240' height='240' filter='url(%23n)'/%3E%3C/svg%3E\")";

/** La superficie del tablero: fieltro verde con motas suaves y bordes más oscuros. */
export function Superficie() {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: `radial-gradient(ellipse 90% 80% at 50% 45%, ${T.tableroClaro} 0%, ${T.tablero} 55%, #162826 100%)`,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: RUIDO,
          backgroundSize: "300px 300px",
          opacity: 0.5,
          mixBlendMode: "overlay",
        }}
      />
      {/* motas claras y oscuras, sembradas */}
      {Array.from({ length: 26 }, (_, i) => {
        const x = azar(11, i) * TABLERO_ANCHO;
        const y = azar(23, i) * TABLERO_ALTO;
        const r = 120 + azar(37, i) * 380;
        const claro = azar(41, i) > 0.5;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x - r / 2,
              top: y - r / 2,
              width: r,
              height: r,
              borderRadius: "50%",
              background: `radial-gradient(circle, ${claro ? "rgba(44,74,71,0.5)" : "rgba(20,36,34,0.55)"} 0%, transparent 70%)`,
            }}
          />
        );
      })}
    </div>
  );
}

/** Curva de nivel aproximada: una caminata cerrada con puntos sembrados, suavizada. */
function curvaNivel(semilla: number, i: number, cx: number, cy: number, escala: number): string {
  const n = 9;
  const pts: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const ang = (k / n) * Math.PI * 2;
    const rr = escala * (0.55 + azar(semilla, i * 31 + k) * 0.8);
    pts.push([cx + Math.cos(ang) * rr * 1.35, cy + Math.sin(ang) * rr * 0.8]);
  }
  // Catmull-Rom → bezier para que la línea no sea un polígono torpe.
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let k = 0; k < n; k++) {
    const p0 = pts[(k - 1 + n) % n];
    const p1 = pts[k];
    const p2 = pts[(k + 1) % n];
    const p3 = pts[(k + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + " Z";
}

/** El mapa impreso en el tablero: curvas de nivel tenues, nombres de lugares en versalitas y unos pocos
 *  caminos. Los puntos con nombre (los que la historia usa) van más marcados. */
export function Mapa({ mapa }: { mapa: MapaPlan }) {
  const caminos = useMemo(() => {
    const pts = mapa.puntos;
    const out: string[] = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i].pos;
      const b = pts[i + 1].pos;
      const mx = (a[0] + b[0]) / 2 + (azar(mapa.semilla, i * 7) - 0.5) * 300;
      const my = (a[1] + b[1]) / 2 + (azar(mapa.semilla, i * 13) - 0.5) * 200;
      out.push(`M ${a[0]} ${a[1]} Q ${mx} ${my} ${b[0]} ${b[1]}`);
    }
    return out;
  }, [mapa]);

  return (
    <svg
      width={TABLERO_ANCHO}
      height={TABLERO_ALTO}
      style={{ position: "absolute", inset: 0, overflow: "visible" }}
    >
      {/* manchas de "territorio": manchas suaves que recuerdan continentes/regiones */}
      {Array.from({ length: 7 }, (_, i) => {
        const cx = TABLERO_ANCHO * (0.18 + azar(mapa.semilla, i * 3) * 0.64);
        const cy = TABLERO_ALTO * (0.2 + azar(mapa.semilla, i * 5 + 1) * 0.6);
        const rx = 500 + azar(mapa.semilla, i * 7 + 2) * 900;
        const ry = 320 + azar(mapa.semilla, i * 11 + 3) * 600;
        return (
          <ellipse
            key={`t${i}`}
            cx={cx}
            cy={cy}
            rx={rx}
            ry={ry}
            fill="none"
            stroke={T.mapaLinea}
            strokeOpacity={0.16}
            strokeWidth={3}
            strokeDasharray="2 14"
            transform={`rotate(${azar(mapa.semilla, i) * 60 - 30} ${cx} ${cy})`}
          />
        );
      })}
      {/* curvas de nivel */}
      {Array.from({ length: 22 }, (_, i) => (
        <path
          key={`n${i}`}
          d={curvaNivel(mapa.semilla + i * 17, i, TABLERO_ANCHO * (0.25 + azar(mapa.semilla, i * 19) * 0.5), TABLERO_ALTO * (0.3 + azar(mapa.semilla, i * 23) * 0.4), 260 + azar(mapa.semilla, i * 29) * 420)}
          fill="none"
          stroke={T.mapaLinea}
          strokeOpacity={0.13 + azar(mapa.semilla, i * 31) * 0.12}
          strokeWidth={1.6}
        />
      ))}
      {/* caminos entre puntos */}
      {caminos.map((d, i) => (
        <path key={`c${i}`} d={d} fill="none" stroke={T.mapaLinea} strokeOpacity={0.3} strokeWidth={2.4} strokeDasharray="10 14" />
      ))}
      {/* nombres de lugares: tenues, en versalitas condensadas */}
      {mapa.puntos.map((p, i) => (
        <text
          key={p.id}
          x={p.pos[0]}
          y={p.pos[1] - 26}
          textAnchor="middle"
          fill={T.mapaNombre}
          fillOpacity={0.55}
          fontFamily={MONO}
          fontSize={30}
          letterSpacing={4}
        >
          {p.nombre.toUpperCase()}
        </text>
      ))}
      {/* rótulos decorativos del mapa */}
      {["N", "S", "E", "O"].map((c, i) => (
        <text
          key={c}
          x={TABLERO_ANCHO * (0.06 + (i % 2) * 0.88)}
          y={TABLERO_ALTO * (0.08 + Math.floor(i / 2) * 0.84)}
          fill={T.mapaNombre}
          fillOpacity={0.3}
          fontFamily={MONO}
          fontSize={26}
          letterSpacing={6}
        >
          {c}
        </text>
      ))}
    </svg>
  );
}

/** La lámpara de escritorio: un pool cálido que deriva hacia lo que se mira, con una banda de sombra
 *  que cruza el tablero cada ~8 s. Todo en coordenadas de pantalla (encima del tablero, debajo de las piezas). */
export function LuzTablero({ vista }: { vista: VistaCamara }) {
  const f = useCurrentFrame();
  const t = f / FPS;
  // La lámpara sigue al punto que la cámara mira, con un retraso orgánico.
  const px = 50 + (vista.x / TABLERO_ANCHO - 0.5) * 30 + Math.sin(t * 0.4) * 6;
  const py = 46 + (vista.y / TABLERO_ALTO - 0.5) * 22 + Math.cos(t * 0.33) * 4;
  // La banda de sombra: cruza cada ~8 s, 15 % de oscurecimiento.
  const ciclo = (f % 240) / 240;
  const bandaX = -30 + ciclo * 160; // porcentaje
  const bandaOp = ciclo > 0.08 && ciclo < 0.3 ? 0.16 : 0.05;
  return (
    <>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(ellipse 75% 70% at ${px}% ${py}%, rgba(255,236,200,0.16) 0%, rgba(255,236,200,0.05) 45%, transparent 75%)`,
          mixBlendMode: "screen",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: "-20%",
          bottom: "-20%",
          left: `${bandaX}%`,
          width: "16%",
          background: "linear-gradient(90deg, transparent, rgba(0,0,0,0.9) 45%, rgba(0,0,0,0.9) 55%, transparent)",
          opacity: bandaOp,
          transform: "skewX(-12deg)",
          pointerEvents: "none",
        }}
      />
      {/* viñeta pesada: el centro del tablero se lee, los bordes se cierran */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "radial-gradient(ellipse 105% 100% at 50% 48%, transparent 52%, rgba(5,10,9,0.55) 88%, rgba(3,7,6,0.8) 100%)",
          pointerEvents: "none",
        }}
      />
    </>
  );
}


/** Grano + parpadeo de exposición: la última capa de todo el video (unifica el look de película). */
export function Pelicula() {
  const f = useCurrentFrame();
  const granoX = (f * 53) % 240;
  const granoY = (f * 97) % 240;
  // Parpadeo ±2 % a ~10 Hz: dos senos rápidos combinados, deterministas.
  const flicker = 0.5 + 0.5 * Math.sin(f * 1.9) * Math.sin(f * 0.7 + 1.3);
  return (
    <>
      <div
        style={{
          position: "absolute",
          inset: -240,
          backgroundImage: GRANO,
          backgroundPosition: `${granoX}px ${granoY}px`,
          opacity: 0.055,
          mixBlendMode: "overlay",
          pointerEvents: "none",
        }}
      />
      <div style={{ position: "absolute", inset: 0, background: "#000", opacity: 0.02 + flicker * 0.02, pointerEvents: "none" }} />
      {/* aberración cromática solo en los bordes: dos filetes de color que el objetivo separa */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          boxShadow:
            "inset 6px 0 18px -6px rgba(255,70,70,0.20), inset -6px 0 18px -6px rgba(70,160,255,0.20), inset 0 5px 14px -6px rgba(255,70,70,0.12), inset 0 -5px 14px -6px rgba(70,160,255,0.12)",
          pointerEvents: "none",
        }}
      />
    </>
  );
}

/** La cámara aplicada al tablero: un div gigante con la transformación del encuadre. `factor` es la
 *  profundidad de la capa: el mapa/superficie va a 1.0 y las piezas elevadas (cartas, pins, cuerdas)
 *  a ~1.04, así al volar la cámara las cartas se mueven un poco más que el fondo — paralaje real. */
export function CamaraTablero({ vista, factor = 1, children }: { vista: VistaCamara; factor?: number; children: React.ReactNode }) {
  const s = vista.zoom * ESCALA * factor;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: TABLERO_ANCHO,
        height: TABLERO_ALTO,
        transform: `translate(${ANCHO / 2}px, ${ALTO / 2}px) rotate(${vista.rot}deg) scale(${s}) translate(${-vista.x}px, ${-vista.y}px)`,
        transformOrigin: "0 0",
        willChange: "transform",
      }}
    >
      {children}
    </div>
  );
}
