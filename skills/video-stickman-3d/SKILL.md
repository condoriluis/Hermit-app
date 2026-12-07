---
name: video-stickman-3d
description: Hace un video con monigotes de tinta en un mundo 3D pintado — la historia absurda contada en 52–62 segundos, vertical (TikTok, Reels, Shorts) u horizontal (YouTube). Personajes de línea con cabeza blanca y cuerpo de color, sets pintados a mano (baño, celda, bóveda, nave espacial, corte geológico), cámara que nunca para, efectos de partículas y efectos de sonido. La fórmula del estilo: regla absurda → sale mal → consecuencia → explicación → cierre. Úsala cuando pidan un video de stickman, de monigotes, de «cómo funciona» contado con personajes de línea, o un reel con ese look de tinta sobre escenario 3D.
---

# Video stickman 3D

Escribes dos archivos y corres un comando. El guion (`guion.md`) y `momentos.json`: quién sale, dónde, en qué
pose, con qué cara y qué cámara en cada palabra. La plantilla (Remotion + three.js) arma los sets pintados, los
personajes de tinta, la cámara, los efectos, los sonidos, los subtítulos y el montaje; `hacer.py` hace la voz,
renderiza, mide y pone la portada. **No escribas código ni abras la plantilla**: todo se dice en `momentos.json`.

`<skill>` es esta carpeta y `<base>` es `video-base`, junto a ella. Los scripts van con el `python` del sistema.

## Lo que el usuario pidió y no se negocia

- **La historia es la fórmula del estilo**: regla absurda → se rompe → consecuencia → explicación → cierre. Un
  ejemplo de la referencia: «en este baño el que hace popó primero se va» → el que se resiste queda encerrado →
  hay que cavar un túnel → en los penales el que cede tiene ventaja → cierre. 145–170 palabras, 52–62 s.
- **Los personajes son monigotes de tinta**, no fotos ni 3D realista: cuerpo de una pieza con contorno café
  `#231a17`, cabeza blanca hueso, cara dibujada (ojos, cejas, boca). Cada uno tiene color, pelo, forma de cuerpo y
  extras (gafas, bigote, mochila, casco…).
- **Los sets son los del estilo**: interiores pintados (baño, celda, sala) y grandes (bóveda, calle, nave,
  espacio, sección). No inventes sets: el decorado es parte del look.
- **La cámara nunca para**: cada plano lleva su `camara` con plano, movimiento y hacia dónde mira.
- **Los subtítulos van palabra a palabra**, grandes, al 70 % de la altura; las de `enfasis` en amarillo.
- **Sonidos**: cada plano puede llevar `sfx` (whoosh, pop, thud, sparkle, cash, slam, crackle, shimmer, ice,
  alarm, scrape, chime, click, splat, whoomp — están en `public/sfx`).
- **La voz la graba el usuario**, o la generas en AI Studio si el mensaje trae `Voz:`. Ninguna otra voz sintética.
- **El formato** es el de la línea `Formato:` (sin ella, vertical 1080×1920). Con `Formato: horizontal`
  (1920×1080, para YouTube) es `nuevo.py <carpeta> --formato horizontal` y nada más: los subtítulos bajan a la
  franja inferior y la portada es la miniatura de YouTube. Si piden el otro formato, es otro video.

## Pasos

1. **Proyecto**: `python -B <skill>/scripts/nuevo.py <carpeta> [--formato vertical|horizontal] [--musica]`
   (`<carpeta>` = la ruta completa de la línea `Carpeta:`; sin ella, `stickman-<tema>` en el directorio actual).
   Deja `.listo` al final: hacer.py lo espera.
2. **Guion** (`guion.md`): la historia en la fórmula del estilo. Título con `# `. ~2.7 palabras por segundo:
   145–170 palabras para 52–62 s. Frases cortas, de tú; el remate de cada frase gira lo que venía. Cada dato,
   regla o «dato real» del video tiene que ser verdadero y reconocible (los penales, el espacio: lo que la voz
   dice es lo que la gente ya vivió o puede verificar).
3. **Momentos** (`momentos.json`, en la raíz del proyecto): ver el contrato abajo.
4. **Revisa sin costo**: `python -B -X utf8 <skill>/scripts/hacer.py --revisa` — valida todo en un segundo.
5. **La voz y el video**: `python -B -X utf8 <skill>/scripts/hacer.py --studio <Voz>` (o `--audio <archivo>`).
   Tarda lo que tarda la voz + el render; déjalo de fondo.

## `momentos.json`

```json
{
  "titulo": "El que hace popó primero se va",
  "portada_titulo": "Regla del baño",
  "enfasis": ["primero", "túnel"],
  "actores": {
    "resistente": { "color": "#f5c518", "cuerpo": "bean", "pelo": "tuft", "pose": "de-pie",
                    "extras": ["gafas"], "parlanchin": true }
  },
  "momentos": [
    {
      "palabra": "en este baño",
      "set": "bano",
      "luz": "dia-ventana",
      "camara": { "plano": "medio", "movimiento": "acerca", "hacia": [0, 1.2, 0] },
      "actores": [
        { "id": "resistente", "pos": [-0.4, 0, 0], "pose": "brazos-cruzados",
          "caras": [ { "palabra": "primero", "cara": "serio", "boca": "linea" } ] }
      ],
      "props": [ { "tipo": "inodoro", "pos": [0.5, 0, 0], "anim": "descarga" } ],
      "fx": ["polvo"],
      "sfx": [ { "sonido": "scrape", "en": 0.5 } ],
      "transicion": "corte"
    }
  ]
}
```

