import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { snapTiempo } from '../../shared/editor-clips'
import { api } from './api'
import type { Pasos } from './Etapas'
import { Icono } from './Iconos'
import { type AudioClip, type Clip, type Editar, LineaDeTiempo, type Pista, type TextoClip } from './LineaDeTiempo'
import {
  COLOR_FONDO_PILL_DEFECTO,
  COLOR_SUB_ACENTO_DEFECTO,
  COLOR_TEXTO_DEFECTO,
  exportSrt,
  FILTROS_VISUALES,
  fuenteEn,
  MonitorRecortes,
  nombreUnion,
  parseSrt,
  PLANTILLAS_SUB,
  posiciones,
  repartirPalabras,
  sumaQuita,
  TRANSICIONES,
  trocearSubtitulos,
  useRecortes
} from './RecortesClip' // videos de clips: recorte manual
import type { Ajuste, AjusteColor, FiltroVisual, SubtituloItem } from './RecortesClip'
import { type Elemento, Monitor, type PiezaMotor, type PropsDeVideo, reloj, type Reloj, useMonitor } from './Monitor'
import { ponerReferencia, useReferencia } from './Referencia'
import { Segmento } from './Segmento'
import './Editor.css'

/**
 * La fase Video del estudio, la misma para todos los estilos: el monitor en vivo (`Monitor.tsx`) y la línea de tiempo
 * (`LineaDeTiempo.tsx`), que se ve también en las demás fases. Las escenas salen del motor en vivo (las secuencias de
 * Remotion) o, si la card trae `editor` (El Diff), de su guion, con la miniatura de cada una; las piezas (cada texto,
 * imagen o 3D y cuándo se ve), del sondeo del motor, que vale también para un video de una sola toma. Lo que el usuario elige —un
 * elemento del cuadro, una escena o un tramo— va al chat como referencia (`Referencia.tsx`): basta con decir qué cambiar.
 */

type Beat = { id: string; say: string; v: Record<string, any> }
type Palabra = { t: string; s: number; e: number }
type Linea = { duracion?: number; parrafos?: { inicio: number }[]; beats?: { id: string; inicio: number; fin: number; palabras?: Palabra[] }[] }
/** `formato: "vertical"`: un short de 1080x1920. */
type Guion = { formato?: string; parrafos?: { id: string; beats: Beat[] }[] }
/** Una escena del guion puesta en el tiempo. */
type Toma = Beat & { parrafo: string; inicio: number; fin: number }

/** Mientras no hay línea de tiempo, la duración de cada escena sale de contar sus palabras. */
const PALABRAS_POR_SEGUNDO = 2.6

