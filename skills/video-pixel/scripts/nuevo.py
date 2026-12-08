"""
Crea el proyecto de un video del estilo «máquina en píxeles»: copia la plantilla de Remotion y enlaza
node_modules al que comparten todos los videos del estilo (espacio.py de video-base). Al final empaqueta
el proyecto una vez (render.cjs --empaqueta): el primer empaquetado tarda ~40 s y los siguientes ~10.
Al terminar deja `.listo`, que hacer.py espera.

    python -B nuevo.py <carpeta> [--formato vertical|horizontal]

`<carpeta>` es la ruta completa de la línea `Carpeta:` de Hermit (el proyecto no depende del directorio
donde se corra); un nombre suelto cae en el directorio actual.

Este estilo NO lleva voz: el motor es la música (115–130 BPM) y el texto en pantalla. El agente escribe
`src/datos/escena.json` (la hoja de la máquina: textos, capítulos, etiquetas) y, si el usuario trajo
pista, `escena.pista` con su ruta; `musica.py` resuelve el ritmo y el audio antes del render.
"""

import json
import shutil
import subprocess
import sys
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent


def main() -> None:
    args = sys.argv[1:]
    formato = "vertical"
    if "--formato" in args:
        i = args.index("--formato")
        formato = args[i + 1] if i + 1 < len(args) else ""
        del args[i:i + 2]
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
        sys.exit(f"{destino} ya existe: usa otro nombre (puede ser de otra sesión haciendo el mismo video).")

    sys.path.insert(0, str(SKILL.parent / "video-base" / "scripts"))
    from espacio import enlazar_modulos
    from hermit import calentar_vectores

    shutil.copytree(SKILL / "plantilla", destino, ignore=shutil.ignore_patterns("__pycache__"))
    calentar_vectores()
    (destino / "src" / "datos" / "formato.json").write_text(json.dumps({"formato": formato}) + "\n", encoding="utf-8", newline="\n")
    for d in ("fuentes", "public/sfx", "revision", "out"):
        (destino / d).mkdir(parents=True, exist_ok=True)
    sfx = SKILL / "sfx"
    if sfx.is_dir():
        for wav in sfx.glob("*.wav"):
            shutil.copy2(wav, destino / "public" / "sfx" / wav.name)

    vecinos = list(base.glob("*/node_modules"))
    enlazar_modulos(destino, "video-pixel", SKILL / "plantilla", [p for p in vecinos if p.parent != destino])
    subprocess.run(["node", str(SKILL / "scripts" / "render.cjs"), "--empaqueta"], cwd=destino, check=True)
    (destino / ".listo").write_text("", encoding="utf-8")
    print(f"listo ({formato}): {destino}")


main()
