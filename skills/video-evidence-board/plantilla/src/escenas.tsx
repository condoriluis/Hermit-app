// Los beats de pantalla completa: tarjeta de año (odómetro), intertítulo con doble filete, la vineta
// sepia de película muda (iris adentro y afuera), la tesis con la frase oficial tachada y el título
// final con su corte de glitch. Todos se encienden y se apagan por cuadro; ninguno corta el tablero.
import React from "react";
import { useCurrentFrame } from "remotion";
import { ANCHO, ALTO, T, SERIF, MONO } from "./tema";
import { tramo, easeInOutSine, azar } from "./tablero/util";

/** Envoltorio de un beat de pantalla completa: entra y sale con disolvencia corta. */
function Beat({ f, f1, children, fondo }: { f: number; f1: number; children: React.ReactNode; fondo?: string }) {
  const fr = useCurrentFrame();
  const op = Math.min(tramo(fr, f, f + 10), 1 - tramo(fr, f1 - 12, f1));
  if (op <= 0) return null;
  return (
    <div style={{ position: "absolute", inset: 0, opacity: op, background: fondo ?? "transparent", zIndex: 20 }}>
      {children}
    </div>
  );
}

/** Tarjeta de año: el tablero se apaga al 35 %, flash cálido, línea mono arriba y el año llegando
 *  como odómetro (los dígitos giran del año anterior al nuevo, el último se asienta último). */
export function Ano({ f, f1, payload }: { f: number; f1: number; payload: Record<string, unknown> }) {
  const fr = useCurrentFrame();
  const p = payload as { pequeno?: string; de?: string; a?: string };
  const de = String(p.de ?? "1900");
  const a = String(p.a ?? "2000");
  const flash = Math.max(0, 1 - (fr - f) / 14) * 0.4;
  const rollT0 = f + 6;
  const anyo = (i: number) => {
    // Cada dígito gira de su valor inicial al final, escalonado; el último tarda más.
    const prog = easeInOutSine(tramo(fr, rollT0 + i * 4, rollT0 + 16 + i * 4));
    const d0 = Number(de[i] ?? "0");
    const d1 = Number(a[i] ?? "0");
    const vueltas = d1 < d0 ? d1 + 10 : d1;
    const v = (d0 + (vueltas - d0) * prog) % 10;
    return Math.floor(v);
  };
  return (
    <Beat f={f} f1={f1} fondo={`rgba(10,16,14,${0.65})`}>
      <div style={{ position: "absolute", inset: 0, background: `rgba(255,214,160,${flash})`, pointerEvents: "none" }} />
      <div style={{ position: "absolute", top: "16%", width: "100%", textAlign: "center", fontFamily: MONO, fontSize: 30, letterSpacing: 10, color: T.tituloBlanco, opacity: tramo(fr, f + 2, f + 12) }}>
        {p.pequeno ?? ""}
      </div>
      <div style={{ position: "absolute", top: "38%", width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 60 }}>
        <div style={{ width: "26%", height: 2, background: T.tituloBlanco, opacity: 0.6 * tramo(fr, f + 8, f + 26) }} />
        <div style={{ display: "flex", fontFamily: SERIF, fontWeight: 900, fontSize: 190, color: T.tituloBlanco, lineHeight: 1 }}>
          {a.split("").map((_, i) => (
            <span key={i} style={{ display: "inline-block", height: "1em", overflow: "hidden", width: "0.62em" }}>
              <span style={{ display: "flex", flexDirection: "column", transform: `translateY(-${anyo(i)}em)`, transition: "none" }}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                  <span key={d} style={{ height: "1em", lineHeight: "1em", textAlign: "center" }}>{d}</span>
                ))}
              </span>
            </span>
          ))}
        </div>
        <div style={{ width: "26%", height: 2, background: T.tituloBlanco, opacity: 0.6 * tramo(fr, f + 8, f + 26) }} />
      </div>
    </Beat>
  );
}

/** Intertítulo / tarjeta de dato: fondo casi negro, doble filete crema, puntos rojos en las esquinas,
 *  titular serif, filete rojo, línea mono y cuerpo serif. Con rayones de proyector. */
