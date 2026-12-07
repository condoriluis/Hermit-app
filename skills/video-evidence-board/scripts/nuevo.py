"""
Crea el proyecto de un video en la carpeta `<nombre>`, tal cual (la de la línea `Carpeta:` de Hermit, o
`tablero-<tema>` fuera de Hermit): copia la plantilla de Remotion y enlaza node_modules al que comparten todos los
videos del estilo (espacio.py de video-base). Al final empaqueta el proyecto una vez (render.cjs --empaqueta): el
primer empaquetado de un proyecto tarda ~40 s y los siguientes ~10, así el render de hacer.py no los paga. Al
terminar deja `.listo`, que hacer.py espera.

    python -B nuevo.py <carpeta> [--formato vertical|horizontal] [--musica] [--imagenes <con>] [--adjunta <imagen>]…

`<carpeta>` es la ruta completa de la línea `Carpeta:` de Hermit (el proyecto no depende del directorio donde se
corra); un nombre suelto cae en el directorio actual, junto a un proyecto si se está dentro de uno. Deja también una
voz muda, para que la plantilla se vea en Remotion Studio antes de que llegue la del usuario.

`--formato` es el de la línea `Formato:` del mensaje (sin ella, horizontal — el estilo nació documental para
YouTube): queda en src/datos/formato.json, del que leen la plantilla (el tamaño y el encuadre del tablero) y
final.py. En vertical el tablero se ve por una franja alta: la cámara enfoca las piezas igual. Un video nace en
un formato y no cambia. `--musica`, si el mensaje trae `Música: de fondo`: deja src/datos/musica.json, y final.py
le pone música bajo la voz.
"""

import json
import shutil
import subprocess
import sys
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent


def main() -> None:
    args = sys.argv[1:]
    formato = "horizontal"
    if "--formato" in args:
        i = args.index("--formato")
        formato = args[i + 1] if i + 1 < len(args) else ""
        del args[i:i + 2]
    musica = "--musica" in args
    if musica:
        args.remove("--musica")
    imagenes = ""
    if "--imagenes" in args:
        i = args.index("--imagenes")
        imagenes = args[i + 1].strip() if i + 1 < len(args) else ""
        del args[i:i + 2]
        if not imagenes:
            sys.exit(__doc__)
    adjuntas = []
    while "--adjunta" in args:
        i = args.index("--adjunta")
        if i + 1 >= len(args):
            sys.exit(__doc__)
        adjuntas.append(Path(args[i + 1]))
        del args[i:i + 2]
    # Un nombre que empieza con «-» es una opción mal puesta («--help»), no una carpeta.
    if len(args) != 1 or args[0].startswith("-") or formato not in ("vertical", "horizontal"):
        sys.exit(__doc__)
    # La carpeta viene absoluta en la línea `Carpeta:` de Hermit: el proyecto no depende de dónde esté parado el agente.
    pedido = Path(args[0])
    if pedido.is_absolute():
        destino, base = pedido, pedido.parent
    else:
        base = Path.cwd()
        if (base / "package.json").exists():
            base = base.parent
        destino = base / args[0]
    # La carpeta de las skills no es un lugar de trabajo: el proyecto quedaría donde Hermit no lo ve.
    if SKILL.parent in destino.resolve().parents or destino.resolve() == SKILL.parent:
        sys.exit(f"{destino} cae dentro de la carpeta de las skills: pasa la ruta completa de la línea `Carpeta:`.")
    if destino.exists():
        sys.exit(f"{destino} ya existe: usa otro nombre (puede ser de otra sesión haciendo el mismo video).")
    # El modelo de vectores de huellas.py, cargándose ya, para cuando se busque si el tema ya se hizo.
    sys.path.insert(0, str(SKILL.parent / "video-base" / "scripts"))
    from espacio import enlazar_modulos
    from hermit import calentar_vectores

    # La carpeta, lo primero: el agente escribe ahí guion.md y momentos.json mientras esto sigue.
    shutil.copytree(SKILL / "plantilla", destino, ignore=shutil.ignore_patterns("__pycache__"))
    calentar_vectores()
    (destino / "src" / "datos" / "formato.json").write_text(json.dumps({"formato": formato}) + "\n", encoding="utf-8", newline="\n")
    if musica:
        (destino / "src" / "datos" / "musica.json").write_text("{}\n", encoding="utf-8", newline="\n")
    if imagenes:
        con = "chatgpt" if imagenes.lower() in ("chatgpt", "codex") else imagenes
        (destino / "src" / "datos" / "imagenes.json").write_text(json.dumps({"con": con}, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    for k, a in enumerate(x for x in adjuntas if x.is_file()):
        (destino / "fuentes" / "adjuntas").mkdir(parents=True, exist_ok=True)
        shutil.copy(a, destino / "fuentes" / "adjuntas" / f"{k + 1}-{a.name}")
    for d in ("fuentes/voz", "fuentes/datos", "fuentes/logos", "public/logos", "revision", "out", "public/sfx"):
        (destino / d).mkdir(parents=True, exist_ok=True)
    # Los efectos de sonido del estilo: la plantilla los trae ya en public/sfx, pero por si el proyecto se armó a mano.
    sfx = SKILL / "sfx"
    if sfx.is_dir():
        for wav in sfx.glob("*.wav"):
            shutil.copy2(wav, destino / "public" / "sfx" / wav.name)
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", "10", str(destino / "public" / "voz.wav")], check=True)

    # node_modules: un enlace al que comparten todos los videos de este estilo.
    vecinos = list(base.glob("*/node_modules"))
    enlazar_modulos(destino, "video-evidence-board", SKILL / "plantilla", [p for p in vecinos if p.parent != destino])
    subprocess.run(["node", str(SKILL / "scripts" / "render.cjs"), "--empaqueta"], cwd=destino, check=True)
    # hacer.py espera esta marca: renderizar mientras esto empaqueta pisaría la caché de webpack.
    (destino / ".listo").write_text("", encoding="utf-8")
    print(f"listo ({formato}): {destino}")


main()
