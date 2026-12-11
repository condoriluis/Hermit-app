import { query } from '@anthropic-ai/claude-agent-sdk'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { promisify } from 'node:util'
import type { BrowserContext, Page } from 'playwright-core'
import { huecos, RITMO_VERTICAL, tocaElDia, validarRitmo } from '../../shared/ritmo.ts'
import { esDeVideo, type AvisoRedes, type Borrador, type CalendarioRed, type Card, type Cuenta, type CuentaRed, type DestinoRed, type EstadoRitmo, type MarcasDeRedes, type Publicacion, type Red, type RedesDelEstilo, type RedesEstilo, type RedId, type Ritmo, type ServerPush, type TandaRedes, type VideoHecho } from '../../shared/types.ts'
import { aLaPapelera, guardar as guardarArchivo, huella } from '../disco.ts'
import { folderOf, servir, videosDe } from '../etapas.ts'
import type { Sessions } from '../sessions.ts'
import { cuerpo as body, json } from '../http.ts'
import { montarNube, nubeAlDia } from './cloudflare.ts'
import { hayNube, instagram } from './instagram.ts'
import { abierto, conGoogle, contextoDeGoogle, deGoogle, deLaApp, desconectar, desconectarMarcadas, enGoogle, navegador, pasarDeEdge, pestana, SinSesion, sinAviso, soltar } from './navegador.ts'
import { tiktok } from './tiktok.ts'
import { programaClaude, rutaAgente } from '../agentes.ts'
import { codexModels } from '../codex.ts'
import { redactarOpenCode } from '../opencode.ts'
import { redactarCodexYoutube } from '../youtube-redactor.ts'
import { NOMBRE_AGENTE } from '../../shared/providers.ts'

/**
 * Publicar en redes: los videos verticales terminados de cada estilo se programan en las redes, uno por hueco del
 * calendario (`Ritmo`, el que eliges en «Mis videos»), con «Programar los que faltan» y un texto que escribe un agente y
 * que se puede cambiar. La unidad de la cola es el destino: una red conectada, y dentro de ella una cuenta si la red
 * admite varias (TikTok: cada una con su sesión de navegador, su cola y su ritmo; Instagram sigue de una). Lo hecho
 * vive en `data/redes/redes.json`. Cuando todo lo de una carpeta ya salió, se borra de
 * ella lo que se rehace solo (`liberar`), y «Eliminar los que ya se programaron», en «Mis videos», manda esos videos a
 * la Papelera. Quitarlo es borrar esta carpeta, `web/src/Redes.*` y las líneas marcadas «redes».
 */

/** El navegador de las redes, que se abre al pedirlo: las que van por su API no lo piden, y no se abre una ventana de más. */
export type Navegador = () => Promise<BrowserContext>

/** Con quién está abierta la sesión (`null` si no hay) y, si va por un token que caduca, cuándo y si falló al renovarlo. */
export interface Sesion {
  cuenta: string | null
  caduca?: number
  renovacion?: string
}

/**
 * Lo que sabe hacer cada red. Para sumar YouTube: otro archivo como `tiktok.ts` (por su página) o `instagram.ts` (por la
 * nube de Hermit), y añadirlo a `REDES`.
 */
export interface ModuloRed {
  id: RedId
  nombre: string
  /** La página donde se inicia sesión, en el navegador de las redes. Sin ella, la red va por su API y se conecta con `token`. */
  login?: string
  /** La página de la red para gestionar a mano lo programado (TikTok Studio), con el nombre del botón. Sin ella, la red no lo ofrece. */
  abrir?: { url: string; nombre: string }
  /** Hasta cuántos días antes deja programar la red. Lo que cae más lejos espera en la cola, sin error, hasta que entre. */
  horizonteDias?: number
  /**
   * El video se queda fuera de esta computadora desde el primer intento (Instagram, en la nube de Hermit): reintentarlo o
   * quitarlo no necesita el archivo, y lo que falla se sigue viendo aunque ya lo hayas borrado del disco.
   */
  enLaNube?: boolean
  /** Prueba el token de su API, lo guarda (`null` lo quita) y devuelve con quién quedó la sesión. */
  token?(token: string | null): Promise<string | null>
  cuenta(nav: Navegador): Promise<Sesion>
  /**
   * Sube el video y lo deja programado para `cuando` (`'2026-10-12 16:00'`): de ahí sale solo, con Hermit cerrado. Lanza un
   * error si algo no quedó (`SinSesion` si la red cerró la sesión). `ref` es el nombre de esta publicación, que Hermit
   * guarda antes de subir: si la subida se corta o se pierde la respuesta, el reintento lleva la misma, y la red que la
   * usa (Instagram, en la nube) ve que ya lo tenía en vez de programarlo dos veces. `reintento`: ya hubo un intento con
   * esa `ref`, y pudo llegar a la red aunque Hermit no se enterara. `huella`, la del video que se puso en la cola: en una
   * red `enLaNube`, Hermit no mira el archivo antes de un reintento, y si hay que subirlo otra vez tiene que ser ese. Un
   * error con `captura` (un PNG) guarda lo que se veía en la página al fallar. Si en un reintento ve que ya estaba (en
   * TikTok, con otra hora), devuelve la hora con la que quedó.
   */
  programar(nav: Navegador, p: { ruta: string; huella: string; texto: string; tags: string[]; cuando: string; ref: string; reintento: boolean }): Promise<void | { cuando: string }>
  /** Quita de la red lo que se dejó con esa `ref`. Si falla, Hermit no la olvida: se puede volver a intentar. */
  quitar?(ref: string): Promise<void>
  /**
   * Lo ya programado cambia de hora volviéndolo a programar con su `ref` (`reintento`), sin subir el video otra vez: «Pasar
   * al ritmo nuevo» lo devuelve a la cola con la hora nueva. Sin esto (TikTok), lo que ya está en la red se queda a su hora.
   */
  mueve?: boolean
  /**
   * Lo que pasó después de programarlo, por `ref`: si ya salió o si falló (con su error). La red lo publica sin Hermit, y
   * Hermit se entera al mirar.
   */
  estados?(): Promise<Record<string, { estado: 'publicado' } | { estado: 'error'; error: string }>>
}

const REDES: ModuloRed[] = [tiktok, instagram]
/** Lo más pronto que se programa: las redes piden un margen. */
const MARGEN = 20 * 60000
const DIA = 24 * 3600000
/** Del mismo episodio, de preferencia no más de 2 videos cada 3 días (ver `enOrden`). */
const MISMO = { cuantos: 2, dias: 3 }
/** La carpeta de un video, la de su hilo: lo de antes de su `out/`. */
const carpetaDeVideo = (ruta: string) => ruta.split(/[\\/]out[\\/]/)[0]
/** Lo que ya está en la red: su archivo ya no hace falta allí. */
const SALIO: Publicacion['estado'][] = ['programado', 'publicado']

interface Datos {
  /** El ritmo de las redes de una sola cuenta (Instagram) y el de las cuentas de TikTok que no tengan el suyo. */
  ritmo: Ritmo
  /** Las de una sola cuenta, por token de su API (Instagram). Las del navegador (TikTok) viven en `tiktok.cuentas`. */
  cuentas: Partial<Record<RedId, string | null>>
  tiktok: { cuentas: Cuenta[]; proxima: number }
  estilos: Record<string, RedesDelEstilo>
  publicaciones: Publicacion[]
}

/** A dónde apunta una publicación o una cola: la red y, si admite varias cuentas, la suya (`cuenta.id`). */
interface Destino {
  red: ModuloRed
  cuenta?: Cuenta
}
/** La llave de un destino en los conjuntos de trabajo (`tiktok:c2`, `instagram`). */
const clave = (d: Destino) => (d.cuenta ? `${d.red.id}:${d.cuenta.id}` : d.red.id)

const execFileP = promisify(execFile)
/** El ritmo de redes.json; si falta o no vale, el de siempre. */
function ritmoGuardado(r: Partial<Ritmo> | undefined) {
  try {
    return validarRitmo(r ?? {}, RITMO_VERTICAL)
  } catch {
    return RITMO_VERTICAL
  }
}
const dos = (n: number) => String(n).padStart(2, '0')
const fecha = (d: Date) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}:${dos(d.getMinutes())}`
const enFecha = (s: string) => new Date(s.replace(' ', 'T')).getTime()
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms))
const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e)).split('\n')[0]
/** Un hashtag como lo quieren las redes: letras, números y guion bajo, sin `#`. */
const limpiarTag = (t: string) => t.replace(/[^\p{L}\p{N}_]/gu, '')

