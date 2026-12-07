"""
El video entero en un comando, de fondo: de guion.md y momentos.json (lo único que escribe el agente) a
out/<carpeta>.mp4 con su portada, medido y con su hoja de cuadros para mirarlo.

    python -B -X utf8 <skill>/scripts/hacer.py --studio <Voz> [--dura <s>]   la voz de AI Studio (la línea `Voz:`)
    python -B -X utf8 <skill>/scripts/hacer.py --audio <archivo>             la que grabó el usuario (m4a, mp3, un video…)
    python -B -X utf8 <skill>/scripts/hacer.py                               otra vez, con la voz que ya hay
    python -B -X utf8 <skill>/scripts/hacer.py --revisa                      solo revisa momentos.json (un segundo)

`--dura`: los segundos que pidió el usuario. Si el guion se pasa o se queda corto por más del 12 %, lo dice antes de
pedir la voz, con cuántas palabras sobran o faltan (~2.7 palabras por segundo, el ritmo medido del estilo).

Desde la raíz del proyecto. En orden, y para en el primer ✗ diciendo qué arreglar:
1. Comprueba momentos.json contra guion.md y contra las listas del estilo (sets, poses, caras, props, cámara,
   efectos, sonidos) en un segundo, antes de pagar la voz.
2. La voz (voz.py), solo si el guion cambió desde la última: arreglar un momento no paga otra voz.
3. Comprueba cada ancla (`palabra`) contra lo que la voz dijo de verdad, copia momentos.json a src/datos y los
   tipos.
4. final.py (render, la música si la pidió, comprobar, medir, huella), la portada y revision/hoja.png: un cuadro
   cada 1.5 s con lo que se dice, para mirarlo de un vistazo.
Si nuevo.py todavía empaqueta, lo espera.
"""

import hashlib
import json
import re
import subprocess
import sys
import time
import unicodedata
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
BASE = SKILL.parent / "video-base" / "scripts"
RAIZ = Path.cwd()
sys.path.insert(0, str(BASE))
from momentos import errores_mojibake, roto, titulo_portada  # noqa: E402
PY = [sys.executable, "-B", "-X", "utf8"]
INICIO = time.time()

# Palabras por segundo de la voz ya acelerada del estilo: 145–170 palabras en 52–62 s dan ~2.4–3.0; con las pausas
# recortadas, ~2.7.
POR_SEGUNDO = 2.7


def paso(texto: str) -> None:
    print(f"[{time.time() - INICIO:5.0f} s] {texto}", flush=True)


def normal(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9ñ]", "", s)


def palabras_de(texto: str) -> list[str]:
    return [w for w in (normal(p) for p in texto.split()) if w]


def texto_del_guion() -> str:
    """Lo que se dice: guion.md sin el título."""
    lineas = [l for l in (RAIZ / "guion.md").read_text(encoding="utf-8").splitlines() if l.strip()]
    return " ".join(l for l in lineas if not l.startswith("#"))


# ------------------------------------------------------------------ las listas del estilo, del propio código

def _entre(texto: str, inicio: str, fin: str = "};") -> str:
    i = texto.find(inicio)
    if i < 0:
        return ""
    j = texto.find(fin, i)
    return texto[i:j if j > 0 else len(texto)]


def _llaves(texto: str, patron: str = r'^\s{2}(?:"([^"]+)"|([a-zA-Z0-9_-]+))\s*:\s*\{', multiline: bool = True) -> list[str]:
    return [a or b for a, b in re.findall(patron, texto, re.M if multiline else 0)]


def _casos(texto: str) -> list[str]:
    return re.findall(r'case "([^"]+)":', texto)


