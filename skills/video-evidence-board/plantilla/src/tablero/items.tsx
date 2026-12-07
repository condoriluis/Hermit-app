// Las piezas del expediente: cada una cae al tablero en su cuadro y se queda ahí (la revelación final
// muestra todo en su sitio). Foto con borde crema y pin, memo con líneas y máquina de escribir, cita,
// etiqueta negra que teclea sola, pin rojo, cuerda que se tiende y sello que estampa.
import React, { useMemo } from "react";
import { useCurrentFrame, staticFile, Img } from "remotion";
import { T, MONO, SERIF, TABLERO_ANCHO, TABLERO_ALTO } from "../tema";
import type { ItemPlan, PinPlan, CuerdaPlan, EvPlan } from "../director/plan";
import { azar, easeOutCubic, tramo } from "./util";

/** La entrada de una pieza: cae desde 30 px arriba, escala 1.12→1 y aparece, en 10 cuadros. */
function caeAlTablero(f: number, entra: number) {
  const p = easeOutCubic(tramo(f, entra, entra + 10));
  return {
    opacity: p,
    transform: `translateY(${(1 - p) * -30}px) scale(${1.12 - 0.12 * p})`,
  };
}

const SOMBRA = "8px 14px 22px rgba(0,0,0,0.55)";

/** Número de pieza del expediente, tenue, en la esquina de cada carta. */
function Ex({ n }: { n: number }) {
  return (
    <div
      style={{
        position: "absolute",
        top: 10,
        right: 14,
        fontFamily: MONO,
        fontSize: 17,
        letterSpacing: 2,
        color: T.tinta,
        opacity: 0.38,
      }}
    >
      EX. {String(n).padStart(2, "0")}
    </div>
  );
}

/** Foto de archivo enmarcada en papel crema. `src` apunta a public/fotos/…; sin archivo, una tarjeta
 *  sepia con el número de pieza (nunca rompe el render). */
export function Foto({ it, f, etiquetas }: { it: ItemPlan; f: number; etiquetas?: { texto: string; f: number; lado?: string }[] }) {
  const w = 780;
  const borde = 26;
  return (
    <div style={{ position: "absolute", left: it.pos[0], top: it.pos[1], width: w + borde * 2, ...caeAlTablero(f, it.entra), transformOrigin: "50% 30%" }}>
      <div
        style={{
          position: "relative",
          background: T.papel,
          padding: borde,
          boxShadow: SOMBRA,
          transform: `rotate(${it.rot}deg)`,
        }}
      >
        <div style={{ position: "relative", width: w, height: Math.round(w * 0.72), overflow: "hidden", background: "#3a3a38" }}>
          {it.src ? (
            <Img
              src={staticFile(it.src)}
              style={{ width: "100%", height: "100%", objectFit: "cover", filter: "grayscale(1) contrast(1.15) sepia(0.18) brightness(0.94)", display: "block" }}
            />
          ) : (
            <div
              style={{
                width: "100%",
                height: "100%",
                background: `linear-gradient(160deg, ${T.sepiaClaro}, ${T.sepiaOscuro})`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: SERIF,
                fontSize: 90,
                color: "rgba(29,27,24,0.25)",
              }}
            >
              ?
            </div>
          )}
          {/* polvo y rayones de archivo */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage:
                "repeating-linear-gradient(105deg, transparent 0 90px, rgba(255,255,255,0.05) 90px 91px, transparent 91px 200px)",
              opacity: 0.5,
            }}
          />
        </div>
        <Ex n={it.ex} />
        {/* el pin del que cuelga la cuerda */}
        <div
          style={{
            position: "absolute",
            top: -9,
            left: "50%",
            width: 18,
            height: 18,
            marginLeft: -9,
            borderRadius: "50%",
            background: `radial-gradient(circle at 35% 30%, #e05560, ${T.rojo} 60%, #7c1016)`,
            boxShadow: "0 2px 4px rgba(0,0,0,0.5)",
          }}
        />
      </div>
      {it.etiqueta && <Etiqueta item={it} texto={it.etiqueta} f={f} t0={it.entra + 14} />}
      {etiquetas?.map((e, i) => (
        <Etiqueta key={i} item={{ ...it, ladoEtiqueta: (e.lado as ItemPlan["ladoEtiqueta"]) ?? it.ladoEtiqueta }} texto={e.texto} f={f} t0={e.f} lado={e.lado} />
      ))}
    </div>
  );
}