/** La forma del texto para redes, que Codex respeta al pie de la letra (`outputSchema`). */
const ESQUEMA_TEXTO = {
  type: 'object',
  additionalProperties: false,
  required: ['texto', 'tags'],
  properties: { texto: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } } }
}

const INSTRUCCION_REDES = 'Escribes la descripción de videos verticales para TikTok, Shorts y Reels, en español, con el JSON pedido. Todo lo que necesitas va en el mensaje: no uses herramientas ni abras archivos, y no inventes nada que no esté en los archivos del video.'

/**
 * El texto de un video, con el mejor agente que haya sin herramientas: Claude, luego Codex y por último OpenCode. Si no
 * está (quien usa otro agente no lo bajó) o no pudo, con el siguiente.
 */
async function escribir(prompt: string, carpeta: string): Promise<{ texto: string; tags?: string[] }> {
  const agentes = (['claude', 'codex', 'opencode'] as const).filter((p) => rutaAgente(p))
  if (!agentes.length) throw new Error('Hermit escribe estos textos con Claude, Codex u OpenCode, y no tienes ninguno en Opciones')
  let error: unknown
  for (const p of agentes) {
    try {
      let salida = ''
      if (p === 'opencode') salida = await redactarOpenCode(undefined, carpeta, prompt, [], 'Escribes el texto de videos para redes. No uses herramientas ni abras archivos: contesta solo con el JSON que se pide.')
      else if (p === 'codex') {
        const modelo = (await codexModels())[0]?.id
        if (!modelo) throw new Error('Codex no tiene modelos ahora')
        salida = await redactarCodexYoutube(modelo, carpeta, prompt, [], ESQUEMA_TEXTO, undefined, undefined, INSTRUCCION_REDES)
      } else
        for await (const m of query({ prompt, options: { ...programaClaude(), model: 'sonnet', tools: [], maxTurns: 1, settingSources: [], persistSession: false, cwd: carpeta } }))
          if (m.type === 'result' && m.subtype === 'success' && !m.is_error) salida = m.result
      const json = JSON.parse(/\{[\s\S]*\}/.exec(salida)?.[0] ?? 'null') as { texto?: string; tags?: string[] } | null
      if (json?.texto) return { texto: json.texto, tags: json.tags }
      error = new Error(`${NOMBRE_AGENTE[p]} no devolvió el texto`)
    } catch (e) {
      error = e
    }
  }
  throw error
}

