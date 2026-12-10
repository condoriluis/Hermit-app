import { execFile } from 'node:child_process'
import { existsSync, statSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join } from 'node:path'
import { promisify } from 'node:util'
import { carpetaSkill } from './skills.ts'

const execFileP = promisify(execFile)

/**
 * El video de una imagen para las redes: `<nombre>-video.mp4`, junto a ella en su carpeta. Es un video de 6 s con un
 * movimiento suave (acercamiento o alejamiento con paneo leve, con easing — no el zoom lineal de antes), del mismo
 * tamaño que la imagen (como máximo 1080×1920, nunca lo corta) y con una cama de música sintetizada debajo
 * (`musica.py` de video-base, una semilla distinta por imagen; si no se puede generar, el video sale sin sonido).
 * Entra en la misma cola que los videos —TikTok y los Reels de Instagram no publican fotos— y en «Mis videos» se
 * programa igual. La imagen sigue siendo la pieza; el mp4 es solo su versión para publicar.
 */

/** La ruta del video de una imagen: `<carpeta>/<nombre>-video.mp4`. */
export const videoDe = (rutaImagen: string) => join(dirname(rutaImagen), `${basename(rutaImagen, extname(rutaImagen))}-video.mp4`)

/** La imagen de un video derivado: `foto-video.mp4` → `foto.png` (o .jpg/.jpeg/.webp), si está en su misma carpeta. */
export function imagenDe(video: string): string | undefined {
  const m = /^(.*)-video\.mp4$/i.exec(basename(video))
  if (!m) return undefined
  const dir = dirname(video)
  for (const ext of ['.png', '.jpg', '.jpeg', '.webp']) {
    const candidata = join(dir, m[1] + ext)
    if (existsSync(candidata)) return candidata
  }
  return undefined
}

/**
 * El video de la imagen, si existe y no quedó viejo: si la imagen es más nueva que el mp4 (se regeneró), el video es de
 * la versión anterior y no cuenta — hay que volver a pasarlo.
 */
export function videoListo(rutaImagen: string): string | undefined {
  const video = videoDe(rutaImagen)
  try {
    return statSync(video).mtimeMs >= statSync(rutaImagen).mtimeMs ? video : undefined
  } catch {
    return undefined
  }
}

/** El tamaño del video, leído del stream de vídeo (como `vertical` en redes). `undefined` si no se pudo. */
async function tamano(ruta: string): Promise<{ w: number; h: number } | undefined> {
  try {
    const { stdout } = await execFileP('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', ruta])
    const [w, h] = stdout.trim().split(',').map(Number)
    return w > 0 && h > 0 ? { w, h } : undefined
  } catch {
    return undefined
  }
}

const par = (n: number) => Math.max(2, Math.round(n / 2) * 2)

/* ---------- El movimiento: 6 s a 30 fps con easing y variedad por imagen ---------- */

const SEGUNDOS = 6
const FPS = 30
const CUADROS = SEGUNDOS * FPS
/** `on` del zoompan va de 0 a CUADROS-1; T la lleva a 0→1 para el easing. */
const T = `on/${CUADROS - 1}`
/** Smoothstep: el movimiento arranca y frena suave, no a velocidad constante como el zoom lineal de antes. */
const SUAVE = `(${T})*(${T})*(3-2*(${T}))`

interface Modo {
  /** Zoom al primer cuadro y al último (1 = encuadre entero). */
  z0: number
  z1: number
  /** Paneo en diagonal: fracción del espacio libre que recorre durante el clip (0 = quieto). */
  px: number
  py: number
}
/** Cuatro modos: acercar, alejar y dos paneos en diagonal. El hash del nombre elige, así dos videos seguidos no se sienten iguales. */
const MODOS: Modo[] = [
  { z0: 1, z1: 1.15, px: 0, py: 0 },
  { z0: 1.15, z1: 1, px: 0, py: 0 },
  { z0: 1, z1: 1.15, px: 0.6, py: -0.35 },
  { z0: 1.15, z1: 1, px: -0.55, py: 0.45 },
]

