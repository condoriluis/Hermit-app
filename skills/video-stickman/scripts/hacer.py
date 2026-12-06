"""
El video entero en un comando, de momentos.json y guion.md a out/video.mp4 con sus subtítulos karaoke, la música si
la hay y la portada:

    python -B -X utf8 <skill>/scripts/hacer.py --revisa     solo revisa guion.md y momentos.json (un segundo)
    python -B -X utf8 <skill>/scripts/hacer.py             render, subtítulos, música si la hay, portada y hoja

Corre desde la raíz del proyecto. La voz ya tiene que estar (`scripts/voz.py` la deja en public/voz.wav y
src/datos/voz.json). Cada momento de momentos.json se ancla a la palabra del guion en que entra la escena, y de ahí a
la palabra que de verdad dijo la voz (la transcripción no siempre escribe igual que el guion).
"""

import difflib
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
BASE = SKILL.parent / "video-base" / "scripts"
RAIZ = Path.cwd()
sys.path.insert(0, str(BASE))
from momentos import Reloj, anclar, busca, errores_mojibake, hoja, leer, normal, palabras_de, parar, roto  # noqa: E402

INICIO = time.time()
ACCIONES = {"habla", "camina", "corre", "senala", "piensa", "celebra", "sorprende", "triste"}
FONDOS = {"neon", "espacio", "ciudad", "oceano", "desierto", "bosque", "cuarto", "abstracto"}
LADOS = {"izquierda", "derecha", "i", "d"}
PY = [sys.executable, "-B", "-X", "utf8"]


def paso(texto: str) -> None:
    print(f"[{time.time() - INICIO:5.0f} s] {texto}", flush=True)


def correr(que: str, *cmd: str) -> None:
    r = subprocess.run(list(cmd), capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=RAIZ)
    if r.returncode:
        sys.exit(f"✗ {que}:\n{(r.stderr or r.stdout).strip()[-1500:]}")


def texto_del_guion() -> str:
    """Lo que se dice: guion.md sin el título ni las líneas de marca (#, >, -)."""
    lineas = [l for l in (RAIZ / "guion.md").read_text(encoding="utf-8").splitlines() if l.strip()]
    return " ".join(l for l in lineas if not l.lstrip().startswith(("#", ">", "-")))


def a_la_voz(m: dict, guion: list[str], dichas: list[str]) -> None:
    """
    Las `palabra` de momentos.json como las dijo la voz: la transcripción escribe a su modo lo que no conoce. Se
    alinean el guion y la voz, y cada palabra que la voz no dice tal cual pasa a las que dijo en ese mismo sitio.
    """
    mapa: dict[int, int] = {}
    for op, a0, a1, b0, b1 in difflib.SequenceMatcher(None, guion, dichas, autojunk=False).get_opcodes():
        for k in range(a1 - a0):
            mapa[a0 + k] = b0 + min(k, max(0, b1 - b0 - 1))

    def cambia(frase: str, vez: int) -> tuple[str, int]:
        if busca(dichas, frase, vez) >= 0:
            return frase, vez
        i = busca(guion, frase, vez)
        if i < 0 or i not in mapa:
            return frase, vez
        j = mapa[i]
        nueva = " ".join(dichas[j:j + max(1, len(palabras_de(frase)))])
        return nueva, sum(1 for k in range(j + 1) if dichas[k:k + len(palabras_de(nueva))] == palabras_de(nueva))

    for mo in m["momentos"]:
        mo["palabra"], v = cambia(mo["palabra"], int(mo.get("vez", 1)))
        if v > 1:
            mo["vez"] = v


def revisar(m: dict) -> list[str]:
    errores = []
    if not isinstance(m.get("momentos"), list) or not m["momentos"]:
        return ['momentos.json necesita "momentos": [{"palabra", "fondo"?, "accion"?, "lado"?}…]']
    for k, mo in enumerate(m["momentos"]):
        que = f"momento {k + 1}"
        if not isinstance(mo.get("palabra"), str) or not mo["palabra"].strip():
            errores.append(f"{que}: falta `palabra` (de una a tres palabras del guion, tal como se dicen)")
        if mo.get("fondo") is not None and mo["fondo"] not in FONDOS:
            errores.append(f"{que}: fondo «{mo['fondo']}» no existe. Hay: {', '.join(sorted(FONDOS))}")
        if mo.get("accion") is not None and mo["accion"] not in ACCIONES:
            errores.append(f"{que}: accion «{mo['accion']}» no existe. Hay: {', '.join(sorted(ACCIONES))}")
        if mo.get("lado") is not None and mo["lado"] not in LADOS:
            errores.append(f"{que}: lado «{mo['lado']}» no existe: izquierda o derecha")
    return errores