/** Memo / dossier / cable: papel rayado, cabecera mono, cuerpo a máquina de escribir. */
export function Memo({ it, f, evs, etiquetas }: { it: ItemPlan; f: number; evs: EvPlan[]; etiquetas?: { texto: string; f: number; lado?: string }[] }) {
  const w = 920;
  const lineas = it.lineas ?? [];
  const cuerpo = lineas.join("\n");
  // Máquina de escribir: ~26 caracteres por segundo tras la entrada.
  const t0 = it.entra + 8;
  const chars = Math.max(0, Math.floor(((f - t0) / 30) * 26));
  let resto = chars;
  return (
    <div style={{ position: "absolute", left: it.pos[0], top: it.pos[1], width: w, ...caeAlTablero(f, it.entra), transformOrigin: "50% 20%" }}>
      <div
        style={{
          position: "relative",
          background: `repeating-linear-gradient(${T.papelLinea} 0 1px, transparent 1px 34px), ${T.papel}`,
          padding: "22px 30px 26px",
          boxShadow: SOMBRA,
          transform: `rotate(${it.rot}deg)`,
          minHeight: 60 + lineas.length * 34,
        }}
      >
        <div style={{ fontFamily: MONO, fontWeight: 700, fontSize: 21, letterSpacing: 2, color: T.tinta }}>{it.cabecera ?? "CASE FILE"}</div>
        {it.sub && <div style={{ fontFamily: MONO, fontSize: 17, letterSpacing: 1.5, color: T.tinta, opacity: 0.65, marginTop: 5 }}>{it.sub}</div>}
        <div style={{ marginTop: 14 }}>
          {lineas.map((ln, i) => {
            const shown = Math.max(0, Math.min(ln.length, resto));
            resto -= shown;
            return (
              <div key={i} style={{ fontFamily: MONO, fontSize: 23, lineHeight: "34px", color: T.tinta, whiteSpace: "pre" }}>
                <Marcada lineaIdx={i} evs={evs} f={f}>
                  {ln.slice(0, shown)}
                  {i === lineas.length - 1 && shown < ln.length && <span style={{ opacity: Math.floor(f / 8) % 2 ? 1 : 0 }}>|</span>}
                </Marcada>
              </div>
            );
          })}
        </div>
        <Ex n={it.ex} />
      </div>
      {it.etiqueta && <Etiqueta item={it} texto={it.etiqueta} f={f} t0={it.entra + 14} />}
      {etiquetas?.map((e, i) => (
        <Etiqueta key={i} item={{ ...it, ladoEtiqueta: (e.lado as ItemPlan["ladoEtiqueta"]) ?? it.ladoEtiqueta }} texto={e.texto} f={f} t0={e.f} lado={e.lado} />
      ))}
    </div>
  );
}

/** Cita / tarjeta de declaración: texto serif con quién lo dijo. */
export function Cita({ it, f, etiquetas }: { it: ItemPlan; f: number; etiquetas?: { texto: string; f: number; lado?: string }[] }) {
  const w = 840;
  return (
    <div style={{ position: "absolute", left: it.pos[0], top: it.pos[1], width: w, ...caeAlTablero(f, it.entra), transformOrigin: "50% 30%" }}>
      <div
        style={{
          position: "relative",
          background: T.papel,
          padding: "34px 40px 30px",
          boxShadow: SOMBRA,
          transform: `rotate(${it.rot}deg)`,
          borderLeft: `6px solid ${T.rojo}`,
        }}
      >
        <div style={{ fontFamily: SERIF, fontStyle: "italic", fontSize: 30, lineHeight: 1.35, color: T.tinta }}>
          “{it.texto ?? ""}”
        </div>
        {it.quien && (
          <div style={{ marginTop: 16, fontFamily: MONO, fontSize: 19, letterSpacing: 2, color: T.rojo }}>{it.quien.toUpperCase()}</div>
        )}
        <Ex n={it.ex} />
      </div>
      {etiquetas?.map((e, i) => (
        <Etiqueta key={i} item={{ ...it, ladoEtiqueta: (e.lado as ItemPlan["ladoEtiqueta"]) ?? it.ladoEtiqueta }} texto={e.texto} f={f} t0={e.f} lado={e.lado} />
      ))}
    </div>
  );
}