export function Intertitulo({ f, f1, payload }: { f: number; f1: number; payload: Record<string, unknown> }) {
  const p = payload as { titulo?: string; sub?: string; cuerpo?: string };
  const fr = useCurrentFrame();
  return (
    <Beat f={f} f1={f1} fondo={T.intertitulo}>
      <div style={{ position: "absolute", inset: 90, border: `1px solid ${T.papel}`, opacity: 0.8 }} />
      <div style={{ position: "absolute", inset: 104, border: `1px solid ${T.papel}`, opacity: 0.45 }} />
      {[[90, 90], [ANCHO - 90, 90], [90, ALTO - 90], [ANCHO - 90, ALTO - 90]].map(([x, y], i) => (
        <div key={i} style={{ position: "absolute", left: x - 6, top: y - 6, width: 12, height: 12, borderRadius: "50%", background: T.rojo, opacity: 0.9 }} />
      ))}
      {/* rayones verticales que derivan */}
      {[220, 700, 1240, 1700].map((x) => (
        <div key={x} style={{ position: "absolute", top: "10%", bottom: "10%", left: x + Math.sin(fr * 0.05 + x) * 26, width: 1.5, background: "rgba(235,228,208,0.12)" }} />
      ))}
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 26 }}>
        <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 84, color: T.tituloBlanco, textAlign: "center", maxWidth: 1500, lineHeight: 1.15, opacity: tramo(fr, f + 4, f + 16) }}>
          {p.titulo ?? ""}
        </div>
        <div style={{ width: 220, height: 4, background: T.rojo, opacity: tramo(fr, f + 10, f + 20) }} />
        {p.sub && (
          <div style={{ fontFamily: MONO, fontSize: 26, letterSpacing: 4, color: T.etiquetaTexto, opacity: 0.85 * tramo(fr, f + 14, f + 24) }}>
            {p.sub.toUpperCase()}
          </div>
        )}
        {p.cuerpo && (
          <div style={{ fontFamily: SERIF, fontSize: 30, color: T.tituloBlanco, opacity: 0.8, marginTop: 10, textAlign: "center", maxWidth: 1300 }}>
            {p.cuerpo}
          </div>
        )}
      </div>
    </Beat>
  );
}


/** La vineta sepia: película muda en papel viejo, con iris que abre y cierra. `escena` trae puntos,
 *  ruta, siluetas y el aparato; todo en coordenadas de pantalla (0-100 %). */