def formato_proyecto() -> str:
    try:
        f = json.loads((RAIZ / "src" / "datos" / "formato.json").read_text(encoding="utf-8")).get("formato", "vertical")
    except Exception:
        f = "vertical"
    return "horizontal" if f == "horizontal" else "vertical"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    if not (RAIZ / "remotion.config.ts").exists():
        sys.exit("Córrelo desde la raíz del proyecto (donde está remotion.config.ts).")
    revisa = "--revisa" in sys.argv
    formato = formato_proyecto()

    errores = []
    guion = RAIZ / "guion.md"
    texto = ""
    if not guion.exists():
        errores.append("falta guion.md (lo que se dice)")
    else:
        texto = texto_del_guion()
        if not texto.strip():
            errores.append("guion.md está vacío")
        if malo := roto(guion.read_text(encoding="utf-8", errors="replace")):
            errores.append(f"guion.md tiene codificación rota («{malo}»)")

    m = leer(RAIZ)
    errores.extend(f"momentos.json: {e}" for e in errores_mojibake(m))
    errores.extend(revisar(m))
    if texto.strip():
        _, errs = anclar(m["momentos"], palabras_de(texto), "el guion")
        errores.extend(errs)

    voz_json = RAIZ / "src" / "datos" / "voz.json"
    voz = RAIZ / "public" / "voz.wav"
    demo = True
    if voz_json.exists():
        try:
            demo = bool(json.loads(voz_json.read_text(encoding="utf-8")).get("demo"))
        except Exception:
            demo = False
    if not voz.exists() or demo:
        errores.append("falta la voz: corre scripts/voz.py (--studio <Voz> o un audio) antes de hacer")

    parar(errores)
    if revisa:
        print("✓ revisión: guion y momentos están bien")
        return

    # Las palabras como las dijo la voz (la transcripción no siempre escribe igual que el guion).
    datos_voz = json.loads(voz_json.read_text(encoding="utf-8"))
    dichas_voz = [normal(p["w"]) for p in datos_voz["palabras"]]
    a_la_voz(m, palabras_de(texto), dichas_voz)
    _, errs = anclar(m["momentos"], dichas_voz, "la voz")
    parar(errs, "momentos.json (contra la voz)")

    # El título para la portada: el de momentos.json o la primera frase del guion.
    if not (m.get("titulo") or "").strip():
        primera = texto.strip().split(". ")[0].split(".")[0]
        m["titulo"] = " ".join(primera.split()[:6])

    datos = RAIZ / "src" / "datos"
    datos.mkdir(parents=True, exist_ok=True)
    shutil.copy(RAIZ / "momentos.json", datos / "momentos.json")

    reloj = Reloj(RAIZ)
    out = RAIZ / "out"
    out.mkdir(exist_ok=True)
    revision = RAIZ / "revision"
    revision.mkdir(exist_ok=True)

    # 1. Render (la voz ya va dentro, por <Audio>).
    render = out / "_render.mp4"
    paso("render…")
    correr("render", "node", str(BASE / "render.cjs"), str(render), "--id=Stickman", "--crf=18")

    # 2. Subtítulos karaoke quemados.
    con_sub = out / "con-sub.mp4"
    paso("subtítulos…")
    correr("subtitulos", *PY, str(BASE / "subtitulos.py"), str(render), str(con_sub),
           "--voz", str(voz), "--formato", formato, "--estilo", "varela")
    render.unlink(missing_ok=True)

    # 3. Música de fondo si el proyecto la pidió (--musica en nuevo.py deja src/datos/musica.json).
    if (datos / "musica.json").exists():
        paso("música…")
        correr("musica", *PY, str(BASE / "musica.py"), "--poner", str(con_sub))

    # 4. El video final y, en vertical, la portada como primer fotograma.
    video = out / "video.mp4"
    if con_sub != video:
        shutil.move(str(con_sub), str(video))
    if formato == "vertical":
        portada = RAIZ / "portada.png"
        if not portada.exists():
            paso("portada…")
            correr("portada", "node", str(BASE / "portada_sin_ia.mjs"), str(video), str(portada), "--titulo", m["titulo"])
        # portada.mjs cambia la portada si el video ya tenía una: correrlo dos veces no suma dos.
        correr("portada", "node", str(BASE / "portada.mjs"), str(video), str(portada))

    # 5. Comprobar y la hoja de revisión.
    paso("comprobar…")
    correr("comprobar", "node", str(BASE / "comprobar.mjs"), str(video), "--fps", "30",
           "--tamano", "1920x1080" if formato == "horizontal" else "1080x1920")
    hoja(video, revision / "hoja.png")
    reloj.listo(video, [revision / "hoja.png"])


main()
