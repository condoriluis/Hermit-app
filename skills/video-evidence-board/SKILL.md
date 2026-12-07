---
name: video-evidence-board
description: Hace un mini-documental horizontal estilo Netflix true-crime — un tablero de evidencias con mapa, fotos pineadas, memos, hilo rojo, sellos de goma y una cámara que vuela entre las piezas al ritmo de la voz. 1920×1080, 60 s en adelante, con año que rueda, intertítulos, vineta sepia, tesis y título con glitch. Úsala cuando pidan un documental de misterio, un caso real, una historia de investigación o un video «como los de Netflix» para YouTube.
---

# Video tablero de evidencias

Escribes dos archivos y corres un comando. El guion (`guion.md`) y `momentos.json`: qué pieza cae al tablero, qué
pin, qué cuerda, qué sello y adónde vuela la cámara en cada palabra dicha. La plantilla (Remotion, DOM/SVG — sin
three.js) pinta el tablero de 4800×2700 con su mapa, las piezas, las cuerdas y los sellos bajo una cámara 2D que
nunca se para; `hacer.py` hace la voz, renderiza, mide y pone la portada. **No escribas código ni abras la
plantilla**: todo se dice en `momentos.json`.

`<skill>` es esta carpeta y `<base>` es `video-base`, junto a ella. Los scripts van con el `python` del sistema.

## Lo que el usuario pidió y no se negocia

- **El formato lo dice el mensaje** (`Formato: vertical` u `horizontal`; sin línea, **horizontal** — el estilo
  nació documental para YouTube, 1920×1080 a 30 fps). En vertical (1080×1920) el mismo tablero se ve por una
  franja alta: la cámara enfoca las piezas igual y los beats se centran; no se recorta ni se rellena.
- **La voz manda cada evento**: cada pieza, pin, cuerda, subrayado, sello y movimiento de cámara arranca 2 cuadros
  antes de la palabra que lo provoca (o con `en` en segundos). Si un evento visual no lo dice la voz, no va.
- **La cámara nunca para del todo**: dentro de cada tramo hay empuje lento (+5 % de zoom), deriva y rotación
  mínima; los movimientos son `acercamiento`, `alejamiento`, `planeo` y `latigo` (whip-pan con blur).
- **Un evento cada 1.5–3 s**, máximo 2.5 s de quietud; los cambios grandes caen en el inicio de frase, los
  micro-eventos en la palabra exacta. Tras un sello o un número grande, 0.6–1.0 s de solo empuje.
- **La historia es documental de investigación**: cronología con lugares, nombres, documentos y veredicto. Los
  hechos que narra tienen que ser reales y verificables (el estilo vive de la credibilidad del expediente).
- **Paleta cerrada**: tablero verde azulado `#1f3634`, papel crema `#ebe4d0`, tinta `#1d1b18`, rojo `#c8202a` como
  único acento. Nada de otro color de marca.
- **Máximo ~2 sellos por minuto**: el sello es el veredicto, no el adorno.
- **La voz la graba el usuario**, o la generas en AI Studio si el mensaje trae `Voz:`. Ritmo documental narrado,
  ~2.3 palabras por segundo (130–150 ppm); pausas secas, como quien lee un expediente.
- **Música opcional**: solo si el mensaje trae `Música: de fondo` (`--musica` en nuevo.py); drone tenso bajo la
  voz, lo pone `musica.py` de video-base.

## Pasos

1. **Proyecto**: `python -B <skill>/scripts/nuevo.py <carpeta> [--formato vertical|horizontal] [--musica]`
   (`<carpeta>` = la ruta completa de la línea `Carpeta:`; sin ella, `tablero-<tema>` en el directorio actual).
   Deja `.listo` al final. `Formato: horizontal` → `--formato horizontal`; `Formato: vertical` → `--formato
   vertical`.
2. **Material**: las fotos del expediente van en `public/fotos/` (las del usuario, o generadas/archivo con la
   licencia que corresponda, en b/n con tratamiento del estilo). Los documentos del memo se escriben en
   `momentos.json`, no como imagen.
