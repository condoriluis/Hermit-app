import { memo, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { snapTiempo } from '../../shared/editor-clips'
import { Icono } from './Iconos'
import { type AudioMotor, reloj, type Reloj, useTiempo } from './Monitor'
import './LineaDeTiempo.css'

/**
 * La línea de tiempo del estudio, la misma para todos los estilos y en todas las fases: la regla, las escenas, las piezas
 * (cada texto, imagen o 3D en el tramo en que se ve, en carriles) y la onda de lo que suena, con el cabezal. Se maneja como la de un editor de video: clic para ir a un segundo, arrastrar para
 * recorrer el video oyéndolo, Shift+arrastrar para marcar un tramo y Ctrl+rueda (o los botones) para acercar. Un clic en
 * una escena o una pieza la elige para pedir un cambio. El cabezal solo se mueve con el video o con el usuario.
 */

/** Una escena en la línea de tiempo, en segundos. `marca`: su número o su id (`b06`); `cuadro`: su miniatura, si la tiene. `escena`: su id si la plantilla lo da (edicion.json, V8). */
export type Clip = { id: string; marca: string; nombre: string; desde: number; hasta: number; cuadro?: ReactNode; title?: string; escena?: string; tira?: string; badge?: string }

/** Lo que suena, ya como archivo de la carpeta del hilo. */
export type Pista = Omit<AudioMotor, 'src'> & { ruta: string }

/** Clip de texto o subtítulo en timeline. */
export type TextoClip = { id: string; tipo: 'texto' | 'sub'; texto: string; desde: number; hasta: number }

/** Clip de audio en timeline (audio de clip enlazado, audio separado o música). */
export type AudioClip = {
  id: string
  nombre: string
  src: string
  desde: number
  hasta: number
  inicioFuente?: number
  duracionFuente?: number
  volumen?: number
  silencio?: boolean
  fadeIn?: number
  fadeOut?: number
  ducking?: number
  origenClip?: string
  esSeparado?: boolean
}

/** Modo recorte (los videos de clips, `RecortesClip.tsx`): manijas en los bordes de cada escena para arrastrar su
 *  inicio/fin, una marca en cada unión para elegir la transición, y la tijera de CapCut: un clic en un clip marca el
 *  punto de corte con su línea vertical y sus opciones. `dt` son segundos de la línea; `fase` marca el arrastre. */
export type Editar = {
  onBorde(id: string, lado: 'ini' | 'fin', dt: number, fase: 'inicio' | 'mover' | 'fin', opt?: { porSeg: number; sinSnap: boolean }): void
  onUnion(i: number): void
  /** Lo que lleva la unión tras la escena `i` (la transición elegida), para su marca. */
  union?(i: number): string
  /** Un clic en la línea: `t` es el segundo marcado (el punto de corte);
   *  sin `t`, el clic cayó fuera de un clip y suelta la marca. */
  onMarca?(t?: number): void
  /** El segundo marcado para cortar, si lo hay: dibuja la línea vertical y las opciones. */
  marca?: number
  /** «Cortar»: parte el bloque en dos en la marca (o en el cabezal), sin quitar nada. */
  dividir?(): void
  puedeDividir?: boolean
  /** Quita lo que hay a un lado de la marca dentro del bloque (`izq`/`der`). */
  alLado?(lado: 'izq' | 'der'): void
  onSepararAudio?(): void
  puedeSepararAudio?: boolean
  audioYaSeparado?: boolean
  onEliminar?(): void
  puedeEliminar?: boolean
  onDuplicar?(): void
  puedeDuplicar?: boolean
  onCongelar?(): void
  puedeCongelar?: boolean
  onReordenar?(id: string, destinoIndex: number): void
  seleccionExtra?: string[]
  onToggleMulti?(id: string): void
  videoOculto?: boolean
  videoBloqueado?: boolean
  onToggleOcultarVideo?(): void
  onToggleBloquearVideo?(): void
  pistaAudioSilenciada?: boolean
  audioBloqueado?: boolean
  onToggleSilencioPista?(): void
  onToggleBloquearAudio?(): void
  onAbrirAgregarAudio?(): void
  onAgregarTexto?(): void
  onAbrirSubtitulos?(): void
  onTextoMover?(t: TextoClip, nuevoDesde: number, fase: 'inicio' | 'mover' | 'fin', opt?: { porSeg: number; sinSnap: boolean }): void
  onTextoBorde?(t: TextoClip, lado: 'ini' | 'fin', dt: number, fase: 'inicio' | 'mover' | 'fin', opt?: { porSeg: number; sinSnap: boolean }): void
  onAudioVolumen?(a: AudioClip, volumen: number, fase: 'inicio' | 'mover' | 'fin'): void
  onAudioFade?(a: AudioClip, lado: 'ini' | 'fin', segs: number, fase: 'inicio' | 'mover' | 'fin'): void
  onAudioMover?(a: AudioClip, nuevoDesde: number, fase: 'inicio' | 'mover' | 'fin', opt?: { porSeg: number; sinSnap: boolean }): void
  onAudioBorde?(a: AudioClip, lado: 'ini' | 'fin', dt: number, fase: 'inicio' | 'mover' | 'fin', opt?: { porSeg: number; sinSnap: boolean }): void
  undo?(): void
  redo?(): void
  canUndo?: boolean
  canRedo?: boolean
  snap?: boolean
  onToggleSnap?(): void
  snapPuntos?: number[]
  snapGuia?: number | null
}

const MAX_POR_SEGUNDO = 960 // a tope, un fotograma de 30 fps mide ~32 px: se ve el cuadro exacto del corte
/** Los carriles de piezas, como mucho: lo que no cabe se pone encima del que acaba antes. */
const MAX_CARRILES = 5
const ALTO_CARRIL = 15
const PASOS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600]

