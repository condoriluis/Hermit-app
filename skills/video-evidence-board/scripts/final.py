"""
El video terminado: renderiza una sola vez, lo comprueba y mide su ritmo. Lo corre hacer.py, después de la voz.

    python -B <skill>/scripts/final.py      (desde la raíz del proyecto)

En orden:
1. Renderiza con Remotion (render.cjs, que codifica mientras dibuja) directo a out/<carpeta>.mp4, que es lo que busca
   la etapa «Video» de Hermit: H.264 crf 14 (preset veryfast), yuv420p y bt709. El 3D va con la tarjeta de video
   (ANGLE); si va por software, render.cjs lo avisa.
   Si el proyecto tiene src/datos/musica.json (nuevo.py --musica, por la línea `Música: de fondo`), le pone música
   bajo la voz sin tocar la imagen (musica.py de video-base): la sintetizada o, con `{"pista": "<ruta>"}`, la del
   usuario.
2. Pasa comprobar.mjs de video-base: tamaño, fps, sonoridad, pico, negros, arranque. Si algo sale con ✘, falla.
3. Mide el centro de la pantalla (medir.py): cuánto tiempo está quieto, cuánto se mueve y qué tan lleno está; y en
   toda la pantalla, los parpadeos (algo que sale un solo cuadro).
4. Guarda su huella con su hoja (huellas.py de video-base): los siguientes videos se comparan con él.
5. En vertical, le pone la portada como primer cuadro si ya existe portada.png (PORTADA.md de video-base): un render
   nuevo no la pierde (hacer.py la hace de su primer cuadro). En horizontal no: su portada.png es la miniatura de
   YouTube y no entra en el video.

El formato (vertical u horizontal) es el de src/datos/formato.json, que dejó nuevo.py: con él se comprueba el tamaño.
"""

import json
import os
import re
import subprocess
import sys
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
BASE = SKILL.parent / "video-base" / "scripts"
sys.path.insert(0, str(BASE))
import candado  # noqa: E402


def horizontal(raiz: Path) -> bool:
    archivo = raiz / "src" / "datos" / "formato.json"
    return archivo.exists() and json.loads(archivo.read_text(encoding="utf-8")).get("formato") == "horizontal"


def correr(*cmd: str, **kw) -> None:
    print("›", " ".join(cmd), flush=True)
    subprocess.run(list(cmd), check=True, **kw)


def render(raiz: Path, salida: Path, *opciones: str) -> None:
    print(f"› render.cjs {' '.join(opciones)}", flush=True)
    subprocess.run(["node", str(SKILL / "scripts" / "render.cjs"), str(salida), *opciones], check=True, cwd=raiz)


def musica(raiz: Path, video: Path) -> None:
    """La música de fondo, si el video la pidió (src/datos/musica.json)."""
    archivo = raiz / "src" / "datos" / "musica.json"
    if not archivo.exists():
        return
    pista = json.loads(archivo.read_text(encoding="utf-8") or "{}").get("pista")
    correr(sys.executable, "-B", "-X", "utf8", str(BASE / "musica.py"), "--poner", str(video), *(["--pista", str(raiz / pista)] if pista else []))


def pico_db(video: Path) -> float:
    """True peak (dBTP) del audio del MP4, con ebur128 como comprobar.mjs."""
    r = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostdin", "-i", str(video), "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True, encoding="utf8", errors="replace",
    )
    resumen = r.stderr[r.stderr.rfind("Summary:"):]
    hallados = re.findall(r"Peak:\s*(-?[\d.]+|-inf)\s*dBFS", resumen)
    if not hallados:
        raise RuntimeError("no pude medir el true peak del video")
    return float(hallados[-1])


def limitar_pico(video: Path) -> None:
    """Si el pico pasa de −1,05 dBTP, limita el audio a −3 dBFS con sobremuestreo y recodifica solo el
    audio: el video va por copia. −3 dBFS deja margen para el overshoot del AAC; la sonoridad queda
    dentro del ±1 LUFS de comprobar.mjs."""
    pico = pico_db(video)
    if pico <= -1.05:
        return
    limite = 10 ** (-3.0 / 20)
    tmp = video.with_name(video.stem + "-limitado" + video.suffix)
    try:
        subprocess.run(
            ["ffmpeg", "-hide_banner", "-nostdin", "-y", "-i", str(video), "-c:v", "copy",
             "-af", f"aresample=192000,alimiter=limit={limite:.5f}:attack=1:release=60:level=false,aresample=48000",
             "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(tmp)],
            check=True, capture_output=True,
        )
        os.replace(tmp, video)
        print(f"pico {pico:.1f} → limitado a −3 dBFS")
    finally:
        tmp.unlink(missing_ok=True)


def final(raiz: Path) -> None:
    candado.tomar(raiz)
    try:
        video = raiz / "out" / f"{raiz.name}.mp4"
        render(raiz, video, "--crf=14", "--x264-preset=veryfast", "--pixel-format=yuv420p", "--color-space=bt709")
        musica(raiz, video)
        limitar_pico(video)
        tamano = "1920x1080" if horizontal(raiz) else "1080x1920"
        r = subprocess.run(["node", str(BASE / "comprobar.mjs"), str(video), "--tamano", tamano], capture_output=True, text=True, encoding="utf8")
        print(r.stdout[-1500:])
        if r.returncode != 0 or "✘" in r.stdout:
            sys.exit("comprobar.mjs encontró problemas: arréglalos antes de entregar.")
        correr(sys.executable, "-X", "utf8", str(SKILL / "scripts" / "medir.py"), str(video))
        correr(sys.executable, "-B", "-X", "utf8", str(BASE / "huellas.py"), "cerrar", str(SKILL), str(video))
        portada = raiz / "portada.png"
        if horizontal(raiz):
            if not portada.exists():
                print("Falta la miniatura de YouTube: hazla según «En horizontal» de PORTADA.md de video-base (portada.png, "
                      "1280×720). No va en el video: no corras portada.mjs.")
        elif portada.exists():
            correr("node", str(BASE / "portada.mjs"), str(video), str(portada))
        else:
            print("Falta la portada: hazla según PORTADA.md de video-base y ponla con portada.mjs.")
        print(f"listo: {video}")
    finally:
        candado.soltar(raiz)


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    raiz = Path.cwd()
    if not (raiz / "remotion.config.ts").exists():
        sys.exit("Córrelo desde la raíz del proyecto (donde está remotion.config.ts).")
    final(raiz)


main()