3. **Guion** (`guion.md`): la investigación narrada — año/lugar, qué se vio, quién, qué se investigó, qué se
   concluyó (o quedó sin resolver). ~2.3 palabras por segundo: 140 palabras ≈ 60 s, 280 ≈ 120 s. Título con `# `.
   Cada lugar, nombre y frase clave se dice literal (los anclas `palabra` salen de ahí). La línea
   `portada_titulo`: 2–5 palabras, la promesa del mini-documental (miniatura de YouTube).
4. **Momentos** (`momentos.json` en la raíz): ver el contrato abajo.
5. **Revisa sin costo**: `python -B -X utf8 <skill>/scripts/hacer.py --revisa` — valida todo en un segundo.
6. **La voz y el video**: `python -B -X utf8 <skill>/scripts/hacer.py --studio <Voz>` (o `--audio <archivo>`).
   Tarda lo que tarda la voz + el render; déjalo de fondo.

## `momentos.json`

```json
{
  "mapa": {
    "semilla": 7,
    "puntos": [
      { "id": "hx", "nombre": "HENDERSON", "pos": [1900, 1500], "tipo": "ciudad" }
    ]
  },
  "items": [
    {
      "id": "p_orbs", "tipo": "foto", "pos": [1400, 2100], "rot": -3,
      "src": "fotos/orbs.jpg", "etiqueta": "SIERRA ESTRELLA · 10:00 PM", "ex": 1
    },
    {
      "id": "m_usaf", "tipo": "memo", "pos": [3300, 2300], "rot": 1.5,
      "cabecera": "USAF / LUKE AFB — CASE MEMO", "sub": "OPERATION SNOWBIRD (MAR 1997)",
      "lineas": ["> 10:00 PM ORBS:", "  LUU-2B/B ILLUMINATION FLARES", "> 8:30 PM SILENT V-CRAFT:"], "ex": 2
    }
  ],
  "momentos": [
    { "tipo": "ano", "palabra": "trece de marzo", "pequeno": "13 MARCH", "de": "1993", "a": "1997", "dura": 4 },
    { "tipo": "camara", "en": 4, "hacia": "hx", "zoom": 2.4, "movimiento": "acercamiento" },
    { "tipo": "pin", "item": "hx", "etiqueta": "HENDERSON, NV · 7:55 PM" },
    { "tipo": "cuerda", "de": "hx", "a": "ty", "punteada": true },
    { "tipo": "foto", "item": "p_orbs" },
    { "tipo": "subrayado", "item": "m_usaf", "linea": 1 },
    { "tipo": "sello", "item": "m_usaf", "texto": "CONTESTED" },
    { "tipo": "tesis", "tachar": "MILITARY FLARES.", "linea": "STILL UNSOLVED." },
    { "tipo": "titulo", "titulo": "THE PHOENIX LIGHTS", "sub": "MARCH 13, 1997 · ARIZONA" },
    { "tipo": "red" }
  ]
}
```

- **`palabra`** (momento): las palabras dichas que abren el evento (de una a tres, seguidas y tal cual, en el orden
  en que se dicen). Sin `palabra`, `en`: el segundo del video en que arranca. Mezclar ambos es válido pero los
  anclados a palabra son los que se sienten dirigidos.
- **El tablero**: lienzo de 4800×2700; `pos` de piezas y puntos del mapa van en esas coordenadas (el centro es
  ~[2400, 1350]). Reparte las piezas por zonas (mapa arriba/izquierda, memos a la derecha, fotos abajo) para que
  los vuelos de cámara tengan recorrido.
- **`items`**: las piezas que caen — `tipo`: `foto` (lleva `src` en `public/fotos/` y/o `etiqueta` de fecha/lugar),
  `memo` (lleva `cabecera` `ORG — TIPO`, `sub` y `lineas`: líneas de 2–5, las claves con `> `, telegráficas),
  `cita` (lleva `texto` y `quien`). `rot` ±3°, `ex` numera (EX. 01…), `ladoEtiqueta`/`cabecera`/`sub` afinan.