export function LineaDeTiempo(props: {
  sessionId: string
  duracion: number
  reloj: Reloj
  playing: boolean
  escenas: Clip[]
  piezas: Clip[]
  pistas: Pista[]
  audios?: AudioClip[]
  textos?: TextoClip[]
  textoElegido?: string
  onTexto?(t: TextoClip): void
  rango?: [number, number]
  /** La escena elegida para pedir un cambio, y en la que trabaja el agente. */
  elegida?: string
  agente?: string
  /** La pieza elegida (un clic en ella o en el cuadro). */
  pieza?: string
  audioElegido?: string
  /** Lo que dice la pista de escenas mientras no hay ninguna. */
  sinEscenas: string
  /** Ir a un segundo (clic) o recorrer el video arrastrando (`fin` al soltar). */
  onIr(t: number, o: { recorriendo: boolean; fin?: boolean }): void
  /** Un tramo marcado con Shift+arrastrar (`fin` al soltar), o ninguno. */
  onRango(r: [number, number] | undefined, fin?: boolean): void
  onEscena(c: Clip): void
  onPieza(c: Clip): void
  onAudio?(a: AudioClip): void
  /** Una fila extra bajo la barra (p. ej. el panel de edición de la pieza elegida), a lo ancho de las dos columnas. */
  panel?: ReactNode
  /** Modo recorte (los videos de clips): ver `Editar`. */
  editar?: Editar
  /** Onda de audio en modo clips. */
  ondaSrc?: (src: string) => string
}) {
  const { duracion } = props
  const scroller = useRef<HTMLDivElement>(null)
  const [ancho, setAncho] = useState(0)
  const [izq, setIzq] = useState(0)
  // Ajustada, el video entero cabe a lo ancho; acercar la suelta. Lo que se acercó se recuerda entre hilos.
  const [zoom, setZoom] = useState<number | null>(() => Number(localStorage.getItem('linea-zoom')) || null)
  const ajustado = duracion > 0 && ancho > 0 ? ancho / duracion : 20
  const porSeg = Math.max(ajustado, Math.min(MAX_POR_SEGUNDO, zoom ?? 0))
  const total = Math.max(ancho, Math.ceil(duracion * porSeg))

  useLayoutEffect(() => {
    const el = scroller.current!
    const medir = () => setAncho(el.clientWidth)
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /** Acerca o aleja dejando quieto el segundo bajo `x` (en píxeles desde el borde de la vista). */
  function acercar(factor: number, x = ancho / 2) {
    const el = scroller.current!
    const t = (el.scrollLeft + x) / porSeg
    const nuevo = Math.max(ajustado, Math.min(MAX_POR_SEGUNDO, porSeg * factor))
    const libre = nuevo > ajustado * 1.001 ? nuevo : null
    setZoom(libre)
    if (libre) localStorage.setItem('linea-zoom', String(libre))
    else localStorage.removeItem('linea-zoom')
    requestAnimationFrame(() => (el.scrollLeft = t * nuevo - x))
  }

  // Ctrl+rueda acerca; la rueda sola desplaza a lo largo (no hay nada que subir ni bajar).
  useEffect(() => {
    const el = scroller.current!
    const rueda = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        acercarRef.current(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - el.getBoundingClientRect().left)
      } else if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault()
        el.scrollLeft += e.deltaY
      }
    }
    el.addEventListener('wheel', rueda, { passive: false })
    return () => el.removeEventListener('wheel', rueda)
  }, [])
  const acercarRef = useRef(acercar)
  acercarRef.current = acercar

  // Arrastrar: recorrer (o marcar un tramo con Shift). Un clic sin moverse sobre una escena la elige.
  const arrastre = useRef<{ modo: 'recorrer' | 'tramo'; desde: number; x: number; movido: boolean; clip?: Clip; pieza?: Clip; audio?: AudioClip } | null>(null)
  const [fantasma, setFantasma] = useState<number | null>(null)
  const [snapLocal, setSnapLocal] = useState<number | null>(null)
  const [infoAbierta, setInfoAbierta] = useState(false)
  const infoWrap = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!infoAbierta) return
    const cerrar = (e: MouseEvent) => {
      if (infoWrap.current && !infoWrap.current.contains(e.target as Node)) setInfoAbierta(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInfoAbierta(false)
    }
    addEventListener('mousedown', cerrar)
    addEventListener('keydown', esc)
    return () => {
      removeEventListener('mousedown', cerrar)
      removeEventListener('keydown', esc)
    }
  }, [infoAbierta])

  const snapMarca = (t: number, sinSnap = false) =>
    props.editar?.snap && !sinSnap
      ? snapTiempo(t, { activo: true, puntos: props.editar.snapPuntos ?? [], porSeg, max: duracion })
      : { t, snapped: false }
  const tiempoEn = (clientX: number) => {
    const el = scroller.current!
    return Math.max(0, Math.min(duracion, (clientX - el.getBoundingClientRect().left + el.scrollLeft) / porSeg))
  }
  const clipEn = (el: EventTarget) => {
    const id = (el as HTMLElement).closest<HTMLElement>('.clip')?.dataset.id
    return id ? props.escenas.find((c) => c.id === id) : undefined
  }
  const piezaEn = (el: EventTarget) => {
    const id = (el as HTMLElement).closest<HTMLElement>('.pieza')?.dataset.id
    return id ? props.piezas.find((c) => c.id === id) : undefined
  }
  const audioEn = (el: EventTarget) => {
    const id = (el as HTMLElement).closest<HTMLElement>('.audio-clip')?.dataset.id
    return id ? (props.audios ?? []).find((c) => c.id === id) : undefined
  }

  function abajo(e: React.PointerEvent) {
    if (e.button !== 0 || !duracion || (e.target as HTMLElement).closest('.linea-barra')) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const t = tiempoEn(e.clientX)
    arrastre.current = { modo: e.shiftKey ? 'tramo' : 'recorrer', desde: t, x: e.clientX, movido: false, clip: clipEn(e.target), pieza: piezaEn(e.target), audio: audioEn(e.target) }
    if (e.shiftKey) props.onRango([t, t])
    else props.onIr(t, { recorriendo: true })
  }
  function mover(e: React.PointerEvent) {
    if (!duracion) return
    const tRaw = tiempoEn(e.clientX)
    const s = props.editar && !arrastre.current ? snapMarca(tRaw, e.shiftKey) : { t: tRaw, snapped: false }
    setFantasma(s.t)
    setSnapLocal(s.snapped ? s.t : null)
    const a = arrastre.current
    if (!a) return
    if (Math.abs(e.clientX - a.x) > 3) a.movido = true
    if (a.modo === 'tramo') props.onRango([Math.min(a.desde, tRaw), Math.max(a.desde, tRaw)])
    else props.onIr(tRaw, { recorriendo: true })
    // Arrastrando junto al borde, la vista se desplaza sola.
    const el = scroller.current!
    const box = el.getBoundingClientRect()
    if (e.clientX > box.right - 24) el.scrollLeft += 12
    else if (e.clientX < box.left + 24) el.scrollLeft -= 12
  }
  function arriba(e: React.PointerEvent) {
    const a = arrastre.current
    arrastre.current = null
    setSnapLocal(null)
    if (!a) return
    const t = tiempoEn(e.clientX)
    if (a.modo === 'tramo') {
      const [x, y] = [Math.min(a.desde, t), Math.max(a.desde, t)]
      // En videos de clips el tramo es para la tijera: vale hasta un fotograma; para pedir un cambio al agente, 0,2 s.
      const minimo = props.editar ? 0.02 : 0.2
      return props.onRango(y - x >= minimo ? [x, y] : undefined, true)
    }
    props.onIr(t, { recorriendo: true, fin: true })
    if (!a.movido) {
      const tMarca = snapMarca(t, e.shiftKey).t
      if ((e.ctrlKey || e.metaKey) && a.clip && props.editar?.onToggleMulti) {
        props.editar.onToggleMulti(a.clip.id)
        return
      }
      // En modo recorte el clic en un clip/audio marca el punto de corte; el clic fuera suelta la marca.
      if (props.editar?.onMarca) {
        if (a.clip || a.audio) props.editar.onMarca(tMarca)
        else props.editar.onMarca()
      } else if (a.clip) props.onEscena(a.clip)
      if (a.audio && props.onAudio) props.onAudio(a.audio)
      if (a.pieza) props.onPieza(a.pieza)
    }
  }

  const paso = PASOS.find((s) => s * porSeg >= 72) ?? 1200
  const primera = Math.floor(izq / porSeg / paso) * paso
  const marcas: number[] = []
  for (let t = primera; t <= Math.min(duracion, (izq + ancho) / porSeg + paso); t += paso) marcas.push(Math.round(t * 100) / 100)

  // Las pistas que hay: las escenas si las marca el video (o mientras no hay nada), las piezas en cuanto se conocen.
  // La onda del motor (`Ondas`) solo se muestra si trae pistas reales o cuando no hay pista de audio por clips (`audios`),
  // evitando una segunda fila "Audio" vacía en proyectos de clips.
  const carriles = useMemo(() => enCarriles(props.piezas), [props.piezas])
  const nCarriles = carriles.length ? Math.max(...carriles) + 1 : 0
  const audios = props.audios ?? []
  const textos = props.textos ?? []
  const conTextos = textos.length > 0 || !!props.editar
  const mostrarOndas = props.pistas.length > 0 || audios.length === 0
  const conEscenas = props.escenas.length > 0 || (!nCarriles && !audios.length)
  const filas = {
    gridTemplateRows: [
      '22px',
      conTextos && '30px',
      conEscenas && '88px',
      nCarriles && `${nCarriles * ALTO_CARRIL + 8}px`,
      audios.length && '52px',
      mostrarOndas && '46px'
    ]
      .filter(Boolean)
      .join(' ')
  }

  // Virtualización ligera cuantizada por bandas de 160 px (con 240 px de margen) para evitar re-renders al hacer scroll.
  const pasoV = 160
  const izqVentana = Math.floor(izq / pasoV) * pasoV
  const overscan = porSeg > 0 ? 240 / porSeg : 10
  const visIni = Math.max(0, izqVentana / porSeg - overscan)
  const visFin = ancho > 0 ? (izqVentana + ancho + pasoV) / porSeg + overscan : Number.POSITIVE_INFINITY
  const guiaSnap = props.editar?.snapGuia ?? snapLocal

  return (
    <div className="linea">
      <div className="linea-barra">
        <span className="linea-titulo">Línea de tiempo</span>
        {props.editar && (
          <>
            <span className="linea-sep" aria-hidden="true" />
            <button data-tip="Deshacer (Ctrl+Z)" aria-label="Deshacer" disabled={!props.editar.canUndo} onClick={() => props.editar?.undo?.()}>
              <Icono de="deshacer" />
            </button>
            <button data-tip="Rehacer (Ctrl+Y)" aria-label="Rehacer" disabled={!props.editar.canRedo} onClick={() => props.editar?.redo?.()}>
              <Icono de="rehacer" />
            </button>
            <span className="linea-sep" aria-hidden="true" />
            <button
              data-tip="Dividir (Ctrl+B)"
              aria-label="Dividir"
              disabled={!props.editar.puedeDividir || props.editar.videoBloqueado}
              onClick={() => props.editar?.dividir?.()}
            >
              <Icono de="corte" />
            </button>
            {props.editar.alLado && (
              <>
                <button
                  data-tip="Recortar izquierda"
                  aria-label="Recortar izquierda"
                  disabled={!props.editar.puedeDividir || props.editar.videoBloqueado}
                  onClick={() => props.editar?.alLado?.('izq')}
                >
                  <Icono de="corteIzq" />
                </button>
                <button
                  data-tip="Recortar derecha"
                  aria-label="Recortar derecha"
                  disabled={!props.editar.puedeDividir || props.editar.videoBloqueado}
                  onClick={() => props.editar?.alLado?.('der')}
                >
                  <Icono de="corteDer" />
                </button>
              </>
            )}
            <button
              data-tip="Duplicar (Ctrl+D)"
              aria-label="Duplicar"
              disabled={!props.editar.puedeDuplicar || props.editar.videoBloqueado}
              onClick={() => props.editar?.onDuplicar?.()}
            >
              <Icono de="duplicar" />
            </button>
            <button
              data-tip="Congelar fotograma"
              aria-label="Congelar fotograma"
              disabled={!props.editar.puedeCongelar || props.editar.videoBloqueado}
              onClick={() => props.editar?.onCongelar?.()}
            >
              <Icono de="congelar" />
            </button>
            <button
              data-tip={props.editar.audioYaSeparado ? 'Enlazar audio' : 'Separar audio'}
              aria-label={props.editar.audioYaSeparado ? 'Enlazar audio' : 'Separar audio'}
              className={props.editar.audioYaSeparado ? 'activa' : ''}
              disabled={!props.editar.puedeSepararAudio}
              onClick={() => props.editar?.onSepararAudio?.()}
            >
              <Icono de="musica" />
            </button>
            <button
              data-tip="Añadir texto"
              aria-label="Añadir texto"
              onClick={() => props.editar?.onAgregarTexto?.()}
            >
              <Icono de="texto" />
            </button>
            <button
              data-tip="Subtítulos / .srt"
              aria-label="Subtítulos"
              onClick={() => props.editar?.onAbrirSubtitulos?.()}
            >
              <Icono de="subtitulos" />
            </button>
            <button
              data-tip="Eliminar (Supr)"
              aria-label="Eliminar"
              disabled={!props.editar.puedeEliminar}
              onClick={() => props.editar?.onEliminar?.()}
            >
              <Icono de="basura" />
            </button>
            <span className="linea-sep" aria-hidden="true" />
            <button
              data-tip={props.editar.snap ? 'Snap activo (S)' : 'Activar Snap (S)'}
              aria-label="Snap magnético"
              className={props.editar.snap ? 'activa' : ''}
              aria-pressed={!!props.editar.snap}
              onClick={() => props.editar?.onToggleSnap?.()}
            >
              <Icono de="iman" />
            </button>
          </>
        )}
        <div className="linea-info-wrap" ref={infoWrap}>
          <button
            type="button"
            data-tip="Guía y atajos"
            aria-label="Guía y atajos de la línea de tiempo"
            className={infoAbierta ? 'activa' : ''}
            aria-expanded={infoAbierta}
            onClick={() => setInfoAbierta((v) => !v)}
          >
            <Icono de="informacion" />
          </button>
          {infoAbierta && (
            <div className="linea-info" role="dialog" aria-label="Guía rápida de la línea de tiempo">
              <div className="linea-info-head">
                <span>Controles de la línea de tiempo</span>
                <button type="button" className="linea-info-cerrar" aria-label="Cerrar" onClick={() => setInfoAbierta(false)}>
                  <Icono de="cerrar" />
                </button>
              </div>
              {props.editar ? (
                <div className="linea-info-grid">
                  <div className="linea-info-sec">
                    <div className="linea-info-sub">Mouse y pistas</div>
                    <ul>
                      <li><span>Mover cabezal / marcar corte</span><b>Clic</b></li>
                      <li><span>Recortar inicio o fin</span><b>Bordes</b></li>
                      <li><span>Reordenar / añadir transición</span><b>Arrastrar / ⋮</b></li>
                      <li><span>Subir o bajar volumen</span><b>Línea en Audio</b></li>
                      <li><span>Fade in / out · Doble clic 100%</span><b>Esquinas Audio</b></li>
                      <li><span>Seleccionar varios clips</span><b>Ctrl + Clic</b></li>
                    </ul>
                  </div>
                  <div className="linea-info-sec">
                    <div className="linea-info-sub">Atajos de teclado</div>
                    <ul>
                      <li><span>Reproducir / pausar</span><kbd>Espacio</kbd></li>
                      <li><span>Mover ±1 cuadro / ±1 s</span><kbd>← → · Shift</kbd></li>
                      <li><span>Dividir en marca o cabezal</span><kbd>Ctrl+B</kbd></li>
                      <li><span>Duplicar clip</span><kbd>Ctrl+D</kbd></li>
                      <li><span>Deshacer / Rehacer</span><kbd>Ctrl+Z / Y</kbd></li>
                      <li><span>Snap · Eliminar</span><kbd>S · Supr</kbd></li>
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="linea-info-sec">
                  <ul>
                    <li><span>Ir a un segundo</span><b>Clic en la regla</b></li>
                    <li><span>Recorrer con audio</span><b>Arrastrar</b></li>
                    <li><span>Marcar tramo para el agente</span><b>Shift + Arrastrar</b></li>
                    <li><span>Elegir escena o subtítulos</span><b>Clic en pista</b></li>
                    <li><span>Acercar / alejar zoom</span><b>Ctrl + Rueda</b></li>
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
        <span className="spacer" />
        <button data-tip="Alejar" aria-label="Alejar" disabled={porSeg <= ajustado * 1.001} onClick={() => acercar(0.66)}>
          <Icono de="alejar" />
        </button>
        <button data-tip="Acercar (Ctrl+rueda)" aria-label="Acercar" disabled={porSeg >= MAX_POR_SEGUNDO || !duracion} onClick={() => acercar(1.5)}>
          <Icono de="acercar" />
        </button>
        <button data-tip="Ajustar vista" aria-label="Ver el video entero" disabled={!zoom} onClick={() => acercar(0)}>
          <Icono de="ajustar" />
        </button>
      </div>
      {props.panel}
      <div className="linea-nombres" style={filas}>
        <span />
        {conTextos && (
          <div className="linea-nombre-pista">
            <span>Texto</span>
            {props.editar?.onAgregarTexto && (
              <div className="linea-pista-btns">
                <button
                  type="button"
                  className="linea-pista-btn"
                  data-tip="Añadir texto"
                  aria-label="Añadir texto"
                  onClick={() => props.editar?.onAgregarTexto?.()}
                >
                  <Icono de="mas" />
                </button>
              </div>
            )}
          </div>
        )}
        {conEscenas && (
          <div className="linea-nombre-pista">
            <span>Video</span>
            {props.editar && (
              <div className="linea-pista-btns">
                {props.editar.onToggleOcultarVideo && (
                  <button
                    type="button"
                    className={`linea-pista-btn${props.editar.videoOculto ? ' silenciada' : ''}`}
                    data-tip={props.editar.videoOculto ? 'Mostrar video' : 'Ocultar video'}
                    aria-label={props.editar.videoOculto ? 'Mostrar pista de video' : 'Ocultar pista de video'}
                    onClick={() => props.editar?.onToggleOcultarVideo?.()}
                  >
                    <Icono de={props.editar.videoOculto ? 'ojoOff' : 'ojo'} />
                  </button>
                )}
                {props.editar.onToggleBloquearVideo && (
                  <button
                    type="button"
                    className={`linea-pista-btn${props.editar.videoBloqueado ? ' silenciada' : ''}`}
                    data-tip={props.editar.videoBloqueado ? 'Desbloquear' : 'Bloquear'}
                    aria-label={props.editar.videoBloqueado ? 'Desbloquear pista de video' : 'Bloquear pista de video'}
                    onClick={() => props.editar?.onToggleBloquearVideo?.()}
                  >
                    <Icono de={props.editar.videoBloqueado ? 'candado' : 'candadoAbierto'} />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {nCarriles > 0 && <span>Piezas</span>}
        {audios.length > 0 && (
          <div className="linea-nombre-pista">
            <span>Audio</span>
            {props.editar && (
              <div className="linea-pista-btns">
                {props.editar.onToggleSilencioPista && (
                  <button
                    type="button"
                    className={`linea-pista-btn${props.editar.pistaAudioSilenciada ? ' silenciada' : ''}`}
                    data-tip={props.editar.pistaAudioSilenciada ? 'Activar audio' : 'Silenciar audio'}
                    aria-label={props.editar.pistaAudioSilenciada ? 'Activar toda la pista de audio' : 'Silenciar toda la pista de audio'}
                    onClick={() => props.editar?.onToggleSilencioPista?.()}
                  >
                    <Icono de={props.editar.pistaAudioSilenciada ? 'silencio' : 'sonido'} />
                  </button>
                )}
                {props.editar.onToggleBloquearAudio && (
                  <button
                    type="button"
                    className={`linea-pista-btn${props.editar.audioBloqueado ? ' silenciada' : ''}`}
                    data-tip={props.editar.audioBloqueado ? 'Desbloquear' : 'Bloquear'}
                    aria-label={props.editar.audioBloqueado ? 'Desbloquear pista de audio' : 'Bloquear pista de audio'}
                    onClick={() => props.editar?.onToggleBloquearAudio?.()}
                  >
                    <Icono de={props.editar.audioBloqueado ? 'candado' : 'candadoAbierto'} />
                  </button>
                )}
                {props.editar.onAbrirAgregarAudio && (
                  <button
                    type="button"
                    className="linea-pista-btn"
                    data-tip="Añadir música/audio"
                    aria-label="Añadir música o audio a la pista"
                    onClick={() => props.editar?.onAbrirAgregarAudio?.()}
                  >
                    <Icono de="mas" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {mostrarOndas && <span>{audios.length > 0 ? 'Mezcla' : 'Audio'}</span>}
      </div>
      <div
        className="linea-scroll"
        ref={scroller}
        onScroll={(e) => setIzq(e.currentTarget.scrollLeft)}
        onPointerDown={abajo}
        onPointerMove={mover}
        onPointerUp={arriba}
        onPointerCancel={() => {
          arrastre.current = null
          setSnapLocal(null)
        }}
        onPointerLeave={() => {
          setFantasma(null)
          setSnapLocal(null)
        }}
      >
        <div className="linea-pistas" style={{ width: total, ...filas }}>
          <div className="regla">
            {marcas.map((t) => (
              <span key={t} style={{ left: t * porSeg }}>
                {paso < 1 ? reloj(t, true).replace(/0$/, '') : reloj(t)}
              </span>
            ))}
          </div>
          {conTextos && <PistaTextos textos={textos} porSeg={porSeg} elegido={props.textoElegido} editar={props.editar} onTexto={props.onTexto} visIni={visIni} visFin={visFin} />}
          {conEscenas && <Escenas escenas={props.escenas} porSeg={porSeg} elegida={props.elegida} agente={props.agente} sin={props.sinEscenas} editar={props.editar} visIni={visIni} visFin={visFin} />}
          {nCarriles > 0 && <Piezas piezas={props.piezas} carriles={carriles} porSeg={porSeg} elegida={props.pieza} visIni={visIni} visFin={visFin} />}
          {audios.length > 0 && (
            <PistaAudioClips
              audios={audios}
              porSeg={porSeg}
              elegida={props.audioElegido}
              ondaSrc={props.ondaSrc}
              editar={props.editar}
              onSeleccionar={(a, t) => {
                props.editar?.onMarca?.(t)
                props.onAudio?.(a)
              }}
              tiempoEn={tiempoEn}
              visIni={visIni}
              visFin={visFin}
            />
          )}
          {mostrarOndas && <Ondas sessionId={props.sessionId} pistas={props.pistas} porSeg={porSeg} izq={izq} ancho={ancho} />}
          {props.rango && (
            <div className="linea-rango" style={{ left: props.rango[0] * porSeg, width: (props.rango[1] - props.rango[0]) * porSeg }}>
              <span className="linea-rango-tag mono">{reloj(props.rango[0], true)} – {reloj(props.rango[1], true)}</span>
            </div>
          )}
          {guiaSnap !== null && guiaSnap !== undefined && <div className="linea-snap" style={{ left: guiaSnap * porSeg }} />}
          {props.editar?.marca !== undefined && props.editar.onMarca && (
            <div className="marca-corte" style={{ left: props.editar.marca * porSeg }} />
          )}
          {fantasma !== null && (
            <div className="linea-fantasma" style={{ left: fantasma * porSeg }}>
              <span className="mono">{reloj(fantasma, true)}</span>
            </div>
          )}
          {duracion > 0 && <Cabezal reloj={props.reloj} porSeg={porSeg} playing={props.playing} scroller={scroller} />}
        </div>
      </div>
    </div>
  )
}

/** El cabezal: se pinta solo con el segundo que suena y, mientras suena, no se sale de la vista. */
function Cabezal({ reloj: r, porSeg, playing, scroller }: { reloj: Reloj; porSeg: number; playing: boolean; scroller: React.RefObject<HTMLDivElement | null> }) {
  const x = useTiempo(r) * porSeg
  useEffect(() => {
    const el = scroller.current
    if (!el || !playing) return
    if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - 40) el.scrollLeft = x - 80
  }, [x, playing])
  return <div className="cabezal" style={{ transform: `translateX(${x}px)` }} />
}

/** Captura el puntero con limpieza garantizada al soltar, cancelar o perder foco (evita `e.currentTarget === null` tras React). */
function iniciarArrastrePuntero(
  el: HTMLElement,
  pointerId: number,
  cbs: {
    onMover: (ev: PointerEvent) => void
    onFin: (ev?: PointerEvent) => void
  }
) {
  try {
    el.setPointerCapture(pointerId)
  } catch {
    // Algunos entornos sintéticos no soportan pointer capture
  }
  let terminado = false
  const cerrar = (ev?: PointerEvent) => {
    if (terminado) return
    terminado = true
    removeEventListener('pointermove', mover)
    removeEventListener('pointerup', up)
    removeEventListener('pointercancel', cancel)
    removeEventListener('blur', blur)
    try {
      if (el.hasPointerCapture?.(pointerId)) el.releasePointerCapture(pointerId)
    } catch {
      // ya liberado
    }
    cbs.onFin(ev)
  }
  const mover = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    cbs.onMover(ev)
  }
  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    cerrar(ev)
  }
  const cancel = (ev: PointerEvent) => {
    if (ev.pointerId !== pointerId) return
    cerrar(ev)
  }
  const blur = () => cerrar()
  addEventListener('pointermove', mover)
  addEventListener('pointerup', up)
  addEventListener('pointercancel', cancel)
  addEventListener('blur', blur)
}

/** Las escenas, una tras otra, con su número y su nombre (o su miniatura). No se vuelven a pintar mientras suena.
 *  Con `editar` (videos de clips), cada bloque lleva manijas en sus bordes para recortar y una marca en la unión
 *  con el siguiente para su transición. */
const PistaTextos = memo(function PistaTextos({
  textos,
  porSeg,
  elegido,
  editar,
  onTexto,
  visIni,
  visFin
}: {
  textos: TextoClip[]
  porSeg: number
  elegido?: string
  editar?: Editar
  onTexto?: (t: TextoClip) => void
  visIni: number
  visFin: number
}) {
  const visibles = textos.filter((t) => t.hasta >= visIni && t.desde <= visFin)

  function moverTexto(e: React.PointerEvent, tc: TextoClip) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.clip-borde')) return
    e.preventDefault()
    e.stopPropagation()
    if (!editar?.onTextoMover) {
      onTexto?.(tc)
      return
    }
    const el = e.currentTarget as HTMLElement
    const x0 = e.clientX
    const desde0 = tc.desde
    let movido = false
    iniciarArrastrePuntero(el, e.pointerId, {
      onMover: (ev) => {
        if (!movido && Math.abs(ev.clientX - x0) <= 4) return
        if (!movido) {
          movido = true
          editar.onTextoMover!(tc, desde0, 'inicio', { porSeg, sinSnap: ev.shiftKey })
        }
        editar.onTextoMover!(tc, Math.max(0, desde0 + (ev.clientX - x0) / porSeg), 'mover', { porSeg, sinSnap: ev.shiftKey })
      },
      onFin: (ev) => {
        if (movido) {
          const cx = ev?.clientX ?? x0
          editar.onTextoMover!(tc, Math.max(0, desde0 + (cx - x0) / porSeg), 'fin', { porSeg, sinSnap: !!ev?.shiftKey })
        } else {
          onTexto?.(tc)
        }
      }
    })
  }

  function bordeTexto(e: React.PointerEvent, tc: TextoClip, lado: 'ini' | 'fin') {
    if (!editar?.onTextoBorde) return
    e.preventDefault()
    e.stopPropagation()
    const el = e.currentTarget as HTMLElement
    const x0 = e.clientX
    let ultDx = 0
    editar.onTextoBorde(tc, lado, 0, 'inicio', { porSeg, sinSnap: e.shiftKey })
    iniciarArrastrePuntero(el, e.pointerId, {
      onMover: (ev) => {
        ultDx = (ev.clientX - x0) / porSeg
        editar.onTextoBorde!(tc, lado, ultDx, 'mover', { porSeg, sinSnap: ev.shiftKey })
      },
      onFin: (ev) => {
        const dx = ev ? (ev.clientX - x0) / porSeg : ultDx
        editar.onTextoBorde!(tc, lado, dx, 'fin', { porSeg, sinSnap: !!ev?.shiftKey })
      }
    })
  }

  return (
    <div className="pista pista-texto-clips">
      {!textos.length && <span className="pista-vacia muted small">Sin textos · pulsa + para añadir títulos o subtítulos</span>}
      {visibles.map((t) => {
        const w = Math.max(10, (t.hasta - t.desde) * porSeg)
        return (
          <div
            key={t.id}
            data-id={t.id}
            className={`texto-clip${t.tipo === 'sub' ? ' sub' : ''}${elegido === t.id ? ' elegida' : ''}`}
            style={{ left: t.desde * porSeg, width: w }}
            onPointerDown={(e) => moverTexto(e, t)}
          >
            <span className="texto-clip-etq">{t.texto}</span>
            {editar?.onTextoBorde && w >= 18 && (
              <>
                <i className="clip-borde ini" onPointerDown={(e) => bordeTexto(e, t, 'ini')} />
                <i className="clip-borde fin" onPointerDown={(e) => bordeTexto(e, t, 'fin')} />
              </>
            )}
          </div>
        )
      })}
    </div>
  )
})

const Escenas = memo(function Escenas({ escenas, porSeg, elegida, agente, sin, editar, visIni, visFin }: { escenas: Clip[]; porSeg: number; elegida?: string; agente?: string; sin: string; editar?: Editar; visIni: number; visFin: number }) {
  const [drag, setDrag] = useState<{ id: string; destino: number; xDrop: number } | null>(null)
  const visibles = escenas.filter((c) => c.hasta >= visIni && c.desde <= visFin)
  const multiSet = new Set(editar?.seleccionExtra ?? [])

  function downClip(e: React.PointerEvent, c: Clip) {
    if (!editar?.onReordenar || editar.videoBloqueado || e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey) return
    if ((e.target as HTMLElement).closest('.clip-borde')) return
    const x0 = e.clientX
    let moviendo = false
    let curDest = escenas.findIndex((x) => x.id === c.id)
    const mover = (ev: PointerEvent) => {
      if (!moviendo && Math.abs(ev.clientX - x0) <= 8) return
      moviendo = true
      const sc = (e.currentTarget as HTMLElement).closest('.linea-scroll')
      const rect = sc?.getBoundingClientRect()
      const px = rect ? ev.clientX - rect.left + sc!.scrollLeft : 0
      const t = px / Math.max(1, porSeg)
      let dest = escenas.length
      let xDrop = escenas[escenas.length - 1]?.hasta ?? 0
      for (let i = 0; i < escenas.length; i++) {
        const mid = (escenas[i].desde + escenas[i].hasta) / 2
        if (t < mid) {
          dest = i
          xDrop = escenas[i].desde
          break
        }
      }
      curDest = dest
      setDrag({ id: c.id, destino: dest, xDrop })
    }
    const soltar = () => {
      removeEventListener('pointermove', mover)
      removeEventListener('pointerup', soltar)
      if (moviendo) editar.onReordenar?.(c.id, curDest)
      setDrag(null)
    }
    addEventListener('pointermove', mover)
    addEventListener('pointerup', soltar)
  }

  return (
    <div className={`pista pista-escenas${editar?.videoBloqueado ? ' bloqueada' : ''}${editar?.videoOculto ? ' oculta' : ''}`}>
      {!escenas.length && <span className="pista-vacia muted small">{sin}</span>}
      {visibles.map((c) => {
        const ancho = (c.hasta - c.desde) * porSeg
        const isMulti = multiSet.has(c.id)
        return (
          <div
            key={c.id}
            data-id={c.id}
            className={`clip ${c.id === elegida ? 'elegida' : ''} ${isMulti ? 'multi' : ''} ${drag?.id === c.id ? 'arrastrando' : ''} ${c.id === agente ? 'agente' : ''}`}
            style={{ left: c.desde * porSeg, width: Math.max(3, ancho - 2) }}
            onPointerDown={editar && !editar.videoBloqueado ? (e) => downClip(e, c) : undefined}
            // En modo recorte el bloque es para cortar: sin tooltip (su texto largo salía en una cajita angosta).
            title={editar ? undefined : (c.title ?? `${c.marca} · ${c.nombre}
${reloj(c.desde, true)} – ${reloj(c.hasta, true)}

${editar ? 'Arrastra sus bordes para recortar; clic en la ⋮ de la unión para su transición' : 'Clic: elegirla para pedir un cambio'}`)}
          >
            {/* La tira de fotogramas del clip (videos de clips): los cuadros de lo que queda, uno por tramo de tiempo. */}
            {c.tira && <span className="clip-tira" style={{ backgroundImage: `url(${c.tira})` }} />}
            {/* Con poco sitio, la escena es solo su bloque: la miniatura y el texto salen al acercar. */}
            {ancho >= 64 && c.cuadro}
            {ancho >= 26 && (
              <span className="clip-texto">
                <b>{c.marca}</b> {c.nombre}
              </span>
            )}
            {c.badge && ancho >= 48 && <span className="clip-badges">{c.badge}</span>}
            {editar && !editar.videoBloqueado &&
              (['ini', 'fin'] as const).map((lado) => (
                <BordeClip key={lado} id={c.id} lado={lado} porSeg={porSeg} onBorde={editar.onBorde} />
              ))}
          </div>
        )
      })}
      {drag && <div className="clip-drop" style={{ left: drag.xDrop * porSeg }} />}
      {/* La marca de cada unión (tras la escena i, menos la última): el clic elige su transición. */}
      {editar &&
        escenas.slice(0, -1).map((c, i) => {
          const x = escenas[i + 1].desde
          if (x < visIni || x > visFin) return null
          const t = editar.union?.(i)
          return (
            <button
              key={`union-${c.id}`}
              className={`clip-union${t ? ' con' : ''}`}
              style={{ left: x * porSeg - 6 }}
              aria-label={t ? `Transición ${t}` : 'Elegir transición'}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                editar.onUnion(i)
              }}
            />
          )
        })}
    </div>
  )
})

/** Una manija de recorte en el borde de un bloque: arrastrar mueve `desde` (izquierda) o `hasta` (derecha). */
function BordeClip({ id, lado, porSeg, onBorde }: { id: string; lado: 'ini' | 'fin'; porSeg: number; onBorde: Editar['onBorde'] }) {
  function abajo(e: React.PointerEvent) {
    e.preventDefault()
    e.stopPropagation()
    const el = e.currentTarget as HTMLElement
    const x0 = e.clientX
    let ultDx = 0
    onBorde(id, lado, 0, 'inicio', { porSeg, sinSnap: e.shiftKey })
    iniciarArrastrePuntero(el, e.pointerId, {
      onMover: (ev) => {
        ultDx = (ev.clientX - x0) / porSeg
        onBorde(id, lado, ultDx, 'mover', { porSeg, sinSnap: ev.shiftKey })
      },
      onFin: (ev) => {
        const dx = ev ? (ev.clientX - x0) / porSeg : ultDx
        onBorde(id, lado, dx, 'fin', { porSeg, sinSnap: !!ev?.shiftKey })
      }
    })
  }
  return <i className={`clip-borde ${lado}`} onPointerDown={abajo} />
}

/** El carril de cada pieza (ya en orden): el primero libre; si no hay, el que acaba antes. */
function enCarriles(piezas: Clip[]): number[] {
  const fin: number[] = []
  return piezas.map((c) => {
    let k = fin.findIndex((f) => f <= c.desde + 0.01)
    if (k < 0) k = fin.length < MAX_CARRILES ? fin.length : fin.indexOf(Math.min(...fin))
    fin[k] = c.hasta
    return k
  })
}

/** Las piezas, cada una en su carril y en el tramo en que se ve. No se vuelven a pintar mientras suena. */
const Piezas = memo(function Piezas({ piezas, carriles, porSeg, elegida, visIni, visFin }: { piezas: Clip[]; carriles: number[]; porSeg: number; elegida?: string; visIni: number; visFin: number }) {
  return (
    <div className="pista pista-piezas">
      {piezas.map((c, i) => {
        if (c.hasta < visIni || c.desde > visFin) return null
        const ancho = (c.hasta - c.desde) * porSeg
        return (
          <div
            key={c.id}
            data-id={c.id}
            className={`pieza ${c.id === elegida ? 'elegida' : ''}`}
            style={{ left: c.desde * porSeg, width: Math.max(3, ancho - 1), top: 4 + carriles[i] * ALTO_CARRIL }}
            title={c.title}
          >
            {ancho >= 30 && c.nombre}
          </div>
        )
      })}
    </div>
  )
})

type Onda = { porSegundo: number; picos: number[] }

const volTopPct = (vol: number) => 88 - (Math.min(2, Math.max(0, vol)) / 2) * 76

const PistaAudioClips = memo(function PistaAudioClips({
  audios,
  porSeg,
  elegida,
  ondaSrc,
  editar,
  onSeleccionar,
  tiempoEn,
  visIni,
  visFin
}: {
  audios: AudioClip[]
  porSeg: number
  elegida?: string
  ondaSrc?: (src: string) => string
  editar?: Editar
  onSeleccionar?: (a: AudioClip, t: number) => void
  tiempoEn: (clientX: number) => number
  visIni: number
  visFin: number
}) {
  const [tip, setTip] = useState<{ id: string; txt: string } | null>(null)
  const visibles = audios.filter((a) => a.hasta >= visIni && a.desde <= visFin)

  function arrastrarVolumen(e: React.PointerEvent, a: AudioClip) {
    if (!editar?.onAudioVolumen || editar.audioBloqueado || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const el = e.currentTarget as HTMLElement
    const clipEl = el.closest('.audio-clip') as HTMLElement | null
    if (!clipEl) return
    const box = clipEl.getBoundingClientRect()
    const calcular = (clientY: number) => {
      const pct = Math.min(0.88, Math.max(0.12, (clientY - box.top) / Math.max(1, box.height)))
      const raw = ((0.88 - pct) / 0.76) * 2
      const vol = Math.abs(raw - 1) < 0.03 ? 1 : Math.round(raw * 50) / 50
      return Math.min(2, Math.max(0, vol))
    }
    let ultimoVol = calcular(e.clientY)
    setTip({ id: a.id, txt: ultimoVol <= 0.001 ? 'Silenciado' : `${Math.round(ultimoVol * 100)}%` })
    editar.onAudioVolumen(a, ultimoVol, 'inicio')
    iniciarArrastrePuntero(el, e.pointerId, {
      onMover: (ev) => {
        ultimoVol = calcular(ev.clientY)
        setTip({ id: a.id, txt: ultimoVol <= 0.001 ? 'Silenciado' : `${Math.round(ultimoVol * 100)}%` })
        editar.onAudioVolumen!(a, ultimoVol, 'mover')
      },
      onFin: (ev) => {
        const finalVol = ev ? calcular(ev.clientY) : ultimoVol
        editar.onAudioVolumen!(a, finalVol, 'fin')
        setTip(null)
      }
    })
  }

  function arrastrarFade(e: React.PointerEvent, a: AudioClip, lado: 'ini' | 'fin') {
    if (!editar?.onAudioFade || editar.audioBloqueado || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const el = e.currentTarget as HTMLElement
    const clipEl = el.closest('.audio-clip') as HTMLElement | null
    if (!clipEl) return
    const box = clipEl.getBoundingClientRect()
    const dur = Math.max(0.2, a.hasta - a.desde)
    const maxFade = Math.min(10, dur / 2)
    const calcular = (clientX: number) => {
      const px = lado === 'ini' ? clientX - box.left : box.right - clientX
      return Math.round(Math.min(maxFade, Math.max(0, px / Math.max(1, porSeg))) * 10) / 10
    }
    let ultS = calcular(e.clientX)
    editar.onAudioFade(a, lado, ultS, 'inicio')
    iniciarArrastrePuntero(el, e.pointerId, {
      onMover: (ev) => {
        ultS = calcular(ev.clientX)
        setTip({ id: a.id, txt: `${lado === 'ini' ? 'Fade in' : 'Fade out'} ${ultS.toFixed(1)} s` })
        editar.onAudioFade!(a, lado, ultS, 'mover')
      },
      onFin: (ev) => {
        const finalS = ev ? calcular(ev.clientX) : ultS
        editar.onAudioFade!(a, lado, finalS, 'fin')
        setTip(null)
      }
    })
  }

  function arrastrarBorde(e: React.PointerEvent, a: AudioClip, lado: 'ini' | 'fin') {
    if (!editar?.onAudioBorde || !a.esSeparado || editar.audioBloqueado || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const el = e.currentTarget as HTMLElement
    const x0 = e.clientX
    let ultDx = 0
    editar.onAudioBorde(a, lado, 0, 'inicio', { porSeg, sinSnap: e.shiftKey })
    iniciarArrastrePuntero(el, e.pointerId, {
      onMover: (ev) => {
        ultDx = (ev.clientX - x0) / porSeg
        editar.onAudioBorde!(a, lado, ultDx, 'mover', { porSeg, sinSnap: ev.shiftKey })
      },
      onFin: (ev) => {
        const dx = ev ? (ev.clientX - x0) / porSeg : ultDx
        editar.onAudioBorde!(a, lado, dx, 'fin', { porSeg, sinSnap: !!ev?.shiftKey })
      }
    })
  }

  function arrastrarCuerpo(e: React.PointerEvent, a: AudioClip) {
    if (!a.esSeparado || !editar?.onAudioMover || editar.audioBloqueado || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const el = e.currentTarget as HTMLElement
    const x0 = e.clientX
    const desde0 = a.desde
    let movido = false
    iniciarArrastrePuntero(el, e.pointerId, {
      onMover: (ev) => {
        if (!movido && Math.abs(ev.clientX - x0) <= 4) return
        if (!movido) {
          movido = true
          editar.onAudioMover!(a, desde0, 'inicio', { porSeg, sinSnap: ev.shiftKey })
        }
        const nuevo = Math.max(0, desde0 + (ev.clientX - x0) / porSeg)
        setTip({ id: a.id, txt: `${reloj(nuevo, true)}` })
        editar.onAudioMover!(a, nuevo, 'mover', { porSeg, sinSnap: ev.shiftKey })
      },
      onFin: (ev) => {
        setTip(null)
        if (movido) {
          const cx = ev?.clientX ?? x0
          editar.onAudioMover!(a, Math.max(0, desde0 + (cx - x0) / porSeg), 'fin', { porSeg, sinSnap: !!ev?.shiftKey })
        } else {
          onSeleccionar?.(a, tiempoEn(ev?.clientX ?? x0))
        }
      }
    })
  }

  return (
    <div className={`pista pista-audio-clips${editar?.audioBloqueado ? ' bloqueada' : ''}${editar?.pistaAudioSilenciada ? ' silenciada' : ''}`}>
      {visibles.map((a) => {
        const dur = Math.max(0.2, a.hasta - a.desde)
        const w = Math.max(8, dur * porSeg)
        const clipMudo = !!editar?.pistaAudioSilenciada || !!a.silencio
        const vol = clipMudo ? 0 : (a.volumen ?? 1)
        const fIn = a.fadeIn ?? 0
        const fOut = a.fadeOut ?? 0
        return (
          <div
            key={a.id}
            data-id={a.id}
            className={`audio-clip${a.esSeparado ? ' separado' : ''}${elegida === a.id ? ' elegida' : ''}${clipMudo ? ' silencio' : ''}`}
            style={{ left: a.desde * porSeg, width: w }}
            onPointerDown={a.esSeparado && editar ? (e) => arrastrarCuerpo(e, a) : undefined}
          >
            {ondaSrc && (
              <OndaClip
                src={ondaSrc(a.src)}
                porSeg={porSeg}
                duracion={dur}
                inicioFuente={a.inicioFuente ?? 0}
                volumen={vol}
                fadeIn={fIn}
                fadeOut={fOut}
              />
            )}
            <span className="audio-clip-nombre">{a.nombre}</span>
            {w >= 76 && !tip && (a.silencio || Math.abs(vol - 1) >= 0.02) && (
              <span className="audio-clip-vol-etq">{a.silencio ? 'Mudo' : `${Math.round(vol * 100)}%`}</span>
            )}
            {editar && (
              <>
                <div
                  className={`audio-clip-vol${tip?.id === a.id ? ' activo' : ''}`}
                  style={{ top: `${volTopPct(vol)}%` }}
                  onPointerDown={(e) => arrastrarVolumen(e, a)}
                  onDoubleClick={(e) => {
                    if (!editar?.onAudioVolumen || editar.audioBloqueado) return
                    e.stopPropagation()
                    editar.onAudioVolumen(a, 1, 'inicio')
                    editar.onAudioVolumen(a, 1, 'fin')
                  }}
                />
                {w >= 26 && (
                  <>
                    <i
                      className={`audio-clip-fade ini${fIn > 0.01 ? ' con' : ''}`}
                      onPointerDown={(e) => arrastrarFade(e, a, 'ini')}
                    />
                    <i
                      className={`audio-clip-fade fin${fOut > 0.01 ? ' con' : ''}`}
                      onPointerDown={(e) => arrastrarFade(e, a, 'fin')}
                    />
                  </>
                )}
                {a.esSeparado && w >= 18 && (
                  <>
                    <i className="audio-borde ini" onPointerDown={(e) => arrastrarBorde(e, a, 'ini')} />
                    <i className="audio-borde fin" onPointerDown={(e) => arrastrarBorde(e, a, 'fin')} />
                  </>
                )}
              </>
            )}
            {tip?.id === a.id && <span className="audio-clip-tip">{tip.txt}</span>}
          </div>
        )
      })}
    </div>
  )
})

const OndaClip = memo(function OndaClip({
  src,
  porSeg,
  duracion,
  inicioFuente,
  volumen = 1,
  fadeIn = 0,
  fadeOut = 0
}: {
  src: string
  porSeg: number
  duracion: number
  inicioFuente: number
  volumen?: number
  fadeIn?: number
  fadeOut?: number
}) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [onda, setOnda] = useState<Onda>()
  const ancho = Math.max(8, Math.round(duracion * porSeg))
  useEffect(() => {
    let vivo = true
    fetch(src).then((r) => r.ok ? r.json() : Promise.reject()).then((o) => { if (vivo) setOnda(o) }).catch(() => {})
    return () => { vivo = false }
  }, [src])
  useLayoutEffect(() => {
    const c = lienzo.current
    if (!c || !onda) return
    const dpr = devicePixelRatio || 1
    const alto = c.clientHeight || 40
    c.width = Math.round(ancho * dpr)
    c.height = Math.round(alto * dpr)
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    g.clearRect(0, 0, ancho, alto)
    const color = getComputedStyle(c).color
    g.fillStyle = color
    const medio = alto / 2
    const escala = Math.min(2, Math.max(0, volumen)) * 0.55
    for (let x = 0; x < ancho; x += 2) {
      const localT = x / porSeg
      const t = inicioFuente + localT
      const i0 = Math.floor(t * onda.porSegundo)
      const i1 = Math.max(i0 + 1, Math.floor((t + 2 / porSeg) * onda.porSegundo))
      let v = 0
      for (let i = i0; i < i1 && i < onda.picos.length; i++) v = Math.max(v, onda.picos[i])
      const fIn = fadeIn > 0.01 ? Math.min(1, localT / fadeIn) : 1
      const fOut = fadeOut > 0.01 ? Math.min(1, (duracion - localT) / fadeOut) : 1
      const h = Math.max(1, (v / 255) * (alto - 8) * escala * fIn * fOut)
      g.globalAlpha = 0.72
      g.fillRect(x, medio - h / 2, 1.4, h)
    }
    // Rampa visual de Fade In / Fade Out sobre la onda (como CapCut)
    if (fadeIn > 0.01 || fadeOut > 0.01) {
      g.fillStyle = color
      g.globalAlpha = 0.14
      if (fadeIn > 0.01) {
        const wIn = Math.min(ancho, fadeIn * porSeg)
        g.beginPath()
        g.moveTo(0, 0)
        g.lineTo(wIn, 0)
        g.lineTo(0, alto)
        g.closePath()
        g.fill()
      }
      if (fadeOut > 0.01) {
        const wOut = Math.min(ancho, fadeOut * porSeg)
        g.beginPath()
        g.moveTo(ancho, 0)
        g.lineTo(ancho - wOut, 0)
        g.lineTo(ancho, alto)
        g.closePath()
        g.fill()
      }
    }
  }, [onda, porSeg, ancho, inicioFuente, duracion, volumen, fadeIn, fadeOut])
  return <canvas ref={lienzo} className="audio-clip-onda" style={{ width: ancho }} />
})

/**
 * La onda de cada audio que suena, en su tramo: la voz arriba y el resto debajo. Se dibuja en un lienzo del ancho de la
 * vista, que se repinta al desplazar o acercar: así sirve igual para un short que para un video de media hora.
 */
function Ondas({ sessionId, pistas, porSeg, izq, ancho }: { sessionId: string; pistas: Pista[]; porSeg: number; izq: number; ancho: number }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const [datos, setDatos] = useState<Record<string, Onda>>({})
  const orden = [...pistas].sort((a, b) => Number(/voz|narr|voice/i.test(b.ruta)) - Number(/voz|narr|voice/i.test(a.ruta)))
  const clave = orden.map((p) => p.ruta).join('|')

  useEffect(() => {
    const corte = new AbortController()
    const rutas = [...new Set(pistas.map((p) => p.ruta))]
    setDatos((d) => Object.fromEntries(rutas.filter((r) => d[r]).map((r) => [r, d[r]])))
    for (const ruta of rutas) {
      const url = `/api/sessions/${sessionId}/onda?ruta=${encodeURIComponent(ruta)}`
      fetch(url, { signal: corte.signal })
        .then((r) => r.ok ? r.json() as Promise<Onda> : Promise.reject(new Error(String(r.status))))
        .then((o) => { if (!corte.signal.aborted) setDatos((d) => ({ ...d, [ruta]: o })) })
        .catch(() => {})
    }
    return () => corte.abort()
  }, [sessionId, pistas])

  useLayoutEffect(() => {
    const c = lienzo.current
    if (!c || !ancho) return
    const dpr = devicePixelRatio || 1
    const alto = c.clientHeight
    c.width = Math.round(ancho * dpr)
    c.height = Math.round(alto * dpr)
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    g.clearRect(0, 0, ancho, alto)
    const color = getComputedStyle(c).color
    const carriles = Math.max(1, orden.length)
    orden.forEach((p, k) => {
      const o = datos[p.ruta]
      if (!o) return
      // La voz lleva más alto y más fuerza que lo demás.
      const alto1 = k === 0 && carriles > 1 ? alto * 0.62 : carriles > 1 ? (alto * 0.38) / (carriles - 1) : alto
      const y0 = k === 0 ? 0 : alto * 0.62 + (k - 1) * alto1
      const medio = y0 + alto1 / 2
      g.fillStyle = color
      g.globalAlpha = k === 0 ? 0.75 : 0.35
      for (let x = 0; x < ancho; x += 2) {
        const t = (izq + x) / porSeg
        if (t < p.desde || t > p.hasta) continue
        const i0 = Math.floor((t - p.desde + p.recorte) * o.porSegundo)
        const i1 = Math.max(i0 + 1, Math.floor((t + 2 / porSeg - p.desde + p.recorte) * o.porSegundo))
        let v = 0
        for (let i = i0; i < i1 && i < o.picos.length; i++) v = Math.max(v, o.picos[i])
        const h = Math.max(1, (v / 255) * (alto1 - 4))
        g.fillRect(x, medio - h / 2, 1.4, h)
      }
    })
  }, [datos, porSeg, izq, ancho, clave])

  return (
    <div className="pista pista-audio">
      <canvas ref={lienzo} style={{ left: izq, width: ancho }} />
    </div>
  )
}