export function redes(app: string, sessions: Sessions, cards: () => Card[], avisar: (msg: ServerPush) => void) {
  const archivo = join(app, 'data', 'redes', 'redes.json')
  const fallos = join(app, 'data', 'redes', 'fallos')
  let datos: Datos = { ritmo: RITMO_VERTICAL, cuentas: {}, tiktok: { cuentas: [], proxima: 1 }, estilos: {}, publicaciones: [] }
  // Si redes.json no se puede leer, no se sigue en blanco: todo saldría como sin programar, y se programaría otra vez lo
  // que ya estaba. Nada se programa ni se guarda (el archivo queda como está) hasta que se arregle y se reinicie.
  let roto = ''
  try {
    // Solo lo que se usa: lo de antes (el ritmo de cada red y `sinTexto`, del automático) se queda fuera y desaparece al
    // guardar.
    const viejo = existsSync(archivo) ? JSON.parse(readFileSync(archivo, 'utf8')) : {}
    const { ritmo, cuentas, estilos, publicaciones } = viejo
    datos = { ritmo: ritmoGuardado(ritmo), cuentas: cuentas ?? {}, tiktok: { cuentas: [], proxima: 1 }, estilos: estilos ?? {}, publicaciones: publicaciones ?? [] }
    // TikTok era una sola cuenta (`cuentas.tiktok`, `'@usuario'`): pasa a la lista, en la cuenta «principal», que sigue
    // usando la sesión de siempre (`persist:redes` en la app, `data/redes/perfil` en Edge). Sus videos, sin `cuenta`,
    // son suyos.
    const vieja = cuentas?.tiktok
    if (typeof vieja === 'string' && vieja) {
      datos.tiktok.cuentas.push({ id: 'principal', nombre: vieja })
      datos.tiktok.proxima = 2
      for (const p of datos.publicaciones) if (p.red === 'tiktok' && !p.cuenta) p.cuenta = 'principal'
    } else if (viejo.tiktok?.cuentas) {
      datos.tiktok.cuentas = viejo.tiktok.cuentas.filter((c: Cuenta) => c && typeof c.id === 'string')
      datos.tiktok.proxima = viejo.tiktok.proxima ?? datos.tiktok.cuentas.length + 1
      // Los videos de antes de las cuentas, sin `cuenta`: de la primera que haya.
      const primera = datos.tiktok.cuentas[0]?.id
      if (primera) for (const p of datos.publicaciones) if (p.red === 'tiktok' && !p.cuenta) p.cuenta = primera
    }
    delete datos.cuentas.tiktok
  } catch (e) {
    roto = `data/redes/redes.json está dañado (${mensaje(e)}). Arréglalo o bórralo y reinicia; mientras, no se programa nada, para no repetir lo que ya estaba.`
    console.error(roto)
  }
  // Una subida que se cortó al reiniciar pudo quedar programada o no: no se repite sola, para no duplicarla.
  for (const p of datos.publicaciones)
    if (p.estado === 'subiendo') Object.assign(p, { estado: 'error', error: 'Se cortó a la mitad: revisa en la red si quedó antes de reintentar.' })

  // Tu nube de Cloudflare, con el Worker de esta versión.
  void nubeAlDia()

  // Cada destino (una red, o una cuenta de las que admiten varias) tiene su cola, con un video a la vez: Instagram no
  // espera al navegador de TikTok, ni una cuenta de TikTok a otra.
  const trabajando = new Set<string>()
  // Las cuentas que estás conectando en el navegador de la app: no se suelta mientras inicias sesión en él (de `conectar` a `soltar`).
  const iniciando = new Set<string>()
  // Los destinos que cerraron la sesión: su cola espera hasta que se vuelvan a conectar.
  const sinSesion = new Set<string>()
  /** Los destinos a los que se puede programar: cada cuenta de TikTok con sesión y cada red de una sola cuenta con la suya. */
  function destinos(): Destino[] {
    const ds: Destino[] = []
    for (const r of REDES) {
      if (r.login) for (const c of datos.tiktok.cuentas) if (c.nombre) ds.push({ red: r, cuenta: c })
      else if (datos.cuentas[r.id]) ds.push({ red: r })
    }
    return ds
  }
  /** Todos los destinos posibles, conectados o no: para mirar la sesión de cada cuenta. */
  function posibles(): Destino[] {
    const ds: Destino[] = []
    for (const r of REDES) {
      if (r.login) for (const c of datos.tiktok.cuentas) ds.push({ red: r, cuenta: c })
      else if (datos.cuentas[r.id] !== undefined) ds.push({ red: r })
    }
    return ds
  }
  /** El destino de una llave (`instagram`, `tiktok:principal`, `tiktok:c2`), si sigue conectado. */
  const destinoDe = (k: string) => destinos().find((d) => clave(d) === k)
  /** El destino de una llave aunque no esté conectado (para guardar su ritmo antes de entrar). */
  const posibleDe = (k: string) => posibles().find((d) => clave(d) === k)
  /** El ritmo de un destino: el suyo si la cuenta tiene, si no el de la red. */
  const ritmoDe = (d: Destino) => d.cuenta?.ritmo ?? datos.ritmo
  /** El navegador de ese destino: el de su cuenta en TikTok, el compartido en las demás. */
  const navDe = (d: Destino): Navegador => () => navegador(app, undefined, d.cuenta?.id)
  /** Cómo se nombra un destino para la interfaz y los mensajes: «TikTok @cuenta», «Instagram». */
  const nombreDestino = (d: Destino) => (d.cuenta?.nombre ? `${d.red.nombre} ${d.cuenta.nombre}` : d.red.nombre)
  /** La red de la página de la app de ese destino, la que se está conectando (tras un reinicio no se sabe: la primera). */
  const redDeLaApp = (k: string) => {
    const d = posibleDe(k)
    return d?.red.login ? d.red : undefined
  }
  /** La cuenta de TikTok de ese destino (para su navegador y su sesión de Google). */
  const cuentaDe = (k: string) => posibleDe(k)?.cuenta?.id
  // Antes de que Google diga «el navegador no es seguro»: la página de la app vuelve al login de la red y Google va en
  // Edge, de donde la sesión pasa a la app (en `GET /api/redes`).
  const vigilados = new WeakMap<Page, string>()
  let yendoAGoogle = false
  function vigilar(page: Page, k: string) {
    if (vigilados.has(page)) return
    vigilados.set(page, k)
    page.on('framenavigated', (f) => f === page.mainFrame() && deGoogle(f.url()) && void aGoogle(page))
  }
  async function aGoogle(page: Page) {
    const k = vigilados.get(page)
    const login = k ? redDeLaApp(k)?.login : undefined
    const cuenta = k ? cuentaDe(k) : undefined
    if (!login || yendoAGoogle || enGoogle(cuenta)) return
    yendoAGoogle = true
    await sinAviso(page).then(() => page.goto(login, { waitUntil: 'commit' })).catch(() => {})
    await conGoogle(app, login, cuenta).catch((e) => console.error('redes: no pude abrir Edge para entrar con Google:', mensaje(e)))
    yendoAGoogle = false
  }
  // Lo que se está quitando de la nube: la cola no lo toma mientras tanto.
  const quitando = new Set<Publicacion>()
  // Las llamadas para escribir textos que están en marcha.
  let escribiendoTextos = 0
  // Lo que mandaste a programar («Programar los que faltan», «Reintentar»), por huella: cuando ya no trabaja ninguna cola,
  // se avisa una vez de cómo quedó (`acabar`). Lo que la cola sube sola, al entrar en el calendario de su red, no avisa.
  let tanda: Set<string> | null = null

  /** Guarda, y avisa a la interfaz: los videos de un estilo se vuelven a leer y la barra lateral sabe qué falló. */
  function guardar() {
    if (!roto) {
      mkdirSync(dirname(archivo), { recursive: true })
      guardarArchivo(archivo, JSON.stringify(datos, null, 1))
    }
    avisar({ type: 'redes', aviso: aviso() })
  }

  /** Lo que pide atención, para la barra lateral y Opciones → Redes. */
  function aviso(): AvisoRedes {
    const n = new Map<string, number>()
    const sumar = (cardId = '') => n.set(cardId, (n.get(cardId) ?? 0) + 1)
    const sinVideo: Publicacion[] = []
    for (const p of datos.publicaciones) {
      if (p.estado !== 'error' && p.estado !== 'cola' && p.estado !== 'subiendo') continue
      // Lo que se ve en los videos de su estilo, allí. De un archivo borrado o vuelto a exportar ya no hay nada que
      // arreglar, salvo si su video sigue en la nube: eso va a Opciones → Redes.
      const d = destinoDePub(p)
      if (d && publicacion(d, p.ruta) === p) {
        if (p.estado === 'error') sumar(p.cardId)
      } else if (sinDisco(p)) sinVideo.push(p)
    }
    const titulos = new Map(cards().map((c) => [c.id, c.title]))
    return { fallos: [...n].map(([cardId, n]) => ({ cardId, titulo: titulos.get(cardId) ?? cardId, n })), sinVideo, sinSesion: [...sinSesion].map((k) => destinoPublico(k)).filter((d): d is DestinoRed => !!d), ...(roto ? { roto } : {}) }
  }

  /** Cómo se ve un destino para la interfaz (`DestinoRed`), con el nombre de su cuenta si lo tiene. */
  function destinoPublico(k: string): DestinoRed | undefined {
    const d = destinoDe(k)
    if (!d) return undefined
    return { red: d.red.id, cuenta: d.cuenta?.id, nombre: d.cuenta?.nombre ?? undefined }
  }
  // Lo de cada estilo, sin lo que dejaron el automático (`auto`, `autoDesde`).
  const ajustes = (cardId: string): RedesDelEstilo => ({ tags: datos.estilos[cardId]?.tags ?? [] })
  /** La publicación es de ese destino: su red y, si la admite, su cuenta. */
  const esDel = (p: Publicacion, d: Destino) => p.red === d.red.id && (p.cuenta ?? null) === (d.cuenta?.id ?? null)
  /** El destino al que pertenece una publicación guardada (aunque su cuenta ya no exista). */
  function destinoDePub(p: Publicacion): Destino | undefined {
    const red = REDES.find((r) => r.id === p.red)
    if (!red) return undefined
    // La cuenta pudo quitarse: se reconstruye por su id para que la publicación siga siendo la suya.
    return { red, cuenta: p.cuenta ? (datos.tiktok.cuentas.find((c) => c.id === p.cuenta) ?? { id: p.cuenta, nombre: null }) : undefined }
  }
  /** Ya tuvo un intento en una red que guarda el video fuera (`enLaNube`): se reintenta o se quita sin el archivo. */
  const sinDisco = (p: Publicacion) => !!p.ref && !!REDES.find((r) => r.id === p.red)?.enLaNube

  /**
   * Lo que se hizo con un video en un destino. El video se reconoce por su contenido (`huella`): una copia en otra carpeta es
   * el mismo; otro archivo del mismo tamaño, o una versión nueva en la misma ruta, no (ver
   * `docs/adr/0002-publicar-en-redes-por-el-navegador.md`).
   */
  function publicacion(d: Destino, ruta: string) {
    const h = huella(ruta)
    return h ? datos.publicaciones.find((p) => esDel(p, d) && p.huella === h) : undefined
  }

  /**
   * El video ya está en todos los destinos conectados, y en ninguno (tampoco en uno desconectado) espera, sube o falló: su
   * archivo ya no hace falta. Lo descartado no lo pide.
   */
  function yaSalio(ruta: string) {
    const h = huella(ruta)
    const ps = h ? datos.publicaciones.filter((p) => p.huella === h) : []
    const ds = destinos()
    return !!ds.length && ds.every((d) => ps.some((p) => esDel(p, d) && SALIO.includes(p.estado))) && ps.every((p) => SALIO.includes(p.estado) || p.estado === 'descartado')
  }

  /**
   * Hay algo programado de otra versión de este archivo: se volvió a exportar en la misma ruta. Lo descartado no cuenta: no
   * está en la red, y la versión nueva es otro video, que no hereda el descarte.
   */
  function otraVersion(ruta: string) {
    const h = huella(ruta)
    return datos.publicaciones.some((p) => p.ruta === ruta && p.estado !== 'descartado' && p.huella !== h)
  }

  /**
   * El primer hueco libre del calendario del destino, desde ahora más el margen, sin los que ya tomó una tanda (`tomados`):
   * nunca deja uno vacío por delante.
   */
  function hueco(d: Destino, tomados = new Set<string>()): string {
    return huecos(ritmoDe(d), 1, [...tomados, ...ocupadas(d)], Date.now() + MARGEN)[0]
  }
  /** Las horas que ya tiene un destino, sin lo que falló (`sin`: lo que se va a mover). */
  const ocupadas = (d: Destino, sin = new Set<Publicacion>()) =>
    datos.publicaciones.filter((p) => esDel(p, d) && p.cuando && p.estado !== 'error' && !sin.has(p)).map((p) => p.cuando!)

  /**
   * «Pasar al ritmo nuevo»: lo que aún no sale y se puede mover (lo de la cola; y lo programado en una red que `mueve`, con
   * su hora aún lejos) va, en el mismo orden, a los primeros huecos del ritmo de ahora. Lo demás se queda donde está, y
   * cuenta como ocupado. Devuelve cada una con su hora nueva, y cuántas ya programadas no se pueden mover (`fijas`).
   * Con `d`, solo ese destino (cada cuenta tiene su ritmo); sin él, todos.
   */
  function reacomodo(d?: Destino) {
    const limite = Date.now() + MARGEN
    const cambios: { p: Publicacion; cuando: string }[] = []
    let fijas = 0
    for (const destino of d ? [d] : destinos()) {
      const suyas = datos.publicaciones.filter((p) => esDel(p, destino) && !quitando.has(p))
      const mueven = suyas.filter((p) => p.estado === 'cola' || (p.estado === 'programado' && destino.red.mueve && p.ref && p.cuando && enFecha(p.cuando) >= limite))
      fijas += suyas.filter((p) => p.estado === 'programado' && !destino.red.mueve && p.cuando && enFecha(p.cuando) >= limite).length
      mueven.sort((a, b) => (a.cuando ?? '9').localeCompare(b.cuando ?? '9'))
      const nuevas = huecos(ritmoDe(destino), mueven.length, ocupadas(destino, new Set(mueven)), limite)
      mueven.forEach((p, i) => p.cuando !== nuevas[i] && cambios.push({ p, cuando: nuevas[i] }))
    }
    return { cambios, fijas }
  }
  function estadoRitmo(d?: Destino): EstadoRitmo {
    const { cambios, fijas } = reacomodo(d)
    return { ritmo: d ? ritmoDe(d) : datos.ritmo, conectada: d ? true : destinos().length > 0, cambian: cambios.length, fijas }
  }

  /**
   * En qué orden van a los huecos los videos que mandaste juntos. Los de un episodio, en su orden (el episodio entero y
   * luego sus cortes 1, 2, 3…); y cada hueco, para el primero cuyo episodio no lleve ya `MISMO.cuantos` en `MISMO.dias`
   * (cuatro de Photoshop en tres días cansaron). Si todos los llevan, va el del episodio que menos lleva: no se deja un
   * hueco vacío.
   */
  function enOrden(d: Destino, bs: Borrador[]): { b: Borrador; cuando: string }[] {
    const episodios = [...new Set(bs.map((b) => carpetaDeVideo(b.ruta)))]
    const faltan = [...bs].sort((a, b) => episodios.indexOf(carpetaDeVideo(a.ruta)) - episodios.indexOf(carpetaDeVideo(b.ruta)) || a.ruta.localeCompare(b.ruta, 'es', { numeric: true }))
    const horas = datos.publicaciones.filter((p) => esDel(p, d) && p.cuando && p.estado !== 'error').map((p) => ({ carpeta: carpetaDeVideo(p.ruta), t: enFecha(p.cuando!) }))
    const salida: { b: Borrador; cuando: string }[] = []
    const ocupados = new Set<string>()
    while (faltan.length) {
      const cuando = hueco(d, ocupados)
      const t = enFecha(cuando)
      const cerca = faltan.map((b) => horas.filter((x) => x.carpeta === carpetaDeVideo(b.ruta) && Math.abs(x.t - t) < MISMO.dias * DIA).length)
      const i = cerca.findIndex((n) => n < MISMO.cuantos)
      const [b] = faltan.splice(i >= 0 ? i : cerca.indexOf(Math.min(...cerca)), 1)
      ocupados.add(cuando)
      horas.push({ carpeta: carpetaDeVideo(b.ruta), t })
      salida.push({ b, cuando })
    }
    return salida
  }

  // Si el video es vertical se pregunta una vez por archivo y versión.
  const formas = new Map<string, Promise<boolean>>()
  function vertical(ruta: string, t: number) {
    const clave = `${ruta}|${t}`
    if (!formas.has(clave))
      formas.set(
        clave,
        execFileP('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', ruta]).then(
          ({ stdout }) => {
            const [w, h] = stdout.trim().split(',').map(Number)
            return h > w
          },
          () => false
        )
      )
    return formas.get(clave)!
  }

  /**
   * El calendario de cada red conectada, de hoy al último día con algo: los videos de cada día, con su hora y su estado
   * (lo que espera en la cola ya tiene su hora; la interfaz sabe cuáles ya salieron), y el primer hueco libre, donde va el
   * siguiente que programes.
   */
  function calendario(): CalendarioRed[] {
    const hoy = fecha(new Date()).slice(0, 10)
    return destinos().map((d) => {
      const porDia = new Map<string, CalendarioRed['dias'][number]['videos']>()
      for (const p of datos.publicaciones)
        if (esDel(p, d) && p.cuando && p.cuando >= hoy && p.estado !== 'error' && p.estado !== 'descartado')
          porDia.set(p.cuando.slice(0, 10), [...(porDia.get(p.cuando.slice(0, 10)) ?? []), { cuando: p.cuando, estado: p.estado }])
      const ultimo = [...porDia.keys()].sort().pop()
      const dias: CalendarioRed['dias'] = []
      const ritmo = ritmoDe(d)
      for (const x = new Date(); ultimo; x.setDate(x.getDate() + 1)) {
        const dia = fecha(x).slice(0, 10)
        if (dia > ultimo) break
        // Los días que no tocan, solo si tienen algo (de un ritmo de antes).
        if (!tocaElDia(ritmo, dia) && !porDia.has(dia)) continue
        dias.push({ dia, videos: (porDia.get(dia) ?? []).sort((a, b) => a.cuando.localeCompare(b.cuando)) })
      }
      return { red: d.red.id, cuenta: d.cuenta?.id, nombre: d.cuenta?.nombre ?? undefined, porDia: ritmo.porDia, dias, siguiente: hueco(d) }
    })
  }

  async function verticales(videos: VideoHecho[]) {
    const si = await Promise.all(videos.map((v) => vertical(v.ruta, v.t)))
    return videos.filter((_, i) => si[i])
  }
  const verticalesDe = (card: Card) => verticales(videosDe(card, sessions))

  /**
   * Las marcas de redes de unos videos terminados, de la lista que ya tiene quien las pide: los videos de un estilo y «Mis
   * videos» (`GET /api/piezas`, en `server/etapas.ts`), que así no recorre el disco otra vez.
   */
  async function marcas(videos: VideoHecho[]): Promise<MarcasDeRedes> {
    // Sin esperar a la nube: si algo cambió, el aviso por el WebSocket hace que la vista lo vuelva a pedir.
    sincronizar().catch((err) => console.error('redes:', mensaje(err)))
    const suyos = await verticales(videos)
    const publicaciones: Record<string, Publicacion[]> = {}
    const otra: string[] = []
    for (const v of suyos) {
      // Una por destino: el mismo video puede ir a varias cuentas de TikTok.
      const ps = destinos().map((d) => publicacion(d, v.ruta)).filter((p): p is Publicacion => !!p)
      if (ps.length) publicaciones[v.ruta] = ps
      if (otraVersion(v.ruta)) otra.push(v.ruta)
    }
    return {
      verticales: suyos.map((v) => v.ruta),
      publicaciones,
      redes: [...new Set(destinos().map((d) => d.red.id))],
      destinos: destinos().map((d) => ({ red: d.red.id, cuenta: d.cuenta?.id, nombre: d.cuenta?.nombre ?? undefined })),
      otraVersion: otra,
      programados: suyos.filter((v) => yaSalio(v.ruta)).map((v) => v.ruta),
      enNavegador: datos.publicaciones.some((p) => p.estado === 'subiendo' && !!REDES.find((r) => r.id === p.red)?.login) || undefined,
      // La página de la cuenta que sube ahora (`redes:<cuenta>`; la principal es `redes`).
      hiloNavegador: (() => {
        const p = datos.publicaciones.find((x) => x.estado === 'subiendo' && x.cuenta && x.cuenta !== 'principal')
        return p ? `redes:${p.cuenta}` : undefined
      })(),
      calendario: calendario()
    }
  }

  /**
   * El texto de un video: el mismo que lleva en otra red; si no, uno que escribe el mejor agente disponible con lo que hay en su carpeta: el
   * guion, el plan de cortes, sus notas. Los hashtags fijos del estilo van primero.
   */
  async function borrador(card: Card, ruta: string): Promise<Borrador> {
    const a = ajustes(card.id)
    // Si ya va a otro destino, va el mismo texto: el video es el mismo.
    const h = huella(ruta)
    const otra = h ? datos.publicaciones.find((p) => p.huella === h && p.texto) : undefined
    if (otra) return { ruta, texto: otra.texto, tags: unirTags(a.tags, otra.tags) }
    const partes = ruta.split(`${sep}out${sep}`)
    const carpeta = partes.length > 1 ? partes[0] : dirname(ruta)
    // Primero lo que mejor dice de qué trata el video; luego lo demás, de lo más corto a lo más largo.
    const primero = ['short.json', 'shorts.json', 'redes.json', 'guion.md', 'shorts.md']
    const rango = (f: string) => (primero.includes(f) ? primero.indexOf(f) : primero.length)
    const textos = readdirSync(carpeta)
      .filter((f) => /\.(md|json|txt)$/.test(f) && !/^(package|package-lock|tsconfig|hermit)\.json$/.test(f))
      .map((f) => ({ f, n: tamano(join(carpeta, f)) }))
      .sort((x, y) => rango(x.f) - rango(y.f) || x.n - y.n)
    let contexto = ''
    for (const { f } of textos) {
      if (contexto.length > 30000) break
      contexto += `\n\n===== ${f} =====\n${readFileSync(join(carpeta, f), 'utf8').slice(0, 15000)}`
    }
    // Un `<nombre>-video.mp4` es una imagen pasada a video para las redes (`server/video-de-imagen.ts`): su texto habla
    // de lo que dice la imagen, no del movimiento.
    const deImagen = /-video\.mp4$/i.test(basename(ruta)) ? basename(ruta).replace(/-video\.mp4$/i, '') : undefined
    const prompt = [
      `Escribe la descripción de un video vertical para redes (TikTok, Shorts, Reels), en español de México, para el canal del usuario.`,
      deImagen
        ? `El video es \`${relative(carpeta, ruta).replaceAll('\\', '/')}\`: un video corto hecho de una sola imagen (la que está en su carpeta con el mismo nombre), del estilo «${card.title}». Abajo van los archivos de su carpeta: el \`encargo.md\` dice qué se pidió y el \`lista.json\`, el prompt de cada imagen; en las del estudio de Imágenes, un \`.txt\` con el prompt, el estilo y el modelo de esa imagen. La descripción habla de lo que dice la imagen, no del movimiento.`
        : `El video es \`${relative(carpeta, ruta).replaceAll('\\', '/')}\`, del estilo «${card.title}». Abajo van los archivos de su carpeta.`,
      `Si es uno de varios cortes de un episodio (por ejemplo \`out/redes/2-algo.mp4\`), habla solo de ese corte; \`out/el-diff-final.mp4\` (o \`out/redes/0-completo.mp4\`, en los de antes) es el episodio entero.`,
      ``,
      `- Una o dos frases cortas (menos de 200 caracteres) con el planteamiento y su giro completos, sin guardarte el giro para el video (en una noticia: quién prometió o hizo qué, y cómo le salió al revés). No inventes nada que no esté en los archivos.`,
      `- Que lo entienda alguien que no sigue la tecnología: nombra lo que la gente conoce (Photoshop, Call of Duty, ElevenLabs) y nada de jerga («DNS», «throughput», «prefijo»). Lo que mejor funcionó: «Pidió frenar a los hackers de IA que metieron patinetas en Call of Duty. El hacker era él.»`,
      `- Sin hashtags en el texto, sin emojis de relleno y sin «en este video».`,
      `- Aparte, de 2 a 4 hashtags del tema, sin # ni espacios (por ejemplo: IA, Claude, Photoshop).`,
      ``,
      `Responde solo con JSON: {"texto": "…", "tags": ["…"]}`,
      contexto
    ].join('\n')
    escribiendoTextos++
    try {
      const json = await escribir(prompt, carpeta)
      return { ruta, texto: json.texto.trim(), tags: unirTags(a.tags, json.tags ?? []) }
    } catch (e) {
      // Sin quien lo escriba, el video no se queda fuera: va vacío, para escribirlo a mano.
      return { ruta, texto: '', tags: unirTags(a.tags, []), aviso: mensaje(e) }
    } finally {
      escribiendoTextos--
    }
  }

  /**
   * Pone en la cola de una red un video con su texto, a la hora que le tocó (`enOrden`). Lo que ya estaba en esa red y
   * falló se cambia por este.
   */
  function encolar(card: Card, b: Borrador, d: Destino, cuando: string) {
    const previa = publicacion(d, b.ruta)
    if (previa) olvidar(previa)
    const tags = unirTags([], b.tags)
    const h = huella(b.ruta)
    // Con la `ref` del intento que falló: si había llegado a la red, el reintento lo encuentra en vez de duplicarlo.
    datos.publicaciones.push({ red: d.red.id, cuenta: d.cuenta?.id, cardId: card.id, ruta: b.ruta, huella: h, texto: b.texto.trim(), tags, cuando, estado: 'cola', t: Date.now(), ...(previa?.ref ? { ref: previa.ref } : {}) })
    ;(tanda ??= new Set()).add(h)
  }

  /** Borra el registro de una publicación, con su captura. */
  function olvidar(p: Publicacion) {
    soltarCaptura(p)
    datos.publicaciones.splice(datos.publicaciones.indexOf(p), 1)
  }

  /** Guarda lo que se veía en la página de la red al fallar (`data/redes/fallos/<fecha>.png`): el error lo enlaza. */
  function capturar(p: Publicacion, e: unknown) {
    soltarCaptura(p)
    const png = (e as { captura?: Buffer } | null)?.captura
    if (!png) return
    try {
      const d = new Date()
      const nombre = `${fecha(d).replace(/[ :]/g, '-')}-${dos(d.getSeconds())}.png`
      mkdirSync(fallos, { recursive: true })
      writeFileSync(join(fallos, nombre), png)
      p.captura = nombre
    } catch (err) {
      console.error('redes: no pude guardar la captura del fallo:', mensaje(err))
    }
  }
  function soltarCaptura(p: Publicacion) {
    if (p.captura) rmSync(join(fallos, p.captura), { force: true })
    delete p.captura
  }

  /** El siguiente de la cola de un destino: el primero cuya hora ya se puede programar en él. */
  function siguiente(d: Destino) {
    if (sinSesion.has(clave(d))) return
    for (const p of datos.publicaciones) {
      if (!esDel(p, d) || p.estado !== 'cola' || quitando.has(p)) continue
      // Una hora que ya pasó (o está por pasar) se cambia por el siguiente hueco libre.
      if (!p.cuando || enFecha(p.cuando) < Date.now() + MARGEN) p.cuando = hueco(d)
      if (!d.red.horizonteDias || enFecha(p.cuando) <= Date.now() + d.red.horizonteDias * DIA) return p
    }
  }

  // Las colas: un video a la vez en cada destino. En las del navegador, con un respiro entre uno y otro, como lo haría
  // una persona. Lo que aún no cabe en el horizonte de su red lo toma una vuelta posterior (cada pocos minutos, abajo).
  function seguir() {
    if (roto) return
    for (const d of destinos()) if (!trabajando.has(clave(d))) void cola(d)
  }
  async function cola(d: Destino) {
    const red = d.red
    const k = clave(d)
    const nav = navDe(d)
    trabajando.add(k)
    let subidos = 0
    let otraVuelta = false
    try {
      for (let p = siguiente(d); p; p = siguiente(d)) {
        // Lo que cambió desde que entró en la cola no se sube: su texto era de la otra versión, y puede estar a medio escribir.
        // Lo que ya está en la nube no necesita el archivo: si hay que subirlo otra vez, lo mira el módulo.
        if (!sinDisco(p) && huella(p.ruta) !== p.huella) {
          Object.assign(p, { estado: 'error', error: 'El video cambió (o ya no está) después de ponerlo en la cola: no se subió.', t: Date.now() })
          guardar()
          continue
        }
        const reintento = !!p.ref
        p.ref ??= randomUUID()
        p.estado = 'subiendo'
        subidos++
        guardar()
        try {
          const ya = await red.programar(nav, { ruta: p.ruta, huella: p.huella, texto: p.texto, tags: p.tags, cuando: p.cuando!, ref: p.ref, reintento })
          if (ya) p.cuando = ya.cuando
          p.estado = 'programado'
          delete p.error
          soltarCaptura(p)
          const card = cards().find((c) => c.id === p!.cardId)
          if (card) limpiar(card)
        } catch (e) {
          if (e instanceof SinSesion) {
            // No es un fallo del video: vuelve a la cola, y el destino espera a que la cuenta se vuelva a conectar.
            p.estado = 'cola'
            sinSesion.add(k)
          } else {
            p.estado = 'error'
            p.error = mensaje(e)
            capturar(p, e)
          }
        }
        p.t = Date.now()
        guardar()
        if (red.login && !sinSesion.has(k) && siguiente(d)) await pausa(20000 + Math.random() * 20000)
      }
      // Acabó: el navegador de la cuenta se cierra solo si nadie lo usa. Lo que entró en la cola mientras se cerraba, sigue.
      if (red.login && subidos) await soltar(d.cuenta?.id).catch((e) => console.error('redes: no pude cerrar el navegador:', mensaje(e)))
      otraVuelta = !!siguiente(d)
    } finally {
      trabajando.delete(k)
      if (otraVuelta) void cola(d)
      else acabar()
    }
  }

  /** Ya no trabaja ninguna cola: si mandaste algo a programar, avisa cómo quedó, por video (en todas sus redes). */
  function acabar() {
    if (trabajando.size || !tanda) return
    const acabo: TandaRedes = { bien: 0, fallaron: 0, esperan: 0, redes: [...new Set(destinos().map((d) => d.red.id))] }
    for (const h of tanda) {
      const ps = datos.publicaciones.filter((p) => p.huella === h)
      if (ps.some((p) => p.estado === 'error')) acabo.fallaron++
      else if (ps.some((p) => p.estado === 'cola' || p.estado === 'subiendo')) acabo.esperan++
      else if (ps.some((p) => SALIO.includes(p.estado))) acabo.bien++
    }
    tanda = null
    if (acabo.bien || acabo.fallaron || acabo.esperan) avisar({ type: 'redes', aviso: aviso(), acabo })
  }

  /**
   * Lo que la red hizo con lo programado: lo que ya salió pasa a «publicado», y lo que falló, a «Falló» con su error. Se
   * pregunta a lo más una vez por minuto, y solo a las redes que tienen algo programado.
   */
  let sincronizado = 0
  async function sincronizar() {
    if (roto || Date.now() - sincronizado < 60000) return
    sincronizado = Date.now()
    let cambio = false
    for (const r of REDES) {
      const programadas = datos.publicaciones.filter((p) => p.red === r.id && p.estado === 'programado' && p.ref)
      if (!r.estados || !programadas.length) continue
      const estados = await r.estados().catch(() => null)
      for (const p of programadas) {
        const e = estados?.[p.ref!]
        if (e) Object.assign(p, e, { t: Date.now() }), (cambio = true)
      }
    }
    if (cambio) guardar()
  }

  // Cada pocos minutos: las colas (lo que antes no cabía en el horizonte de su red) y lo que pasó en la nube, para que un
  // fallo se vea en la barra lateral aunque no estés mirando el estilo.
  setInterval(() => {
    if (roto) return
    seguir()
    sincronizar().catch((e) => console.error('redes:', mensaje(e)))
  }, 3 * 60000)

  /**
   * Libera espacio en las carpetas de video que ya salieron: cuando todos los videos verticales de una carpeta (de primer
   * nivel dentro del `cwd` de su estilo) están programados o publicados en todas las redes conectadas, borra de ella lo
   * que se rehace solo (`regenerables`). Nunca con un agente trabajando en ese estilo. Corre al programar y al arrancar,
   * una vuelta detrás de otra.
   */
  let limpieza = Promise.resolve()
  function limpiar(card: Card) {
    limpieza = limpieza.then(() => liberar(card)).catch((e) => console.error('redes: no pude liberar espacio:', mensaje(e)))
  }
  const mismaRuta = (a: string, b: string) => resolve(a).toLowerCase() === resolve(b).toLowerCase()
  const trabajaEn = (card: Card) => sessions.list().some((s) => (s.cardId === card.id || mismaRuta(s.cwd, card.cwd)) && (s.running || !!s.background?.length))
  /**
   * Un hilo de un estilo de video trabaja (o dejó algo en marcha) en la carpeta de ese archivo. Los de una card que no
   * produce videos («Nuevo estilo», «Artículo para Blogi») no cuentan: su carpeta no es la de ningún video.
   */
  function enUso(ruta: string) {
    const estilos = new Set(cards().filter(esDeVideo).map((c) => c.id))
    return sessions.list().some((s) => {
      const rel = relative(resolve(folderOf(s)), ruta)
      return estilos.has(s.cardId) && (s.running || !!s.background?.length) && !rel.startsWith('..') && !isAbsolute(rel)
    })
  }
  async function liberar(card: Card) {
    const ds = destinos()
    if (roto || !ds.length || !esDeVideo(card) || trabajaEn(card)) return
    const cwd = resolve(card.cwd)
    const carpetas = new Map<string, string[]>()
    for (const v of await verticalesDe(card)) {
      const rel = relative(cwd, v.ruta)
      if (rel.startsWith('..') || isAbsolute(rel) || !rel.includes(sep)) continue
      const carpeta = join(cwd, rel.split(sep)[0])
      carpetas.set(carpeta, [...(carpetas.get(carpeta) ?? []), v.ruta])
    }
    for (const [carpeta, videos] of carpetas) {
      if (!videos.every(yaSalio)) continue
      let bytes = 0
      const borradas: string[] = []
      for (const dir of regenerables(carpeta)) {
        const n = peso(dir)
        // Con un enlace dentro no se toca: podría llevar a algo que no se rehace. Y si alguien empezó a trabajar, se para.
        if (n === null) continue
        if (trabajaEn(card)) return
        await rm(dir, { recursive: true, force: true })
        bytes += n
        borradas.push(relative(carpeta, dir).replaceAll('\\', '/'))
      }
      if (borradas.length) console.log(`redes: liberé ${legible(bytes)} en ${carpeta} (${borradas.join(', ')}): ya salió en ${ds.map(nombreDestino).join(' y ')}.`)
    }
  }

  seguir()
  // Lo que ya estaba programado de antes.
  for (const card of cards()) limpiar(card)

  /** Si hay algo de redes a medias que un reinicio cortaría, por qué: «Reiniciar backend» espera a que termine. */
  function ocupado(): string | null {
    const p = datos.publicaciones.find((x) => x.estado === 'subiendo')
    if (p) {
      const d = destinoDePub(p)
      return `Se está subiendo un video a ${d ? nombreDestino(d) : p.red}. Espera a que termine.`
    }
    if (escribiendoTextos) return 'Un agente está escribiendo el texto de un video para redes. Espera a que termine.'
    if (enGoogle()) return 'Estás iniciando sesión con Google en Edge. Espera a que termine.'
    return null
  }

  /** Las rutas `/api/redes/…`. Devuelve si atendió la petición. */
  async function api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
    const path = url.pathname
    if (!path.startsWith('/api/redes')) return false
    const post = req.method === 'POST'

    // Lo que pide atención, para la barra lateral. También con redes.json dañado: eso es lo primero que hay que ver.
    if (path === '/api/redes/aviso' && !post) return json(res, 200, aviso())
    // La captura de un fallo, para verla desde su error. Solo sirve lo de `data/redes/fallos`.
    const f = /^\/api\/redes\/fallos\/([\w-]+\.png)$/.exec(path)
    if (f && !post) {
      const file = resolve(fallos, f[1])
      if (!file.startsWith(resolve(fallos) + sep)) return json(res, 403, { error: 'Fuera de la carpeta' })
      return servir(req, res, file)
    }
    if (roto) return json(res, 500, { error: roto })
    // El calendario de cada red conectada, para Opciones → Redes.
    if (path === '/api/redes/calendario' && !post) return json(res, 200, calendario())

    // Las redes, con sus cuentas. Las que van por su API se miran siempre; las del navegador, si está abierto el
    // navegador de esa cuenta (si no, vale la última que se vio). El de la app siempre lo está.
    if (path === '/api/redes' && !post) {
      const todos = posibles()
      // Entraste con Google en Edge para una cuenta: su sesión pasa a la app, y Edge se cierra.
      for (const d of todos) {
        const cuenta = d.cuenta?.id
        if (!d.red.login || !enGoogle(cuenta)) continue
        const s = await d.red.cuenta(async () => contextoDeGoogle(cuenta)).catch(() => null)
        if (s?.cuenta && (sinSesion.has(clave(d)) || s.cuenta !== (d.cuenta ? d.cuenta.nombre : datos.cuentas[d.red.id])))
          await pasarDeEdge(app, d.red.login, cuenta).catch((e) => console.error('redes: no pude pasar la sesión de Edge a la app:', mensaje(e)))
      }
      const sesiones = new Map<string, Sesion>()
      for (const d of todos) {
        const k = clave(d)
        if (d.red.login && !(await abierto(app, d.cuenta?.id))) continue
        const s = await d.red.cuenta(navDe(d)).catch(() => null)
        if (!s) continue
        sesiones.set(k, s)
        if (s.cuenta) {
          // Volvió la sesión: su cola sigue. El nombre es el último que se vio (con la sesión caída se conserva).
          sinSesion.delete(k)
          if (d.cuenta) d.cuenta.nombre = s.cuenta
          else datos.cuentas[d.red.id] = s.cuenta
        } else if (d.red.login) {
          // Una cuenta del navegador que tenía sesión y ya no, la perdió. Al volver, su cola sigue.
          if (d.cuenta ? d.cuenta.nombre : datos.cuentas[d.red.id]) sinSesion.add(k)
          if (!d.cuenta) datos.cuentas[d.red.id] = null
        }
      }
      guardar()
      seguir()
      // Si la página de la app de una cuenta ya está en Google (el servidor se reinició mientras conectabas), se lleva a Edge.
      for (const d of todos) {
        if (!d.red.login || !deLaApp(d.cuenta?.id)) continue
        const pagina = (await navegador(app, undefined, d.cuenta?.id).catch(() => null))?.pages()[0]
        if (!pagina) continue
        vigilar(pagina, clave(d))
        if (deGoogle(pagina.url())) void aGoogle(pagina)
      }
      // En la app, mirar la sesión no abre nada: después se suelta cada navegador de cuenta que no sube ni inicia sesión.
      await desconectarMarcadas((k) => {
        const clave2 = k ? `tiktok:${k}` : 'tiktok:principal'
        return !trabajando.has(clave2) && !iniciando.has(clave2)
      })
      return json(
        res,
        200,
        REDES.map((r): Red => {
          if (r.login) {
            const cuentas = datos.tiktok.cuentas.map((c): CuentaRed => ({
              id: c.id,
              nombre: c.nombre,
              ritmo: c.ritmo,
              sinSesion: sinSesion.has(`tiktok:${c.id}`) || undefined,
              iniciando: iniciando.has(`tiktok:${c.id}`) || undefined,
              enEdge: enGoogle(c.id) || undefined
            }))
            return { id: r.id, nombre: r.nombre, cuenta: null, cuentas, ritmo: datos.ritmo, token: false, sinSesion: cuentas.some((c) => c.sinSesion) || undefined, pagina: r.abrir?.nombre }
          }
          const k = r.id
          return {
            id: r.id,
            nombre: r.nombre,
            cuenta: datos.cuentas[r.id] ?? null,
            ritmo: datos.ritmo,
            token: !!r.token,
            sinSesion: sinSesion.has(k) || undefined,
            sinNube: (r.enLaNube && !hayNube()) || undefined,
            caduca: sesiones.get(k)?.caduca,
            renovacion: sesiones.get(k)?.renovacion
          }
        })
      )
    }

    // Montar la nube en tu cuenta de Cloudflare, con un token tuyo.
    if (path === '/api/redes/nube' && post) {
      const { token } = await body<{ token?: string }>(req)
      if (!token?.trim()) return json(res, 400, { error: 'Pega el token de Cloudflare.' })
      try {
        return json(res, 200, { url: await montarNube(token) })
      } catch (err) {
        return json(res, 400, { error: mensaje(err) })
      }
    }

    // Las cuentas de una red que admite varias (TikTok): se añade una para conectarla, y se quita con las suyas.
    if (path === '/api/redes/cuentas' && post) {
      const { red: rid } = await body<{ red?: RedId }>(req)
      const red = REDES.find((x) => x.id === rid)
      if (!red?.login) return json(res, 400, { error: 'Esa red no admite varias cuentas.' })
      const cuenta: Cuenta = { id: `c${datos.tiktok.proxima++}`, nombre: null }
      datos.tiktok.cuentas.push(cuenta)
      guardar()
      return json(res, 200, { cuenta: { id: cuenta.id, nombre: null } })
    }
    const quitar = /^\/api\/redes\/cuentas\/(\w+)\/(\w+)$/.exec(path)
    if (quitar && post) {
      const [rid, cid] = [quitar[1], quitar[2]]
      const red = REDES.find((x) => x.id === rid)
      const cuenta = red?.login && datos.tiktok.cuentas.find((c) => c.id === cid)
      if (!red?.login || !cuenta) return json(res, 404, { error: 'Esa cuenta no existe.' })
      const k = `tiktok:${cuenta.id}`
      // Lo que nunca llegó a la red se olvida; lo que se estaba subiendo queda en error (pudo llegar); lo demás, historial.
      for (const p of [...datos.publicaciones]) {
        if (p.red !== rid || p.cuenta !== cuenta.id) continue
        if (p.estado === 'cola') olvidar(p)
        else if (p.estado === 'subiendo') Object.assign(p, { estado: 'error', error: 'Se quitó la cuenta mientras se subía: revisa en TikTok si quedó.', t: Date.now() })
      }
      datos.tiktok.cuentas.splice(datos.tiktok.cuentas.indexOf(cuenta), 1)
      trabajando.delete(k)
      iniciando.delete(k)
      sinSesion.delete(k)
      await soltar(cuenta.id).catch(() => {})
      await desconectar(cuenta.id).catch(() => {})
      guardar()
      seguir()
      return json(res, 200, { ok: true })
    }

    const r = /^\/api\/redes\/(\w+)\/(conectar|soltar|token|abrir)$/.exec(path)
    const red = r && REDES.find((x) => x.id === r[1])
    const que = r?.[2]
    if (red?.token && post && que === 'token') {
      const { token } = await body<{ token: string | null }>(req)
      try {
        datos.cuentas[red.id] = await red.token(token?.trim() || null)
      } catch (err) {
        return json(res, 400, { error: mensaje(err) })
      }
      guardar()
      seguir()
      return json(res, 200, { cuenta: datos.cuentas[red.id] })
    }
    // La cuenta de TikTok de la petición (las de una red con varias), o la primera; si no hay ninguna, la principal.
    const cuentaPedida = async () => {
      const b = await body<{ cuenta?: string }>(req).catch(() => null)
      let cid = b?.cuenta ?? datos.tiktok.cuentas[0]?.id
      if (!cid) {
        cid = 'principal'
        if (!datos.tiktok.cuentas.some((c) => c.id === cid)) {
          datos.tiktok.cuentas.push({ id: cid, nombre: null })
          datos.tiktok.proxima = Math.max(datos.tiktok.proxima, 2)
          guardar()
        }
      }
      return cid
    }
    if (red?.login && post && que === 'conectar') {
      const cid = await cuentaPedida()
      const k = `tiktok:${cid}`
      const login = red.login
      const ctx = await navegador(app, login, cid)
      if (!ctx.pages().some((p) => p.url().startsWith(login))) await (await pestana(ctx)).goto(login, { waitUntil: 'commit' })
      if (deLaApp(cid)) {
        iniciando.add(k)
        vigilar(await pestana(ctx), k)
      }
      return json(res, 200, { ok: true, enLaApp: deLaApp(cid), cuenta: cid })
    }
    // Acabaste de conectarla en el navegador de la app: se suelta, salvo si está subiendo algo.
    if (red?.login && post && que === 'soltar') {
      const id = await cuentaPedida()
      const k = `tiktok:${id}`
      iniciando.delete(k)
      if (deLaApp(id) && !trabajando.has(k)) await navegador(app, undefined, id).then(() => soltar(id), () => {})
      return json(res, 200, { ok: true })
    }
    // La página de gestión de la red (TikTok Studio), en el navegador de esa cuenta: para corregir a mano lo programado.
    if (red?.abrir && post && que === 'abrir') {
      const cid = await cuentaPedida()
      const page = await pestana(await navegador(app, red.abrir.url, cid))
      await page.goto(red.abrir.url, { waitUntil: 'domcontentloaded' }).catch(() => {})
      return json(res, 200, { ok: true, enLaApp: deLaApp(cid), cuenta: cid })
    }

    const e = /^\/api\/redes\/estilos\/([\w-]+)$/.exec(path)
    const card = e && cards().find((c) => c.id === e[1])
    if (e && !card) return json(res, 404, { error: 'No existe ese estilo' })
    if (card && !post) return json(res, 200, { ajustes: ajustes(card.id), ...(await marcas(videosDe(card, sessions))) } satisfies RedesEstilo)
    if (card && post) {
      const cambio = await body<Partial<RedesDelEstilo>>(req)
      const a = ajustes(card.id)
      datos.estilos[card.id] = { tags: cambio.tags ? unirTags(cambio.tags, []) : a.tags }
      guardar()
      return json(res, 200, datos.estilos[card.id])
    }

    // El ritmo, en «Mis videos»: el de la red (`datos.ritmo`) o el de una cuenta (`?d=tiktok:c2`). Guardarlo vale para lo
    // que programes después; lo que ya tiene hora se mueve solo con «Pasar al ritmo nuevo» (`reacomodar`), que es aparte
    // para que sea a propósito.
    const destinoDePeticion = (dk?: string | null) => (dk ? posibleDe(dk) : undefined)
    if (path === '/api/redes/ritmo' && !post) return json(res, 200, estadoRitmo(destinoDePeticion(url.searchParams.get('d'))))
    if (path === '/api/redes/ritmo' && post) {
      const { d: dk, ...cambio } = await body<Partial<Ritmo> & { d?: string }>(req)
      const destino = destinoDePeticion(dk)
      if (dk && !destino) return json(res, 404, { error: 'Ese destino no existe.' })
      try {
        const ritmo = validarRitmo(cambio, destino ? ritmoDe(destino) : datos.ritmo)
        if (destino?.cuenta) destino.cuenta.ritmo = ritmo
        else datos.ritmo = ritmo
      } catch (err) {
        return json(res, 400, { error: mensaje(err) })
      }
      guardar()
      return json(res, 200, estadoRitmo(destino))
    }
    // Lo programado que ya está en la red (Instagram) vuelve a la cola con su `ref`: la cola le cambia la hora allí.
    if (path === '/api/redes/reacomodar' && post) {
      const { d: dk } = await body<{ d?: string }>(req)
      const destino = destinoDePeticion(dk)
      if (dk && !destino) return json(res, 404, { error: 'Ese destino no existe.' })
      const { cambios } = reacomodo(destino)
      for (const { p, cuando } of cambios) Object.assign(p, { cuando, estado: 'cola', t: Date.now() })
      guardar()
      seguir()
      return json(res, 200, { ...estadoRitmo(destino), movidas: cambios.length })
    }

    // Los textos que propone el agente, para revisarlos antes de programar.
    if (path === '/api/redes/borradores' && post) {
      const { cardId, rutas } = await body<{ cardId: string; rutas: string[] }>(req)
      const card = cards().find((c) => c.id === cardId)
      if (!card) return json(res, 404, { error: 'No existe ese estilo' })
      const validas = new Set(videosDe(card, sessions).map((v) => v.ruta))
      const salida: (Borrador | { ruta: string; error: string })[] = []
      // De tres en tres, para no tardar uno por uno.
      for (let i = 0; i < rutas.length; i += 3)
        salida.push(
          ...(await Promise.all(
            rutas.slice(i, i + 3).map((ruta) => (validas.has(ruta) ? borrador(card, ruta) : Promise.reject(new Error('No es un video de este estilo'))).catch((err) => ({ ruta, error: mensaje(err) })))
          ))
        )
      return json(res, 200, salida)
    }

    if (path === '/api/redes/programar' && post) {
      const { cardId, borradores } = await body<{ cardId: string; borradores: Borrador[] }>(req)
      const card = cards().find((c) => c.id === cardId)
      if (!card) return json(res, 404, { error: 'No existe ese estilo' })
      const todos = destinos()
      if (!todos.length) return json(res, 400, { error: 'Conecta una red en Opciones antes de programar.' })
      const validas = new Set(videosDe(card, sessions).map((v) => v.ruta))
      const buenos = borradores.filter((b) => validas.has(b.ruta) && b.texto.trim())
      // Los destinos de cada video: los que marcó, o todos los conectados si no dijo.
      const destinosDe = (b: Borrador) => (b.destinos?.length ? b.destinos.map((k) => destinoDe(k)).filter((d): d is Destino => !!d) : todos)
      for (const d of todos) {
        // Por llave, no por objeto: `destinosDe` arma destinos nuevos en cada llamada y `includes` nunca los igualaría.
        const suyos = buenos.filter((b) => destinosDe(b).some((x) => clave(x) === clave(d)))
        // Solo lo que no está en ese destino, o falló: lo que descartaste no vuelve.
        const faltan = suyos.filter((b) => {
          const previa = publicacion(d, b.ruta)
          return !previa || previa.estado === 'error'
        })
        for (const { b, cuando } of enOrden(d, faltan)) encolar(card, b, d, cuando)
      }
      guardar()
      seguir()
      return json(res, 200, { ok: true })
    }

    // «Eliminar los que ya se programaron», en «Mis videos»: esos archivos van a la Papelera; en las redes no cambia nada.
    // Solo videos terminados de un estilo que ya salieron, y no los de una carpeta donde trabaja un agente.
    if (path === '/api/redes/eliminar' && post) {
      const { rutas } = await body<{ rutas: string[] }>(req)
      const videos = new Set(cards().flatMap((c) => (esDeVideo(c) ? videosDe(c, sessions).map((v) => v.ruta) : [])))
      const listas = rutas.filter((r) => videos.has(r) && yaSalio(r) && !enUso(r))
      const siguen = await aLaPapelera(listas)
      avisar({ type: 'redes', aviso: aviso() })
      return json(res, 200, { borrados: listas.length - siguen.length, quedan: rutas.length - listas.length + siguen.length })
    }

    // Una que falló vuelve a la cola, con hueco nuevo. Una que espera en la cola, o que falló, se puede quitar: queda
    // descartada, con su huella, para que «Programar los que faltan» no la vuelva a proponer. Deshacerlo es olvidarla:
    // vuelve a faltar en esa red.
    const q = /^\/api\/redes\/(reintentar|quitar|deshacer)$/.exec(path)
    if (q && post) {
      const { ruta, red, cuenta, ref } = await body<{ ruta: string; red: RedId; cuenta?: string; ref?: string }>(req)
      // Sin `cuenta` (el CLI, por `ref`) vale cualquiera de la red: el `ref` es único. Con ella, solo la suya.
      const deLaCuenta = (x: Publicacion) => cuenta === undefined || (x.cuenta ?? null) === (cuenta ?? null)
      // Con `ref`, esa publicación aunque su archivo ya no esté; sin ella, la del video que hay ahora en ese destino.
      const p = ref
        ? datos.publicaciones.find((x) => x.red === red && deLaCuenta(x) && x.ref === ref)
        : (() => {
            const h = huella(ruta)
            return h ? datos.publicaciones.find((x) => x.red === red && deLaCuenta(x) && x.huella === h) : undefined
          })()
      if (q[1] === 'deshacer') {
        if (p?.estado !== 'descartado') return json(res, 404, { error: 'Ese video no está descartado' })
        olvidar(p)
        guardar()
        return json(res, 200, { ok: true })
      }
      if (!p || (p.estado !== 'error' && p.estado !== 'cola') || quitando.has(p)) return json(res, 404, { error: 'Ese video no está en la cola ni falló' })
      if (q[1] === 'quitar') {
        // Lo que ya llegó a la red se quita también de ahí antes de olvidar su `ref`. Si no se puede, se queda para reintentarlo.
        const modulo = REDES.find((x) => x.id === p.red)!
        if (p.ref && modulo.quitar) {
          quitando.add(p)
          try {
            await modulo.quitar(p.ref)
          } catch (err) {
            return json(res, 502, { error: `No pude quitarlo de ${modulo.nombre}: ${mensaje(err)}` })
          } finally {
            quitando.delete(p)
          }
        }
        // Sin hora, para que su hueco quede libre.
        soltarCaptura(p)
        Object.assign(p, { estado: 'descartado', cuando: undefined, ref: undefined, error: undefined, t: Date.now() })
      } else {
        const d = destinoDePub(p)
        // La cuenta pudo quitarse: reintentarla la dejaría en una cola que ya no existe.
        if (d?.cuenta && !datos.tiktok.cuentas.some((c) => c.id === d.cuenta!.id)) return json(res, 404, { error: 'Esa cuenta ya no existe.' })
        Object.assign(p, { estado: 'cola', cuando: d ? hueco(d) : undefined, error: undefined, t: Date.now() })
        ;(tanda ??= new Set()).add(p.huella)
      }
      guardar()
      seguir()
      return json(res, 200, { ok: true })
    }

    return false
  }

  // Para «Mis videos». Con redes.json dañado, ninguna: todo saldría «Sin programar».
  // `rutasEnCola`: los videos que esperan subirse o se suben, para no borrarlos con su hilo (`server/borrar-hilo.ts`).
  return { api, ocupado, rutasEnCola: () => datos.publicaciones.filter((p) => p.estado === 'cola' || p.estado === 'subiendo').map((p) => p.ruta), marcas: async (videos: VideoHecho[]) => (roto ? undefined : marcas(videos)) }
}