export function Vineta({ f, f1, payload }: { f: number; f1: number; payload: Record<string, unknown> }) {
  const fr = useCurrentFrame();
  const p = (payload.escena ?? payload) as {
    tipo?: string;
    puntos?: { x: number; y: number; nombre?: string }[];
    ruta?: [number, number][];
    siluetas?: number;
    craft?: { x: number; y: number };
    etiqueta?: string;
    monte?: boolean;
  };
  const irisIn = easeInOutSine(tramo(fr, f, f + 14));
  const irisOut = 1 - easeInOutSine(tramo(fr, f1 - 14, f1));
  const iris = Math.min(irisIn, irisOut);
  const jitterX = (azar(5, Math.floor(fr / 2)) - 0.5) * 4;
  const flicker = 0.94 + 0.06 * Math.sin(fr * 0.9) * Math.sin(fr * 0.37 + 2);
  const rayonX = 30 + ((fr * 7) % 160);
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 21, overflow: "hidden" }}>
      {/* la máscara del iris: círculo que crece desde el centro */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          clipPath: `circle(${iris * 75}% at 50% 50%)`,
          background: `linear-gradient(170deg, ${T.sepiaClaro} 0%, #b3a077 55%, ${T.sepiaOscuro} 100%)`,
          filter: `brightness(${flicker})`,
        }}
      >
        <div style={{ position: "absolute", inset: 0, transform: `translate(${jitterX}px, ${(azar(9, Math.floor(fr / 2)) - 0.5) * 4}px)` }}>
          {/* textura de papel viejo */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage:
                "radial-gradient(ellipse at 30% 20%, rgba(120,100,60,0.25), transparent 55%), radial-gradient(ellipse at 75% 80%, rgba(90,75,45,0.3), transparent 50%), repeating-linear-gradient(0deg, transparent 0 3px, rgba(80,66,40,0.05) 3px 4px)",
            }}
          />
          {/* escena: mapa esquemático */}
          {p.tipo === "mapa" && (
            <svg width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
              {p.monte !== false &&
                Array.from({ length: 8 }, (_, i) => (
                  <path
                    key={i}
                    d={`M ${60 + i * 230} 1080 L ${150 + i * 230} ${640 - (i % 3) * 90} L ${240 + i * 230} 1080 Z`}
                    fill="rgba(60,48,28,0.35)"
                    stroke="rgba(50,40,22,0.7)"
                    strokeWidth={3}
                  />
                ))}
              {(p.puntos ?? []).map((pt, i) => (
                <g key={i}>
                  <circle cx={(pt.x / 100) * ANCHO} cy={(pt.y / 100) * ALTO} r={16} fill="rgba(40,32,18,0.85)" />
                  {pt.nombre && (
                    <text x={(pt.x / 100) * ANCHO + 26} y={(pt.y / 100) * ALTO + 10} fontFamily={MONO} fontSize={30} fill="rgba(40,32,18,0.9)" letterSpacing={3}>
                      {pt.nombre}
                    </text>
                  )}
                </g>
              ))}
              {p.ruta && p.ruta.length > 1 && (
                <path
                  d={`M ${p.ruta.map(([x, y]) => `${(x / 100) * ANCHO} ${(y / 100) * ALTO}`).join(" L ")}`}
                  fill="none"
                  stroke={T.rojo}
                  strokeWidth={5}
                  strokeDasharray="26 16"
                  opacity={0.9}
                />
              )}
              {p.etiqueta && (
                <text x={ANCHO / 2} y={ALTO * 0.14} textAnchor="middle" fontFamily={MONO} fontSize={34} fill="rgba(40,32,18,0.85)" letterSpacing={6}>
                  {p.etiqueta.toUpperCase()}
                </text>
              )}
            </svg>
          )}
          {/* escena: siluetas y aparato */}
          {p.tipo === "noche" && (
            <svg width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
              {/* figuras del público: círculo + rectángulo, sin cara */}
              {Array.from({ length: p.siluetas ?? 14 }, (_, i) => {
                const x = ANCHO * (0.06 + (i / (p.siluetas ?? 14)) * 0.88) + (azar(3, i) - 0.5) * 60;
                const h = 180 + azar(7, i) * 120;
                const brazo = i % 4 === 0;
                return (
                  <g key={i} fill="rgba(28,22,14,0.9)">
                    <rect x={x - 26} y={ALTO - h - 120} width={52} height={h} rx={18} />
                    <circle cx={x} cy={ALTO - h - 160} r={34} />
                    {brazo && <rect x={x + 20} y={ALTO - h - 60} width={14} height={110} rx={7} transform={`rotate(${-30 + azar(5, i) * 60} ${x + 20} ${ALTO - h - 60})`} />}
                  </g>
                );
              })}
              {/* el aparato: forma oscura con luces que pulsan */}
              {p.craft && (
                <g transform={`translate(${(p.craft.x / 100) * ANCHO} ${(p.craft.y / 100) * ALTO})`}>
                  <ellipse cx={0} cy={0} rx={260} ry={70} fill="rgba(24,19,12,0.95)" />
                  <ellipse cx={-180} cy={-30} rx={70} ry={26} fill="rgba(24,19,12,0.95)" transform="rotate(-18)" />
                  <ellipse cx={180} cy={-30} rx={70} ry={26} fill="rgba(24,19,12,0.95)" transform="rotate(18)" />
                  {[0, 1, 2, 3, 4].map((i) => (
                    <circle key={i} cx={(i - 2) * 80} cy={-16} r={10} fill="#ffe9b0" opacity={0.6 + 0.4 * Math.sin(fr * 0.4 + i * 1.7)} />
                  ))}
                </g>
              )}
              {/* suelo */}
              <rect x={0} y={ALTO * 0.86} width={ANCHO} height={ALTO * 0.14} fill="rgba(30,24,15,0.55)" />
            </svg>
          )}
          {/* rayón de proyector + viñeta de gate */}
          <div style={{ position: "absolute", top: "12%", bottom: "12%", left: rayonX, width: 3, background: "rgba(60,48,28,0.25)" }} />
          <div
            style={{
              position: "absolute",
              inset: 0,
              boxShadow: "inset 0 0 180px 60px rgba(30,24,14,0.8)",
              borderRadius: 18,
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** La tesis: el tablero al 30 %, la "respuesta oficial" en mono con su tachado rojo y la conclusión
 *  serif que aparece palabra a palabra, cerrando con el punto rojo. */
export function Tesis({ f, f1, payload }: { f: number; f1: number; payload: Record<string, unknown> }) {
  const fr = useCurrentFrame();
  const p = payload as { tachar?: string; linea?: string };
  const palabras = (p.linea ?? "").split(" ");
  const t0 = f + 10;
  const visibles = Math.max(0, Math.min(palabras.length, Math.floor((fr - t0) / 5)));
  const tachadoP = tramo(fr, f + 16, f + 26);
  const puntoP = tramo(fr, t0 + palabras.length * 5, t0 + palabras.length * 5 + 8);
  return (
    <Beat f={f} f1={f1} fondo="rgba(8,13,11,0.72)">
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 40 }}>
        {p.tachar && (
          <div style={{ position: "relative", fontFamily: MONO, fontSize: 34, letterSpacing: 5, color: T.etiquetaTexto, opacity: 0.75 }}>
            {p.tachar.toUpperCase()}
            <svg viewBox="0 0 100 10" preserveAspectRatio="none" style={{ position: "absolute", left: -8, top: "52%", width: "calc(100% + 16px)", height: 10, overflow: "visible" }}>
              <line x1={0} y1={5} x2={100} y2={4} stroke={T.rojo} strokeWidth={2.2} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - tachadoP} />
            </svg>
          </div>
        )}
        <div style={{ fontFamily: SERIF, fontWeight: 900, fontSize: 96, color: T.tituloBlanco, textAlign: "center", maxWidth: 1600, lineHeight: 1.1 }}>
          {palabras.slice(0, visibles).join(" ")}
          {puntoP > 0 && <span style={{ color: T.rojo }}>.</span>}
          {visibles < palabras.length && <span style={{ opacity: 0.4 }}>▍</span>}
        </div>
      </div>
    </Beat>
  );
}