def catalogo() -> dict[str, set[str]]:
    """
    Los valores válidos de cada campo, leídos de la plantilla: así el validador nunca se despega del código
    (un `pose` nuevo en poses.ts queda válido sin tocar hacer.py).
    """
    src = RAIZ / "src"
    poses = (src / "personaje" / "poses.ts").read_text(encoding="utf-8")
    caras = (src / "personaje" / "caras.ts").read_text(encoding="utf-8")
    personaje = (src / "personaje" / "Personaje.tsx").read_text(encoding="utf-8")
    atrezo = (src / "atrezzo.tsx").read_text(encoding="utf-8")
    sets = (src / "sets" / "index.tsx").read_text(encoding="utf-8")
    luces = (src / "luces.ts").read_text(encoding="utf-8")
    fx = (src / "fx.tsx").read_text(encoding="utf-8")
    video = (src / "Video.tsx").read_text(encoding="utf-8")
    camara = (src / "camara.ts").read_text(encoding="utf-8")
    plan = (src / "director" / "plan.ts").read_text(encoding="utf-8")

    def funcion(txt: str, nombre: str) -> str:
        m = re.search(rf"function {nombre}\(.*?\n}}\n", txt, re.S)
        return m.group(0) if m else ""

    # caras: `ojos` y `cejas` reciben `cara`; `pintarBoca`, `tipo`; `extrasCara` recorre `extras`.
    caras_lista = set(_casos(funcion(caras, "ojos")) + _casos(funcion(caras, "cejas")) + ["normal"])
    bocas = set(_casos(funcion(caras, "pintarBoca")))
    # pelo: los casos del switch de peloTextura; cuerpo: los de formaCuerpo.
    pelos = set(_casos(funcion(caras, "peloTextura")))
    cuerpos = set(_casos(funcion(personaje, "formaCuerpo"))) | {"bean"}
    # extras: los de la cara (extrasCara), los del cuerpo (corbata, cinturon, etiqueta:*), los 3D del componente.
    extras = set(_casos(funcion(caras, "extrasCara")))
    extras |= set(re.findall(r'includes\("([^"]+)"\)', personaje))
    extras |= set(re.findall(r'includes\("([^"]+)"\)', caras))
    extras |= {"corbata", "cinturon"}
    props = set(_llaves(_entre(atrezo, "export const PROPS")))
    sets_lista = set(_llaves(_entre(sets, "export const SETS")))
    luces_lista = set(_llaves(_entre(luces, "const LUCES")))
    fx_lista = set(re.findall(r'^\s{2}(\w+):\s*\w+,', _entre(fx, "export const FX"), re.M))
    sfx_lista = set(re.findall(r'"([a-z]+)"', re.search(r"const SFX = new Set\(\[([^\]]+)\]", video, re.S).group(1)))
    planos = set(_llaves(_entre(camara, "const PLANOS")))
    movimientos = set(_casos(camara[camara.find("switch (movimiento)"):]))
    transiciones = set(re.findall(r'"(corte|fundido|destello|latigo)"', re.search(r"TRANSICIONES = new Set\(\[([^\]]+)\]", plan).group(1)))
    return {
        "sets": sets_lista, "luz": luces_lista, "poses": set(_llaves(_entre(poses, "export const POSES"))),
        "caras": caras_lista, "bocas": bocas, "pelos": pelos, "cuerpos": cuerpos, "extras": extras,
        "props": props, "fx": fx_lista, "sfx": sfx_lista, "planos": planos,
        "movimientos": movimientos, "transiciones": transiciones,
    }


CAT = catalogo()
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


