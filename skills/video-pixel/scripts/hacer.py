"""
El video «máquina en píxeles» en un comando: valida la hoja de escena, sintetiza o corta la música,
renderiza y comprueba. Lo único que escribe el agente es `src/datos/escena.json`.

    python -B -X utf8 <skill>/scripts/hacer.py          (desde la raíz del proyecto)
    python -B -X utf8 <skill>/scripts/hacer.py --revisa  solo valida escena.json (un segundo)

De `escena.json`: `maquina` (del catálogo), `tema` (taller|synthwave), `compases`, `bpm`/`pista`
opcionales, el `gancho` (título + stat + apunta), los `capitulos` (pregunta, respuesta, etiquetas con
su ancla y negra), `juntos`, `pago` y `cierre`. Todo en MAYÚSCULAS con la fuente de puntos.

En orden, y para en el primer ✗:
1. Valida escena.json contra las máquinas, la fuente y la aritmética de la escalera (que la hoja quepa
   en los compases) — antes de renderizar.
2. musica.py: la pista del usuario o el loop sintetizado → public/musica.wav + src/datos/ritmo.json.
3. final.py: render a 60 fps, comprobar.mjs, huella y portada.
Si nuevo.py todavía empaqueta, lo espera.
"""

import json
import math
import re
import subprocess
import sys
import time
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
RAIZ = Path.cwd()
DATOS = RAIZ / "src" / "datos"
MAQUINAS_DIR = SKILL / "plantilla" / "src" / "maquinas"


def esperar_listo() -> None:
    marca = RAIZ / ".listo"
    if not marca.exists():
        print("nuevo.py todavía no termina (empaqueta el proyecto); espero…", flush=True)
        while not marca.exists():
            time.sleep(2)


def catalogo_maquinas() -> dict[str, dict]:
    """id → {archivo, anclas} leyendo el registro y cada módulo de máquina."""
    index = (MAQUINAS_DIR / "index.ts").read_text(encoding="utf-8")
    salida = {}
    for mid, crear in re.findall(r"(\w+):\s*(crear\w+)", index):
        # el archivo es el id en minúsculas (convención del estilo)
        archivo = MAQUINAS_DIR / f"{mid}.ts"
        anclas = set()
        if archivo.exists():
            anclas = set(re.findall(r'ancla\("(\w+)"', archivo.read_text(encoding="utf-8")))
        salida[mid] = {"archivo": str(archivo), "anclas": anclas, "crear": crear}
    return salida


def caracteres_fuente() -> set[str]:
    src = (SKILL / "plantilla" / "src" / "fuente.ts").read_text(encoding="utf-8")
    bloque = src.split("export const FUENTE")[1].split("};")[0]
    return {(a or b) for a, b in re.findall(r'^\s+(?:"(.)"|(\w)): g\(', bloque, re.M)}


def palabras(t: str) -> int:
    return len([w for w in re.split(r"\s+", t.strip()) if w])


