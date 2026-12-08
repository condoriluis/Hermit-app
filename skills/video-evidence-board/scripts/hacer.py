"""
El video entero en un comando, de fondo: de guion.md y momentos.json (lo único que escribe el agente) a
out/<carpeta>.mp4 con su portada, medido y con su hoja de cuadros para mirarlo.

    python -B -X utf8 <skill>/scripts/hacer.py --studio <Voz> [--dura <s>]   la voz de AI Studio (la línea `Voz:`)
    python -B -X utf8 <skill>/scripts/hacer.py --audio <archivo>             la que grabó el usuario (m4a, mp3, un video…)
    python -B -X utf8 <skill>/scripts/hacer.py                               otra vez, con la voz que ya hay
    python -B -X utf8 <skill>/scripts/hacer.py --revisa                      solo revisa momentos.json (un segundo)

`--dura`: los segundos que pidió el usuario. Si el guion se pasa o se queda corto por más del 12 %, lo dice antes de
pedir la voz, con cuántas palabras sobran o faltan (~2.3 palabras por segundo, el ritmo de documental narrado).

Desde la raíz del proyecto. En orden, y para en el primer ✗ diciendo qué arreglar:
1. Comprueba momentos.json contra guion.md y contra las listas del estilo (tipos de momento, movimientos de
   cámara, tipos de pieza, escenas de vineta, sellos, sonidos) en un segundo, antes de pagar la voz.
2. La voz (voz.py), solo si el guion cambió desde la última: arreglar un momento no paga otra voz.
3. Comprueba cada ancla (`palabra`) contra lo que la voz dijo de verdad, copia momentos.json a src/datos y los
   tipos.
4. final.py (render, la música si la pidió, comprobar, medir, huella), la portada y revision/hoja.png: un cuadro
   cada 1.5 s con lo que se dice, para mirarlo de un vistazo.
Si nuevo.py todavía empaqueta, lo espera.

El contrato de momentos.json del estilo (tablero de evidencias):
- `mapa`: {semilla, puntos:[{id, nombre, pos:[x,y], tipo}]} — los lugares que la historia nombra.
- `items`: las piezas que caen al tablero — {id, tipo: foto|memo|cita, pos, rot, …}: foto lleva `src` (archivo en
  public/fotos/) y/o `etiqueta`; memo lleva `cabecera`, `sub`, `lineas` (["> …", "  …"]); cita lleva `texto`,
  `quien`. `ex` numera la pieza (EX. 01…).
- `momentos`: en el orden en que se dicen, cada uno con `palabra` (las palabras dichas que lo abren) o `en`
  (segundos) y `tipo`:
    camara {hacia: id de pieza/punto/"tablero" o [x,y], zoom, movimiento: acercamiento|alejamiento|planeo|latigo}
    foto|memo|cita {item} — la pieza cae al tablero
    pin {item, etiqueta?} — pin rojo sobre un punto del mapa o una pieza
    cuerda {de, a, punteada?} — la cuerda se tiende entre dos puntos/piezas
    etiqueta|subrayado|circulo|tachado {item, texto?/linea?, lado?} — sobre una pieza; subrayado/circulo/tachado
      llevan `linea` (0 = la primera línea del memo)
    sello {item, texto} — sello de goma (CONTESTED, PROBED, CLASSIFIED, DENIED, UNSOLVED, CONFIRMED, REDACTED,
      CLOSED; máximo 2 por minuto)
    ano {pequeno, de, a, dura?} · intertitulo {titulo, sub?, cuerpo?, dura?} · vineta {escena:{tipo: mapa|noche,
      puntos?, ruta?, siluetas?, craft?, etiqueta?}, dura?} · tesis {tachar, linea, dura?} · titulo {titulo, sub,
      dura?} · red — beats de pantalla completa o el pull-out final.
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

# Palabras por segundo de la voz del estilo: documental narrado, ~2.3.
POR_SEGUNDO = 2.3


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

def catalogo() -> dict[str, set[str]]:
    """Los valores válidos de cada campo, leídos de la plantilla: el validador nunca se despega del código."""
    plan = (RAIZ / "src" / "director" / "plan.ts").read_text(encoding="utf-8")
    camara = (RAIZ / "src" / "camara.ts").read_text(encoding="utf-8")
    video = (RAIZ / "src" / "Video.tsx").read_text(encoding="utf-8")
    escenas = (RAIZ / "src" / "escenas.tsx").read_text(encoding="utf-8")

    # tipos de momento: los `case "…"` del switch de plan.ts (sin los default ni el red, que es especial).
    cuerpo = plan[plan.find("switch (tipo)"):] if "switch (tipo)" in plan else plan
    tipos = set(re.findall(r'case "([^"]+)":', cuerpo))
    tipos |= {"red"}
    movimientos = set(re.findall(r"^\s{2}(\w+):\s*\d+,?", camara[camara.find("const DURA"):camara.find("const EASE")], re.M))
    item_tipos = set(re.findall(r'"(foto|memo|cita)"', plan[plan.find("TIPOS_ITEM"):plan.find("TIPOS_ITEM") + 200]))
    sellos = {"CONTESTED", "PROBED", "CLASSIFIED", "DENIED", "UNSOLVED", "CONFIRMED", "REDACTED", "CLOSED"}
    sfx_lista = set(re.findall(r'"([a-z]+)"', re.search(r"const SFX = new Set\(\[([^\]]+)\]", video, re.S).group(1)))
    return {"tipos": tipos, "movimientos": movimientos, "item_tipos": item_tipos, "escena_tipos": {"mapa", "noche"}, "sellos": sellos, "sfx": sfx_lista}


_CAT: dict[str, set[str]] | None = None


def CAT() -> dict[str, set[str]]:
    """Las listas del estilo, leídas una vez de la plantilla (después de comprobar que estamos en el proyecto)."""
    global _CAT
    if _CAT is None:
        _CAT = catalogo()
    return _CAT

def _num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _pos_ok(v) -> bool:
    return isinstance(v, list) and len(v) == 2 and all(_num(n) for n in v)


def comprobar(m: dict, dichas: list[str], donde: str) -> list[str]:
    """Todo lo que está mal en momentos.json, de una vez."""
    errores: list[str] = errores_mojibake(m)
    momentos = m.get("momentos") or []
    items = m.get("items") or []
    if not momentos:
        return ["no tiene momentos"]
    if not isinstance(items, list):
        return ["`items` es una lista de piezas {id, tipo, pos, …}"]

    ids_items = {str(i.get("id")) for i in items if isinstance(i, dict) and i.get("id")}
    puntos_mapa = {str(p.get("id")) for p in ((m.get("mapa") or {}).get("puntos") or []) if isinstance(p, dict) and p.get("id")}
    tablero = m.get("tablero") or {}
    an, al = 4800, 2700
    if isinstance(tablero, dict):
        an = tablero.get("ancho", an) if _num(tablero.get("ancho", an)) else an
        al = tablero.get("alto", al) if _num(tablero.get("alto", al)) else al

    # --- las piezas declaradas -------------------------------------------------
    for i, it in enumerate(items):
        que = f"pieza {i + 1}"
        if not isinstance(it, dict):
            errores.append(f"{que}: es un objeto")
            continue
        que = f"pieza «{it.get('id', '?')}»"
        tipo = it.get("tipo")
        if tipo not in CAT()["item_tipos"]:
            errores.append(f"{que}: tipo «{tipo}» no existe (hay: {', '.join(sorted(CAT()['item_tipos']))})")
            continue
        if not it.get("id"):
            errores.append(f"{que}: le falta `id`")
        if not _pos_ok(it.get("pos")):
            errores.append(f"{que}: `pos` es [x, y] en el tablero (0–{an} × 0–{al})")
        else:
            x, y = it["pos"]
            if not (0 <= x <= an and 0 <= y <= al):
                errores.append(f"{que}: pos [{x}, {y}] se sale del tablero ({an}×{al})")
        if tipo == "memo" and not it.get("lineas"):
            errores.append(f"{que}: un memo lleva `lineas` (2–5 cortas, las claves con '> ')")
        if tipo == "cita" and not it.get("texto"):
            errores.append(f"{que}: una cita lleva `texto`")
        if tipo == "foto" and not it.get("src") and not it.get("etiqueta"):
            errores.append(f"{que}: una foto lleva `src` (archivo en public/fotos/) o `etiqueta`")

    # --- los momentos ----------------------------------------------------------
    entradas = {m2.get("item") for m2 in momentos if isinstance(m2, dict) and m2.get("tipo") in ("foto", "memo", "cita")}
    for k, it in enumerate(items):
        if isinstance(it, dict) and it.get("id") and it["id"] not in entradas:
            errores.append(f"pieza «{it['id']}» no tiene momento que la ponga ({', '.join(sorted(CAT()['item_tipos']))} {{item}}): caería sin aparecer")

    antes = -1
    sellos = 0
    dur_total = 0.0
    for k, mo in enumerate(momentos):
        que = f"momento {k + 1}"
        if not isinstance(mo, dict):
            errores.append(f"{que}: es un objeto")
            continue
        tipo = mo.get("tipo")
        if tipo not in CAT()["tipos"]:
            errores.append(f"{que}: no hay tipo «{tipo}» (hay: {', '.join(sorted(CAT()['tipos']))})")
            continue
        que = f"momento {k + 1} ({tipo})"
        p = mo.get("palabra")
        if tipo == "red":
            pass  # el pull-out final no necesita ancla: cae solo al terminar el video
        elif p:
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
        elif not _num(mo.get("en")):
            errores.append(f"{que}: lleva `palabra` (las palabras dichas que abren el evento) o `en` (segundos)")
        elif _num(mo.get("en")):
            dur_total = max(dur_total, float(mo["en"]))

        # campos por tipo
        if tipo == "camara":
            hacia = mo.get("hacia")
            if hacia is None:
                errores.append(f"{que}: `hacia` es un id de pieza/punto, \"tablero\" o [x, y]")
            elif isinstance(hacia, str) and hacia != "tablero" and hacia not in ids_items and hacia not in puntos_mapa:
                errores.append(f"{que}: `hacia` «{hacia}» no es pieza ni punto del mapa (ni \"tablero\")")
            if mo.get("movimiento") and mo["movimiento"] not in CAT()["movimientos"]:
                errores.append(f"{que}: movimiento «{mo['movimiento']}» no existe (hay: {', '.join(sorted(CAT()['movimientos']))})")
            if mo.get("zoom") is not None and not (_num(mo["zoom"]) and 0.5 <= mo["zoom"] <= 6):
                errores.append(f"{que}: `zoom` va de 0.5 a 6")
        if tipo in ("foto", "memo", "cita"):
            if mo.get("item") not in ids_items:
                errores.append(f"{que}: `item` «{mo.get('item')}» no está en `items`")
        if tipo == "pin":
            ref = mo.get("item")
            if ref not in ids_items and ref not in puntos_mapa:
                errores.append(f"{que}: `item` «{ref}» no es pieza ni punto del mapa")
        if tipo == "cuerda":
            for campo in ("de", "a"):
                ref = mo.get(campo)
                if ref not in ids_items and ref not in puntos_mapa and not _pos_ok(ref):
                    errores.append(f"{que}: `{campo}` «{ref}» no es pieza, punto del mapa ni [x, y]")
        if tipo in ("etiqueta", "subrayado", "circulo", "tachado", "sello"):
            if mo.get("item") not in ids_items:
                errores.append(f"{que}: `item` «{mo.get('item')}» no está en `items`")
            if tipo == "etiqueta" and not mo.get("texto"):
                errores.append(f"{que}: la etiqueta lleva `texto` (SUBJECT · FECHA/ROL)")
            if tipo in ("subrayado", "circulo", "tachado"):
                it = next((i for i in items if isinstance(i, dict) and i.get("id") == mo.get("item")), None)
                nlin = len(it.get("lineas") or []) if it else 0
                if not _num(mo.get("linea")) or not (0 <= mo["linea"] < max(1, nlin)):
                    errores.append(f"{que}: `linea` va de 0 a {max(0, nlin - 1)} (las líneas del memo)")
            if tipo == "sello":
                sellos += 1
                if mo.get("texto") and str(mo["texto"]).upper() not in CAT()["sellos"]:
                    errores.append(f"{que}: sello «{mo['texto']}» no existe (hay: {', '.join(sorted(CAT()['sellos']))}; máximo 2 por minuto)")
        if tipo == "titulo" and not mo.get("titulo"):
            errores.append(f"{que}: el título lleva `titulo`")
        if tipo == "ano" and not (mo.get("de") and mo.get("a")):
            errores.append(f"{que}: la tarjeta de año lleva `de` y `a` (el odómetro, p. ej. 1993 → 1997)")
        if tipo == "intertitulo" and not mo.get("titulo"):
            errores.append(f"{que}: el intertítulo lleva `titulo`")
        if tipo == "tesis" and not (mo.get("tachar") and mo.get("linea")):
            errores.append(f"{que}: la tesis lleva `tachar` (la frase oficial) y `linea` (la conclusión)")
        if tipo == "vineta":
            esc = mo.get("escena")
            if not isinstance(esc, dict) or esc.get("tipo") not in CAT()["escena_tipos"]:
                errores.append(f"{que}: `escena.tipo` es mapa o noche")
        if _num(mo.get("dura")) and mo["dura"] <= 0:
            errores.append(f"{que}: `dura` es en segundos y va en positivo")

    if sellos > max(2, int(dur_total / 60) * 2 + 2):
        errores.append(f"hay {sellos} sellos: el estilo permite ~2 por minuto (la énfasis pierde fuerza)")

    # El ritmo del estilo: documental narrado ~2.3 palabras por segundo; menos de ~60 palabras no llena 25 s.
    n = len(palabras_de(texto_del_guion()))
    if n and n < 45:
        errores.append(f"el guion tiene {n} palabras: el documental necesita 100–140 (45–60 s); este se queda en ~{n / POR_SEGUNDO:.0f} s")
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
        {str(mo.get("tipo")) for mo in m.get("momentos") or [] if mo.get("tipo")})}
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
    for l in lineas:
        if l.startswith(("✓", "✗", "⚠")) or "listo:" in l:
            print("  " + l, flush=True)
    if r.returncode:
        sys.exit("✗ final.py falló (arriba).")
    video = next((p for p in sorted((RAIZ / "out").glob("*.mp4")) if not p.stem.startswith(("render", "borrador", "_"))), None)
    if video is None:
        sys.exit("✗ No salió ningún mp4 en out/.")
    paso("portada…")
    subprocess.run(["node", str(BASE / "portada_sin_ia.mjs"), str(video), str(RAIZ / "portada.png"),
                    "--titulo", titulo_portada(m.get("portada_titulo") or "") or titulo_guion(), "--horizontal"],
                   cwd=RAIZ, check=True, capture_output=True)
    paso("hoja de revisión…")
    h = hoja(video)
    print(f"✓ listo: {video}\n  revisión en {h.relative_to(RAIZ)}", flush=True)


main()