/** La etiqueta negra que teclea sola: `SUBJECT · FECHA/ROL`, con cursor parpadeante y línea roja
 *  hasta el pin que la sujeta a su pieza. */
export function Etiqueta({ item, texto, f, t0, lado }: { item: ItemPlan; texto: string; f: number; t0: number; lado?: string }) {
  const chars = Math.max(0, Math.floor(((f - t0) / 30) * 20));
  const vis = texto.slice(0, chars);
  const escribiendo = f >= t0 && chars < texto.length;
  const cursor = escribiendo || (f >= t0 && f < t0 + 15 && Math.floor(f / 8) % 2 === 0);
  const ladoE = (lado ?? item.ladoEtiqueta ?? "arriba") as NonNullable<ItemPlan["ladoEtiqueta"]>;
  const pos: React.CSSProperties =
    ladoE === "arriba"
      ? { bottom: "100%", left: "50%", transform: "translateX(-50%)", marginBottom: 46 }
      : ladoE === "abajo"
        ? { top: "100%", left: "50%", transform: "translateX(-50%)", marginTop: 46 }
        : ladoE === "izquierda"
          ? { right: "100%", top: "50%", transform: "translateY(-50%)", marginRight: 46 }
          : { left: "100%", top: "50%", transform: "translateY(-50%)", marginLeft: 46 };
  // La línea del leader: del tag al borde de la carta (aprox. hacia el centro).
  const haciaCentro = ladoE === "arriba" ? { left: "50%", top: "100%" } : ladoE === "abajo" ? { left: "50%", bottom: "100%" } : ladoE === "izquierda" ? { right: "100%", top: "50%" } : { left: "100%", top: "50%" };
  return (
    <div style={{ position: "absolute", ...pos, zIndex: 5 }}>
      <svg style={{ position: "absolute", overflow: "visible", pointerEvents: "none" }} width={60} height={60} {...haciaCentro}>
        <line x1={0} y1={0} x2={ladoE === "arriba" || ladoE === "abajo" ? 0 : ladoE === "izquierda" ? -46 : 46} y2={ladoE === "arriba" ? 46 : ladoE === "abajo" ? -46 : 0} stroke={T.rojo} strokeWidth={2} opacity={0.85} />
        <circle cx={ladoE === "arriba" || ladoE === "abajo" ? 0 : ladoE === "izquierda" ? -46 : 46} cy={ladoE === "arriba" ? 46 : ladoE === "abajo" ? -46 : 0} r={5} fill={T.rojo} />
      </svg>
      <div
        style={{
          background: T.etiquetaFondo,
          color: T.etiquetaTexto,
          fontFamily: MONO,
          fontWeight: 600,
          fontSize: 30,
          letterSpacing: 2,
          padding: "10px 18px",
          whiteSpace: "nowrap",
          boxShadow: "0 4px 12px rgba(0,0,0,0.45)",
          opacity: f >= t0 ? 1 : 0,
        }}
      >
        {vis}
        {cursor && <span style={{ opacity: 0.9 }}>_</span>}
      </div>
    </div>
  );
}