- **`palabra`** (momento): las palabras de `guion.md` (de una a tres, seguidas y tal cual), en el orden en que se
  dicen; cada momento empieza donde empieza su palabra. Sin `palabra`, `en`: el segundo del video en que arranca el
  plano (para lo que la voz no dice literal, como ruidos o la intro).
- **`actores`** (arriba): la definición de cada personaje — `color` (#rrggbb), `cuerpo` (bean, capsula, pera,
  redondo), `pelo` (calvo, tuft, entradas, melena, afro, rapado), `extras` (sudor, rubor, rayas-estres, gafas,
  bigote, barba, antifaz, corbata, cinturon, lampara, auriculares, casco, mochila, etiqueta:<texto>), `pose` de
  base y `parlanchin` (true = la boca se mueve sola mientras «habla»).
- **`actores`** (en el momento): los que salen en ese plano — `id`, `pos` ([x,z] en el suelo, o [x,y,z]),
  `escala`, `pose`, `parlanchin`, `extras` (suma a los del actor), y `caras`: cambios de cara/boca con su momento —
  `palabra` (cuando se dice) o `en` (**segundos dentro del plano**), más `cara` (normal, feliz, serio, dudoso,
  asombro, dormido, malo) y `boca` (linea, sonrisa, o, grito, dientes, rechinar, habla-a/e/o, cerrada).
- **Poses**: de-pie, mano-cadera, brazos-cruzados, senala, encoge, saluda, tapa-cara, apoya, sentado, gatea, cava,
  carga, celular, bebe, duerme-flota, salta, zambulle, grita, espiar, camina.
- **`props`**: atrezo del set — `tipo` (inodoro, lavabo, espejo, ducha, ventana, puerta, litera, camastro,
  casillero, taquilla, tubo, valvula, boveda, mesa, escritorio, silla, cama, estanteria, archivo, planta, cuadro,
  poster, monitor, pantalla, tv, radio, telefono, laptop, libro, taza, papel, caja, maletin, pala, pico, martillo,
  destornillador, camara, cctv, edificio, letrero, banco, farol, coche, contenedor, portillo, escotilla, antena,
  tunel…), `pos`, `giro`, `escala`, `tinta` (true/false: contorno de tinta; null lo decide el tipo), `anim`
  (descarga, late, brilla, cae, aparece) y `texto` (lo que se lee en pantallas y letreros).
- **`camara`**: `plano` (general, medio, detalle, macro), `movimiento` (fija, acerca, aleja, arco, orbita,
  grua-arriba, grua-abajo, cinta, latigo, sacudida), `hacia` ([x,y,z] al que mira; sin él, el primer actor).
- **`set`**: bano, celda, sala, boveda, calle, nave, espacio, seccion. `setOpts` afina (ventana, noche, tono,
  sinVentana, alerta, tierra). `luz` pisa la del set (dia-ventana, noche-luna, boveda, foco, institucional,
  espacio, control, exterior, tungsteno, frio).
- **`fx`**: polvo, chispas, dinero, escombros, humo, hojas. **`sfx`**: nombre suelto o `{"sonido", "en"}`
  (segundos dentro del plano). **`transicion`**: corte, fundido, destello, latigo.
- **`enfasis`**: palabras del guion que salen en amarillo.
- **`portada_titulo`**: 2–5 palabras, la promesa del gancho (la miniatura).

## La dirección (cómo se ve bien)

- **Un plano por cláusula**: la voz marca el ritmo (~2.7 palabras por segundo, planos de 1.2–3.5 s). Cada momento
  es un plano; el corte cae en la palabra que lo abre.
- **El gancho abre en movimiento**: primer plano con el personaje ya en la pose extrema y la cámara acercándose o
  en latigo; el dato que no se cree se ve, no se cuenta.
- **Remate con hold-and-hit**: en la palabra del chiste, la pose extrema se queda quieta 10–15 cuadros mientras la
  cámara sigue derivando.
- **Cambia de set cuando cambia de mundo**: el baño → la celda → la bóveda del penal → el espacio. El set nuevo es
  el golpe de la historia; no repitas el mismo decorado más de dos planos seguidos si la historia cambia de lugar.
- **El personaje habla con la cara**: `parlanchin` para quien narra o protagoniza; los `caras` marcan el giro
  (serio → dudoso → asombro → malo). La boca `habla-a/e/o` cicla sola con `parlanchin`.
- **Sonido en los golpes**: whoosh en las transiciones latigo/fundido, pop cuando algo aparece, thud/slam en
  caídas y golpes, cash/dinero, chime/sparkle en el remate, alarm cuando algo está mal.
- **Encuadre**: `medio` para hablar, `general` para ver el set entero, `detalle`/`macro` para el objeto o la cara
  del chiste. `hacia` apunta a lo que importa en ese segundo.

## Errores ya vistos

- `palabra` que no está literal en el guion → `hacer.py --revisa` lo dice; usa `en` si la voz lo dice distinto.
- Pose que no existe → el validador lista las que hay.
- Personaje sin `pos` → nace en el centro del mundo, dentro de la pared.
- Plano `detalle` sobre un set entero → se ve una mancha: el detalle es para props y caras.
- Muchos `fundido` seguidos → el estilo corta en seco; fundido solo para cambiar de mundo o de tiempo.