/** El título final: corte de glitch (separación RGB y bandas) que se asienta en el título rojo
 *  serif con su línea mono debajo. */
export function Titulo({ f, f1, payload }: { f: number; f1: number; payload: Record<string, unknown> }) {
  const fr = useCurrentFrame();
  const p = payload as { titulo?: string; sub?: string };
  const glitch = Math.max(0, 1 - (fr - f) / 6);
  const split = glitch * 14;
  const bandas = Array.from({ length: 6 }, (_, i) => ({
    y: ((azar(21, i + Math.floor(fr / 2)) * 100) | 0) * 10.8,
    h: 8 + azar(33, i) * 30,
    dx: (azar(44, i + Math.floor(fr / 2)) - 0.5) * glitch * 60,
  }));
  return (
    <Beat f={f} f1={f1} fondo="rgba(8,13,11,0.6)">
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 30 }}>
        <div style={{ position: "relative" }}>
          {/* capas RGB desplazadas durante el glitch */}
          <div
            aria-hidden
            style={{
              position: "absolute",
              inset: 0,
              fontFamily: SERIF,
              fontWeight: 900,
              fontSize: 110,
              letterSpacing: 8,
              color: "#3fa7ff",
              textAlign: "center",
              transform: `translateX(${-split}px)`,
              opacity: glitch * 0.8,
            }}
          >
            {(p.titulo ?? "").toUpperCase()}
          </div>
          <div
            aria-hidden
            style={{
              position: "absolute",
              inset: 0,
              fontFamily: SERIF,
              fontWeight: 900,
              fontSize: 110,
              letterSpacing: 8,
              color: "#ff4d5e",
              textAlign: "center",
              transform: `translateX(${split}px)`,
              opacity: glitch * 0.8,
            }}
          >
            {(p.titulo ?? "").toUpperCase()}
          </div>
          {bandas.map((b, i) => (
            <div key={i} style={{ position: "absolute", left: -100, right: -100, top: b.y, height: b.h, background: "rgba(242,238,227,0.85)", transform: `translateX(${b.dx}px)`, opacity: glitch * 0.5 }} />
          ))}
          <div style={{ fontFamily: SERIF, fontWeight: 900, fontSize: 110, letterSpacing: 8, color: T.rojo, textAlign: "center", position: "relative", textShadow: `0 0 ${glitch * 30}px rgba(200,32,42,${glitch})` }}>
            {(p.titulo ?? "").toUpperCase()}
          </div>
        </div>
        <div style={{ fontFamily: MONO, fontSize: 28, letterSpacing: 5, color: T.etiquetaTexto, opacity: 0.85 }}>
          {(p.sub ?? "").toUpperCase()}
        </div>
      </div>
    </Beat>
  );
}