- **`momentos`**:
  - `camara {hacia, zoom, movimiento}` — `hacia`: id de pieza/punto, `"tablero"` o `[x,y]`; `zoom` 0.5–6 (2.0–2.8
    para leer una pieza, ~1.0 para el mapa, <1 para el pull-out).
  - `foto|memo|cita {item}` — la pieza cae al tablero (cae una vez; si la repites, vuelve a entrar).
  - `pin {item, etiqueta?}` — pin rojo sobre un punto del mapa o una pieza ya puesta.
  - `cuerda {de, a, punteada?}` — el hilo rojo se tiende entre dos puntos, piezas o pins (débiles = `punteada`).
  - `etiqueta {item, texto, lado?}` — la etiqueta negra de sujeto (SUBJECT · FECHA/ROL) junto a una pieza.
  - `subrayado|circulo|tachado {item, linea}` — el marcador rojo sobre la línea `linea` (0 = primera) del memo;
    `circulo` la rodea, `tachado` la tacha.
  - `sello {item, texto}` — sello de goma: CONTESTED, PROBED, CLASSIFIED, DENIED, UNSOLVED, CONFIRMED,
    REDACTED, CLOSED. Máximo ~2 por minuto.
  - `ano {pequeno, de, a, dura?}` — tarjeta de año con odómetro (`13 MARCH` + 1993 → 1997).
  - `intertitulo {titulo, sub?, cuerpo?, dura?}` — frase serif a pantalla completa («Two hours later.»).
  - `vineta {escena, dura?}` — inserto de película muda sepia: `escena.tipo` = `mapa` (puntos, ruta, siluetas,
    etiqueta) o `noche` (siluetas, craft, etiqueta).
  - `tesis {tachar, linea, dura?}` — la respuesta oficial tachada en rojo y la conclusión que queda.
  - `titulo {titulo, sub, dura?}` — el título del documental con glitch RGB y sublínea mono.
  - `red` — el pull-out final: la cámara se retira a todo el tablero.

## La dirección (cómo se ve bien)

- **El expediente cuenta la historia**: cada lugar nombrado → pin en el mapa + etiqueta; cada nombre → etiqueta
  junto a su foto; cada documento citado → memo con sus líneas; cada conexión → cuerda; cada contradicción →
  subrayado/círculo/tachado; cada veredicto → sello.
- **La cámara es el narrador**: abre en plano general del tablero, vuela a lo que se dice (acercamiento), se
  aleja para revelar la red (`NETWORK_REVEAL` = varios `cámara` seguidos o un `red`), y el `latigo` se reserva
  para saltos bruscos entre zonas lejanas (8–12 cuadros, con whoosh).
- **Los beats de pantalla completa separan los capítulos**: año al abrir época, intertítulo al cambiar de tiempo,
  vineta para lo que nadie filmó, tesis antes del título. No abuses: uno cada tanto, no tres seguidos.
- **Sonido ya viene mapeado**: papel al caer piezas, pin al clavarse, zip al tender cuerdas, clics de máquina en
  etiquetas, chirrido de marcador en subrayados/círculos, thud del sello, whoosh en el látigo, traqueteo de
  proyector en vineta, glitch en el título. No hay `sfx` por momento: sale solo del tipo.
- **La portada**: en horizontal es la miniatura de YouTube (1280×720, `portada.png`, no va dentro del video); en
  vertical es el primer cuadro (la hace `portada_sin_ia.mjs`/`portada.mjs` como en todo estilo).
- **La tesis es el golpe**: la frase oficial se tacha en rojo y la conclusión aparece palabra a palabra — es el
  beat que se recuerda; dale aire (0.6–1 s de empuje antes y después).

## Errores ya vistos

- `palabra` que no está literal en el guion → `hacer.py --revisa` lo dice; usa `en` si la voz lo dice distinto.
- Pieza sin momento que la ponga → el validador la nombra: o la retiras de `items` o le das su `foto|memo|cita`.
- `subrayado` con `linea` fuera de rango → cuenta las `lineas` del memo desde 0.
- Demasiados sellos → el estilo permite ~2 por minuto; el sello es el veredicto.
- Piezas todas en el centro → la cámara no tiene adónde volar: reparte por zonas del tablero.
- Guion de menos de ~100 palabras → el documental se queda en ~40 s: cuenta una investigación con cuerpo.