/** Pin rojo sobre el mapa (o sobre una pieza), con su etiqueta si la trae. */
export function Pin({ p, f }: { p: PinPlan; f: number }) {
  const t0 = p.entra;
  const prog = tramo(f, t0, t0 + 8);
  const escala = prog <= 0 ? 0 : 1 + 0.6 * (1 - easeOutCubic(prog)); // clavado con un pequeño rebote
  return (
    <div style={{ position: "absolute", left: p.pos[0], top: p.pos[1], transform: `translate(-50%,-50%) scale(${escala})`, opacity: prog > 0 ? 1 : 0, zIndex: 4 }}>
      {p.etiqueta && <EtiquetaPin texto={p.etiqueta} f={f} t0={t0} />}
      <div
        style={{
          width: 22,
          height: 22,
          borderRadius: "50%",
          background: `radial-gradient(circle at 35% 30%, #ff7a80, ${T.rojo} 55%, #6d0d12)`,
          border: "2px solid rgba(60,8,10,0.8)",
          boxShadow: "0 3px 6px rgba(0,0,0,0.55), inset 0 -3px 5px rgba(0,0,0,0.35)",
          position: "relative",
        }}
      >
        <div style={{ position: "absolute", top: 3, left: 5, width: 6, height: 6, borderRadius: "50%", background: "rgba(255,255,255,0.65)" }} />
      </div>
    </div>
  );
}

function EtiquetaPin({ texto, f, t0 }: { texto: string; f: number; t0: number }) {
  const t1 = t0 + 8;
  const chars = Math.max(0, Math.floor(((f - t1) / 30) * 20));
  const vis = texto.slice(0, chars);
  const cursor = chars < texto.length && Math.floor(f / 8) % 2 === 0;
  return (
    <div
      style={{
        position: "absolute",
        bottom: "100%",
        left: "50%",
        transform: "translateX(-50%)",
        marginBottom: 14,
        background: T.etiquetaFondo,
        color: T.etiquetaTexto,
        fontFamily: MONO,
        fontWeight: 600,
        fontSize: 28,
        letterSpacing: 2,
        padding: "8px 16px",
        whiteSpace: "nowrap",
        boxShadow: "0 4px 12px rgba(0,0,0,0.45)",
        opacity: f >= t1 ? 1 : 0,
      }}
    >
      {vis}
      {cursor && <span>_</span>}
    </div>
  );
}

/** La cuerda roja: se tiende del pin A al pin B en ~18 cuadros, con su caída. Punteada en rutas de mapa. */
export function Cuerda({ c, f }: { c: CuerdaPlan; f: number }) {
  const prog = tramo(f, c.f, c.f + (c.punteada ? 30 : 18));
  if (prog <= 0) return null;
  const [x1, y1] = c.de;
  const [x2, y2] = c.a;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 + Math.hypot(x2 - x1, y2 - y1) * 0.02; // la caída de la cuerda
  // El punto hasta donde ha llegado el trazo.
  const t = prog;
  const px = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * mx + t * t * x2;
  const py = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * my + t * t * y2;
  return (
    <svg width={TABLERO_ANCHO} height={TABLERO_ALTO} style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none" }}>
      <defs>
        <linearGradient id={`cg-${x1}-${y1}-${x2}-${y2}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={T.rojo} stopOpacity="0.55" />
          <stop offset="100%" stopColor={T.rojo} stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <path
        d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
        fill="none"
        stroke={T.rojo}
        strokeWidth={c.punteada ? 3 : 3.4}
        strokeDasharray={c.punteada ? "18 12" : undefined}
        strokeLinecap="round"
        opacity={0.88}
        pathLength={1}
        strokeDashoffset={c.punteada ? undefined : 1 - prog}
        style={c.punteada ? { strokeDashoffset: undefined } : undefined}
      />
      {/* la cabeza del trazo */}
      {prog < 1 && (
        <circle cx={px} cy={py} r={4} fill={T.rojo} opacity={0.9} />
      )}
    </svg>
  );
}

/** Sello de goma: palabra en serif distressed dentro de doble marco rojo, estampada con golpe. */
export function Sello({ texto, x, y, rot, f, t0 }: { texto: string; x: number; y: number; rot: number; f: number; t0: number }) {
  const p = tramo(f, t0, t0 + 7);
  if (p <= 0) return null;
  const escala = p < 4 / 7 ? 1.6 - 0.64 * easeOutCubic(p / (4 / 7)) : 0.96 + 0.04 * easeOutCubic((p - 4 / 7) / (3 / 7));
  const op = Math.min(1, p * 3);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(-50%,-50%) rotate(${rot}deg) scale(${escala})`,
        opacity: op,
        zIndex: 8,
        pointerEvents: "none",
      }}
    >
      <svg width={360} height={120} viewBox="0 0 360 120">
        <defs>
          <filter id="sello-dist">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="4" />
          </filter>
        </defs>
        <g filter="url(#sello-dist)" opacity={0.85}>
          <rect x={8} y={10} width={344} height={100} fill="none" stroke={T.rojo} strokeWidth={4} />
          <rect x={18} y={20} width={324} height={80} fill="none" stroke={T.rojo} strokeWidth={1.6} />
          <text
            x={180}
            y={72}
            textAnchor="middle"
            fontFamily={SERIF}
            fontWeight={900}
            fontSize={46}
            letterSpacing={6}
            fill={T.rojo}
          >
            {texto}
          </text>
        </g>
      </svg>
    </div>
  );
}

