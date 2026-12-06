"""
La voz del video de principio a fin, en un comando que va en segundo plano:

    python -B -X utf8 <skill>/scripts/voz.py --studio <Voz>     la genera Hermit en AI Studio con guion.md
    python -B -X utf8 <skill>/scripts/voz.py <audio>            la que mandó el usuario (m4a, mp3, un video…)

Corre desde la raíz del proyecto. Deja `public/voz.wav` (nivelada a -14 LUFS) y `src/datos/voz.json` con la
duración y cada palabra con su segundo — lo que el director usa para que cada escena entre en su palabra.
"""

import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
BASE = SKILL.parent / "video-base" / "scripts"
RAIZ = Path.cwd()
sys.path.insert(0, str(BASE))
from hermit import MODELOS, duracion, proceso, wav16k  # noqa: E402

VOZ = RAIZ / "fuentes" / "voz"


def pedir(ruta: str, datos: dict | None = None) -> dict:
    url = os.environ.get("HERMIT_URL", "http://127.0.0.1:4848") + ruta
    pedido = urllib.request.Request(url, data=json.dumps(datos).encode() if datos else None, headers={"content-type": "application/json"})
    try:
        with urllib.request.urlopen(pedido, timeout=120) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        sys.exit(f"✗ AI Studio: {json.load(e).get('error', e)}")
    except urllib.error.URLError as e:
        sys.exit(f"✗ Hermit no contesta en {url}: {e.reason}")


def studio(voz: str) -> Path:
    """La pide a Hermit, que la genera en AI Studio con la cuenta de Google del usuario, y la espera."""
    salida = VOZ / "ai-studio.wav"
    t = pedir("/api/voz/generar", {"voz": voz, "archivo": str((RAIZ / "guion.md").resolve()), "salida": str(salida.resolve())})
    while t["estado"] in ("en-fila", "generando"):
        t = pedir(f"/api/voz/trabajos/{t['id']}?esperar=40")
    if t["estado"] == "error":
        sys.exit(f"✗ AI Studio: {t['error']}")
    print(f"voz de AI Studio: {t.get('segundos')} s, {t.get('voz')}, {t.get('palabras')} palabras", flush=True)
    return salida


def correr(que: str, *cmd: str) -> str:
    r = subprocess.run(list(cmd), capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=RAIZ)
    if r.returncode:
        sys.exit(f"✗ {que}:\n{(r.stderr or r.stdout).strip()[-1500:]}")
    return r.stdout


def terminos() -> list[str]:
    """Los nombres que el transcriptor tiene que reconocer (terminos.txt en la raíz del proyecto, uno por renglón)."""
    ruta = RAIZ / "terminos.txt"
    if not ruta.exists():
        return []
    return [l.strip() for l in ruta.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")]


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    if not (RAIZ / "remotion.config.ts").exists():
        sys.exit("Córrelo desde la raíz del proyecto (donde está remotion.config.ts).")
    a = sys.argv[1:]
    inicio = time.time()
    if len(a) == 2 and a[0] == "--studio":
        audio = studio(a[1])
    elif len(a) == 1 and not a[0].startswith("--"):
        audio = Path(a[0])
    else:
        sys.exit(__doc__)

    VOZ.mkdir(parents=True, exist_ok=True)
    original = VOZ / "original.wav"
    # Sin el silencio largo de las puntas: 0.15 s antes de la primera palabra y 0.25 después de la última.
    puntas = ("silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.15,areverse,"
              "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.25,areverse")
    correr("ffmpeg", "ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(audio), "-vn", "-af", puntas,
           "-c:a", "pcm_s16le", "-ar", "48000", str(original))

    voz = RAIZ / "public" / "voz.wav"
    voz.parent.mkdir(parents=True, exist_ok=True)
    correr("masterizar", "node", str(BASE / "masterizar.mjs"), str(original), str(voz))

    v16 = VOZ / "voz16k.wav"
    wav16k(voz, v16)
    d = proceso("transcribir.py", [str(v16)], {"modelos": str(MODELOS), "alineador": "voxpopuli-es",
                                            "terminos": terminos(), "cifras_en_letra": True})
    trozos = d.get("trozos", [d.get("words", [])])
    palabras = [{"w": p["text"], "s": round(p["start"], 3), "e": round(p["end"], 3)}
                for ws in trozos for p in ws]

    datos = {"duracion": round(duracion(voz), 3), "palabras": palabras}
    salida = RAIZ / "src" / "datos" / "voz.json"
    salida.parent.mkdir(parents=True, exist_ok=True)
    salida.write_text(json.dumps(datos, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(" ".join(f"{p['w']}@{p['s']:.1f}" for p in palabras))
    print(f"✓ voz lista en {time.time() - inicio:.0f} s: {len(palabras)} palabras, {datos['duracion']:.1f} s "
          "(public/voz.wav, src/datos/voz.json).")


main()
