"""
Crea el proyecto de un short en la carpeta `<carpeta>` (la de la línea `Carpeta:` de Hermit, o
`stickman-<tema>` fuera de Hermit): copia la plantilla de Remotion + Three.js y enlaza node_modules
al que comparten todos los videos del estilo (espacio.py de video-base). Deja una voz muda para que
la plantilla se pueda ver en Remotion Studio antes de que llegue la del usuario.

    python -B nuevo.py <carpeta>

`<carpeta>` es la ruta completa de la línea `Carpeta:` de Hermit (el proyecto no depende del directorio
donde se corra); un nombre suelto cae en el directorio actual. El estilo es solo vertical (1080×1920):
los subtítulos, los planos y las salas están pensados para ese formato.
"""

import os
import shutil
import subprocess
import sys
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
# Los scripts del proyecto (alinear.py, acelerar.py) buscan video-base por HERMIT_SKILLS.
os.environ.setdefault("HERMIT_SKILLS", str(SKILL.parent))


def main() -> None:
    args = sys.argv[1:]
    if len(args) != 1 or args[0].startswith("-"):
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

    sys.path.insert(0, str(SKILL.parent / "video-base" / "scripts"))
    from espacio import enlazar_modulos
    from hermit import calentar_vectores

    shutil.copytree(SKILL / "plantilla", destino, ignore=shutil.ignore_patterns("__pycache__"))
    calentar_vectores()
    for d in ("fuentes/voz", "fuentes/adjuntas", "revision", "out"):
        (destino / d).mkdir(parents=True, exist_ok=True)
    # Voz muda: el video se puede previsualizar antes de que llegue la del usuario o la generada.
    subprocess.run(
        ["ffmpeg", "-nostdin", "-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", "10",
         str(destino / "public" / "voz.wav")], check=True)

    vecinos = list(base.glob("*/node_modules"))
    enlazar_modulos(destino, "video-stickman", SKILL / "plantilla", [p for p in vecinos if p.parent != destino])
    print(f"listo (vertical): {destino}")


main()
