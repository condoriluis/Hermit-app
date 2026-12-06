---
name: video-stickman
description: Hace un video de datos curiosos o «por qué» narrado, vertical (TikTok, Reels, Shorts) u horizontal (YouTube). El formato stickman que se hizo viral en redes —un personaje 2D de línea que actúa sobre fondos con profundidad, la historia verificada que engancha desde el primer segundo, voz en off, música y subtítulos karaoke— hecho entero por código: sin clips de Flow ni imágenes generadas, así que no gasta créditos. Úsala cuando pidan un video stickman, un dato curioso animado, un «por qué pasa esto» o una animación de datos como las de los canales virales.
---

# Stickman

Escribes dos archivos y corres un comando. El guion (`guion.md`) y `momentos.json`: en qué palabra entra cada escena,
con qué fondo y qué hace el personaje. `hacer.py` hace la voz, renderiza, quema los subtítulos karaoke, pone la música
y la portada. **No escribas código ni abras la plantilla**: el stickman y los fondos son de la plantilla, no del video.

`<skill>` es esta carpeta y `<base>` es `video-base`, junto a ella. Los scripts van con el `python` del sistema.

## Lo que lo hace distinto

- **Todo es código, nada se genera.** El personaje es un rig de líneas (cabeza, torso, cuatro extremidades) animado
  por `src/personaje.tsx`: camina, corre, señala, piensa, celebra, se sorprende y se entristece. Los fondos son escenas
  dibujadas en `src/fondos.tsx` con cielo, cuerpo celeste, siluetas y suelo en perspectiva. No hay clips de Flow ni
  imágenes de IA: **el video no gasta créditos** y el personaje es el mismo en las dos horas de metraje.
- **La voz manda.** Cada momento se ancla a la palabra del guion en que pasa la acción, y `voz.py` la lleva a los
  segundos reales de la voz (WhisperX). Si el guion cambia, las escenas se mueven solas.

## Lo que no se negocia

- **Los datos se comprueban.** La historia sale de fuentes reales anotadas en `fuentes/investigacion.md`; nada de
  «se dice que» sin fuente. Si el dato es una leyenda o una teoría discutida, el guion lo dice.
- **Ningún personaje ni historia de otro canal.** Los ejemplos del formato se miden, no se copian: nombres, tramas
  y tramas son nuevos.
- El proyecto va en la ruta completa de la línea `Carpeta:` del mensaje, tal cual (sin ella, `stickman-<tema>`).
- El formato es el de la línea `Formato:` (sin ella, vertical): `nuevo.py <carpeta> --formato horizontal` para YouTube
  y nada más cambia.

## El formato

- **Vertical** (1080×1920): el personaje de cuerpo entero a un lado, los subtítulos karaoke abajo. Lleva portada de
  primer fotograma.
- **Horizontal** (1920×1080): el personaje a los tercios, el fondo a todo lo ancho. Sin portada en el video (la
  miniatura de YouTube se hace aparte).

## Los fondos y las acciones

`fondo` de cada momento (si falta, el `fondo` de arriba o `neon`):

`neon` (synthwave: sol rayado, grid en perspectiva) · `espacio` (estrellas, planeta con anillo) · `ciudad` (noche,
ventanas encendidas) · `oceano` (olas que suben y bajan) · `desierto` (dunas, sol) · `bosque` (árboles, luciérnagas) ·
`cuarto` (ventana a la noche, lámpara, planta) · `abstracto` (bolas de color flotando).

`accion` de cada momento (si falta, `habla`):

`habla` (explica, gesticula) · `camina` (cruza el cuadro) · `corre` (cruza más rápido, con impulso) · `senala`
(«mira esto») · `piensa` (la mano al mentón) · `celebra` (salta con los brazos arriba) · `sorprende` (brinca atrás con
los brazos abiertos) · `triste` (cabeza gacha, brazos caídos).

`lado`: `izquierda` o `derecha` — de qué lado del cuadro está, mirando al centro. Cambia de lado cuando cambie quien
lleva la voz de la historia.

## Pasos

1. **Tema e investigación.** El tema es el del mensaje o el que elijas de los que mejor funcionen en el formato (un
   «por qué» del cuerpo, de los animales, de la comida, del espacio; un experimento que salió mal; un mito que todos
   creen). Se investiga y se anotan las fuentes en `fuentes/investigacion.md` y `fuentes/tema.md`. Listo cuando el dato
   central está confirmado con su fuente.
2. **Guion.** En `guion.md`: el gancho en forma de pregunta (lo que el espectador se preguntaría), la promesa, la
   explicación escena por escena y el remate que cierra el dato. Se escribe para narrarse a ~3 palabras por segundo;
   la duración la marca la voz, no los clips, así que no hay que repartirla: ~190 palabras por minuto. Listo cuando se
   lee en voz alta y dura lo pedido.
3. **Proyecto y voz.** `python -B nuevo.py <carpeta> [--formato …] [--musica]` y luego `voz.py` como diga
   [`VOZ.md`](../video-base/VOZ.md) (`--studio <Voz>` para AI Studio, o la ruta del audio del usuario). Listo cuando
   hay `public/voz.wav` y `src/datos/voz.json`.
4. **Momentos.** En `momentos.json`, un momento por cada cambio de escena o de acción, en el orden en que se dicen:

   ```json
   {
     "titulo": "3 a 5 palabras del dato, para la portada",
     "fondo": "neon",
     "momentos": [
       { "palabra": "¿por qué", "fondo": "neon", "accion": "habla", "lado": "izquierda" },
       { "palabra": "el truco", "fondo": "cuarto", "accion": "senala", "lado": "derecha" },
       { "palabra": "nadie lo sabe", "accion": "celebra" }
     ]
   }
   ```

   `palabra` son de una a tres palabras seguidas del guion, tal como se dicen; si se repite, `"vez": 2`. Cada momento
   manda hasta el siguiente: no hace falta uno por frase, solo donde cambia el fondo, el lado o la acción. Listo cuando
   `hacer.py --revisa` dice ✓.
5. **Render.** `python -B -X utf8 <skill>/scripts/hacer.py` — renderiza, quema los subtítulos karaoke (`varela`), pone
   la música si el mensaje trae `Música: de fondo`, la portada (vertical) y `revision/hoja.png`.
6. **Revisión.** Se mira `revision/hoja.png` y el video: que el gancho se entienda en el primer segundo, que el fondo
   pegue con lo que se cuenta, que el personaje cambie de lado cuando cambia el narrador de la escena y que los
   subtítulos no tapen la acción. Lo que falla se arregla en `momentos.json` y se corre `hacer.py` otra vez (no repite
   lo ya hecho).
7. **Entrega.** La ruta del video (`out/video.mp4`), el guion y las fuentes. Sin créditos que reportar: no se gastó
   nada de Flow.