function tamano(ruta: string) {
  try {
    return statSync(ruta).size
  } catch {
    return -1
  }
}

/**
 * Lo que se rehace solo en una carpeta de video, y nada más: `out/partes` y `out/redes/partes` (los tramos del episodio
 * y de los cortes de El Diff, que `final.py` y `redes.py` vuelven a hacer si faltan) y cada `_bundle_rev` dentro de
 * `out` (el bundle de las revisiones de los episodios de antes). Ni la carpeta ni su `out` pueden ser un enlace, y
 * dentro no se sigue ninguno.
 */
function regenerables(carpeta: string): string[] {
  const out = join(carpeta, 'out')
  const hallados: string[] = []
  const mirar = (dir: string) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      // Un enlace (en Windows, también una junction) no cuenta como carpeta: ni se mira dentro ni se borra.
      if (!d.isDirectory()) continue
      const ruta = join(dir, d.name)
      if (d.name === '_bundle_rev' || (d.name === 'partes' && (dir === out || dir === join(out, 'redes')))) hallados.push(ruta)
      else if (d.name !== 'node_modules') mirar(ruta)
    }
  }
  try {
    if (lstatSync(carpeta).isDirectory() && lstatSync(out).isDirectory()) mirar(out)
  } catch {
    return []
  }
  return hallados
}

/** Lo que pesan los archivos de una carpeta, o `null` si dentro hay un enlace. */
function peso(dir: string): number | null {
  let n = 0
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (d.isSymbolicLink()) return null
    const p = d.isDirectory() ? peso(join(dir, d.name)) : statSync(join(dir, d.name)).size
    if (p === null) return null
    n += p
  }
  return n
}

/** `1288490188` → `1,2 GB`. */
const legible = (bytes: number) => (bytes >= 2 ** 30 ? `${(bytes / 2 ** 30).toFixed(1).replace('.', ',')} GB` : `${Math.round(bytes / 2 ** 20)} MB`)

/** Junta hashtags sin repetir (sin importar mayúsculas), en orden: primero los fijos. */
function unirTags(fijos: string[], otros: string[]) {
  const vistos = new Set<string>()
  return [...fijos, ...otros].map(limpiarTag).filter((t) => t && !vistos.has(t.toLowerCase()) && vistos.add(t.toLowerCase()))
}