def validar(escena: dict) -> list[str]:
    errores: list[str] = []
    maq = catalogo_maquinas()
    chars = caracteres_fuente()

    mid = escena.get("maquina")
    if mid not in maq:
        errores.append(f"maquina «{mid}» no existe (hay: {', '.join(sorted(maq)) or 'ninguna'})")
        return errores
    info = maq[mid]

    tema = escena.get("tema")
    if tema not in ("taller", "synthwave"):
        errores.append(f"tema «{tema}» no válido (taller | synthwave)")

    compases = escena.get("compases")
    if not isinstance(compases, int) or not 8 <= compases <= 24:
        errores.append(f"compases {compases}: entero entre 8 y 24 (el estilo usa 12–18)")
        compases = 16

    def revisar_texto(texto: str, donde: str, max_palabras: int | None = None) -> None:
        if not isinstance(texto, str) or not texto.strip():
            errores.append(f"{donde}: falta el texto")
            return
        malos = sorted({c for c in texto.upper() if c not in chars})
        if malos:
            errores.append(f"{donde}: caracteres que la fuente de puntos no dibuja: {''.join(malos)}")
        if max_palabras and palabras(texto) > max_palabras:
            errores.append(f"{donde}: {palabras(texto)} palabras (máx. {max_palabras}): «{texto}»")

    # gancho
    g = escena.get("gancho") or {}
    titulo = g.get("titulo") or []
    if not isinstance(titulo, list) or not 1 <= len(titulo) <= 3:
        errores.append("gancho.titulo: lista de 1 a 3 líneas")
    else:
        for i, l in enumerate(titulo):
            revisar_texto(l, f"gancho.titulo[{i}]", 6)
    if g.get("sub"):
        revisar_texto(g["sub"], "gancho.sub", 8)
    if g.get("apunta"):
        revisar_texto(g["apunta"], "gancho.apunta", 8)

    # capítulos
    caps = escena.get("capitulos") or []
    if not 1 <= len(caps) <= 4:
        errores.append(f"capitulos: {len(caps)} (entre 1 y 4)")
    vistos_lentos = []
    for i, c in enumerate(caps):
        donde = f"capitulos[{i}]"
        if c.get("n") != i + 1:
            errores.append(f"{donde}.n debe ser {i + 1} (el badge ①②③④ va en orden)")
        revisar_texto(c.get("pregunta", ""), f"{donde}.pregunta", 5)
        revisar_texto(c.get("respuesta", ""), f"{donde}.respuesta", 6)
        lento = c.get("lento")
        if lento is not None:
            if not isinstance(lento, int) or lento < 2 or (lento & (lento - 1)):
                errores.append(f"{donde}.lento {lento}: potencia de 2 ≥ 2")
            vistos_lentos.append(lento)
        for j, et in enumerate(c.get("etiquetas") or []):
            ed = f"{donde}.etiquetas[{j}]"
            revisar_texto(et.get("texto", ""), f"{ed}.texto", 4)
            ancla = et.get("ancla")
            if info["anclas"] and ancla not in info["anclas"]:
                errores.append(f"{ed}.ancla «{ancla}» no existe en {mid} (hay: {', '.join(sorted(info['anclas']))})")
            en = et.get("en")
            if not isinstance(en, int) or not 0 <= en <= 7:
                errores.append(f"{ed}.en {en}: negra dentro del capítulo (0–7)")
        chips = c.get("chips")
        if chips:
            pasos = chips.get("pasos") or []
            orden = chips.get("orden") or []
            if not pasos or not orden:
                errores.append(f"{donde}.chips: faltan pasos u orden")
            else:
                for k, p in enumerate(pasos):
                    revisar_texto(p, f"{donde}.chips.pasos[{k}]", 3)
                if any(not isinstance(o, int) or o < -1 or o >= len(pasos) for o in orden):
                    errores.append(f"{donde}.chips.orden: índices en -1..{len(pasos) - 1}")
    if vistos_lentos and vistos_lentos != sorted(vistos_lentos, reverse=True):
        errores.append("los lento de los capítulos deben bajar (cada capítulo x2 más rápido)")

    # juntos / pago / cierre
    for et in ((escena.get("juntos") or {}).get("etiquetas") or []):
        revisar_texto(et.get("texto", ""), "juntos.etiquetas.texto", 4)
        ancla = et.get("ancla")
        if info["anclas"] and ancla not in info["anclas"]:
            errores.append(f"juntos.etiquetas.ancla «{ancla}» no existe en {mid}")
        en = et.get("en")
        if not isinstance(en, int) or not 0 <= en <= 6:
            errores.append(f"juntos.etiquetas.en {en}: negra dentro de juntos (0–6)")
    pago = escena.get("pago") or {}
    if pago.get("texto"):
        revisar_texto(pago["texto"], "pago.texto", 7)
    if pago.get("sticker"):
        revisar_texto(pago["sticker"], "pago.sticker", 2)
    cierre = escena.get("cierre") or {}
    lineas = cierre.get("lineas") or []
    if not 1 <= len(lineas) <= 2:
        errores.append("cierre.lineas: de 1 a 2 líneas")
    for i, l in enumerate(lineas):
        revisar_texto(l, f"cierre.lineas[{i}]", 4)

    # la aritmética de la escalera: que la hoja quepa en los compases
    lento_max = escena.get("lentoMax")
    if lento_max is not None and (not isinstance(lento_max, int) or lento_max < 8 or (lento_max & (lento_max - 1))):
        errores.append(f"lentoMax {lento_max}: potencia de 2 ≥ 8")
        lento_max = None
    # el tope real lo da la máquina (no lo leemos aquí: se valida en el render si no cuadra)
    n_cap = len(caps)
    if n_cap and not errores:
        # misma cuenta que director/plan.ts; lentoMax por omisión 128 (el de taladro) si no se sabe
        lm = lento_max or 128
        pasos = int(math.log2(lm))
        cap0 = math.ceil((4 + pasos) / 4) * 4
        juntos_l = lm >> n_cap
        halvings = int(math.log2(juntos_l)) if juntos_l > 0 else 0
        ramp_neg = max(4, 2 * halvings)
        real_neg = cap0 + n_cap * 8 + 4 + 4 + ramp_neg
        loop_neg = real_neg + 8
        if loop_neg + 4 > compases * 4:
            errores.append(
                f"la hoja no cabe en {compases} compases (hacen falta ≥ {math.ceil((loop_neg + 4) / 4)}): "
                f"baja lentoMax, quita un capítulo o sube compases (máx. 18)"
            )

    bpm = escena.get("bpm")
    if bpm is not None and not (90 <= float(bpm) <= 160):
        errores.append(f"bpm {bpm}: entre 90 y 160 (el estilo medido: 115–130)")
    return errores


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    esperar_listo()
    escena_path = DATOS / "escena.json"
    if not escena_path.exists():
        sys.exit("falta src/datos/escena.json: la hoja de la máquina (ver SKILL.md)")
    escena = json.loads(escena_path.read_text(encoding="utf-8"))

    errores = validar(escena)
    if errores:
        print("✗ escena.json:")
        for e in errores:
            print("  -", e)
        sys.exit(1)
    if "--revisa" in sys.argv:
        print("escena.json ok")
        return

    correr(sys.executable, "-B", "-X", "utf8", str(SKILL / "scripts" / "musica.py"))
    correr(sys.executable, "-B", "-X", "utf8", str(SKILL / "scripts" / "final.py"))


def correr(*cmd: str, **kw) -> None:
    print("›", " ".join(cmd), flush=True)
    subprocess.run(list(cmd), check=True, **kw)


main()