/** Marcadores rojos sobre las líneas de un memo: subrayado que ajusta, círculo que se pasa de largo
 *  y tachado que cruza. Se dibujan dentro del bloque de la línea para pegar al texto. */
export function Marcada({ lineaIdx, evs, f, children }: { lineaIdx: number; evs: EvPlan[]; f: number; children: React.ReactNode }) {
  const ev = evs.find((e) => e.linea === lineaIdx && ["subrayado", "circulo", "tachado"].includes(e.tipo));
  if (!ev) return <>{children}</>;
  const p = tramo(f, ev.f, ev.f + (ev.tipo === "circulo" ? 13 : ev.tipo === "subrayado" ? 7 : 6));
  if (p <= 0) return <>{children}</>;
  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      {children}
      <svg
        viewBox="0 0 100 30"
        preserveAspectRatio="none"
        style={{ position: "absolute", left: -6, top: -4, width: "calc(100% + 12px)", height: "calc(100% + 8px)", overflow: "visible", pointerEvents: "none" }}
      >
        {ev.tipo === "subrayado" && (
          <path
            d="M 2 26 Q 30 24 55 26 T 98 25"
            fill="none"
            stroke={T.rojo}
            strokeWidth={2.6}
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - p}
            opacity={0.9}
          />
        )}
        {ev.tipo === "circulo" && (
          <ellipse
            cx={50}
            cy={15}
            rx={54}
            ry={17}
            fill="none"
            stroke={T.rojo}
            strokeWidth={2.6}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - p}
            transform={`rotate(-2 50 15)`}
            opacity={0.9}
          />
        )}
        {ev.tipo === "tachado" && (
          <line
            x1={2}
            y1={15}
            x2={98}
            y2={13}
            stroke={T.rojo}
            strokeWidth={2.6}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - p}
            opacity={0.9}
          />
        )}
      </svg>
    </span>
  );
}

/** La pieza completa en el tablero: la carta que toca, sus marcadores de línea y sus etiquetas-evento. */
export function Pieza({ it, f, evs }: { it: ItemPlan; f: number; evs: EvPlan[] }) {
  if (f < it.entra) return null;
  const etiquetas = evs
    .filter((e) => e.tipo === "etiqueta" && e.item === it.id && e.texto)
    .map((e) => ({ texto: e.texto as string, f: e.f, lado: e.lado }));
  if (it.tipo === "foto") return <Foto it={it} f={f} etiquetas={etiquetas} />;
  if (it.tipo === "cita") return <Cita it={it} f={f} etiquetas={etiquetas} />;
  return <Memo it={it} f={f} evs={evs} etiquetas={etiquetas} />;
}