export function Editor(props: PropsDeVideo) {
  const { sessionId, card, avance, p } = props
  const archivo = useCallback((ruta: string, t = 0) => `/api/sessions/${sessionId}/archivo?ruta=${encodeURIComponent(ruta)}&t=${Math.round(t)}`, [sessionId])
  const pub = useCallback((ruta: string) => archivo(`public/${ruta}`), [archivo])
  const files = avance.editor ?? { cuadros: {} }
  const guion = useJson<Guion>(files.guion && archivo(files.guion.ruta, files.guion.t))
  const linea = useJson<Linea>(files.linea && archivo(files.linea.ruta, files.linea.t))
  const tomas = useMemo(() => ponerEnLinea(guion, linea), [guion, linea])

  const ref = useReferencia(sessionId)
  const al = useRef({ elegido: (_e: Elemento | null) => {}, tecla: (_c: string, _s: boolean) => {} })
  const m = useMonitor(props, { elegido: (e) => al.current.elegido(e), tecla: (c, s) => al.current.tecla(c, s) })

  // Las escenas: las del guion si el estilo lo tiene (con su miniatura), y si no, las que dice el motor. La `escena`
  // es su id cuando la plantilla lo da (edicion.json, V8): permite editar su entrada.
  const clips: Clip[] = useMemo(
    () =>
      tomas.length
        ? tomas.map((b) => {
            const cuadro = files.cuadros[b.id]
            return {
              id: b.id,
              marca: b.id,
              nombre: b.v?.tipo ?? '',
              desde: b.inicio,
              hasta: b.fin,
              title: `${b.id} · ${b.v?.tipo ?? ''}\n${b.say}\n\nClic: elegirla para pedir un cambio`,
              cuadro: cuadro ? <img src={archivo(cuadro.ruta, cuadro.t)} alt="" loading="lazy" /> : <Cuadro v={b.v} pub={pub} />
            }
          })
        : m.escenas.map((e, i) => ({ id: e.escena ?? `${i}:${e.desde}`, marca: String(i + 1), nombre: e.nombre || `Escena ${i + 1}`, escena: e.escena, desde: e.desde, hasta: e.hasta })),
    [tomas, m.escenas, files.cuadros, archivo, pub]
  )
  const clipsRef = useRef(clips)
  clipsRef.current = clips

  // Las piezas, con su nombre: su texto, o el componente que las dibuja. Una capa que dura casi todo el video (el mundo,
  // los subtítulos) se llama por su componente: su texto cambia a cada rato.
  const piezas: (Clip & PiezaMotor)[] = useMemo(
    () =>
      m.piezas.map((x) => {
        const capa = !!m.duracion && x.hasta - x.desde >= m.duracion * 0.9
        const nombre = (capa ? x.componentes[0] : x.texto || x.componentes[0]) || NOMBRES[x.tipo] || 'Pieza'
        return {
          ...x,
          id: `${x.clave}@${x.desde}`,
          marca: '',
          nombre,
          title: `${nombre}\n${x.componentes.join(' › ')}\n${reloj(x.desde, true)} – ${reloj(x.hasta, true)}\n\nClic: elegirla para pedir un cambio`
        }
      }),
    [m.piezas, m.duracion]
  )
  const piezasRef = useRef(piezas)
  piezasRef.current = piezas
  const duracion = m.duracion || linea?.duracion || clips.at(-1)?.hasta || 0

  // Los videos de cualquier estilo: clips de escena (`clips/esc-*.mp4`) o el MP4 generado en `out/` (`modo: 'post'`).
  const rec = useRecortes({ sesion: sessionId }, m.render?.t ?? 0)
  const selClip = rec.seleccion?.tipo === 'clip' ? rec.seleccion.id : undefined
  const selExtra = rec.seleccion?.tipo === 'clip' ? (rec.seleccion.extra ?? []) : []
  const selUnion = rec.seleccion?.tipo === 'union' ? rec.seleccion.index : undefined
  const audioSel = rec.seleccion?.tipo === 'audio' ? rec.seleccion.id : undefined
  const textoSel = rec.seleccion?.tipo === 'texto' ? rec.seleccion.id : undefined
  const subSel = rec.seleccion?.tipo === 'sub' ? rec.seleccion.id : undefined
  const marca = rec.marca
  const setMarca = (t?: number) => rec.marcar(t)
  const [snapGuia, setSnapGuia] = useState<number | null>(null)
  const [kfTiempoSel, setKfTiempoSel] = useState<number | null>(null)
  const [subPalabraIdx, setSubPalabraIdx] = useState<number>(0)
  const [subsAbierto, setSubsAbierto] = useState(false)
  const [agregarAudioAbierto, setAgregarAudioAbierto] = useState(false)
  const [audiosProyecto, setAudiosProyecto] = useState<{ nombre: string; src: string; duracion: number }[]>([])
  const [subiendoAudio, setSubiendoAudio] = useState(false)
  const [errorAudio, setErrorAudio] = useState('')
  const [generandoSubs, setGenerandoSubs] = useState(false)
  const [errorSubs, setErrorSubs] = useState('')
  const arrastreAudioRef = useRef<{ id: string; inicio: number; fin: number; en: number; durFuente: number; puntosSnap: number[] } | null>(null)
  const arrastreTextoRef = useRef<{ id: string; desde: number; hasta: number; puntosSnap: number[] } | null>(null)
  // El segundo que la vista previa de recorte debe mostrar (un clic en la línea o el inicio del tramo marcado).
  const [ver, setVer] = useState(0)
  // Vista activa cuando hay clips/MP4 editables: siempre abre en el editor CapCut; si existe motor Remotion o MP4 en `out/` permite alternar.
  const [vistaClips, setVistaClips] = useState<'editor' | 'motor' | 'exportado'>('editor')
  const [recSonando, setRecSonando] = useState(false)
  const recCtl = useRef<{ toggle(): void; ir(t: number): void } | null>(null)
  useEffect(() => {
    setVistaClips('editor')
    setSnapGuia(null)
    setAgregarAudioAbierto(false)
    setSubsAbierto(false)
    setErrorSubs('')
  }, [rec.datos?.proyecto])

  async function cargarAudiosProyecto() {
    if (!rec.datos) return
    try {
      const r = await api<{ audios: { nombre: string; src: string; duracion: number }[] }>(`/api/recortes/audios?sesion=${sessionId}`)
      setAudiosProyecto(r.audios ?? [])
    } catch {
      setAudiosProyecto([])
    }
  }

  function agregarPistaAudio(item: { nombre: string; src: string; duracion: number }) {
    const dur = item.duracion > 0.2 ? item.duracion : Math.max(3, duracionMostrada || 10)
    const fin = duracionMostrada > 0 ? Math.min(dur, Math.max(0.5, duracionMostrada)) : dur
    const en = Math.max(0, Math.round(m.reloj.get() * 100) / 100)
    const nueva = {
      id: `mus-${Date.now().toString(36)}`,
      nombre: item.nombre,
      src: item.src,
      inicio: 0,
      fin,
      en,
      volumen: 0.35,
      silencio: false,
      fadeIn: 0.4,
      fadeOut: 0.6,
      ducking: 0.65
    }
    rec.mutar((p) => ({ ...p, audios: [...p.audios, nueva] }))
    rec.seleccionar({ tipo: 'audio', id: nueva.id })
    setAgregarAudioAbierto(false)
  }

  async function subirArchivoAudio(file: File | undefined) {
    if (!file) return
    setSubiendoAudio(true)
    setErrorAudio('')
    try {
      const buf = await file.arrayBuffer()
      let bin = ''
      const bytes = new Uint8Array(buf)
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      const base64 = btoa(bin)
      const r = await api<{ ok: boolean; audio: { nombre: string; src: string; duracion: number } }>('/api/recortes/audio', {
        sesion: sessionId,
        nombre: file.name,
        base64
      })
      if (r.audio) {
        setAudiosProyecto((xs) => [r.audio, ...xs.filter((x) => x.src !== r.audio.src)])
        agregarPistaAudio(r.audio)
      }
    } catch (e) {
      setErrorAudio(e instanceof Error ? e.message : String(e))
    } finally {
      setSubiendoAudio(false)
    }
  }

  const ajusteVacio = (c?: Partial<Ajuste>) => ({
    desde: c?.desde ?? 0,
    hasta: c?.hasta ?? 0,
    transicion: c?.transicion ?? '',
    quita: c?.quita ?? [],
    cortes: c?.cortes ?? [],
    ...(c?.fuente ? { fuente: c.fuente } : {}),
    ...(c?.velocidad ? { velocidad: c.velocidad } : {}),
    ...(c?.reversa ? { reversa: true } : {}),
    ...(c?.congelarEn !== undefined ? { congelarEn: c.congelarEn } : {}),
    ...(c?.crop ? { crop: c.crop } : {}),
    ...(c?.color ? { color: c.color } : {}),
    ...(c?.keyframes?.length ? { keyframes: c.keyframes } : {}),
    volumen: c?.volumen ?? 1,
    silencio: !!c?.silencio,
    audioSeparado: !!c?.audioSeparado,
    ...(c?.audioOffset ? { audioOffset: c.audioOffset } : {}),
    fadeIn: c?.fadeIn ?? 0,
    fadeOut: c?.fadeOut ?? 0
  })
  const recPos = useMemo(
    () =>
      rec.datos
        ? posiciones(
            rec.datos.clips,
            rec.ajustes,
            (n, segs) =>
              `/api/recortes/filmstrip?sesion=${sessionId}&clip=${encodeURIComponent(n)}&segs=${segs.map(([a, b]) => `${a.toFixed(2)}-${b.toFixed(2)}`).join(';')}`,
            rec.orden
          )
        : null,
    [rec.datos, rec.ajustes, rec.orden, sessionId]
  )
  const tieneEditorClips = !!(rec.datos?.clips.length)
  const enEditorCapCut = tieneEditorClips && vistaClips === 'editor'
  const escenasMostradas = enEditorCapCut && recPos ? recPos.escenas : clips
  const duracionMostrada = (enEditorCapCut ? recPos?.total : 0) || duracion
  const arrastreRec = useRef<{
    id: string
    lado: 'ini' | 'fin'
    desde: number
    hasta: number
    finAuto: number
    dur: number
    finTimeline0: number
    seamTimeline0: number
    puntosSnap: number[]
    corte?: { i: number; t0: number }
  } | null>(null)

  function ponAjustes(fn: (m: Record<string, Ajuste>) => Record<string, Ajuste>) {
    rec.setAjustes(fn)
  }

  /** Arrastre de un borde de bloque: `dt` en segundos de la línea (1:1 con los del clip). El borde exterior mueve
   *  `desde`/`hasta`; el interior, el punto de corte que separa dos bloques del mismo clip. */
  function bordeRecorte(id: string, lado: 'ini' | 'fin', dt: number, fase: 'inicio' | 'mover' | 'fin', opt?: { porSeg: number; sinSnap: boolean }) {
    if (!rec.datos || !recPos) return
    const idxEff = recPos.eff.findIndex((x) => x.id === id)
    const e = idxEff >= 0 ? recPos.eff[idxEff] : undefined
    if (!e) return
    const c = e.c
    const aj = rec.ajustes[c.nombre] ?? ajusteVacio(c)
    if (fase === 'inicio') {
      const interior = lado === 'ini' ? !e.primero : !e.ultimo
      const iCorte = lado === 'ini' ? e.corteA : e.corteD
      const iniTimeline0 = recPos.S[idxEff] ?? 0
      const finTimeline0 = iniTimeline0 + e.d
      const seamTimeline0 = lado === 'ini' ? iniTimeline0 : finTimeline0
      const puntosSnap: number[] = [m.reloj.get()]
      recPos.eff.forEach((b, j) => {
        const s = recPos.S[j]
        if (Math.abs(s - seamTimeline0) > 0.01) puntosSnap.push(s)
        if (Math.abs(s + b.d - seamTimeline0) > 0.01) puntosSnap.push(s + b.d)
      })
      rec.audios.forEach((a) => {
        const dA = a.fin > a.inicio ? a.fin - a.inicio : 0.2
        puntosSnap.push(a.en, a.en + dA)
      })
      arrastreRec.current = {
        id,
        lado,
        desde: aj.desde,
        hasta: aj.hasta,
        finAuto: c.finAuto ?? c.duracion,
        dur: c.duracion,
        finTimeline0,
        seamTimeline0,
        puntosSnap,
        corte: interior && iCorte !== undefined ? { i: iCorte, t0: (aj.cortes ?? [])[iCorte]?.t ?? 0 } : undefined
      }
      rec.arrastreInicio()
      setSnapGuia(null)
      return
    }
    const ini = arrastreRec.current
    if (!ini || ini.id !== id) return
    let dtUse = dt
    if (rec.snap && !opt?.sinSnap) {
      const objetivo = ini.corte || lado === 'fin' ? ini.seamTimeline0 + dt : ini.finTimeline0 - dt
      const s = snapTiempo(objetivo, { activo: true, puntos: ini.puntosSnap, porSeg: opt?.porSeg ?? 40, max: duracionMostrada })
      dtUse = ini.corte || lado === 'fin' ? s.t - ini.seamTimeline0 : ini.finTimeline0 - s.t
      setSnapGuia(s.snapped && fase === 'mover' ? s.t : null)
    } else {
      setSnapGuia(null)
    }
    if (ini.corte) {
      // El punto de corte se mueve dentro del tramo que lo contiene, sin pisar a sus vecinos (0,3 s de margen).
      const cortes = [...(rec.ajustes[c.nombre]?.cortes ?? aj.cortes ?? [])]
      const j = ini.corte.i
      const t0 = ini.corte.t0
      if (cortes[j]) {
        const izq = recPos.eff.findIndex((x) => x.c === c && x.corteD === j)
        const der = izq >= 0 ? recPos.eff[izq + 1] : undefined
        const x0 = izq >= 0 ? (recPos.eff[izq].segs.at(-1)?.[0] ?? 0) : 0
        const y1 = der && der.c === c ? (der.segs[0]?.[1] ?? c.duracion) : c.duracion
        let lo = x0 + 0.3
        let hi = y1 - 0.3
        if (cortes[j - 1]) lo = Math.max(lo, cortes[j - 1].t + 0.3)
        if (cortes[j + 1]) hi = Math.min(hi, cortes[j + 1].t - 0.3)
        const nt = Math.round(clamp(t0 + dtUse, lo, hi) * 100) / 100
        if (Math.abs(nt - t0) > 0.005) {
          cortes[j] = { ...cortes[j], t: nt }
          rec.arrastreMover((p) => ({ ...p, ajustes: { ...p.ajustes, [c.nombre]: { ...(p.ajustes[c.nombre] ?? aj), cortes } } }))
        }
      }
    } else if (aj.congelarEn !== undefined) {
      let next = { ...aj }
      if (lado === 'fin') {
        const curDur = (ini.hasta > 0 ? ini.hasta : 2) - (ini.desde || 0)
        next.hasta = Math.round(clamp(curDur + dtUse, 0.2, 30) * 100) / 100
      }
      rec.arrastreMover((p) => ({ ...p, ajustes: { ...p.ajustes, [c.nombre]: next } }))
    } else {
      let next = { ...aj }
      const dtSrc = dtUse * e.vel
      if (lado === 'ini') {
        const fin = ini.hasta > 0 ? ini.hasta : ini.finAuto
        next.desde = Math.round(clamp(ini.desde + dtSrc, 0, Math.max(0, fin - 0.5)) * 100) / 100
      } else {
        const actual = ini.hasta > 0 ? ini.hasta : ini.finAuto
        next.hasta = Math.round(clamp(actual + dtSrc, ini.desde + 0.5, ini.dur) * 100) / 100
      }
      rec.arrastreMover((p) => ({ ...p, ajustes: { ...p.ajustes, [c.nombre]: next } }))
    }
    if (fase === 'fin') {
      arrastreRec.current = null
      setSnapGuia(null)
      rec.arrastreFin()
    }
  }

  /** El clic en la línea (modo edición): marca el punto de corte y deja elegido el bloque sobre el que cae;
   *  el clic fuera de un clip suelta la marca, como en CapCut. */
  function marcar(t?: number) {
    if (t === undefined) {
      rec.marcar(undefined)
      return
    }
    const i = recPos?.eff.findIndex((e, j) => t >= recPos.S[j] && t < recPos.S[j] + e.d)
    rec.marcar(t, i !== undefined && i >= 0 ? recPos!.eff[i].id : undefined)
  }

  /** «Cortar»: parte el bloque en dos en la marca (o en el cabezal si no hay marca) —no quita nada. */
  function dividirEnMarca() {
    const tCorte = marca ?? m.reloj.get()
    if (!recPos || !rec.datos) return
    if (audioSel) {
      const a = rec.audios.find((x) => x.id === audioSel)
      if (a) {
        const dur = Math.max(0.2, (a.fin > a.inicio ? a.fin - a.inicio : 0.2))
        const ini = a.en
        const fin = a.en + dur
        if (tCorte > ini + 0.05 && tCorte < fin - 0.05) {
          const delta = tCorte - ini
          const izq = { ...a, fin: a.inicio + delta }
          const der = { ...a, id: `aud-${a.origenClip ?? 'x'}-${Date.now().toString(36)}`, nombre: a.nombre, inicio: a.inicio + delta, en: tCorte }
          rec.setAudios(rec.audios.flatMap((x) => x.id === a.id ? [izq, der] : [x]))
          rec.seleccionar({ tipo: 'audio', id: der.id })
        }
        return
      }
    }
    const i = recPos.eff.findIndex((e, j) => tCorte >= recPos.S[j] && tCorte < recPos.S[j] + e.d)
    if (i < 0) return
    const e = recPos.eff[i]
    const s = Math.round(fuenteEn(e.segs, tCorte - recPos.S[i]) * 100) / 100
    if (!e.segs.some(([a, b]) => s > a + 0.05 && s < b - 0.05)) return // en un pedazo ya cortado no parte
    ponAjustes((m2) => {
      const aj = m2[e.c.nombre] ?? ajusteVacio(e.c)
      const cortes = [...(aj.cortes ?? [])]
      if (cortes.some((k) => Math.abs(k.t - s) < 0.1)) return m2
      cortes.push({ t: s })
      cortes.sort((x, y) => x.t - y.t)
      return { ...m2, [e.c.nombre]: { ...aj, cortes } }
    })
  }

  /** «Quitar» a un lado de la marca (o del cabezal): elimina desde el inicio del bloque hasta ella, o de ella hasta su fin. */
  function ladoDeMarca(lado: 'izq' | 'der') {
    const t = marca ?? m.reloj.get()
    if (!recPos) return
    if (audioSel) {
      const a = rec.audios.find((x) => x.id === audioSel)
      if (a) {
        const dur = Math.max(0.2, (a.fin > a.inicio ? a.fin - a.inicio : 0.2))
        const ini = a.en
        const fin = a.en + dur
        if (t <= ini + 0.02 || t >= fin - 0.02) return
        const delta = t - ini
        const next = lado === 'izq'
          ? { ...a, inicio: a.inicio + delta, en: t }
          : { ...a, fin: a.inicio + delta }
        rec.setAudios(rec.audios.map((x) => x.id === a.id ? next : x))
        setMarca(undefined)
        return
      }
    }
    const i = recPos.eff.findIndex((e, j) => t >= recPos.S[j] && t < recPos.S[j] + e.d)
    if (i < 0) return
    const e = recPos.eff[i]
    const s = Math.round(fuenteEn(e.segs, t - recPos.S[i]) * 100) / 100
    const ini = e.segs[0]?.[0] ?? 0
    const fin = e.segs[e.segs.length - 1]?.[1] ?? 0
    const rango = lado === 'izq' ? ([ini, s] as [number, number]) : ([s, fin] as [number, number])
    if (rango[1] - rango[0] < 0.02) return
    ponAjustes((m2) => {
      const aj = m2[e.c.nombre] ?? ajusteVacio(e.c)
      return { ...m2, [e.c.nombre]: { ...aj, quita: sumaQuita(aj.quita, [rango]) } }
    })
    setMarca(undefined)
  }

  /** Supr: quita el bloque, audio, texto o subtítulo elegido, como la tijera de CapCut. */
  function borrarSel() {
    if (!rec.datos || !recPos) return
    if (textoSel) {
      rec.mutar((p) => ({ ...p, textos: (p.textos ?? []).filter((x) => x.id !== textoSel) }))
      rec.seleccionar(null)
      return
    }
    if (subSel) {
      rec.mutar((p) => ({ ...p, subtitulos: (p.subtitulos ?? []).filter((x) => x.id !== subSel) }))
      rec.seleccionar(null)
      return
    }
    if (audioSel && rec.audios.some((a) => a.id === audioSel)) {
      const a = rec.audios.find((x) => x.id === audioSel)
      rec.mutar((p) => {
        const audios = p.audios.filter((x) => x.id !== audioSel)
        if (!a?.origenClip) return { ...p, audios }
        const id = a.origenClip
        const clip = rec.datos?.clips.find((c) => c.nombre === id)
        const aj = p.ajustes[id] ?? ajusteVacio(clip)
        return {
          ...p,
          audios,
          ajustes: { ...p.ajustes, [id]: { ...aj, audioSeparado: false, silencio: false, volumen: aj.volumen > 0.001 ? aj.volumen : 1 } }
        }
      })
      rec.seleccionar(null)
      return
    }
    const objetivosIds = Array.from(new Set([selClip, ...selExtra].filter((x): x is string => !!x)))
    let bloquesBorrar = objetivosIds
      .map((id) => recPos.eff.find((x) => x.id === id))
      .filter((x): x is NonNullable<typeof x> => !!x)
    if (!bloquesBorrar.length && marca !== undefined) {
      const mBlk = recPos.eff.find((x, j) => marca >= recPos.S[j] && marca < recPos.S[j] + x.d)
      if (mBlk) bloquesBorrar = [mBlk]
    }
    if (!bloquesBorrar.length) return
    rec.mutar((p) => {
      const ajustes = { ...p.ajustes }
      let orden = [...(p.orden.length ? p.orden : rec.datos!.clips.map((c) => c.nombre))]
      for (const blk of bloquesBorrar) {
        const nom = blk.c.nombre
        const aj = ajustes[nom] ?? ajusteVacio(blk.c)
        if (aj.fuente) {
          delete ajustes[nom]
          orden = orden.filter((x) => x !== nom)
        } else {
          ajustes[nom] = { ...aj, quita: sumaQuita(aj.quita, blk.segs) }
        }
      }
      return { ...p, ajustes, orden }
    })
    rec.seleccionar(null)
    setMarca(undefined)
  }

  function ordenActual(): string[] {
    if (!rec.datos) return []
    const base = rec.orden.length ? [...rec.orden] : rec.datos.clips.map((c) => c.nombre)
    for (const c of rec.datos.clips) {
      if (!base.includes(c.nombre)) base.push(c.nombre)
    }
    for (const [k, v] of Object.entries(rec.ajustes)) {
      if (v?.fuente && !base.includes(k)) base.push(k)
    }
    return base
  }

  function reordenarClip(idBloque: string, destinoIndex: number) {
    if (!recPos || !rec.datos) return
    const blk = recPos.eff.find((x) => x.id === idBloque)
    if (!blk) return
    const nom = blk.c.nombre
    const ord = ordenActual()
    const destBlk = recPos.eff[Math.min(Math.max(0, destinoIndex), recPos.eff.length - 1)]
    const destNom = destinoIndex >= recPos.eff.length ? null : destBlk?.c.nombre
    if (destNom === nom) return
    const sin = ord.filter((x) => x !== nom)
    const idxDest = destNom ? sin.indexOf(destNom) : sin.length
    const posInsert = idxDest < 0 ? sin.length : idxDest
    sin.splice(posInsert, 0, nom)
    rec.mutar((p) => ({ ...p, orden: sin }))
  }

  function duplicarClipSel() {
    if (!rec.datos || !recPos) return
    const baseIds = Array.from(new Set([selClip, ...selExtra].filter((x): x is string => !!x)))
    const clipsUnicos = Array.from(new Set(baseIds.map((id) => recPos.eff.find((x) => x.id === id)?.c.nombre ?? id.split('#')[0])))
    if (!clipsUnicos.length) return
    let ultimoNuevo = ''
    rec.mutar((p) => {
      const ajustes = { ...p.ajustes }
      const orden = ordenActual()
      clipsUnicos.forEach((nom, idx) => {
        const ajOrig = p.ajustes[nom] ?? ajusteVacio(rec.datos!.clips.find((c) => c.nombre === nom))
        const fuente = ajOrig.fuente ?? nom
        const copiaId = `${fuente}~c${Date.now().toString(36).slice(-3)}${idx}`
        ajustes[copiaId] = { ...ajOrig, fuente, audioSeparado: false }
        const at = orden.indexOf(nom)
        if (at >= 0) orden.splice(at + 1, 0, copiaId)
        else orden.push(copiaId)
        ultimoNuevo = copiaId
      })
      return { ...p, ajustes, orden }
    })
    if (ultimoNuevo) rec.seleccionar({ tipo: 'clip', id: ultimoNuevo })
  }

  function congelarEnCabezal() {
    if (!rec.datos || !recPos) return
    const tObj = marca ?? m.reloj.get()
    const i = recPos.eff.findIndex((e, j) => tObj >= recPos.S[j] && tObj < recPos.S[j] + e.d)
    const blk = i >= 0 ? recPos.eff[i] : (selClip ? recPos.eff.find((x) => x.id === selClip) : undefined)
    if (!blk) return
    const idxEff = recPos.eff.indexOf(blk)
    const tFuente = blk.congelarEn !== undefined
      ? blk.congelarEn
      : Math.round(fuenteEn(blk.segs, Math.max(0, tObj - (recPos.S[idxEff] ?? 0)) * blk.vel) * 100) / 100
    const ajOrig = rec.ajustes[blk.c.nombre]
    const fuente = ajOrig?.fuente ?? blk.c.nombre
    const freezeId = `${fuente}~fz${Date.now().toString(36).slice(-3)}`
    rec.mutar((p) => {
      const orden = ordenActual()
      const at = orden.indexOf(blk.c.nombre)
      if (at >= 0) orden.splice(at + 1, 0, freezeId)
      else orden.push(freezeId)
      return {
        ...p,
        orden,
        ajustes: {
          ...p.ajustes,
          [freezeId]: { ...ajusteVacio(), fuente, congelarEn: tFuente, desde: 0, hasta: 2 }
        }
      }
    })
    rec.seleccionar({ tipo: 'clip', id: freezeId })
  }

  function toggleMultiClip(id: string) {
    if (rec.seleccion?.tipo !== 'clip') {
      rec.seleccionar({ tipo: 'clip', id })
      return
    }
    const base = rec.seleccion.id
    if (base === id) return
    const extra = new Set(rec.seleccion.extra ?? [])
    if (extra.has(id)) extra.delete(id)
    else extra.add(id)
    rec.seleccionar({ tipo: 'clip', id: base, ...(extra.size ? { extra: [...extra] } : {}) })
  }

  /** Quita el corte `j` del clip `nombre`: sus dos bloques vuelven a ser uno (el «Juntar» del panel de unión). */
  function quitarCorte(nombre: string, j: number) {
    ponAjustes((m2) => {
      const aj = m2[nombre]
      if (!aj?.cortes || !aj.cortes[j]) return m2
      return { ...m2, [nombre]: { ...aj, cortes: aj.cortes.filter((_, k) => k !== j) } }
    })
    rec.seleccionar(null)
  }

  /** La unión tras el bloque `i`: si es interior de un clip (entre sus dos mitades) guarda su corte. */
  function infoUnion(i: number) {
    const eL = recPos?.eff[i]
    const eR = recPos?.eff[i + 1]
    if (!eL || !eR) return null
    const interna = eL.c === eR.c
    return { interna, j: eR.corteA ?? eL.corteD, nombre: eL.c.nombre }
  }

  // Los atajos de la edición de clips: Ctrl+Z / Ctrl+Y (undo/redo), Ctrl+B (dividir), S (snap), Supr (quitar).
  useEffect(() => {
    if (!enEditorCapCut) return
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      const k = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault()
        e.shiftKey ? rec.redo() : rec.undo()
        return
      }
      if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault()
        rec.redo()
        return
      }
      if ((e.ctrlKey || e.metaKey) && k === 'b') {
        e.preventDefault()
        if (!rec.pistaVideo?.bloqueada) dividirEnMarca()
        return
      }
      if ((e.ctrlKey || e.metaKey) && k === 'd') {
        e.preventDefault()
        if (!rec.pistaVideo?.bloqueada) duplicarClipSel()
        return
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && k === 's') {
        e.preventDefault()
        rec.toggleSnap()
        return
      }
      if (!e.ctrlKey && !e.metaKey && (e.key === 'Delete' || e.key === 'Supr' || e.key === 'Backspace') && (marca !== undefined || selClip || audioSel || textoSel || subSel)) {
        e.preventDefault()
        borrarSel()
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })

  const audiosMostrados = useMemo<AudioClip[]>(() => {
    if (!rec.datos?.clips.length) return []
    const base = recPos?.eff.flatMap((e, i) => {
      if (rec.audios.some((a) => a.origenClip === e.c.nombre)) return []
      const ini = recPos!.S[i]
      const aj = rec.ajustes[e.c.nombre]
      let off = 0
      return e.segs.map((seg, j) => {
        const dur = seg[1] - seg[0]
        const desde = ini + off
        off += dur
        return {
          id: `clipaud:${e.c.nombre}:${j}`,
          nombre: e.c.nombre,
          src: e.c.ruta,
          desde,
          hasta: desde + dur,
          inicioFuente: seg[0],
          duracionFuente: e.c.duracion,
          volumen: aj?.volumen ?? 1,
          silencio: !!aj?.silencio,
          fadeIn: aj?.fadeIn ?? 0,
          fadeOut: aj?.fadeOut ?? 0,
          origenClip: e.c.nombre,
          esSeparado: false
        }
      })
    }) ?? []
    const detached = rec.audios.map((a) => ({
      id: a.id,
      nombre: a.nombre,
      src: a.src,
      desde: a.en,
      hasta: a.en + Math.max(0.2, (a.fin > a.inicio ? a.fin - a.inicio : 0.2)),
      inicioFuente: a.inicio,
      volumen: a.volumen,
      silencio: a.silencio,
      fadeIn: a.fadeIn,
      fadeOut: a.fadeOut,
      ducking: a.ducking,
      origenClip: a.origenClip,
      esSeparado: true
    }))
    return [...base, ...detached]
  }, [rec.datos, recPos, rec.audios, rec.ajustes])

  const snapPuntos = useMemo(() => {
    if (!recPos) return [m.reloj.get()]
    const pts = [m.reloj.get()]
    recPos.eff.forEach((b, j) => {
      const s = recPos.S[j]
      pts.push(s, s + b.d)
    })
    rec.audios.forEach((a) => {
      const d = a.fin > a.inicio ? a.fin - a.inicio : 0.2
      pts.push(a.en, a.en + d)
    })
    return pts
  }, [recPos, rec.audios, m.reloj])

  const clipNombreSel = selClip ? (recPos?.eff.find((x) => x.id === selClip)?.c.nombre ?? selClip.split('#')[0]) : undefined
  const audioSeparadoSel = audioSel ? rec.audios.find((a) => a.id === audioSel) : undefined
  const pistaAudioSilenciada = useMemo(
    () =>
      audiosMostrados.length > 0 &&
      audiosMostrados.every((a) => a.silencio || (a.volumen ?? 1) <= 0.001),
    [audiosMostrados]
  )

  function separarOEnlazarAudio() {
    if (!rec.datos) return
    if (audioSeparadoSel?.origenClip) {
      const id = audioSeparadoSel.origenClip
      const clip = rec.datos.clips.find((c) => c.nombre === id)
      rec.mutar((p) => {
        const aj = p.ajustes[id] ?? ajusteVacio(clip)
        return {
          ...p,
          audios: p.audios.filter((x) => x.id !== audioSeparadoSel.id),
          ajustes: { ...p.ajustes, [id]: { ...aj, audioSeparado: false, silencio: false, volumen: aj.volumen > 0.001 ? aj.volumen : 1 } }
        }
      })
      rec.seleccionar({ tipo: 'clip', id })
      return
    }
    const id = clipNombreSel
    if (!id) return
    const clip = rec.datos.clips.find((c) => c.nombre === id)
    const bloque = recPos?.eff.find((e) => e.c.nombre === id)
    if (!clip || !bloque) return
    const ya = rec.audios.find((a) => a.origenClip === id)
    if (ya) {
      rec.mutar((p) => {
        const a = p.ajustes[id] ?? ajusteVacio(clip)
        return {
          ...p,
          audios: p.audios.filter((x) => x.origenClip !== id),
          ajustes: { ...p.ajustes, [id]: { ...a, audioSeparado: false, silencio: false, volumen: a.volumen > 0.001 ? a.volumen : 1 } }
        }
      })
      return
    }
    const salidaIni = recPos ? recPos.S[recPos.eff.indexOf(bloque)] : 0
    const segIni = bloque.segs[0]?.[0] ?? (clip.desde || 0)
    const segFin = bloque.segs[bloque.segs.length - 1]?.[1] ?? (clip.hasta || clip.duracion)
    const ajActual = rec.ajustes[id]
    const pista = {
      id: `aud-${id}-${Date.now().toString(36)}`,
      nombre: `Audio ${id}`,
      src: clip.ruta,
      inicio: segIni,
      fin: segFin,
      en: Math.max(0, salidaIni),
      volumen: ajActual?.volumen ?? 1,
      silencio: !!ajActual?.silencio,
      fadeIn: ajActual?.fadeIn ?? 0,
      fadeOut: ajActual?.fadeOut ?? 0,
      origenClip: id
    }
    rec.mutar((p) => {
      const a = p.ajustes[id] ?? ajusteVacio(clip)
      return { ...p, audios: [...p.audios, pista], ajustes: { ...p.ajustes, [id]: { ...a, audioSeparado: true, silencio: true, volumen: 0 } } }
    })
    rec.seleccionar({ tipo: 'audio', id: pista.id })
  }

  function audioVolumenDirecto(a: AudioClip, volumen: number, fase: 'inicio' | 'mover' | 'fin') {
    if (fase === 'inicio') {
      rec.arrastreInicio()
      return
    }
    const silencio = volumen <= 0.001
    rec.arrastreMover((p) => {
      if (a.esSeparado) {
        return { ...p, audios: p.audios.map((x) => (x.id === a.id ? { ...x, volumen, silencio } : x)) }
      }
      if (!a.origenClip) return p
      const id = a.origenClip
      const aj = p.ajustes[id] ?? ajusteVacio(rec.datos?.clips.find((c) => c.nombre === id))
      return { ...p, ajustes: { ...p.ajustes, [id]: { ...aj, volumen, silencio } } }
    })
    if (fase === 'fin') rec.arrastreFin()
  }

  function audioFadeDirecto(a: AudioClip, lado: 'ini' | 'fin', segs: number, fase: 'inicio' | 'mover' | 'fin') {
    if (fase === 'inicio') {
      rec.arrastreInicio()
      return
    }
    const campo = lado === 'ini' ? 'fadeIn' : 'fadeOut'
    rec.arrastreMover((p) => {
      if (a.esSeparado) {
        return { ...p, audios: p.audios.map((x) => (x.id === a.id ? { ...x, [campo]: segs } : x)) }
      }
      if (!a.origenClip) return p
      const id = a.origenClip
      const aj = p.ajustes[id] ?? ajusteVacio(rec.datos?.clips.find((c) => c.nombre === id))
      return { ...p, ajustes: { ...p.ajustes, [id]: { ...aj, [campo]: segs } } }
    })
    if (fase === 'fin') rec.arrastreFin()
  }

  function audioMoverDirecto(a: AudioClip, nuevoDesde: number, fase: 'inicio' | 'mover' | 'fin', opt?: { porSeg: number; sinSnap: boolean }) {
    if (!a.esSeparado) return
    if (fase === 'inicio') {
      rec.arrastreInicio()
      return
    }
    let enUse = Math.max(0, nuevoDesde)
    if (rec.snap && !opt?.sinSnap) {
      const s = snapTiempo(enUse, { activo: true, puntos: snapPuntos, porSeg: opt?.porSeg ?? 40 })
      enUse = s.t
      setSnapGuia(s.snapped && fase === 'mover' ? s.t : null)
    } else {
      setSnapGuia(null)
    }
    enUse = Math.round(enUse * 100) / 100
    rec.arrastreMover((p) => ({
      ...p,
      audios: p.audios.map((x) => (x.id === a.id ? { ...x, en: enUse } : x))
    }))
    if (fase === 'fin') {
      setSnapGuia(null)
      rec.arrastreFin()
    }
  }

  function audioBordeDirecto(a: AudioClip, lado: 'ini' | 'fin', dt: number, fase: 'inicio' | 'mover' | 'fin', opt?: { porSeg: number; sinSnap: boolean }) {
    if (!a.esSeparado) return
    const item = rec.audios.find((x) => x.id === a.id)
    if (!item) return
    if (fase === 'inicio') {
      const durAct = item.fin > item.inicio ? item.fin - item.inicio : 10
      const puntos = snapPuntos.filter((pt) => Math.abs(pt - (lado === 'ini' ? item.en : item.en + durAct)) > 0.01)
      arrastreAudioRef.current = {
        id: item.id,
        inicio: item.inicio,
        fin: item.fin > item.inicio ? item.fin : item.inicio + durAct,
        en: item.en,
        durFuente: Math.max(item.fin, item.inicio + durAct, 600),
        puntosSnap: puntos
      }
      rec.arrastreInicio()
      return
    }
    const ini = arrastreAudioRef.current
    if (!ini || ini.id !== a.id) return
    let dtUse = dt
    if (rec.snap && !opt?.sinSnap) {
      const obj = (lado === 'ini' ? ini.en : ini.en + (ini.fin - ini.inicio)) + dt
      const s = snapTiempo(obj, { activo: true, puntos: ini.puntosSnap, porSeg: opt?.porSeg ?? 40 })
      dtUse = s.t - (lado === 'ini' ? ini.en : ini.en + (ini.fin - ini.inicio))
      setSnapGuia(s.snapped && fase === 'mover' ? s.t : null)
    } else {
      setSnapGuia(null)
    }
    rec.arrastreMover((p) => ({
      ...p,
      audios: p.audios.map((x) => {
        if (x.id !== item.id) return x
        if (lado === 'ini') {
          const maxDt = Math.max(0, ini.fin - ini.inicio - 0.2)
          const minDt = Math.max(-ini.inicio, -ini.en)
          const d = clamp(dtUse, minDt, maxDt)
          return { ...x, inicio: Math.round((ini.inicio + d) * 100) / 100, en: Math.round((ini.en + d) * 100) / 100 }
        }
        const nuevoFin = clamp(ini.fin + dtUse, ini.inicio + 0.2, ini.durFuente)
        return { ...x, fin: Math.round(nuevoFin * 100) / 100 }
      })
    }))
    if (fase === 'fin') {
      arrastreAudioRef.current = null
      setSnapGuia(null)
      rec.arrastreFin()
    }
  }

  function toggleSilencioPistaAudio() {
    if (!rec.datos) return
    const silenciadaAhora = !!rec.pistaAudio?.silenciada || pistaAudioSilenciada
    const silenciar = !silenciadaAhora
    rec.mutar((p) => {
      const pistaAudio = { ...p.pistaAudio, silenciada: silenciar }
      if (!silenciar && pistaAudioSilenciada) {
        const ajustes = { ...p.ajustes }
        for (const id of new Set([...rec.datos!.clips.map((c) => c.nombre), ...Object.keys(ajustes)])) {
          const base = rec.datos!.clips.find((c) => c.nombre === id)
          const aj = ajustes[id] ?? (base ? ajusteVacio(base) : undefined)
          if (!aj || aj.audioSeparado) continue
          ajustes[id] = { ...aj, silencio: false, volumen: aj.volumen > 0.001 ? aj.volumen : 1 }
        }
        const audios = p.audios.map((a) => ({
          ...a,
          silencio: false,
          volumen: a.volumen > 0.001 ? a.volumen : 1
        }))
        return { ...p, pistaAudio, ajustes, audios }
      }
      return { ...p, pistaAudio }
    })
  }

  const textosMostrados = useMemo<TextoClip[]>(() => {
    if (!rec.datos?.clips.length) return []
    const txs: TextoClip[] = (rec.textos ?? []).map((t) => ({
      id: t.id,
      tipo: 'texto',
      texto: t.texto,
      desde: t.desde,
      hasta: t.hasta
    }))
    const sbs: TextoClip[] = (rec.subtitulos ?? []).map((s) => ({
      id: s.id,
      tipo: 'sub',
      texto: s.texto,
      desde: s.inicio,
      hasta: s.fin
    }))
    return [...txs, ...sbs]
  }, [rec.datos, rec.textos, rec.subtitulos])

  function agregarTexto() {
    if (!rec.datos) return
    const desde = Math.max(0, Math.round((marca ?? m.reloj.get()) * 100) / 100)
    const hasta = Math.round(Math.min(Math.max(desde + 2.5, desde + 0.5), Math.max(desde + 2.5, duracionMostrada || 30)) * 100) / 100
    const nuevo = {
      id: `txt-${Date.now().toString(36)}`,
      texto: 'Nuevo título',
      desde,
      hasta,
      plantilla: 'titulo' as const,
      animacion: 'pop' as const,
      x: 0.5,
      y: 0.22,
      escala: 1,
      color: COLOR_TEXTO_DEFECTO
    }
    rec.mutar((p) => ({ ...p, textos: [...(p.textos ?? []), nuevo] }))
    rec.seleccionar({ tipo: 'texto', id: nuevo.id })
  }

  function textoMoverDirecto(tc: TextoClip, nuevoDesde: number, fase: 'inicio' | 'mover' | 'fin', opt?: { porSeg: number; sinSnap: boolean }) {
    if (fase === 'inicio') {
      rec.arrastreInicio()
      return
    }
    let desdeUse = Math.max(0, nuevoDesde)
    if (rec.snap && !opt?.sinSnap) {
      const s = snapTiempo(desdeUse, { activo: true, puntos: snapPuntos, porSeg: opt?.porSeg ?? 40 })
      desdeUse = s.t
      setSnapGuia(s.snapped && fase === 'mover' ? s.t : null)
    } else setSnapGuia(null)
    const dR = Math.round(desdeUse * 100) / 100
    const dur = Math.max(0.2, tc.hasta - tc.desde)
    rec.arrastreMover((p) => {
      if (tc.tipo === 'texto') {
        return { ...p, textos: (p.textos ?? []).map((x) => (x.id === tc.id ? { ...x, desde: dR, hasta: Math.round((dR + dur) * 100) / 100 } : x)) }
      }
      return {
        ...p,
        subtitulos: (p.subtitulos ?? []).map((x) => {
          if (x.id !== tc.id) return x
          const delta = dR - x.inicio
          return {
            ...x,
            inicio: dR,
            fin: Math.round((dR + dur) * 100) / 100,
            ...(x.palabras ? { palabras: x.palabras.map((w) => ({ ...w, s: Math.round((w.s + delta) * 100) / 100, e: Math.round((w.e + delta) * 100) / 100 })) } : {})
          }
        })
      }
    })
    if (fase === 'fin') {
      setSnapGuia(null)
      rec.arrastreFin()
    }
  }

  function textoBordeDirecto(tc: TextoClip, lado: 'ini' | 'fin', dt: number, fase: 'inicio' | 'mover' | 'fin', opt?: { porSeg: number; sinSnap: boolean }) {
    if (fase === 'inicio') {
      arrastreTextoRef.current = {
        id: tc.id,
        desde: tc.desde,
        hasta: tc.hasta,
        puntosSnap: snapPuntos.filter((pt) => Math.abs(pt - (lado === 'ini' ? tc.desde : tc.hasta)) > 0.01)
      }
      rec.arrastreInicio()
      return
    }
    const ini = arrastreTextoRef.current
    if (!ini || ini.id !== tc.id) return
    let dtUse = dt
    if (rec.snap && !opt?.sinSnap) {
      const obj = (lado === 'ini' ? ini.desde : ini.hasta) + dt
      const s = snapTiempo(obj, { activo: true, puntos: ini.puntosSnap, porSeg: opt?.porSeg ?? 40 })
      dtUse = s.t - (lado === 'ini' ? ini.desde : ini.hasta)
      setSnapGuia(s.snapped && fase === 'mover' ? s.t : null)
    } else setSnapGuia(null)

    const nIni = lado === 'ini' ? Math.round(clamp(ini.desde + dtUse, 0, ini.hasta - 0.2) * 100) / 100 : ini.desde
    const nFin = lado === 'fin' ? Math.round(Math.max(ini.desde + 0.2, ini.hasta + dtUse) * 100) / 100 : ini.hasta
    rec.arrastreMover((p) => {
      if (tc.tipo === 'texto') {
        return { ...p, textos: (p.textos ?? []).map((x) => (x.id === tc.id ? { ...x, desde: nIni, hasta: nFin } : x)) }
      }
      return {
        ...p,
        subtitulos: (p.subtitulos ?? []).map((x) =>
          x.id === tc.id ? { ...x, inicio: nIni, fin: nFin, palabras: repartirPalabras(x.texto, nIni, nFin) } : x
        )
      }
    })
    if (fase === 'fin') {
      arrastreTextoRef.current = null
      setSnapGuia(null)
      rec.arrastreFin()
    }
  }

  function descargarSrt() {
    const srt = exportSrt(rec.subtitulos ?? [])
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'subtitulos.srt'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function importarArchivoSrt(file: File | undefined) {
    if (!file) return
    const txt = await file.text()
    const items = parseSrt(txt)
    if (!items.length) return
    rec.mutar((p) => ({ ...p, subtitulos: items }))
    rec.seleccionar({ tipo: 'sub', id: items[0].id })
    setSubsAbierto(false)
  }

  async function generarAutoSubtitulos() {
    setGenerandoSubs(true)
    setErrorSubs('')
    try {
      const r = await api<{ ok: boolean; idioma?: string; subtitulos: SubtituloItem[] }>('/api/recortes/subtitulos', {
        sesion: sessionId
      })
      if (r.subtitulos?.length) {
        rec.mutar((p) => ({ ...p, subtitulos: r.subtitulos }))
        rec.seleccionar({ tipo: 'sub', id: r.subtitulos[0].id })
        setSubsAbierto(false)
      }
    } catch (e) {
      setErrorSubs(e instanceof Error ? e.message : String(e))
    } finally {
      setGenerandoSubs(false)
    }
  }

  const editar: Editar | undefined = rec.datos
    ? {
        onBorde: bordeRecorte,
        onUnion: (i) => {
          // `i` es la unión en el tiempo de salida (tras los bloques que el corte dejó fuera): la ⋮ abre/cierra su panel.
          rec.seleccionar(selUnion === i ? null : { tipo: 'union', index: i })
          rec.marcar(undefined)
        },
        union: (i) => nombreUnion(recPos?.eff[i]?.transicion),
        onMarca: marcar,
        marca,
        dividir: dividirEnMarca,
        puedeDividir: !!recPos?.eff.length,
        alLado: ladoDeMarca,
        onSepararAudio: separarOEnlazarAudio,
        puedeSepararAudio: !!(clipNombreSel || audioSeparadoSel?.origenClip),
        audioYaSeparado: !!(audioSeparadoSel?.origenClip || (clipNombreSel && rec.audios.some((a) => a.origenClip === clipNombreSel))),
        onEliminar: borrarSel,
        puedeEliminar: !!(marca !== undefined || selClip || audioSel || textoSel || subSel),
        onDuplicar: duplicarClipSel,
        puedeDuplicar: !!clipNombreSel,
        onCongelar: congelarEnCabezal,
        puedeCongelar: !!(recPos?.eff.length),
        onReordenar: reordenarClip,
        seleccionExtra: selExtra,
        onToggleMulti: toggleMultiClip,
        videoOculto: !!rec.pistaVideo?.oculta,
        videoBloqueado: !!rec.pistaVideo?.bloqueada,
        onToggleOcultarVideo: () => rec.mutar((p) => ({ ...p, pistaVideo: { ...p.pistaVideo, oculta: !p.pistaVideo?.oculta } })),
        onToggleBloquearVideo: () => rec.mutar((p) => ({ ...p, pistaVideo: { ...p.pistaVideo, bloqueada: !p.pistaVideo?.bloqueada } })),
        pistaAudioSilenciada: !!rec.pistaAudio?.silenciada || pistaAudioSilenciada,
        audioBloqueado: !!rec.pistaAudio?.bloqueada,
        onToggleSilencioPista: toggleSilencioPistaAudio,
        onToggleBloquearAudio: () => rec.mutar((p) => ({ ...p, pistaAudio: { ...p.pistaAudio, bloqueada: !p.pistaAudio?.bloqueada } })),
        onAbrirAgregarAudio: () => {
          setAgregarAudioAbierto((v) => {
            const next = !v
            if (next) void cargarAudiosProyecto()
            return next
          })
        },
        onAgregarTexto: agregarTexto,
        onAbrirSubtitulos: () => {
          setSubsAbierto((v) => !v)
          if (!subSel && rec.subtitulos.length) rec.seleccionar({ tipo: 'sub', id: rec.subtitulos[0].id })
          else if (subSel) rec.seleccionar(null)
        },
        onTextoMover: textoMoverDirecto,
        onTextoBorde: textoBordeDirecto,
        onAudioVolumen: audioVolumenDirecto,
        onAudioFade: audioFadeDirecto,
        onAudioMover: audioMoverDirecto,
        onAudioBorde: audioBordeDirecto,
        undo: rec.undo,
        redo: rec.redo,
        canUndo: rec.canUndo,
        canRedo: rec.canRedo,
        snap: rec.snap,
        onToggleSnap: rec.toggleSnap,
        snapPuntos,
        snapGuia
      }
    : undefined

  // Lo que suena, como archivo de la carpeta: la onda de la línea de tiempo y el sonido al recorrerla.
  const base = `/api/sessions/${sessionId}/vivo/`
  const pistas: Pista[] = useMemo(
    () => m.audios.filter((a) => a.src.startsWith(base)).map(({ src, ...a }) => ({ ...a, ruta: decodeURIComponent(src.slice(base.length)) })),
    [m.audios, base]
  )
  const sonar = useSonido(sessionId, pistas, m.silencio)

  // Recorrer arrastrando: el cabezal va con el ratón y el video, a cada cuadro de pantalla, al último segundo pedido.
  const pendiente = useRef<number | null>(null)
  function irA(t: number, o: { recorriendo: boolean; fin?: boolean }) {
    if (!m.visible) props.onVer()
    if (rec.datos && m.rango) m.setRango(undefined) // en clips, un clic nuevo suelta el tramo marcado para la tijera
    // En clips, la vista previa muestra el fotograma del segundo pedido (al hacer clic o al soltar el arrastre).
    if (rec.datos && (!o.recorriendo || o.fin)) setVer(t)
    if (o.recorriendo && !o.fin) {
      if (m.playing) m.pausa()
      sonar(t)
    }
    m.reloj.set(t)
    if (pendiente.current === null)
      requestAnimationFrame(() => {
        if (pendiente.current !== null) m.ir(pendiente.current)
        pendiente.current = null
      })
    pendiente.current = t
  }

  // Lo elegido: una escena, un elemento del cuadro o un tramo. Elegir uno quita los otros.
  const [elegida, setElegida] = useState<string>()
  const [pieza, setPieza] = useState<string>()
  useEffect(() => {
    if (ref?.tipo !== 'escena') setElegida(undefined)
    if (ref?.tipo !== 'elemento') {
      m.soltar()
      setPieza(undefined)
    }
    if (ref?.tipo !== 'tramo') m.setRango(undefined)
  }, [ref])

  function elegirEscena(c: Clip) {
    setElegida(c.id)
    ponerReferencia(sessionId, { tipo: 'escena', nombre: `Escena ${c.marca} · ${c.nombre}`, texto: `Sobre el video: la escena ${c.marca} «${c.nombre}», de ${reloj(c.desde, true)} a ${reloj(c.hasta, true)}.` })
  }

  function elegirPieza(x: Clip & PiezaMotor) {
    const c = clips.findLast((y) => y.desde <= x.desde + 0.001)
    const escena = c ? `, en la escena ${c.marca} «${c.nombre}»` : ''
    const componentes = x.componentes.length ? ` Sale del componente ${x.componentes.join(', dentro de ')}.` : ''
    setPieza(x.id)
    ponerReferencia(sessionId, {
      tipo: 'elemento',
      nombre: `${x.nombre} · ${reloj(x.desde)} – ${reloj(x.hasta)}`,
      texto: `Sobre el video: ${TIPOS[x.tipo] ?? 'la pieza'}${x.texto ? ` ${citar(x.texto)}` : ''}, que se ve de ${reloj(x.desde, true)} a ${reloj(x.hasta, true)}${escena}.${componentes}`
    })
  }

  al.current.elegido = (e) => {
    if (!e) return void (ref?.tipo === 'elemento' && ponerReferencia(sessionId))
    // Su pieza en la línea de tiempo: la que lo contiene o va dentro de él (los componentes de uno acaban en los del
    // otro) y se ve en ese segundo, o la más cercana.
    const dentro = (a: string, b: string) => a === b || a.endsWith(` › ${b}`)
    const suyas = e.clave ? piezasRef.current.filter((x) => dentro(e.clave!, x.clave) || dentro(x.clave, e.clave!)) : []
    const cerca = (x: Clip) => (e.t < x.desde ? x.desde - e.t : e.t > x.hasta ? e.t - x.hasta : 0)
    const suya = suyas.sort((a, b) => cerca(a) - cerca(b))[0]
    const c = clipsRef.current.findLast((x) => x.desde <= e.t + 0.001)
    const tipo = TIPOS[e.tipo] ?? 'el elemento'
    const escena = c ? `, escena ${c.marca} «${c.nombre}» (de ${reloj(c.desde, true)} a ${reloj(c.hasta, true)})` : ''
    const componentes = e.componentes.length ? ` Sale del componente ${e.componentes.join(', dentro de ')}.` : ''
    const tramo = suya && cerca(suya) < 1 ? ` Se ve de ${reloj(suya.desde, true)} a ${reloj(suya.hasta, true)}.` : ''
    ponerReferencia(sessionId, {
      tipo: 'elemento',
      nombre: `${[e.componentes[0], e.texto || tipo].filter(Boolean).join(' · ')} · ${reloj(e.t, true)}`,
      texto: `Sobre el video, en ${reloj(e.t, true)}${escena}: ${tipo}${e.texto ? ` ${citar(e.texto)}` : ''}, ${lugar(e.caja)}.${tramo}${componentes}`
    })
    setPieza(suya && cerca(suya) < 1 ? suya.id : undefined)
  }

  function rango(r: [number, number] | undefined, fin?: boolean) {
    m.setRango(r)
    if (!r) return void (ref?.tipo === 'tramo' && ponerReferencia(sessionId))
    if (!fin) return
    const dentro = escenasMostradas.filter((c) => c.hasta > r[0] && c.desde < r[1])
    const escenas = dentro.length ? ` (escena${dentro.length > 1 ? `s ${dentro[0].marca} a ${dentro.at(-1)!.marca}` : ` ${dentro[0].marca}`})` : ''
    ponerReferencia(sessionId, { tipo: 'tramo', nombre: `Tramo ${reloj(r[0], true)} – ${reloj(r[1], true)}`, texto: `Sobre el video: el tramo de ${reloj(r[0], true)} a ${reloj(r[1], true)}${escenas}.` })
  }

  // Saltar de escena: a la anterior (o al principio de la que suena) y a la siguiente.
  const antes = escenasMostradas.length ? () => m.ir(escenasMostradas.findLast((c) => c.desde < m.reloj.get() - 0.25)?.desde ?? 0) : undefined
  const despues = escenasMostradas.length ? () => (({ desde }) => m.ir(desde))(escenasMostradas.find((c) => c.desde > m.reloj.get() + 0.01) ?? { desde: m.reloj.get() }) : undefined

  // Las teclas, aquí y con el foco en el video: espacio, un cuadro con las flechas (un segundo con Shift), y Escape suelta.
  al.current.tecla = (code, shift) => {
    const paso = shift ? 1 : 1 / (m.info?.fps || 30)
    // En modo editor CapCut los atajos los lleva la vista previa en vivo.
    if (enEditorCapCut && recCtl.current) {
      if (code === 'Space') recCtl.current.toggle()
      else if (code === 'ArrowLeft') recCtl.current.ir(m.reloj.get() - paso)
      else if (code === 'ArrowRight') recCtl.current.ir(m.reloj.get() + paso)
      else if (code === 'Escape') ponerReferencia(sessionId)
      return
    }
    if (code === 'Space') m.toggle()
    else if (code === 'ArrowLeft') m.ir(m.reloj.get() - paso)
    else if (code === 'ArrowRight') m.ir(m.reloj.get() + paso)
    else if (code === 'Escape') ponerReferencia(sessionId)
  }
  useEffect(() => {
    if (!m.visible) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (!['Space', 'ArrowLeft', 'ArrowRight', 'Escape'].includes(e.code) || t.isContentEditable || t.closest('input, textarea, select')) return
      if (e.code === 'Space' && t.closest('button')) return
      if (e.code === 'Escape' && !ref) return
      e.preventDefault()
      al.current.tecla(e.code, e.shiftKey)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [m.visible, !!ref])

  // La pieza de subtítulos elegida en la línea de tiempo: solo ese estilo la tiene (video-explicativo), y el panel de
  // edición (`EdicionSubtitulos`) aparece con ella. Y la escena del motor con id (también de ese estilo): el panel de
  // su entrada (`EdicionEscena`).
  const piezaActual = piezas.find((x) => x.id === pieza)
  const esSubtitulos = piezaActual?.componentes.includes('Subtitulos') ?? false
  const escenaEdicion = elegida ? clips.find((c) => c.id === elegida)?.escena : undefined

  // Donde trabaja el agente (El Diff): se marca su escena, sin mover el cabezal.
  const foco = useFoco(guion, tomas, p.items)
  const sinEscenas = m.motor?.armando && !m.info ? 'Preparando el video en vivo…' : m.info && m.modo === 'vivo' ? 'Este video no marca escenas: recórrelo por su audio.' : 'Las escenas aparecen aquí en cuanto el agente las arme.'

  const opcionesVista = [
    { id: 'editor' as const, texto: m.url ? 'Editor' : 'En vivo', title: 'Editor completo CapCut: cortar, audio, texto, color y Exportar MP4' },
    ...(m.url ? [{ id: 'motor' as const, texto: 'Motor', title: 'Vista previa interactiva de la plantilla Remotion' }] : []),
    ...(m.render ? [{ id: 'exportado' as const, texto: 'Exportado', title: `Ver el MP4 final en disco: ${m.render.ruta}` }] : [])
  ]
  const selectorVistaClips =
    tieneEditorClips && opcionesVista.length > 1 ? (
      <Segmento
        label="Qué se ve"
        valor={vistaClips}
        opciones={opcionesVista}
        onCambio={(v) => {
          m.pausa()
          setVer(m.reloj.get())
          setVistaClips(v)
          if (v === 'motor') m.elegirModo('vivo')
          else if (v === 'exportado') m.elegirModo('render')
        }}
      />
    ) : undefined

  const inspectorMotor = (
    <>
      <div className="rec-inspector-head">
        <span className="rec-inspector-tipo">{esSubtitulos ? 'Subtítulos' : escenaEdicion ? 'Escena' : 'Inspector'}</span>
        <span className="rec-inspector-nombre" title={escenaEdicion ?? card.title}>{escenaEdicion ?? card.title}</span>
      </div>
      {escenaEdicion && <EdicionEscena sessionId={sessionId} escena={escenaEdicion} />}
      {esSubtitulos && <EdicionSubtitulos sessionId={sessionId} />}
      {!escenaEdicion && !esSubtitulos && (
        <div className="rec-inspector-vacio">
          <span>
            {tieneEditorClips
              ? 'Cambia a «Editor» para cortar clips, añadir música, textos, filtros, keyframes o re-exportar con presets.'
              : 'Cuando el video termine su primer MP4 en out/, el editor completo estilo CapCut se habilitará aquí automáticamente.'}
          </span>
          <span>Haz clic en una <b>escena</b> o en <b>Subtítulos</b> de la línea de tiempo para ajustar su entrada o tipografía.</span>
        </div>
      )}
    </>
  )

  return (
    <>
      {/* Workspace CapCut unificado para los 13 estilos: monitor al centro, inspector a la derecha y timeline multipista abajo. */}
      {enEditorCapCut ? (
        <MonitorRecortes
          donde={{ sesion: sessionId }}
          datos={rec.datos!}
          ajustes={rec.ajustes}
          orden={rec.orden}
          audios={rec.audios}
          textos={rec.textos}
          subtitulos={rec.subtitulos}
          subEstilo={rec.subEstilo}
          formato={rec.formato}
          exportar={rec.exportar}
          onCambiarFormato={(formato) => rec.mutar((p) => ({ ...p, formato }))}
          onCambiarExport={(exportar) => rec.mutar((p) => ({ ...p, exportar }))}
          videoOculto={!!rec.pistaVideo?.oculta}
          audioSilenciadoGlobal={!!rec.pistaAudio?.silenciada}
          estadoGuardado={rec.estadoGuardado}
          errorGuardado={rec.errorGuardado}
          onGuardarAhora={rec.guardarAhora}
          ver={m.rango?.[0] ?? marca ?? ver}
          onTiempo={(t) => m.reloj.set(t)}
          onSonando={setRecSonando}
          control={recCtl}
          visible={m.visible}
          vistaSelector={selectorVistaClips}
          inspector={(() => {
            const agregarDrawer = agregarAudioAbierto && (
              <div className="rec-agregar-audio">
                <div className="rec-campo-fila">
                  <span className="rec-inspector-tipo">Añadir audio / música</span>
                  <button type="button" className="ghost small" onClick={() => setAgregarAudioAbierto(false)}>Cerrar</button>
                </div>
                {audiosProyecto.length > 0 ? (
                  <div className="rec-agregar-lista">
                    {audiosProyecto.map((it) => (
                      <button key={it.src} type="button" className="rec-agregar-item" onClick={() => agregarPistaAudio(it)}>
                        <span>{it.nombre}</span>
                        <span className="muted mono">{it.duracion > 0 ? reloj(it.duracion) : 'Audio'}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="muted small">No hay audios guardados aún en la carpeta del proyecto.</span>
                )}
                <label className="rec-agregar-subir">
                  <input type="file" accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,audio/*" hidden disabled={subiendoAudio} onChange={(e) => { void subirArchivoAudio(e.target.files?.[0]); e.target.value = '' }} />
                  {subiendoAudio ? 'Importando…' : 'Importar audio desde tu PC'}
                </label>
                {errorAudio && <span className="bad small">{errorAudio}</span>}
              </div>
            )

            if (selUnion !== undefined && recPos?.eff[selUnion] && recPos.eff[selUnion + 1]) {
              const ui = infoUnion(selUnion)!
              const eL = recPos.eff[selUnion]
              const eR = recPos.eff[selUnion + 1]
              const cortes = rec.ajustes[ui.nombre]?.cortes ?? []
              const val = ui.interna ? (ui.j !== undefined ? (cortes[ui.j]?.transicion ?? '') : '') : (rec.ajustes[eL.c.nombre]?.transicion ?? '')
              const durVal = ui.interna
                ? (ui.j !== undefined ? (cortes[ui.j]?.transicionDur ?? 0.4) : 0.4)
                : (rec.ajustes[eL.c.nombre]?.transicionDur ?? 0.4)
              const setUnion = (v: string, dur?: number) => {
                if (ui.interna && ui.j !== undefined) {
                  ponAjustes((m2) => {
                    const aj = m2[ui.nombre] ?? ajusteVacio(recPos?.eff.find((x) => x.c.nombre === ui.nombre)?.c)
                    const cs = [...(aj.cortes ?? [])]
                    if (cs[ui.j!]) {
                      cs[ui.j!] = { ...cs[ui.j!], transicion: v || undefined, ...(dur !== undefined ? { transicionDur: dur } : {}) }
                    }
                    return { ...m2, [ui.nombre]: { ...aj, cortes: cs } }
                  })
                } else {
                  ponAjustes((m2) => {
                    const a = m2[eL.c.nombre] ?? ajusteVacio(eL.c)
                    return { ...m2, [eL.c.nombre]: { ...a, transicion: v, ...(dur !== undefined ? { transicionDur: dur } : {}) } }
                  })
                }
              }
              return (
                <>
                  <div className="rec-inspector-head">
                    <span className="rec-inspector-tipo">Transición</span>
                    <span className="rec-inspector-nombre" title={ui.interna ? ui.nombre : `${eL.c.nombre} → ${eR.c.nombre}`}>
                      {ui.interna ? ui.nombre : `${eL.c.nombre} → ${eR.c.nombre}`}
                    </span>
                  </div>
                  <div className="rec-inspector-cuerpo">
                    {val && (
                      <label className="rec-campo">
                        <span className="rec-campo-fila"><span className="muted">Duración</span><b>{durVal.toFixed(2)} s</b></span>
                        <input type="range" min={0.15} max={2} step={0.05} value={durVal} onChange={(e) => setUnion(val, Number(e.target.value))} />
                      </label>
                    )}
                    <div className="rec-trans-previas" role="radiogroup" aria-label="Transición entre bloques">
                      {TRANSICIONES.map(([v, n]) => (
                        <button
                          key={v || 'corte'}
                          type="button"
                          role="radio"
                          aria-checked={val === v}
                          className={`entrada-opcion ${val === v ? 'activa' : ''}`}
                          onClick={() => setUnion(v)}
                        >
                          <span className={`entrada-previa trans-previa previa-trans-${v || 'corte'}`} aria-hidden="true" />
                          <span>{n}</span>
                        </button>
                      ))}
                    </div>
                    {ui.interna && ui.j !== undefined && (
                      <div className="rec-acciones-col">
                        <button type="button" className="ghost small" onClick={() => quitarCorte(ui.nombre, ui.j!)}>Juntar mitades del clip</button>
                      </div>
                    )}
                  </div>
                  {agregarDrawer}
                </>
              )
            }

            const textoObj = textoSel ? rec.textos.find((x) => x.id === textoSel) : undefined
            if (textoObj) {
              const setT = (patch: Partial<typeof textoObj>) =>
                rec.mutar((p) => ({ ...p, textos: (p.textos ?? []).map((x) => (x.id === textoObj.id ? { ...x, ...patch } : x)) }))
              return (
                <>
                  <div className="rec-inspector-head">
                    <span className="rec-inspector-tipo">Texto</span>
                    <span className="rec-inspector-nombre">{textoObj.texto.slice(0, 22) || 'Título'}</span>
                  </div>
                  <div className="rec-inspector-cuerpo">
                    <label className="rec-campo">
                      <span className="muted">Contenido</span>
                      <textarea className="rec-input-txt" rows={2} value={textoObj.texto} onChange={(e) => setT({ texto: e.target.value })} />
                    </label>
                    <div className="rec-campo">
                      <span className="muted">Plantilla</span>
                      <div className="rec-pills">
                        {(['titulo', 'etiqueta', 'pill', 'minimal'] as const).map((pl) => (
                          <button key={pl} type="button" className={`rec-pill${(textoObj.plantilla ?? 'titulo') === pl ? ' activa' : ''}`} onClick={() => setT({ plantilla: pl, ...(pl === 'pill' && !textoObj.fondo ? { fondo: COLOR_FONDO_PILL_DEFECTO } : {}) })}>{pl}</button>
                        ))}
                      </div>
                    </div>
                    <div className="rec-campo">
                      <span className="muted">Animación entrada</span>
                      <div className="rec-pills">
                        {(['pop', 'fade', 'slide', 'ninguna'] as const).map((an) => (
                          <button key={an} type="button" className={`rec-pill${(textoObj.animacion ?? 'pop') === an ? ' activa' : ''}`} onClick={() => setT({ animacion: an })}>{an}</button>
                        ))}
                      </div>
                    </div>
                    <div className="rec-grid-2">
                      <label className="rec-campo"><span className="muted">Inicio (s)</span><input type="number" min={0} step={0.1} value={textoObj.desde} onChange={(e) => { const d = Math.max(0, Number(e.target.value) || 0); setT({ desde: d, hasta: Math.max(d + 0.2, textoObj.hasta) }) }} /></label>
                      <label className="rec-campo"><span className="muted">Fin (s)</span><input type="number" min={textoObj.desde + 0.2} step={0.1} value={textoObj.hasta} onChange={(e) => setT({ hasta: Math.max(textoObj.desde + 0.2, Number(e.target.value) || 0) })} /></label>
                    </div>
                    <div className="rec-grid-2">
                      <label className="rec-campo"><span className="muted">X ({Math.round((textoObj.x ?? 0.5) * 100)}%)</span><input type="range" min={10} max={90} value={Math.round((textoObj.x ?? 0.5) * 100)} onChange={(e) => setT({ x: Number(e.target.value) / 100 })} /></label>
                      <label className="rec-campo"><span className="muted">Y ({Math.round((textoObj.y ?? 0.22) * 100)}%)</span><input type="range" min={10} max={90} value={Math.round((textoObj.y ?? 0.22) * 100)} onChange={(e) => setT({ y: Number(e.target.value) / 100 })} /></label>
                    </div>
                    <div className="rec-grid-2">
                      <label className="rec-campo"><span className="muted">Escala ({Math.round((textoObj.escala ?? 1) * 100)}%)</span><input type="range" min={50} max={220} step={5} value={Math.round((textoObj.escala ?? 1) * 100)} onChange={(e) => setT({ escala: Number(e.target.value) / 100 })} /></label>
                      <label className="rec-campo"><span className="muted">Color</span><input type="color" value={textoObj.color ?? COLOR_TEXTO_DEFECTO} onChange={(e) => setT({ color: e.target.value })} /></label>
                    </div>
                    <div className="rec-acciones-col">
                      <button type="button" className="ghost small" onClick={() => { rec.mutar((p) => ({ ...p, textos: (p.textos ?? []).filter((x) => x.id !== textoObj.id) })); rec.seleccionar(null) }}>Eliminar texto</button>
                    </div>
                  </div>
                  {agregarDrawer}
                </>
              )
            }

            const subObj = subSel ? rec.subtitulos.find((s) => s.id === subSel) : undefined
            if (subObj || subsAbierto) {
              const est = rec.subEstilo ?? {}
              const setEst = (patch: Partial<typeof est>) => rec.mutar((p) => ({ ...p, subEstilo: { ...p.subEstilo, ...patch } }))
              const setSub = (idSub: string, patch: Partial<NonNullable<typeof subObj>>) =>
                rec.mutar((p) => ({ ...p, subtitulos: (p.subtitulos ?? []).map((x) => (x.id === idSub ? { ...x, ...patch } : x)) }))
              const palabras = subObj ? (subObj.palabras ?? repartirPalabras(subObj.texto, subObj.inicio, subObj.fin)) : []
              const pAct = palabras[Math.min(subPalabraIdx, Math.max(0, palabras.length - 1))]
              return (
                <>
                  <div className="rec-inspector-head">
                    <span className="rec-inspector-tipo">Subtítulos</span>
                    <span className="rec-inspector-nombre">{rec.subtitulos.length} líneas</span>
                  </div>
                  <div className="rec-inspector-cuerpo">
                    <div className="rec-campo">
                      <span className="muted">Estilo</span>
                      <div className="rec-pills">
                        {PLANTILLAS_SUB.map((pl) => (
                          <button
                            key={pl.id}
                            type="button"
                            className={`rec-pill${(est.plantilla ?? 'clasico') === pl.id ? ' activa' : ''}`}
                            onClick={() => setEst({ plantilla: pl.id })}
                          >
                            {pl.nombre}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="rec-grid-2">
                      <label className="rec-campo"><span className="muted">Tamaño ({est.tamano ?? 74})</span><input type="range" min={40} max={110} step={2} value={est.tamano ?? 74} onChange={(e) => setEst({ tamano: Number(e.target.value) })} /></label>
                      <label className="rec-campo"><span className="muted">Altura Y ({Math.round((est.posicionY ?? 0.76) * 100)}%)</span><input type="range" min={15} max={90} value={Math.round((est.posicionY ?? 0.76) * 100)} onChange={(e) => setEst({ posicionY: Number(e.target.value) / 100 })} /></label>
                    </div>
                    <div className="rec-grid-2">
                      <label className="rec-campo"><span className="muted">Color</span><input type="color" value={est.color ?? COLOR_TEXTO_DEFECTO} onChange={(e) => setEst({ color: e.target.value })} /></label>
                      <label className="rec-campo"><span className="muted">Palabra activa</span><input type="color" value={est.acento ?? COLOR_SUB_ACENTO_DEFECTO} onChange={(e) => setEst({ acento: e.target.value })} /></label>
                    </div>
                    <div className="rec-pills">
                      <button
                        type="button"
                        className="rec-pill activa"
                        disabled={generandoSubs}
                        onClick={() => { void generarAutoSubtitulos() }}
                      >
                        {generandoSubs ? <><span className="btn-spinner" /> Transcribiendo…</> : 'Auto-subtítulos'}
                      </button>
                      <button
                        type="button"
                        className="rec-pill"
                        onClick={() => {
                          const ini = Math.round(m.reloj.get() * 100) / 100
                          const fin = Math.round((ini + 1.8) * 100) / 100
                          const ns = { id: `sub-${Date.now().toString(36)}`, inicio: ini, fin, texto: 'Nuevo subtítulo', palabras: repartirPalabras('Nuevo subtítulo', ini, fin) }
                          rec.mutar((p) => ({ ...p, subtitulos: [...(p.subtitulos ?? []), ns].sort((a, b) => a.inicio - b.inicio) }))
                          rec.seleccionar({ tipo: 'sub', id: ns.id })
                        }}
                      >
                        + Añadir línea
                      </button>
                      {rec.subtitulos.length > 0 && (
                        <button
                          type="button"
                          className="rec-pill"
                          onClick={() => {
                            const next = trocearSubtitulos(rec.subtitulos, 3)
                            if (!next.length) return
                            rec.mutar((p) => ({ ...p, subtitulos: next }))
                            rec.seleccionar({ tipo: 'sub', id: next[0].id })
                          }}
                        >
                          Agrupar ≤3 pal.
                        </button>
                      )}
                      <label className="rec-pill" style={{ cursor: 'pointer' }}>
                        <input type="file" accept=".srt,text/plain" hidden onChange={(e) => { void importarArchivoSrt(e.target.files?.[0]); e.target.value = '' }} />
                        Importar .srt
                      </label>
                      {rec.subtitulos.length > 0 && (
                        <button type="button" className="rec-pill" onClick={descargarSrt}>Exportar .srt</button>
                      )}
                    </div>
                    {errorSubs && <span className="bad small">{errorSubs}</span>}

                    {subObj ? (
                      <div className="rec-seccion">
                        <label className="rec-campo">
                          <span className="muted">Texto de línea</span>
                          <textarea
                            className="rec-input-txt"
                            rows={2}
                            value={subObj.texto}
                            onChange={(e) => setSub(subObj.id, { texto: e.target.value, palabras: repartirPalabras(e.target.value, subObj.inicio, subObj.fin) })}
                          />
                        </label>
                        <div className="rec-grid-2">
                          <label className="rec-campo"><span className="muted">Inicio (s)</span><input type="number" min={0} step={0.05} value={subObj.inicio} onChange={(e) => { const ini = Math.max(0, Number(e.target.value) || 0); setSub(subObj.id, { inicio: ini, fin: Math.max(ini + 0.1, subObj.fin) }) }} /></label>
                          <label className="rec-campo"><span className="muted">Fin (s)</span><input type="number" min={subObj.inicio + 0.1} step={0.05} value={subObj.fin} onChange={(e) => setSub(subObj.id, { fin: Math.max(subObj.inicio + 0.1, Number(e.target.value) || 0) })} /></label>
                        </div>
                        <div className="rec-campo">
                          <span className="rec-campo-fila">
                            <span className="muted">Palabra por palabra</span>
                            <button type="button" className="ghost small" onClick={() => setSub(subObj.id, { palabras: repartirPalabras(subObj.texto, subObj.inicio, subObj.fin) })}>Auto-repartir</button>
                          </span>
                          <div className="rec-sub-palabras">
                            {palabras.map((w, idx) => (
                              <button
                                key={`${w.t}-${idx}`}
                                type="button"
                                className={`rec-palabra-chip${idx === Math.min(subPalabraIdx, palabras.length - 1) ? ' activa' : ''}`}
                                onClick={() => {
                                  setSubPalabraIdx(idx)
                                  irA(w.s, { recorriendo: false })
                                }}
                              >
                                {w.t}
                              </button>
                            ))}
                          </div>
                        </div>
                        {pAct && (
                          <div className="rec-grid-2">
                            <label className="rec-campo">
                              <span className="muted">Palabra</span>
                              <input
                                type="text"
                                className="rec-input-txt"
                                value={pAct.t}
                                onChange={(e) => {
                                  const nextW = palabras.map((w, i) => (i === Math.min(subPalabraIdx, palabras.length - 1) ? { ...w, t: e.target.value } : w))
                                  setSub(subObj.id, { palabras: nextW, texto: nextW.map((x) => x.t).join(' ') })
                                }}
                              />
                            </label>
                            <label className="rec-campo">
                              <span className="muted">Tiempo ({pAct.s.toFixed(2)}–{pAct.e.toFixed(2)}s)</span>
                              <div className="rec-grid-2">
                                <input type="number" step={0.05} value={pAct.s} onChange={(e) => { const s = Math.max(0, Number(e.target.value) || 0); const nextW = palabras.map((w, i) => (i === Math.min(subPalabraIdx, palabras.length - 1) ? { ...w, s, e: Math.max(s + 0.05, w.e) } : w)); setSub(subObj.id, { palabras: nextW }) }} />
                                <input type="number" step={0.05} value={pAct.e} onChange={(e) => { const ev = Math.max(pAct.s + 0.05, Number(e.target.value) || 0); const nextW = palabras.map((w, i) => (i === Math.min(subPalabraIdx, palabras.length - 1) ? { ...w, e: ev } : w)); setSub(subObj.id, { palabras: nextW }) }} />
                              </div>
                            </label>
                          </div>
                        )}
                        <button type="button" className="ghost small" onClick={() => { rec.mutar((p) => ({ ...p, subtitulos: (p.subtitulos ?? []).filter((x) => x.id !== subObj.id) })); rec.seleccionar(null) }}>Eliminar línea</button>
                      </div>
                    ) : (
                      <div className="rec-sub-lista">
                        {rec.subtitulos.map((s) => (
                          <button key={s.id} type="button" className="rec-sub-item" onClick={() => { rec.seleccionar({ tipo: 'sub', id: s.id }); irA(s.inicio, { recorriendo: false }) }}>
                            <span className="mono muted">{reloj(s.inicio, true)} – {reloj(s.fin, true)}</span>
                            <span>{s.texto}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {agregarDrawer}
                </>
              )
            }

            if (audioSeparadoSel) {
              const audio = audioSeparadoSel
              const setA = (patch: Partial<typeof audio>) => rec.setAudios(rec.audios.map((x) => (x.id === audio.id ? { ...x, ...patch } : x)))
              return (
                <>
                  <div className="rec-inspector-head">
                    <span className="rec-inspector-tipo">Audio</span>
                    <span className="rec-inspector-nombre" title={audio.nombre}>{audio.nombre}</span>
                  </div>
                  <div className="rec-inspector-cuerpo">
                    <label className="rec-campo">
                      <span className="rec-campo-fila"><span className="muted">Volumen</span><b>{audio.silencio ? '0%' : `${Math.round((audio.volumen ?? 1) * 100)}%`}</b></span>
                      <input type="range" min={0} max={200} step={5} value={Math.round((audio.silencio ? 0 : (audio.volumen ?? 1)) * 100)} onChange={(e) => { const v = Number(e.target.value) / 100; setA({ volumen: v, silencio: v <= 0.001 }) }} />
                    </label>
                    <div className="rec-grid-2">
                      <label className="rec-campo"><span className="muted">Fade in (s)</span><input type="number" min={0} max={10} step={0.1} value={audio.fadeIn ?? 0} onChange={(e) => setA({ fadeIn: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })} /></label>
                      <label className="rec-campo"><span className="muted">Fade out (s)</span><input type="number" min={0} max={10} step={0.1} value={audio.fadeOut ?? 0} onChange={(e) => setA({ fadeOut: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })} /></label>
                    </div>
                    <label className="rec-campo">
                      <span className="rec-campo-fila"><span className="muted">Entrada en línea (s)</span><b>{audio.en.toFixed(1)} s</b></span>
                      <input type="number" min={0} step={0.1} value={audio.en} onChange={(e) => setA({ en: Math.max(0, Math.round((Number(e.target.value) || 0) * 100) / 100) })} />
                    </label>
                    {!audio.origenClip && (
                      <label className="rec-campo">
                        <span className="rec-campo-fila"><span className="muted">Ducking bajo voz</span><b>{Math.round((audio.ducking ?? 0) * 100)}%</b></span>
                        <input type="range" min={0} max={95} step={5} value={Math.round((audio.ducking ?? 0) * 100)} onChange={(e) => setA({ ducking: Math.round((Number(e.target.value) / 100) * 100) / 100 })} />
                      </label>
                    )}
                    <div className="rec-acciones-col">
                      <button type="button" className="ghost small" onClick={() => setA({ silencio: !audio.silencio, volumen: !audio.silencio ? 0 : (audio.volumen > 0.001 ? audio.volumen : 1) })}>
                        {audio.silencio || (audio.volumen ?? 1) <= 0.001 ? 'Activar audio' : 'Silenciar'}
                      </button>
                      {audio.origenClip && (
                        <button type="button" className="ghost small" onClick={separarOEnlazarAudio}>Enlazar al clip</button>
                      )}
                      <button type="button" className="ghost small" onClick={() => { rec.setAudios(rec.audios.filter((x) => x.id !== audio.id)); rec.seleccionar(null) }}>Quitar de la pista</button>
                    </div>
                  </div>
                  {agregarDrawer}
                </>
              )
            }

            if (clipNombreSel) {
              const ajSel = rec.ajustes[clipNombreSel] ?? ajusteVacio(rec.datos?.clips.find((c) => c.nombre === clipNombreSel))
              const clipDatos = rec.datos?.clips.find((c) => c.nombre === (ajSel.fuente ?? clipNombreSel))
              const bloqueSel = recPos?.eff.find((x) => x.c.nombre === clipNombreSel)
              const idxBloque = bloqueSel ? recPos!.eff.indexOf(bloqueSel) : -1
              const salidaIni = idxBloque >= 0 ? (recPos!.S[idxBloque] ?? 0) : 0
              const localEnClip = bloqueSel ? Math.round(clamp(m.reloj.get() - salidaIni, 0, bloqueSel.d) * 100) / 100 : 0
              const separado = rec.audios.some((a) => a.origenClip === clipNombreSel)
              const setClipAj = (patch: Partial<Ajuste>) =>
                ponAjustes((m2) => ({ ...m2, [clipNombreSel]: { ...(m2[clipNombreSel] ?? ajusteVacio(clipDatos)), ...patch } }))
              const kfs = [...(ajSel.keyframes ?? [])].sort((a, b) => a.t - b.t)
              const kfAct = kfTiempoSel !== null ? kfs.find((k) => Math.abs(k.t - kfTiempoSel) < 0.02) : kfs[0]
              const upKf = (patch: Record<string, number>) => {
                if (!kfAct) return
                const nextKfs = kfs.map((k) => (Math.abs(k.t - kfAct.t) < 0.02 ? { ...k, ...patch } : k))
                setClipAj({ keyframes: nextKfs })
              }
              const fmtAct = rec.formato ?? 'vertical'
              const cropAct = ajSel.crop ?? { x: 0, y: 0, w: 1, h: 1 }
              return (
                <>
                  <div className="rec-inspector-head">
                    <span className="rec-inspector-tipo">{ajSel.congelarEn !== undefined ? 'Congelado' : ajSel.fuente ? 'Copia' : 'Clip'}</span>
                    <span className="rec-inspector-nombre" title={clipNombreSel}>
                      {selExtra.length > 0 ? `${selExtra.length + 1} seleccionados` : clipNombreSel}
                    </span>
                  </div>
                  <div className="rec-inspector-cuerpo">
                    <div className="rec-campo">
                      <span className="rec-campo-fila"><span className="muted">Formato salida</span><b>{fmtAct === 'vertical' ? '9:16' : fmtAct === 'horizontal' ? '16:9' : '1:1'}</b></span>
                      <div className="rec-pills iguales">
                        {([['vertical', '9:16'], ['horizontal', '16:9'], ['cuadrado', '1:1']] as const).map(([val, lbl]) => (
                          <button key={val} type="button" className={`rec-pill${fmtAct === val ? ' activa' : ''}`} onClick={() => rec.mutar((p) => ({ ...p, formato: val }))}>{lbl}</button>
                        ))}
                      </div>
                    </div>

                    {ajSel.congelarEn === undefined && (
                      <div className="rec-seccion">
                        <label className="rec-campo">
                          <span className="rec-campo-fila"><span className="muted">Velocidad</span><b>{(ajSel.velocidad ?? 1).toFixed(2).replace(/\.00$/, '')}×</b></span>
                          <div className="rec-pills">
                            {[0.5, 1, 1.5, 2].map((v) => (
                              <button key={v} type="button" className={`rec-pill${Math.abs((ajSel.velocidad ?? 1) - v) < 0.02 ? ' activa' : ''}`} onClick={() => setClipAj({ velocidad: v })}>{v}×</button>
                            ))}
                          </div>
                          <input type="range" min={0.25} max={4} step={0.05} value={ajSel.velocidad ?? 1} onChange={(e) => setClipAj({ velocidad: Number(e.target.value) })} />
                        </label>
                        <div className="rec-pills">
                          <button type="button" className={`rec-pill${ajSel.reversa ? ' activa' : ''}`} onClick={() => setClipAj({ reversa: !ajSel.reversa })}>
                            ⇄ Reversa
                          </button>
                          <button type="button" className="rec-pill" onClick={duplicarClipSel}>Duplicar</button>
                          <button type="button" className="rec-pill" onClick={congelarEnCabezal}>❄ Congelar</button>
                        </div>
                      </div>
                    )}

                    <div className="rec-seccion">
                      <span className="rec-campo-fila"><span className="muted">Reencuadre / Crop</span><b>{Math.round(cropAct.w * 100)}%</b></span>
                      <div className="rec-pills">
                        <button type="button" className={`rec-pill${!ajSel.crop ? ' activa' : ''}`} onClick={() => setClipAj({ crop: undefined })}>Original</button>
                        <button type="button" className={`rec-pill${Math.abs(cropAct.w - 0.85) < 0.02 ? ' activa' : ''}`} onClick={() => setClipAj({ crop: { x: 0.075, y: 0.075, w: 0.85, h: 0.85 } })}>Zoom 115%</button>
                        <button type="button" className={`rec-pill${Math.abs(cropAct.w - 0.72) < 0.02 ? ' activa' : ''}`} onClick={() => setClipAj({ crop: { x: 0.14, y: 0.14, w: 0.72, h: 0.72 } })}>Primer plano</button>
                      </div>
                      {ajSel.crop && (
                        <div className="rec-grid-2">
                          <label className="rec-campo"><span className="muted">Pos X</span><input type="range" min={0} max={Math.round((1 - cropAct.w) * 100)} step={1} value={Math.round(cropAct.x * 100)} onChange={(e) => setClipAj({ crop: { ...cropAct, x: Number(e.target.value) / 100 } })} /></label>
                          <label className="rec-campo"><span className="muted">Pos Y</span><input type="range" min={0} max={Math.round((1 - cropAct.h) * 100)} step={1} value={Math.round(cropAct.y * 100)} onChange={(e) => setClipAj({ crop: { ...cropAct, y: Number(e.target.value) / 100 } })} /></label>
                        </div>
                      )}
                    </div>

                    <div className="rec-seccion">
                      <div className="rec-campo-fila">
                        <span className="muted">Color y filtros</span>
                        {ajSel.color && (
                          <button type="button" className="ghost small" onClick={() => setClipAj({ color: undefined })}>Restablecer</button>
                        )}
                      </div>
                      {(() => {
                        const colAct: AjusteColor = ajSel.color ?? {}
                        const filtroAct: FiltroVisual = colAct.filtro ?? 'ninguno'
                        const setColor = (patch: Partial<AjusteColor>) => {
                          const next: AjusteColor = { ...colAct, ...patch }
                          if (next.filtro === 'ninguno') { delete next.filtro; delete next.intensidad }
                          setClipAj({ color: Object.keys(next).length ? next : undefined })
                        }
                        return (
                          <>
                            <div className="rec-pills">
                              {FILTROS_VISUALES.map(([id, lbl]) => (
                                <button
                                  key={id}
                                  type="button"
                                  className={`rec-pill${filtroAct === id ? ' activa' : ''}`}
                                  onClick={() => setColor(id === 'ninguno' ? { filtro: 'ninguno' } : { filtro: id, intensidad: colAct.intensidad ?? 0.7 })}
                                >
                                  {lbl}
                                </button>
                              ))}
                            </div>
                            {filtroAct !== 'ninguno' && (
                              <label className="rec-campo">
                                <span className="rec-campo-fila"><span className="muted">Intensidad</span><b>{Math.round((colAct.intensidad ?? 0.7) * 100)}%</b></span>
                                <input type="range" min={0} max={100} step={5} value={Math.round((colAct.intensidad ?? 0.7) * 100)} onChange={(e) => setColor({ intensidad: Number(e.target.value) / 100 })} />
                              </label>
                            )}
                            <label className="rec-campo">
                              <span className="rec-campo-fila"><span className="muted">Brillo</span><b>{Math.round((colAct.brillo ?? 0) * 100)}%</b></span>
                              <input type="range" min={-50} max={50} step={2} value={Math.round((colAct.brillo ?? 0) * 100)} onChange={(e) => setColor({ brillo: Number(e.target.value) / 100 })} />
                            </label>
                            <div className="rec-grid-2">
                              <label className="rec-campo">
                                <span className="muted">Contraste {Math.round((colAct.contraste ?? 1) * 100)}%</span>
                                <input type="range" min={50} max={200} step={5} value={Math.round((colAct.contraste ?? 1) * 100)} onChange={(e) => setColor({ contraste: Number(e.target.value) / 100 })} />
                              </label>
                              <label className="rec-campo">
                                <span className="muted">Sat. {Math.round((colAct.saturacion ?? 1) * 100)}%</span>
                                <input type="range" min={0} max={200} step={5} value={Math.round((colAct.saturacion ?? 1) * 100)} onChange={(e) => setColor({ saturacion: Number(e.target.value) / 100 })} />
                              </label>
                            </div>
                          </>
                        )
                      })()}
                    </div>

                    <div className="rec-seccion">
                      <div className="rec-campo-fila">
                        <span className="muted">Keyframes</span>
                        <button
                          type="button"
                          className="ghost small"
                          onClick={() => {
                            const existe = kfs.find((k) => Math.abs(k.t - localEnClip) < 0.05)
                            if (existe) { setKfTiempoSel(existe.t); return }
                            const col0 = ajSel.color ?? {}
                            const nuevo = {
                              t: localEnClip,
                              escala: kfAct?.escala ?? 1,
                              x: kfAct?.x ?? 0,
                              y: kfAct?.y ?? 0,
                              rotacion: kfAct?.rotacion ?? 0,
                              opacidad: kfAct?.opacidad ?? 1,
                              brillo: kfAct?.brillo ?? col0.brillo ?? 0,
                              contraste: kfAct?.contraste ?? col0.contraste ?? 1,
                              saturacion: kfAct?.saturacion ?? col0.saturacion ?? 1,
                              intensidad: kfAct?.intensidad ?? col0.intensidad ?? (col0.filtro && col0.filtro !== 'ninguno' ? 0.7 : 0),
                            }
                            setClipAj({ keyframes: [...kfs, nuevo].sort((a, b) => a.t - b.t) })
                            setKfTiempoSel(nuevo.t)
                          }}
                        >
                          ◆ + en {localEnClip.toFixed(1)}s
                        </button>
                      </div>
                      {kfs.length > 0 && (
                        <>
                          <div className="rec-kf-lista">
                            {kfs.map((k) => (
                              <button
                                key={k.t}
                                type="button"
                                className={`rec-kf-chip${kfAct && Math.abs(kfAct.t - k.t) < 0.02 ? ' activa' : ''}`}
                                onClick={() => {
                                  setKfTiempoSel(k.t)
                                  irA(salidaIni + k.t, { recorriendo: false })
                                }}
                              >
                                ◆ {k.t.toFixed(1)}s
                              </button>
                            ))}
                          </div>
                          {kfAct && (
                            <>
                              <label className="rec-campo"><span className="rec-campo-fila"><span className="muted">Escala</span><b>{Math.round((kfAct.escala ?? 1) * 100)}%</b></span><input type="range" min={20} max={250} step={5} value={Math.round((kfAct.escala ?? 1) * 100)} onChange={(e) => upKf({ escala: Number(e.target.value) / 100 })} /></label>
                              <div className="rec-grid-2">
                                <label className="rec-campo"><span className="muted">X ({Math.round((kfAct.x ?? 0) * 100)}%)</span><input type="range" min={-50} max={50} step={2} value={Math.round((kfAct.x ?? 0) * 100)} onChange={(e) => upKf({ x: Number(e.target.value) / 100 })} /></label>
                                <label className="rec-campo"><span className="muted">Y ({Math.round((kfAct.y ?? 0) * 100)}%)</span><input type="range" min={-50} max={50} step={2} value={Math.round((kfAct.y ?? 0) * 100)} onChange={(e) => upKf({ y: Number(e.target.value) / 100 })} /></label>
                              </div>
                              <div className="rec-grid-2">
                                <label className="rec-campo"><span className="muted">Rot ({Math.round(kfAct.rotacion ?? 0)}°)</span><input type="range" min={-45} max={45} step={1} value={Math.round(kfAct.rotacion ?? 0)} onChange={(e) => upKf({ rotacion: Number(e.target.value) })} /></label>
                                <label className="rec-campo"><span className="muted">Opac ({Math.round((kfAct.opacidad ?? 1) * 100)}%)</span><input type="range" min={0} max={100} step={5} value={Math.round((kfAct.opacidad ?? 1) * 100)} onChange={(e) => upKf({ opacidad: Number(e.target.value) / 100 })} /></label>
                              </div>
                              <div className="rec-grid-2">
                                <label className="rec-campo"><span className="muted">Brillo ({Math.round((kfAct.brillo ?? ajSel.color?.brillo ?? 0) * 100)}%)</span><input type="range" min={-50} max={50} step={2} value={Math.round((kfAct.brillo ?? ajSel.color?.brillo ?? 0) * 100)} onChange={(e) => upKf({ brillo: Number(e.target.value) / 100 })} /></label>
                                <label className="rec-campo"><span className="muted">Contr ({Math.round((kfAct.contraste ?? ajSel.color?.contraste ?? 1) * 100)}%)</span><input type="range" min={50} max={200} step={5} value={Math.round((kfAct.contraste ?? ajSel.color?.contraste ?? 1) * 100)} onChange={(e) => upKf({ contraste: Number(e.target.value) / 100 })} /></label>
                              </div>
                              <div className="rec-grid-2">
                                <label className="rec-campo"><span className="muted">Sat ({Math.round((kfAct.saturacion ?? ajSel.color?.saturacion ?? 1) * 100)}%)</span><input type="range" min={0} max={200} step={5} value={Math.round((kfAct.saturacion ?? ajSel.color?.saturacion ?? 1) * 100)} onChange={(e) => upKf({ saturacion: Number(e.target.value) / 100 })} /></label>
                                {ajSel.color?.filtro && ajSel.color.filtro !== 'ninguno' && (
                                  <label className="rec-campo"><span className="muted">Inten ({Math.round((kfAct.intensidad ?? ajSel.color?.intensidad ?? 0.7) * 100)}%)</span><input type="range" min={0} max={100} step={5} value={Math.round((kfAct.intensidad ?? ajSel.color?.intensidad ?? 0.7) * 100)} onChange={(e) => upKf({ intensidad: Number(e.target.value) / 100 })} /></label>
                                )}
                              </div>
                              <button type="button" className="ghost small" onClick={() => { setClipAj({ keyframes: kfs.filter((k) => Math.abs(k.t - kfAct.t) >= 0.02) }); setKfTiempoSel(null) }}>Quitar keyframe</button>
                            </>
                          )}
                        </>
                      )}
                    </div>

                    {ajSel.congelarEn === undefined && (
                      <div className="rec-seccion">
                        <label className="rec-campo">
                          <span className="rec-campo-fila"><span className="muted">Volumen</span><b>{ajSel.silencio ? '0%' : `${Math.round((ajSel.volumen ?? 1) * 100)}%`}</b></span>
                          <input type="range" min={0} max={200} step={5} disabled={separado} value={Math.round((ajSel.silencio ? 0 : (ajSel.volumen ?? 1)) * 100)} onChange={(e) => { const v = Number(e.target.value) / 100; setClipAj({ volumen: v, silencio: v <= 0.001 }) }} />
                        </label>
                        <div className="rec-grid-2">
                          <label className="rec-campo"><span className="muted">Fade in (s)</span><input type="number" min={0} max={10} step={0.1} disabled={separado} value={ajSel.fadeIn ?? 0} onChange={(e) => setClipAj({ fadeIn: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })} /></label>
                          <label className="rec-campo"><span className="muted">Fade out (s)</span><input type="number" min={0} max={10} step={0.1} disabled={separado} value={ajSel.fadeOut ?? 0} onChange={(e) => setClipAj({ fadeOut: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })} /></label>
                        </div>
                        <label className="rec-campo">
                          <span className="rec-campo-fila"><span className="muted">Desfase audio</span><b>{(ajSel.audioOffset ?? 0).toFixed(2)} s</b></span>
                          <input type="range" min={-2} max={2} step={0.05} disabled={separado} value={ajSel.audioOffset ?? 0} onChange={(e) => setClipAj({ audioOffset: Math.round(Number(e.target.value) * 100) / 100 })} />
                        </label>
                        <div className="rec-acciones-col">
                          {!separado && (
                            <button type="button" className="ghost small" onClick={() => { const silencio = !ajSel.silencio; setClipAj({ silencio, volumen: silencio ? 0 : (ajSel.volumen > 0.001 ? ajSel.volumen : 1) }) }}>
                              {ajSel.silencio || (ajSel.volumen ?? 1) <= 0.001 ? 'Activar audio' : 'Silenciar'}
                            </button>
                          )}
                          <button type="button" className="ghost small" onClick={separarOEnlazarAudio}>
                            {separado ? 'Enlazar audio al clip' : 'Separar audio'}
                          </button>
                        </div>
                      </div>
                    )}
                    {bloqueSel && (
                      <span className="muted small">
                        En video: {bloqueSel.d.toFixed(1)} s{clipDatos ? ` de ${clipDatos.duracion.toFixed(1)} s` : ''}
                      </span>
                    )}
                  </div>
                  {agregarDrawer}
                </>
              )
            }

            const fmtGlobal = rec.formato ?? 'vertical'
            return (
              <>
                <div className="rec-inspector-head">
                  <span className="rec-inspector-tipo">Inspector</span>
                  <span className="rec-inspector-nombre">{rec.datos?.clips.length ?? 0} clips</span>
                </div>
                <div className="rec-inspector-vacio">
                  <div className="rec-campo">
                    <span className="rec-campo-fila"><span className="muted">Formato salida</span><b>{fmtGlobal === 'vertical' ? '9:16' : fmtGlobal === 'horizontal' ? '16:9' : '1:1'}</b></span>
                    <div className="rec-pills iguales">
                      {([['vertical', '9:16'], ['horizontal', '16:9'], ['cuadrado', '1:1']] as const).map(([val, lbl]) => (
                        <button key={val} type="button" className={`rec-pill${fmtGlobal === val ? ' activa' : ''}`} onClick={() => rec.mutar((p) => ({ ...p, formato: val }))}>{lbl}</button>
                      ))}
                    </div>
                  </div>
                  <span>Selecciona un <b>clip</b>, una <b>pista de audio</b> o una unión <b>⋮</b> para editar sus propiedades.</span>
                  <span>Arrastra un clip para <b>reordenarlo</b>, usa <b>Ctrl+Clic</b> para seleccionar varios o arrastra la línea en <b>Audio</b> para subir/bajar volumen.</span>
                  <button
                    type="button"
                    className="ghost small"
                    onClick={() => {
                      setAgregarAudioAbierto(true)
                      void cargarAudiosProyecto()
                    }}
                  >
                    + Añadir música o audio
                  </button>
                </div>
                {agregarDrawer}
              </>
            )
          })()}
        />
      ) : (
        <Monitor
          m={m}
          escena={<EscenaEnCurso reloj={m.reloj} clips={escenasMostradas} />}
          antes={antes}
          despues={despues}
          vertical={guion?.formato === 'vertical'}
          label={`El video de ${card.title}`}
          inspector={inspectorMotor}
          ocultarSelector={!!selectorVistaClips}
        >
          {selectorVistaClips}
          {/* Renderizar actúa sobre el proyecto Remotion: solo en «En vivo». */}
          {m.modo === 'vivo' && <RenderizarBoton sessionId={sessionId} trabaja={props.trabaja} />}
        </Monitor>
      )}
      <LineaDeTiempo
        sessionId={sessionId}
        duracion={duracionMostrada}
        reloj={m.reloj}
        playing={enEditorCapCut ? recSonando : m.playing}
        escenas={escenasMostradas}
        piezas={enEditorCapCut ? [] : piezas}
        audios={enEditorCapCut ? audiosMostrados : []}
        textos={enEditorCapCut ? textosMostrados : []}
        textoElegido={textoSel ?? subSel}
        onTexto={(tc) => {
          rec.seleccionar({ tipo: tc.tipo, id: tc.id })
          irA(tc.desde, { recorriendo: false })
        }}
        pistas={enEditorCapCut ? [] : pistas}
        rango={m.rango}
        elegida={enEditorCapCut ? selClip : elegida}
        pieza={pieza}
        audioElegido={audioSel}
        agente={p.working ? foco : undefined}
        sinEscenas={enEditorCapCut ? 'Los clips del video, en el tiempo de salida.' : sinEscenas}
        onIr={irA}
        onRango={rango}
        onEscena={(c) => (enEditorCapCut ? rec.seleccionar({ tipo: 'clip', id: c.id }) : elegirEscena(c))}
        onPieza={(c) => { if (enEditorCapCut) return; elegirPieza(c as Clip & PiezaMotor) }}
        onAudio={(a) => {
          if (rec.audios.some((x) => x.id === a.id)) rec.seleccionar({ tipo: 'audio', id: a.id })
          else if (a.origenClip) rec.seleccionar({ tipo: 'clip', id: a.origenClip })
        }}
        editar={enEditorCapCut ? editar : undefined}
        ondaSrc={enEditorCapCut ? (src) => `/api/recortes/onda?${new URLSearchParams({ sesion: sessionId, src }).toString()}` : undefined}
      />
    </>
  )
}

const TIPOS: Record<string, string> = { texto: 'el texto', imagen: 'la imagen', video: 'el video', '3d': 'el 3D', dibujo: 'el dibujo', forma: 'la forma' }
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b)
const NOMBRES: Record<string, string> = { texto: 'Texto', imagen: 'Imagen', video: 'Video', '3d': 'El 3D', dibujo: 'Dibujo', forma: 'Forma' }

/** Un texto entre comillas, si no las trae ya. */
const citar = (t: string) => (/^[«"“]/.test(t) ? t : `«${t}»`)

/** Dónde está una caja dentro del cuadro, dicho en palabras. */
function lugar({ x, y, w, h }: Elemento['caja']) {
  if (w > 0.85 && h > 0.85) return 'ocupa todo el cuadro'
  const cx = x + w / 2
  const cy = y + h / 2
  const v = cy < 0.33 ? 'arriba' : cy > 0.66 ? 'abajo' : ''
  const l = cx < 0.33 ? 'a la izquierda' : cx > 0.66 ? 'a la derecha' : ''
  return v && l ? `${v} ${l}` : v || l || 'al centro'
}

/** La escena que suena, junto al reloj: solo se vuelve a pintar cuando cambia de escena. */
function EscenaEnCurso({ reloj: r, clips }: { reloj: Reloj; clips: Clip[] }) {
  const i = useSyncExternalStore(r.oir, () => clips.findLastIndex((c) => c.desde <= r.get() + 0.001))
  const c = clips[i]
  return c ? (
    <>
      Escena {c.marca} · <span className="muted">{c.nombre}</span>
    </>
  ) : null
}

/**
 * El sonido al recorrer la línea de tiempo: un pedacito de la voz (o de lo que suene) en cada sitio por el que pasa el
 * ratón, como al arrastrar en un editor. Sin sonido (el botón del transporte), nada.
 */
function useSonido(sessionId: string, pistas: Pista[], silencio: boolean) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const ultimo = useRef(0)
  const parar = useRef<ReturnType<typeof setTimeout>>(undefined)
  const datos = useRef({ pistas, silencio })
  datos.current = { pistas, silencio }
  // La voz primero: es lo que se busca al recorrer.
  return useCallback(
    (t: number) => {
      const { pistas, silencio } = datos.current
      const p = [...pistas].sort((a, b) => Number(/voz|narr|voice/i.test(b.ruta)) - Number(/voz|narr|voice/i.test(a.ruta))).find((x) => t >= x.desde && t < x.hasta)
      const ahora = performance.now()
      if (!p || silencio || ahora - ultimo.current < 70) return
      ultimo.current = ahora
      const a = (audio.current ??= new Audio())
      if (a.dataset.ruta !== p.ruta) {
        a.src = `/api/sessions/${sessionId}/vivo/${p.ruta.split('/').map(encodeURIComponent).join('/')}`
        a.dataset.ruta = p.ruta
      }
      a.currentTime = t - p.desde + p.recorte
      a.play().catch(() => {})
      clearTimeout(parar.current)
      parar.current = setTimeout(() => a.pause(), 120)
    },
    [sessionId]
  )
}

/**
 * La escena en la que trabaja el agente: la que acaba de cambiar en el guion (al volver a correrlo, una tanda nueva o un
 * arreglo), o la que nombra su última herramienta (`b21`, su cuadro de revisión, o una imagen que solo usa ella). Gana
 * la que pasó después.
 */
function useFoco(guion: Guion | undefined, clips: Toma[], items: Pasos['items']): string | undefined {
  const [foco, setFoco] = useState<string>()
  const antes = useRef<Map<string, string> | undefined>(undefined)
  useEffect(() => {
    if (!guion) return
    const ahora = new Map((guion.parrafos ?? []).flatMap((p) => p.beats ?? []).map((b) => [b.id, JSON.stringify([b.say, b.v])]))
    const cambio = antes.current && [...ahora].find(([id, s]) => antes.current!.get(id) !== s)?.[0]
    if (cambio) setFoco(cambio)
    antes.current = ahora
  }, [guion])

  const ultima = items.findLast((i) => i.kind === 'tool')
  const textos = useMemo(() => clips.map((c) => [c.id, JSON.stringify(c.v)] as const), [clips])
  useEffect(() => {
    if (ultima?.kind !== 'tool') return
    const dicho = JSON.stringify(ultima.input ?? '')
    const ids = new Set(textos.map(([id]) => id))
    const nombrado = [...dicho.matchAll(/\b(b\d{2,3})\b/g)].map((m) => m[1]).find((id) => ids.has(id))
    // Una imagen de public/ que solo usa una escena: la está preparando.
    const imagen = /[\w.-]+\.(png|jpe?g|webp|mp4)/i.exec(String(ultima.input?.file_path ?? ''))?.[0]
    const usan = imagen ? textos.filter(([, v]) => v.includes(imagen)) : []
    const id = nombrado ?? (usan.length === 1 ? usan[0][0] : undefined)
    if (id) setFoco(id)
  }, [ultima?.key])
  return foco
}

/**
 * La miniatura de una escena que aún no tiene su cuadro renderizado: su primer cuadro, dibujado aquí en 16:9 para los
 * tipos más comunes. Un clip es solo una marca: en la línea caben decenas de escenas, y cada video abre su conexión.
 */
function Cuadro({ v, pub }: { v: Record<string, any>; pub: (ruta: string) => string }) {
  const clip = (
    <span className="cuadro-clip">
      <Icono de="video" />
    </span>
  )
  let body: ReactNode
  if (v?.tipo === 'captura' && v.clip) body = clip
  else if (v?.tipo === 'captura' && v.img) body = <Recorte v={v} pub={pub} />
  else if (v?.tipo === 'titular')
    body = (
      <div className={`cuadro-titular ${v.color ?? ''}`}>
        {v.emoji && <img src={pub(v.emoji)} alt="" />}
        <span>{v.texto}</span>
      </div>
    )
  else if (v?.tipo === 'meme' && v.img)
    body = (
      <div className="cuadro-meme">
        <img src={pub(v.img)} alt="" loading="lazy" />
        {(v.etiquetas ?? []).map((e: any, i: number) => (
          <span key={i} style={{ left: `${e.x * 100}%`, top: `${e.y * 100}%` }}>{e.texto}</span>
        ))}
      </div>
    )
  else if (v?.tipo === 'tarjetas')
    body = (
      <div className="cuadro-tarjetas">
        <span>{v.titulo}</span>
        <div>
          {(v.items ?? []).map((it: any, i: number) => (
            <div key={i}>{it.img && it.w ? <Recorte v={{ img: it.img, w: it.w, h: it.h, vista: it.recorte }} pub={pub} /> : it.clip || it.video ? clip : null}</div>
          ))}
        </div>
      </div>
    )
  else if (v?.tipo === 'logo') body = <div className="cuadro-titular crema"><span>{v.final ? 'Cierre' : `El Diff\n${v.fecha ?? ''}`}</span></div>
  else body = <div className="cuadro-titular"><span className="muted">{v?.tipo ?? '?'}</span></div>
  return <div className="cuadro">{body}</div>
}

type Rect = [number, number, number, number]

/**
 * Una captura recortada a su `vista`, con sus marcas. La vista cabe en el 16:9 sin deformarse: lo que sobra queda en
 * negro, como en el video.
 */
function Recorte({ v, pub }: { v: Record<string, any>; pub: (ruta: string) => string }) {
  const W: number = v.w || 1920
  const H: number = v.h || 1080
  const [x, y, w, h]: Rect = v.vista ?? [0, 0, W, H]
  const ratio = w / h
  const box = ratio >= 16 / 9 ? { width: '100%', height: `${((16 / 9) / ratio) * 100}%` } : { height: '100%', width: `${(ratio / (16 / 9)) * 100}%` }
  const at = (r: Rect) => ({ left: `${(r[0] / W) * 100}%`, top: `${(r[1] / H) * 100}%`, width: `${(r[2] / W) * 100}%`, height: `${(r[3] / H) * 100}%` })
  return (
    <div className="recorte" style={box}>
      <div className="recorte-imagen" style={{ left: `${(-x / w) * 100}%`, top: `${(-y / h) * 100}%`, width: `${(W / w) * 100}%`, height: `${(H / h) * 100}%` }}>
        <img src={pub(v.img)} alt="" loading="lazy" />
        {(v.marcas ?? []).map((m: any, i: number) => m.r && <span key={i} className={m.tipo === 'marcador' ? 'marca' : 'caja'} style={at(m.r)} />)}
      </div>
    </div>
  )
}

/** Lo que el usuario puede retocar a mano (`edicion.json`, V8); lo que no se dice, el estilo. */
type SubEdicion = { tamano?: number; color?: string; fuente?: 'figtree' | 'mono' | 'marcador'; desplazaX?: number; desplazaY?: number }
type EntradaEdicion = 'desenfoque' | 'destello' | 'fundido'
type Edicion = { subtitulos?: SubEdicion; escenas?: Record<string, { entrada?: EntradaEdicion }> }

/** Las entradas de escena editables, con la clase de su vista previa (`.entrada-previa` en Editor.css). */
const ENTRADAS: { v: EntradaEdicion | ''; nombre: string }[] = [
  { v: '', nombre: 'Corte' },
  { v: 'desenfoque', nombre: 'Desenfoque' },
  { v: 'destello', nombre: 'Destello' },
  { v: 'fundido', nombre: 'Fundido' },
]

/**
 * La edición a mano del video (`public/edicion.json`): la lee una vez y la guarda con debounce en cada cambio
 * (POST …/edicion, que la valida y la escribe atómica). El motor en vivo la relee solo, sin recompilar.
 */
function useEdicion(sessionId: string) {
  const [ed, setEd] = useState<Edicion>()
  const [error, setError] = useState('')
  const actual = useRef<Edicion>({})
  const guarda = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    let vivo = true
    fetch(`/api/sessions/${sessionId}/archivo?ruta=${encodeURIComponent('public/edicion.json')}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : {}))
      .then((d: Edicion) => {
        if (!vivo) return
        actual.current = d ?? {}
        setEd(actual.current)
      })
      .catch(() => vivo && setEd({}))
    return () => {
      vivo = false
    }
  }, [sessionId])

  const cambiar = useCallback(
    (fn: (e: Edicion) => Edicion) => {
      const nuevo = fn(actual.current)
      actual.current = nuevo
      setEd(nuevo)
      clearTimeout(guarda.current)
      guarda.current = setTimeout(() => {
        fetch(`/api/sessions/${sessionId}/edicion`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(nuevo) })
          .then((r) => (r.ok ? setError('') : r.json().then((d) => setError(d.error ?? 'No se pudo guardar'))))
          .catch(() => setError('No se pudo guardar'))
      }, 300)
    },
    [sessionId]
  )

  return { ed, error, cambiar }
}

/** El panel de la pieza Subtitulos: tamaño, color, fuente y corrimiento. */
function EdicionSubtitulos({ sessionId }: { sessionId: string }) {
  const { ed, error, cambiar } = useEdicion(sessionId)
  if (!ed) return null
  const sub = ed.subtitulos ?? {}
  const tam = sub.tamano ?? 74
  const num = (v: number | undefined) => (v ?? 0)
  // El color por omisión es el del tema (el texto del video); el selector lo muestra para no confundir.
  const colorOmision = getComputedStyle(document.documentElement).getPropertyValue('--text').trim()
  const pon = (cambio: SubEdicion) =>
    cambiar((e) => {
      const subtitulos = { ...e.subtitulos, ...cambio }
      for (const k of Object.keys(subtitulos) as (keyof SubEdicion)[]) if (subtitulos[k] === undefined) delete subtitulos[k]
      return { ...e, subtitulos: Object.keys(subtitulos).length ? subtitulos : undefined }
    })
  return (
    <div className="rec-inspector-cuerpo">
      <label className="rec-campo">
        <span className="rec-campo-fila"><span className="muted">Tamaño</span><b>{tam}</b></span>
        <input type="range" min={40} max={120} step={2} value={tam} onChange={(e) => pon({ tamano: +e.target.value })} />
      </label>
      <label className="rec-campo">
        <span className="rec-campo-fila"><span className="muted">Color</span></span>
        <div className="rec-campo-fila">
          <input type="color" value={sub.color ?? colorOmision} onChange={(e) => pon({ color: e.target.value })} />
          {sub.color && (
            <button type="button" className="ghost small" onClick={() => pon({ color: undefined })}>Restablecer</button>
          )}
        </div>
      </label>
      <label className="rec-campo">
        <span className="muted">Fuente</span>
        <select value={sub.fuente ?? ''} onChange={(e) => pon({ fuente: (e.target.value || undefined) as SubEdicion['fuente'] })}>
          <option value="">Del video</option>
          <option value="figtree">Figtree</option>
          <option value="mono">Monoespaciada</option>
          <option value="marcador">Marcador</option>
        </select>
      </label>
      <label className="rec-campo">
        <span className="rec-campo-fila"><span className="muted">Posición X</span><b>{num(sub.desplazaX)}</b></span>
        <input type="range" min={-300} max={300} step={10} value={num(sub.desplazaX)} onChange={(e) => pon({ desplazaX: +e.target.value || undefined })} />
      </label>
      <label className="rec-campo">
        <span className="rec-campo-fila"><span className="muted">Posición Y</span><b>{num(sub.desplazaY)}</b></span>
        <input type="range" min={-300} max={300} step={10} value={num(sub.desplazaY)} onChange={(e) => pon({ desplazaY: +e.target.value || undefined })} />
      </label>
      {error && <span className="bad small">{error}</span>}
    </div>
  )
}

/** El panel de una escena del motor: cómo se entra a ella (corte, desenfoque, destello o fundido). */
function EdicionEscena({ sessionId, escena }: { sessionId: string; escena: string }) {
  const { ed, error, cambiar } = useEdicion(sessionId)
  if (!ed) return null
  const entrada = ed.escenas?.[escena]?.entrada ?? ''
  const elegir = (v: EntradaEdicion | '') =>
    cambiar((x) => {
      const escenas = { ...x.escenas }
      if (v) escenas[escena] = { entrada: v }
      else delete escenas[escena]
      return { ...x, escenas: Object.keys(escenas).length ? escenas : undefined }
    })
  return (
    <div className="rec-inspector-cuerpo">
      <span className="muted small">Entrada de escena</span>
      <div className="rec-inspector-trans" role="radiogroup" aria-label={`Cómo se entra a ${escena}`}>
        {ENTRADAS.map((e) => (
          <button
            key={e.v || 'corte'}
            type="button"
            role="radio"
            aria-checked={entrada === e.v}
            className={`entrada-opcion ${entrada === e.v ? 'activa' : ''}`}
            onClick={() => elegir(e.v)}
          >
            <span className={`entrada-previa previa-${e.v || 'corte'}`} aria-hidden="true" />
            <span>{e.nombre}</span>
          </button>
        ))}
      </div>
      {error && <span className="bad small">{error}</span>}
    </div>
  )
}

/**
 * El render final sin agente (`POST …/renderizar` lanza el `final.py` de la skill en la carpeta del video): con la
 * edición a mano ya guardada en `public/edicion.json`, el MP4 sale con ella. Solo sale si la skill trae ese script.
 */
function RenderizarBoton({ sessionId, trabaja }: { sessionId: string; trabaja: boolean }) {
  const [est, setEst] = useState<{ disponible: boolean; corriendo: boolean; progreso?: number; al_dia?: boolean; sin_video?: boolean; entrada?: string; error: string }>({ disponible: false, corriendo: false, error: '' })

  const leer = useCallback(() => {
    fetch(`/api/sessions/${sessionId}/renderizar`)
      .then((r) => (r.ok ? r.json() : { disponible: false }))
      .then((d) => setEst({ disponible: !!d.disponible, corriendo: !!d.corriendo, progreso: d.progreso, al_dia: !!d.al_dia, sin_video: !!d.sin_video, entrada: d.entrada, error: d.error ?? '' }))
      .catch(() => {})
  }, [sessionId])

  useEffect(leer, [leer])

  // Mientras corre se pregunta cada 3 s; al acabar, el MP4 nuevo aparece solo (la carpeta ya se vigila).
  useEffect(() => {
    if (!est.corriendo) return
    const t = setInterval(leer, 3000)
    return () => clearInterval(t)
  }, [est.corriendo, leer])

  async function lanzar() {
    setEst((e) => ({ ...e, error: '' }))
    try {
      const r = await fetch(`/api/sessions/${sessionId}/renderizar`, { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) setEst((e) => ({ ...e, error: d.error ?? 'No se pudo renderizar' }))
      else setEst((e) => ({ ...e, corriendo: true }))
    } catch {
      setEst((e) => ({ ...e, error: 'No se pudo renderizar' }))
    }
  }

  if (!est.disponible) return null
  const pct = est.progreso ?? 0
  const alDia = est.al_dia && !est.corriendo
  // Al 100 % el render ya salió y `final.py` termina (música, comprobación, portada): no es que falte el video.
  const etiqueta = est.corriendo ? (pct >= 100 ? 'Terminando…' : pct > 0 ? `Renderizando… ${pct} %` : 'Renderizando…') : alDia ? 'Al día' : est.error ? 'Falló' : 'Renderizar'
  // El tooltip dice el porqué de cada estado: qué falta renderizar, que ya está al día, que el agente trabaja o el error.
  const titulo = est.corriendo
    ? 'Renderizando el video final con la edición actual: el % es del render, que es lo que tarda'
    : alDia
      ? 'El MP4 ya tiene lo último: edita algo (subtítulos, escenas…) para renderizar de nuevo'
      : est.entrada
        ? `Cambió ${est.entrada}: el MP4 no lo tiene — renderiza para verlo`
        : est.sin_video
          ? 'Todavía no hay video renderizado: haz el primero'
          : est.error || (trabaja ? 'El agente está trabajando: espera a que termine' : 'Renderizar el video final con la edición actual')
  return (
    <button className={`transporte-renderizar ${est.corriendo ? 'on' : ''}`} disabled={trabaja || est.corriendo || alDia} title={titulo} onClick={lanzar}>
      {est.corriendo ? <span className="spinner" /> : <Icono de={alDia ? 'palomita' : 'claqueta'} />}
      {!alDia && <span className="renderizar-txt">{etiqueta}</span>}
    </button>
  )
}

/** Las escenas del guion con sus tiempos. Si a alguna le falta su tiempo (aún no hay línea, o es de un guion anterior), se estiman todas. */
function ponerEnLinea(guion?: Guion, linea?: Linea): Toma[] {
  const beats = (guion?.parrafos ?? []).flatMap((p) => (p.beats ?? []).map((b) => ({ ...b, parrafo: p.id })))
  const tiempos = new Map((linea?.beats ?? []).map((b) => [b.id, b]))
  const reales = beats.length > 0 && beats.every((b) => tiempos.has(b.id))
  let t = 0
  return beats.map((b) => {
    const real = reales ? tiempos.get(b.id)! : undefined
    const inicio = real?.inicio ?? t
    const fin = real?.fin ?? inicio + Math.max(1.5, String(b.say ?? '').split(/\s+/).length / PALABRAS_POR_SEGUNDO)
    t = fin
    return { ...b, inicio, fin }
  })
}

/** Un JSON de la carpeta de la sesión. La URL lleva la hora del archivo: si cambia, se vuelve a leer, y mientras llega se queda el anterior. */
function useJson<T>(url?: string): T | undefined {
  const [data, setData] = useState<T>()
  useEffect(() => {
    if (!url) return setData(undefined)
    let alive = true
    fetch(url)
      .then((r) => r.json())
      .then((d) => alive && setData(d))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [url])
  return data
}
