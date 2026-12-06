"""
Crea el proyecto de un video stickman en la carpeta `<nombre>` (la de la línea `Carpeta:` de Hermit, o
`stickman-<tema>` fuera de Hermit): copia la plantilla de Remotion, enlaza node_modules al que comparten todos los
videos de este estilo (espacio.py de video-base) y deja una voz muda para ver la plantilla en Remotion Studio.

    python -B nuevo.py <carpeta> [--formato vertical|horizontal] [--musica]

`--formato` es el de la línea `Formato:` del mensaje (sin ella, vertical): queda en src/datos/formato.json. `--musica`,
si el mensaje trae `Música: de fondo`: deja src/datos/musica.json, y hacer.py le pone música bajo la voz.
"""

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
os.environ.setdefault("HERMIT_SKILLS", str(SKILL.parent))
sys.path.insert(0, str(SKILL.parent / "video-base" / "scripts"))
from espacio import enlazar_modulos  # noqa: E402


def main() -> None:
    args = sys.argv[1:]
    formato = "vertical"
    if "--formato" in args:
        i = args.index("--formato")
        formato = args[i + 1] if i + 1 < len(args) else ""
        del args[i:i + 2]
    musica = "--musica" in args
    if musica:
        args.remove("--musica")
    if len(args) != 1 or args[0].startswith("-") or formato not in ("vertical", "horizontal"):
        sys.exit(__doc__)
    pedido = Path(args[0])
    if pedido.is_absolute():
        destino, base = pedido, pedido.parent
    else:
        base = Path.cwd()
        if (base / "package.json").exists():
            base = base.parent
        destino = base / args[0]
    if SKILL.parent in destino.resolve().parents or destino.resolve() == SKILL.parent:
        sys.exit(f"{destino} cae dentro de la carpeta de las skills: pasa la ruta completa de la línea `Carpeta:`.")
    if destino.exists():
        sys.exit(f"{destino} ya existe: usa otro nombre.")

    shutil.copytree(SKILL / "plantilla", destino, ignore=shutil.ignore_patterns("__pycache__", "node_modules"))
    (destino / "src" / "datos" / "formato.json").write_text(json.dumps({"formato": formato}) + "\n", encoding="utf-8", newline="\n")
    if musica:
        (destino / "src" / "datos" / "musica.json").write_text("{}\n", encoding="utf-8", newline="\n")
    for d in ("fuentes/voz", "fuentes/datos", "public", "revision", "out"):
        (destino / d).mkdir(parents=True, exist_ok=True)
    # La voz muda de arranque: la composición ya se puede ver en Remotion Studio antes de la voz de verdad.
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", "10",
                    str(destino / "public" / "voz.wav")], check=True)

    vecinos = [p for p in base.glob("*/node_modules") if p.parent != destino]
    enlazar_modulos(destino, "video-stickman", SKILL / "plantilla", vecinos)
    (destino / ".listo").write_text("", encoding="utf-8")
    print(f"listo ({formato}): {destino}")


main()