def comprobar(m: dict, dichas: list[str], donde: str) -> list[str]:
    """Todo lo que está mal en momentos.json, de una vez."""
    errores: list[str] = errores_mojibake(m)
    actores_def = m.get("actores") or {}
    momentos = m.get("momentos") or []
    if not momentos:
        return ["no tiene momentos"]
    if not isinstance(actores_def, dict):
        return ["`actores` es un objeto {id: {color, cuerpo, pelo, extras…}}"]

    def actor_ok(a: dict, que: str) -> None:
        for campo, lista, nombre in (("pose", CAT["poses"], "pose"),):
            if a.get(campo) and a[campo] not in lista:
                errores.append(f"{que}: no hay {nombre} «{a[campo]}» (hay: {', '.join(sorted(lista))})")
        for c in (a.get("caras") or []):
            if isinstance(c, dict):
                if c.get("cara") and c["cara"] not in CAT["caras"]:
                    errores.append(f"{que}: no hay cara «{c['cara']}» (hay: {', '.join(sorted(CAT['caras']))})")
                if c.get("boca") and c["boca"] not in CAT["bocas"]:
                    errores.append(f"{que}: no hay boca «{c['boca']}» (hay: {', '.join(sorted(CAT['bocas']))})")
        for e in (a.get("extras") or []):
            if e not in CAT["extras"] and not e.startswith("etiqueta:"):
                errores.append(f"{que}: extra «{e}» no existe (hay: {', '.join(sorted(CAT['extras']))}, etiqueta:<texto>)")

    for id_, d in actores_def.items():
        que = f"actor «{id_}»"
        if not isinstance(d, dict):
            errores.append(f"{que}: su definición es un objeto")
            continue
        if d.get("color") and not HEX.match(str(d["color"])):
            errores.append(f"{que}: `color` va en #rrggbb")
        if d.get("cuerpo") and d["cuerpo"] not in CAT["cuerpos"]:
            errores.append(f"{que}: no hay cuerpo «{d['cuerpo']}» (hay: {', '.join(sorted(CAT['cuerpos']))})")
        if d.get("pelo") and d["pelo"] not in CAT["pelos"]:
            errores.append(f"{que}: no hay pelo «{d['pelo']}» (hay: {', '.join(sorted(CAT['pelos']))})")
        for e in d.get("extras") or []:
            if e not in CAT["extras"] and not str(e).startswith("etiqueta:"):
                errores.append(f"{que}: extra «{e}» no existe")
        if d.get("pose") and d["pose"] not in CAT["poses"]:
            errores.append(f"{que}: no hay pose «{d['pose']}»")

    antes = -1
    for k, mo in enumerate(momentos):
        que = f"momento {k + 1}"
        if not isinstance(mo, dict):
            errores.append(f"{que}: es un objeto")
            continue
        p = mo.get("palabra")
        if p:
            # La voz se busca por frase: la primera palabra dicha que coincide.
            toks = palabras_de(str(p))
            i = -1
            for j in range(len(dichas) - len(toks) + 1):
                if dichas[j:j + len(toks)] == toks:
                    i = j
                    break
            if donde == "la voz" and i < 0:
                errores.append(f"{que}: la voz no dice «{p}»")
            if i >= 0 and i < antes:
                errores.append(f"{que}: «{p}» va antes que el momento anterior en {donde}: ordénalos como se dicen")
            if i >= 0:
                antes = i
        elif not isinstance(mo.get("en"), (int, float)):
            errores.append(f"{que}: lleva `palabra` (las palabras dichas que abren el plano) o `en` (segundos)")
        if mo.get("set") and mo["set"] not in CAT["sets"]:
            errores.append(f"{que}: no hay set «{mo['set']}» (hay: {', '.join(sorted(CAT['sets']))})")
        if mo.get("luz") and mo["luz"] not in CAT["luz"]:
            errores.append(f"{que}: no hay luz «{mo['luz']}» (hay: {', '.join(sorted(CAT['luz']))})")
        c = mo.get("camara") or {}
        if isinstance(c, dict):
            if c.get("plano") and c["plano"] not in CAT["planos"]:
                errores.append(f"{que}: no hay plano «{c['plano']}» (hay: {', '.join(sorted(CAT['planos']))})")
            if c.get("movimiento") and c["movimiento"] not in CAT["movimientos"]:
                errores.append(f"{que}: no hay movimiento «{c['movimiento']}» (hay: {', '.join(sorted(CAT['movimientos']))})")
        for a in mo.get("actores") or []:
            if isinstance(a, dict):
                que_a = f"{que}, actor «{a.get('id', '?')}»"
                if a.get("id") and a["id"] not in actores_def:
                    errores.append(f"{que_a}: no está en `actores`")
                actor_ok(a, que_a)
        for pr in mo.get("props") or []:
            if isinstance(pr, dict):
                if pr.get("tipo") and pr["tipo"] not in CAT["props"]:
                    errores.append(f"{que}: no hay prop «{pr['tipo']}» (hay: {', '.join(sorted(CAT['props']))})")
                if "tinta" in pr and not isinstance(pr["tinta"], bool):
                    errores.append(f"{que}: `tinta` del prop es true, false o nada")
                if pr.get("anim") and pr["anim"] not in ("descarga", "late", "brilla", "cae", "aparece"):
                    errores.append(f"{que}: anim «{pr['anim']}» no existe (descarga, late, brilla, cae, aparece)")
        for f in mo.get("fx") or []:
            if f not in CAT["fx"]:
                errores.append(f"{que}: no hay efecto «{f}» (hay: {', '.join(sorted(CAT['fx']))})")
        for s in mo.get("sfx") or []:
            nombre = s.get("sonido") if isinstance(s, dict) else s
            if nombre and nombre not in CAT["sfx"]:
                errores.append(f"{que}: no hay sonido «{nombre}» (hay: {', '.join(sorted(CAT['sfx']))})")
        if mo.get("transicion") and mo["transicion"] not in CAT["transiciones"]:
            errores.append(f"{que}: transición «{mo['transicion']}» no existe (corte, fundido, destello, latigo)")
    # El ritmo del estilo: ~2.7 palabras por segundo; un guion de 40 palabras no llena ni 20 s.
    n = len(palabras_de(texto_del_guion()))
    if n and n < 60:
        errores.append(f"el guion tiene {n} palabras: el estilo cuenta una historia en 145–170 (52–62 s); este se queda en ~{n / POR_SEGUNDO:.0f} s")
    # `enfasis`: palabras del guion que salen en amarillo en los subtítulos.
    del_guion = set(palabras_de(texto_del_guion()))
    for e in m.get("enfasis") or []:
        if palabras_de(str(e)) and not all(w in del_guion for w in palabras_de(str(e))):
            errores.append(f"`enfasis` «{e}»: no está en el guion (las de énfasis son palabras que sí se dicen)")
    return errores


