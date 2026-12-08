---
name: video-pixel
description: Hace un video «cómo funciona una máquina» en pixel art 3D — un motor three.js procedural que renderiza a 270×480 y se agranda ×4 con píxeles duros, paleta medida y dithering Bayer. Sin voz: la música sintetizada a 115–130 BPM es el reloj, con el buzo de slow-motion en escalera (×2 ×4 … ×1024), capítulos ①②③④ que abren con «x2 FASTER!», el sello REAL SPEED y un loop que cierra en el primer cuadro. Úsela cuando pidan explicar cómo funciona algo (un motor, un taladro, un motor radial, un cepillo), un video estilo pixel/synthwave, o «cómo funciona X» en vertical para TikTok/Reels/Shorts.
---

# Video máquina en píxeles

Escribes **un solo archivo** — `src/datos/escena.json`, la hoja de la máquina — y corres un comando.
La plantilla (Remotion + three.js a baja resolución + canvas 2D para la UI) renderiza la máquina en
pixel duro, la música a 120 BPM marca cada negra y el director convierte la hoja en la línea de tiempo
entera: gancho → buzo TOO FAST TO SEE → capítulos → JUNTOS → PAGO → rampa → REAL SPEED → stat → loop.
**No escribas código ni abras la plantilla**: todo se dice en `escena.json` y `musica.py`/`final.py`
hacen el resto.

`<skill>` es esta carpeta y `<base>` es `video-base`, junto a ella.

## Lo que el usuario pidió y no se negocia

- **Sin voz**: el estilo no lleva narración ni subtítulos. La música (115–130 BPM, kick en cada negra,
  el último compás enlaza con el primero) y el texto en pantalla lo cuentan todo. Si el mensaje trae
  una pista del usuario, va en `escena.pista` (ruta del archivo); si no, `musica.py` sintetiza el loop.
- **Formato**: el mensaje lo dice (`Formato: vertical` u `horizontal`); sin línea, **vertical**
  (1080×1920 a 60 fps, ~22–32 s / 12–18 compases — el formato medido del kit). En horizontal
  (1920×1080) la misma hoja y la misma línea de tiempo: la máquina y la UI se reparten el ancho
  (el HUD ya se posiciona en proporción). `nuevo.py --formato horizontal` lo activa.
- **Temas**: `taller` (WORKSHOP: navy + amarillo, placas crema con franja de peligro) o `synthwave`
  (indigo + naranja/rosa/cian, caja negra con keyword amarillo). Se elige en `escena.tema`.
- **La máquina viene del catálogo**: hoy solo `taladro` (WORKSHOP, refs 01–10 del kit). Si el usuario
  pide otra máquina (motor de coche, cepillo, radial…), primero hay que crear su módulo en
  `plantilla/src/maquinas/` siguiendo `taladro.ts` — eso sí es trabajo de código, una vez por máquina.
- **Textos en MAYÚSCULAS** con la fuente de puntos 5×7: sin acentos, sin minúsculas, sin caracteres
  que la fuente no dibuja (`hacer.py --revisa` los lista). Números reales siempre que se pueda.
- **La hoja quepa**: la escalera completa (buzo + capítulos + rampa + loop) debe entrar en `compases`;
  `hacer.py` calcula y avisa si no cabe.

## Pasos

1. **Proyecto**: `python -B <skill>/scripts/nuevo.py <carpeta> [--formato vertical|horizontal]`
   (`<carpeta>` = la ruta completa de la línea `Carpeta:`; un nombre suelto cae en el directorio actual,
   un nivel arriba si hay `package.json`). Deja `.listo` al final (~1 min la primera vez por el
   empaquetado). `Formato: horizontal` → `--formato horizontal`.
2. **La hoja** (`src/datos/escena.json`): ver el contrato abajo. La plantilla ya trae un ejemplo
   completo con el taladro — úsalo de molde y cámbialo.
3. **Revisa sin costo**: `python -B -X utf8 <skill>/scripts/hacer.py --revisa` — valida escena.json
   (máquina, tema, textos, anclas, capítulos, que la hoja quepa) en un segundo.
4. **El video**: `python -B -X utf8 <skill>/scripts/hacer.py` — sintetiza o corta la música, renderiza
   a 60 fps, limita el pico, comprueba y guarda la huella. Tarda unos minutos; déjalo de fondo.
5. **Portada**: en vertical, `portada.png` (el primer cuadro del video sirve: saca el frame 0 con
   ffmpeg y ponle el texto del gancho encima si hace falta legibilidad) y corre
   `node <base>/scripts/portada.mjs out/<carpeta>.mp4 portada.png` según `PORTADA.md` de video-base.
   En horizontal no va dentro del video: `portada.png` es la miniatura de YouTube (1280×720).

## `escena.json`

