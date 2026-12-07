import { execFile } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { promisify } from 'node:util'

const execFileP = promisify(execFile)

/**
 * El video de una imagen para las redes: `<nombre>-video.mp4`, junto a ella en su carpeta. Es un video de 6 s con un
 * acercamiento suave (Ken Burns), del mismo tamaño que la imagen (como máximo 1080×1920, nunca lo corta): entra en la
 * misma cola que los videos —TikTok y los Reels de Instagram no publican fotos— y en «Mis videos» se programa igual.
 * La imagen sigue siendo la pieza; el mp4 es solo su versión para publicar.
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

/**
 * Pasa una imagen a video (6 s, 30 fps, acercamiento suave del 12 % como máximo, mismo encuadre). Sin `salida`, queda en
 * `<nombre>-video.mp4` junto a la imagen; con ella, en esa ruta (así las del estudio de Imágenes caen en su propia
 * carpeta de videos). Si ya hay uno se rehace: es lo que se pide al pulsarlo. Devuelve la ruta del mp4.
 */
export async function imagenAVideo(rutaImagen: string, salida = videoDe(rutaImagen)): Promise<string> {
  const medida = (await tamano(rutaImagen)) ?? { w: 1024, h: 1024 }
  // Que quepa en 1080×1920 sin cortar el encuadre; nunca más de 2× (una imagen chica no se estira de más).
  const escala = Math.min(1080 / medida.w, 1920 / medida.h, 2)
  const w = par(medida.w * escala)
  const h = par(medida.h * escala)
  await execFileP('ffmpeg', [
    '-nostdin',
    '-v',
    'error',
    '-y',
    '-i',
    rutaImagen,
    '-vf',
    // El doble de tamaño para que el acercamiento no se vea con bordes; `s=` es el tamaño final.
    `scale=${w * 2}:${h * 2},zoompan=z='min(1+0.0007*on,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=180:s=${w}x${h}:fps=30,format=yuv420p`,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '20',
    '-an',
    '-movflags',
    '+faststart',
    salida
  ])
  return salida
}