def esperar_proyecto() -> None:
    for _ in range(240):
        if (RAIZ / ".listo").exists():
            return
        time.sleep(1)
    sys.exit("✗ El proyecto no está listo: ¿corrió nuevo.py?")


def voz(args: list[str]) -> None:
    """La voz solo si el guion cambió desde la última (o si no hay)."""
    guion = (RAIZ / "guion.md").read_bytes()
    firma = hashlib.sha1(guion).hexdigest()
    hecha = RAIZ / "fuentes" / "voz" / "guion.sha1"
    if not args and hecha.exists() and hecha.read_text().strip() == firma:
        paso("la voz ya es de este guion: no se rehace")
        return
    if not args:
        if hecha.exists():
            sys.exit("✗ El guion cambió desde la voz: corre hacer.py con --studio <Voz> o --audio <archivo>.")
        sys.exit("✗ Falta la voz: --studio <Voz> o --audio <archivo>.")
    cmd = PY + [str(SKILL / "scripts" / "voz.py")] + (["--studio", args[1]] if args[0] == "--studio" else [args[1]])
    paso("la voz (" + ("AI Studio" if args[0] == "--studio" else "la del usuario") + ")…")
    r = subprocess.run(cmd, cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode and args[0] == "--studio" and "AI Studio" in r.stdout + r.stderr and not any(x in (r.stdout + r.stderr).lower() for x in ("cuota", "429")):
        paso("AI Studio falló; otra vez…")
        r = subprocess.run(cmd, cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace")
    for l in (r.stdout + r.stderr).splitlines():
        if l.startswith(("✗", "⚠", "✓", "voz de")):
            print("  " + l, flush=True)
    if r.returncode:
        sys.exit("✗ La voz falló (arriba). Si es de AI Studio, «Si falla» en VOZ.md de video-base.")
    hecha.parent.mkdir(parents=True, exist_ok=True)
    hecha.write_text(firma + "\n")


def huella(m: dict) -> None:
    """Lo que este video deja en el registro de huellas, sacado de momentos.json."""
    archivo = RAIZ / "fuentes" / "huella.json"
    if archivo.exists():
        return
    datos = {"serie": None, "tema": m.get("titulo") or titulo_guion(), "paleta": [], "objetos": sorted(
        {str(mo.get("set")) for mo in m.get("momentos") or [] if mo.get("set")})}
    archivo.parent.mkdir(parents=True, exist_ok=True)
    archivo.write_text(json.dumps(datos, ensure_ascii=False) + "\n", encoding="utf-8")


def titulo_guion() -> str:
    for l in (RAIZ / "guion.md").read_text(encoding="utf-8").splitlines():
        if l.startswith("# "):
            return l[2:].strip()
    return RAIZ.name


def portada_titulo_mal(m: dict) -> list[str]:
    t = titulo_portada(m.get("portada_titulo") or "")
    n = len(palabras_de(t))
    if t and not 2 <= n <= 5:
        return [f"portada_titulo («{t}») tiene {n} palabras: la portada lleva de 2 a 5, la promesa del gancho."]
    return []


def hoja(video: Path) -> Path:
    """Un cuadro cada 1.5 s, en una sola imagen de 6 columnas."""
    salida = RAIZ / "revision" / "hoja.png"
    salida.parent.mkdir(exist_ok=True)
    dura = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(video)], capture_output=True, text=True).stdout)
    filas = max(1, -(-int(dura / 1.5) // 6))
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", "0.75", "-i", str(video), "-vf", f"fps=1/1.5,scale=300:-1,tile=6x{filas}:padding=4", "-frames:v", "1", str(salida)], check=True)
    return salida


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    if not (RAIZ / "remotion.config.ts").exists():
        sys.exit("Córrelo desde la raíz del proyecto (donde está remotion.config.ts).")
    args = sys.argv[1:]
    dura = None
    if "--dura" in args:
        i = args.index("--dura")
        try:
            dura = float(args[i + 1])
        except (IndexError, ValueError):
            sys.exit(__doc__)
        del args[i:i + 2]
    revisa = "--revisa" in args
    if revisa:
        args.remove("--revisa")
    if args and (len(args) != 2 or args[0] not in ("--studio", "--audio")):
        sys.exit(__doc__)
    for f in ("guion.md", "momentos.json"):
        if not (RAIZ / f).exists():
            sys.exit(f"✗ Falta {f} en la raíz del proyecto.")
    if malo := roto((RAIZ / "guion.md").read_text(encoding="utf-8")):
        sys.exit(f"✗ guion.md tiene la codificación rota («{malo}»): UTF-8 leído como latin-1; reescríbelo en UTF-8.")
    esperar_proyecto()
    try:
        m = json.loads((RAIZ / "momentos.json").read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        sys.exit(f"✗ momentos.json no es JSON: {e}")
    # Sin voz todavía, las anclas se validan por orden contra el guion; con voz, contra lo dicho.
    if errores := (comprobar(m, palabras_de(texto_del_guion()), "el guion") + portada_titulo_mal(m)):
        sys.exit("✗ momentos.json:\n  " + "\n  ".join(errores))
    # Lo largo, antes de pagar la voz.
    if dura:
        n = len(palabras_de(texto_del_guion()))
        quiere = round(dura * POR_SEGUNDO)
        if abs(n - quiere) > quiere * 0.15:
            sys.exit(f"✗ El guion tiene {n} palabras (~{n / POR_SEGUNDO:.0f} s) y pidieron {dura:g} s "
                     + (f"(~{quiere} palabras): quítale {n - quiere}." if n > quiere else f"(~{quiere} palabras): súmale {quiere - n}."))
    if revisa:
        print("✓ momentos.json bien: ya puedes lanzar hacer.py de fondo")
        return
    horizontal = json.loads((RAIZ / "src" / "datos" / "formato.json").read_text(encoding="utf-8")).get("formato") == "horizontal"
    paso("momentos.json bien; la voz")
    voz(args)
    dichas = [normal(p["w"]) for p in json.loads((RAIZ / "src" / "datos" / "voz.json").read_text(encoding="utf-8"))["palabras"]]
    dichas = [d for d in dichas if d]
    if errores := comprobar(m, dichas, "la voz"):
        sys.exit("✗ La voz lo dijo distinto (cambia la palabra en momentos.json y vuelve a correr hacer.py, sin --studio):\n  "
                 + "\n  ".join(errores) + f"\n  La voz dijo: {' '.join(dichas)}")
    # momentos.json pasa a la plantilla, y guion.json guarda el texto para estimar sin voz.
    (RAIZ / "src" / "datos" / "momentos.json").write_text(json.dumps(m, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    (RAIZ / "src" / "datos" / "guion.json").write_text(json.dumps({"texto": texto_del_guion()}, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    huella(m)
    paso("tipos…")
    tsc = RAIZ / "node_modules" / "typescript" / "bin" / "tsc"
    r = subprocess.run(["node", str(tsc), "--noEmit", "-p", "tsconfig.json"], cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode:
        sys.exit("✗ Tipos:\n" + r.stdout[-2500:])
    paso("render…")
    r = subprocess.run(PY + [str(SKILL / "scripts" / "final.py")], cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode and "Timeout" in r.stdout + r.stderr:
        paso("un cuadro tardó de más; render otra vez…")
        r = subprocess.run(PY + [str(SKILL / "scripts" / "final.py")], cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace")
    salida = r.stdout + r.stderr
    lineas = [l.strip() for l in salida.splitlines()]
    medido = [l for k, l in enumerate(lineas) if l.startswith(("video ", "✘")) or (k and lineas[k - 1].startswith("video "))]
    for l in medido:
        print("  " + (l.split(":")[0] + ": es del director, no de momentos.json; entrega y díselo al usuario" if l.startswith("✘") else l), flush=True)
    if r.returncode:
        sys.exit("✗ final.py falló:\n" + salida[-2500:])
    video = RAIZ / "out" / f"{RAIZ.name}.mp4"
    paso("portada…")
    portada = RAIZ / "portada.png"
    palabras = json.loads((RAIZ / "src" / "datos" / "voz.json").read_text(encoding="utf-8"))["palabras"]
    propio = [w for w in (m.get("portada_titulo") or "").split() if normal(w)]
    n = len(propio) or next((k + 1 for k, p in enumerate(palabras) if re.search(r"[.!?]$", p["w"])), 0)
    hay_titular = 0 < n <= max(10, len(propio))
    if hay_titular:
        hasta = palabras[min(n, len(palabras)) - 1]["e"] + 10 / 30
        t = min(hasta - 0.15, (3 * n + 16) / 30)
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", f"{t:.2f}", "-i", str(video), "-frames:v", "1",
                        *(["-vf", "scale=1280:720:flags=lanczos"] if horizontal else []), str(portada)],
                       cwd=RAIZ, check=True, capture_output=True)
    else:
        fondo = palabras[min(n, len(palabras)) - 1]["e"] + 0.7 if hay_titular else 0.6
        subprocess.run(["node", str(BASE / "portada_sin_ia.mjs"), str(video), str(portada), "--titulo", titulo_portada(m.get("portada_titulo") or "") or titulo_guion(), "--t", f"{fondo:.2f}",
                        *(["--horizontal"] if horizontal else [])], cwd=RAIZ, check=True, capture_output=True)
    if not horizontal:
        subprocess.run(["node", str(BASE / "portada.mjs"), str(video), str(portada)], cwd=RAIZ, check=True, capture_output=True)
    for archivo_huella in RAIZ.rglob("*.huella"):
        if "node_modules" not in archivo_huella.parts:
            archivo_huella.unlink(missing_ok=True)
    paso(f"✓ listo: {video}\n  Mira {hoja(video)} (un cuadro cada 1.5 s) y {portada}.")


main()