```json
{
  "maquina": "taladro",
  "tema": "taller",
  "compases": 16,
  "bpm": 120,
  "gancho": {
    "titulo": ["HOW DOES A", "DRILL", "WORK?"],
    "sub": "15,360 RPM: FASTER THAN F1",
    "apunta": "THE MOTOR: 15,360 RPM"
  },
  "capitulos": [
    {
      "n": 1,
      "pregunta": "WHAT SPINS IT?",
      "respuesta": "COILS PULL A MAGNET",
      "etiquetas": [
        { "texto": "COPPER COIL", "ancla": "bobina", "en": 1 },
        { "texto": "MAGNET N", "ancla": "magN", "en": 2 }
      ],
      "chips": { "pasos": ["SUCK", "SQUEEZE", "BANG", "BLOW"], "orden": [0, 1, 2, 3, -1, 0, 1, 2] }
    }
  ],
  "juntos": { "etiquetas": [{ "texto": "16x STRONGER", "ancla": "corona", "en": 2 }] },
  "pago": { "texto": "IT'S ALL GEARS", "sticker": "BANG!" },
  "cierre": { "lineas": ["15,360 RPM.", "FASTER THAN F1"] },
  "lentoMax": 128,
  "seguimiento": "@TU-USUARIO",
  "pista": "musica-del-usuario.mp3"
}
```

- `titulo`: 1–3 líneas de 4–6 palabras; la última (o la del medio si son 3) va en color clave.
- `sub`: ≤ 8 palabras, un número real si existe (`15,360 RPM: FASTER THAN F1`).
- `apunta`: etiqueta puntero junto al stat (opcional).
- `capitulos`: 1–4, `n` en orden. `pregunta` 2–5 palabras, `respuesta` 2–6 (una ecuación o comparación).
  `etiquetas[].en` = negra dentro del capítulo (0–7) en que aparece; `ancla` = nombre de ancla de la
  máquina (las de `taladro` están en `maquinas/taladro.ts`, función `anclas()`). `chips` (opcional):
  `pasos` cortos que se iluminan en `orden` (índice de paso o −1 = todos apagados), una por negra.
- `juntos.etiquetas`: las piezas clave juntas en la vista general, `en` 0–6.
- `pago.sticker`: golpe de impacto de 1–2 palabras (`BANG!`); `pago.texto`: la frase de pago ≤ 7 palabras.
- `cierre.lineas`: 1–2 líneas que se mecanografían en el stat final (la segunda va más grande).
- `lentoMax`: tope del buzo, potencia de 2 ≥ 8 (defecto: el de la máquina, 128 en el taladro). La
  escalera es ×2 por capítulo: cap1 = lentoMax, cap2 = lentoMax/2, etc.
- `seguimiento`: si viene, el último compás muestra la tarjeta FOLLOW en vez del título re-escrito.
- `pista`: ruta a un audio del usuario (se corta al compás y se iguala a −14 LUFS); sin ella, loop
  sintetizado (`scripts/musica.py`: kick cada negra, bajo, pads, arpegio; tema `taller` o `synthwave`).

## Cómo funciona por dentro (para depurar, no para escribir)

- `src/director/plan.ts` convierte la hoja en `PLAN`: secciones en negras, tramos de lentitud, eventos
  de UI con su cuadro, `mt[f]` = tiempo de máquina por cuadro (kinemática verdadera: los engranajes no
  mienten) y poses de cámara por sección con transiciones de 4 negras.
- `src/maquinas/<id>.ts` es el módulo de la máquina: `construir`, `animar(mt, estado)`, `anclas()`,
  `poses()` y `periodo`. **Regla de oro del loop**: toda rotación animada con `mt` debe ser un
  múltiplo entero de la frecuencia base del `periodo`, o el último cuadro no coincidirá con el primero.
- `src/Lienzo.tsx` dibuja dos capas de 270×480 (×4 píxeles duros): WebGL con paleta + dithering Bayer
  abajo, canvas 2D con la fuente de puntos arriba. Nada de DOM para el video.
- `scripts/musica.py` escribe `public/musica.wav` + `src/datos/ritmo.json` (bpm/compases/duración);
  `ritmo.ts` convierte negras → cuadros con la parrilla detectada de la pista.
- `scripts/final.py` renderiza, limita el pico a −3 dBFS si el AAC lo pasa de −1 dBTP, corre
  `comprobar.mjs` a 60 fps y cierra la huella.

## Errores ya vistos

- `escena.json` con caracteres fuera de la fuente (`ñ`, `á`, minúsculas) → `hacer.py --revisa` los lista.
- `ancla` que no existe en la máquina → `--revisa` la nombra y dice cuáles hay.
- La hoja no cabe en los compases → bajar `lentoMax`, quitar un capítulo o subir `compases` (máx. 18).
- Si `musica.py` con `pista` no detecta el downbeat o el BPM, falla con el porqué: usa otra pista o
  quita `pista` para el loop sintetizado.