/** Hash estable del nombre del archivo: elige el modo y la semilla de la música (el mismo video sale igual). */
function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** El filtro de movimiento: escala al doble (para que el zoom no muestre bordes), zoompan con easing y paneo, grano y viñeta. */
function filtroVideo(w: number, h: number, modo: Modo): string {
  const z = `(${modo.z0}+(${modo.z1}-${modo.z0})*${SUAVE})`
  // x/y son la esquina del recuadro dentro de la imagen: centrado más el paneo, que crece con el espacio libre.
  const libreX = `(iw-iw/(${z}))`
  const libreY = `(ih-ih/(${z}))`
  const x = `${libreX}/2+${libreX}*${modo.px}*((${T})-0.5)`
  const y = `${libreY}/2+${libreY}*${modo.py}*((${T})-0.5)`
  return [
    `scale=${w * 2}:${h * 2}`,
    `zoompan=z='${z}':x='${x}':y='${y}':d=${CUADROS}:s=${w}x${h}:fps=${FPS}`,
    'noise=alls=5:allf=t',
    'vignette',
    'format=yuv420p',
  ].join(',')
}

/* ---------- La música: una cama sintetizada de 6 s, distinta por imagen ---------- */

const PYTHONES = ['python', 'py']

/** Genera `segundos` de música sintetizada en `salida`: primero la cama de clip (`cama.py`, una pieza que suena
 *  sola, con el humor que elige la semilla) y, si no se puede, la cama genérica de `musica.py`. `undefined` si
 *  ninguna de las dos corrió (sin Python o sin numpy/scipy: el video sale sin música). */
async function musica(segundos: number, salida: string, semilla: number): Promise<string | undefined> {
  const base = carpetaSkill('video-base')
  const scripts = base && join(base, 'scripts')
  if (!scripts || !existsSync(scripts)) return undefined
  for (const [script, extra] of [
    [join(scripts, 'cama.py'), ['--semilla', String(semilla)]],
    [join(scripts, 'musica.py'), ['--semilla', String(semilla)]],
  ] as const) {
    if (!existsSync(script)) continue
    for (const py of PYTHONES) {
      try {
        await execFileP(py, ['-B', '-X', 'utf8', script, String(segundos), salida, ...extra], { timeout: 90_000 })
        return existsSync(salida) ? salida : undefined
      } catch {
        // Sin ese Python (o sin numpy/scipy): se prueba el siguiente; si ninguno sirve, el video sale sin música.
      }
    }
  }
  return undefined
}

/**
 * Pasa una imagen a video (6 s, 30 fps, movimiento con easing —acercar, alejar o paneo en diagonal según el
 * nombre—, grano y viñeta, y música sintetizada suave debajo). Sin `salida`, queda en `<nombre>-video.mp4` junto a
 * la imagen; con ella, en esa ruta (así las del estudio de Imágenes caen en su propia carpeta de videos). Si ya hay
 * uno se rehace: es lo que se pide al pulsarlo. Devuelve la ruta del mp4.
 */
export async function imagenAVideo(rutaImagen: string, salida = videoDe(rutaImagen)): Promise<string> {
  const medida = (await tamano(rutaImagen)) ?? { w: 1024, h: 1024 }
  // Que quepa en 1080×1920 sin cortar el encuadre; nunca más de 2× (una imagen chica no se estira de más).
  const escala = Math.min(1080 / medida.w, 1920 / medida.h, 2)
  const w = par(medida.w * escala)
  const h = par(medida.h * escala)

  const semilla = hash(basename(rutaImagen))
  const modo = MODOS[semilla % MODOS.length]
  const pista = join(tmpdir(), `hermit-musica-${process.pid}-${semilla}.wav`)
  const args = ['-nostdin', '-v', 'error', '-y', '-i', rutaImagen]

  let conMusica = false
  const wav = await musica(SEGUNDOS, pista, semilla)
  if (wav) {
    conMusica = true
    args.push('-i', wav)
    args.push(
      '-filter_complex',
      `[0:v]${filtroVideo(w, h, modo)}[v];` +
        `[1:a]afade=t=in:st=0:d=0.4,afade=t=out:st=${SEGUNDOS - 0.5}:d=0.5,loudnorm=I=-14:TP=-1.5:LRA=11[a]`,
      '-map',
      '[v]',
      '-map',
      '[a]'
    )
  } else {
    args.push('-vf', filtroVideo(w, h, modo), '-an')
  }

  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20')
  if (conMusica) args.push('-c:a', 'aac', '-b:a', '128k')
  args.push('-movflags', '+faststart', conMusica ? '-shortest' : '', salida)
  try {
    await execFileP('ffmpeg', args.filter((a) => a !== ''))
  } finally {
    try {
      unlinkSync(pista)
    } catch {
      // El wav puede no existir si la música no se generó.
    }
  }
  return salida
}
