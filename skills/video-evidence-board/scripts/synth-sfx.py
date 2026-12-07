#!/usr/bin/env python3
"""synth-sfx.py — el kit de sonido del estilo video-evidence-board, sintetizado. Sin muestras.

    python -I -B -X utf8 <skill>/scripts/synth-sfx.py   ->  sfx/*.wav (y copia a plantilla/public/sfx/)

Reutiliza los helpers del documental (`synth-sfx.py` de video-documental): ruido con
semilla, osciladores, envolventes en dB, filtros en el dominio de la frecuencia y
estéreo decorrelado. Todo es royalty-free y bit-idéntico en cada corrida.

El carácter del kit: sonidos de mesa de investigador — papel, chinchetas, hilo,
máquina de escribir, marcador, sello de goma. Secos, cortos, de estudio cercano;
nada de trailers. Son los que Video.tsx pide por nombre (`SFX`): paper, pin, zip,
type, squeak, stamp, whoosh, rattle, glitch, chime, thud.

Todos a 48 kHz estéreo 16-bit, pico −1 dBFS.
"""
import importlib.util
import os
import sys

import numpy as np

_sfx_py = os.path.normpath(os.path.join(
    os.path.dirname(os.path.abspath(__file__)), '..', '..', 'video-documental', 'scripts', 'synth-sfx.py'))
_spec = importlib.util.spec_from_file_location('synth_sfx', _sfx_py)
S = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(S)  # noqa: E402  (SR, N, rng, osc, glide, burst, eq, env_db, fade, stereo, norm, sat, write…)

AQUI = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SALIDAS = [
    os.path.join(AQUI, 'sfx'),
    os.path.join(AQUI, 'plantilla', 'public', 'sfx'),
]


def paper():
    """Una hoja que cae / se desliza sobre la mesa: ruido suave con el «shh» del papel."""
    n = S.N(260)
    r = S.rng(11)
    t = np.arange(n) / S.SR * 1000
    # El cuerpo: ruido en banda media que crece y cae.
    x = S.burst(n, 10, r, core=40.0, tail=140.0, tail_db=-10, attack=18.0)
    x = S.eq(x, hp=500, lp=6500, order=2)
    x *= np.interp(t, [0, 70, 260], [-60, -2.5, -60]) / 10 ** (-2.5 / 20)
    # El roce final: un segundo soplo más corto y agudo.
    roce = S.burst(n, 60, S.rng(12), core=12.0, tail=60.0, tail_db=-22, attack=8.0)
    roce = S.eq(roce, hp=1800, lp=9000)
    roce *= np.interp(t, [40, 100, 240], [0, 1, 0]) * 0.5
    x += roce
    side = S.burst(n, 20, S.rng(13), core=45.0, tail=150.0, tail_db=-26, attack=20.0)
    side = S.eq(side, hp=700, lp=7000) * np.interp(t, [0, 80, 260], [0, 1, 0]) * 0.55
    return S.norm(S.stereo(x, side, 0.4))


def pin():
    """Chincheta que entra en la tabla: «tac» con cuerpo metálico corto."""
    n = S.N(160)
    r = S.rng(21)
    t = np.arange(n) / S.SR * 1000
    # Cuerpo: golpe grave muy corto.
    f = S.glide(n, [(0, 320), (60, 90), (160, 60)])
    x = S.osc(n, f, 'sine') * np.exp(-t / 26.0) * 0.9
    # Cabeza metálica: dos resonancias agudas.
    for hz, dec in [(2400, 18), (3900, 11)]:
        a = S.N(2)
        m = n - a
        tt = np.arange(m) / S.SR * 1000
        x[a:] += np.sin(2 * np.pi * hz * np.arange(m) / S.SR) * np.exp(-tt / dec) * 0.22
    aire = S.burst(n, 0, r, core=1.5, tail=7.0, tail_db=-24, attack=0.2) * np.exp(-t / 30.0) * 0.7
    x = S.eq(x + aire, hp=120, lp=9000)
    side = S.burst(n, 4, S.rng(22), core=2.0, tail=8.0, tail_db=-32, attack=0.2) * np.exp(-t / 35.0) * 0.4
    return S.norm(S.stereo(x, side, 0.35))


def zip():
    """El hilo rojo que se tiende: «zip» brillante que sube de tono, ~250 ms."""
    n = S.N(300)
    t = np.arange(n) / S.SR * 1000
    # Núcleo: ruido filtrado con el «siseo» del hilo.
    x = S.burst(n, 5, S.rng(31), core=20.0, tail=90.0, tail_db=-16, attack=12.0)
    x = S.eq(x, hp=2200, lp=11000, tilt=-3)
    x *= np.interp(t, [0, 50, 240, 300], [-60, -2, -4, -60]) / 10 ** (-2 / 20)
    # El desliz: un tono que sube y se pierde.
    f = S.glide(n, [(0, 900), (220, 2400), (300, 3200)])
    tono = S.osc(n, f, 'sine') * np.interp(t, [0, 40, 240, 300], [0, 0.5, 0.25, 0]) * 0.18
    tono = S.eq(tono, hp=700, lp=8000)
    x += tono
    side = S.burst(n, 9, S.rng(32), core=22.0, tail=95.0, tail_db=-28, attack=14.0)
    side = S.eq(side, hp=2500, lp=11000) * np.interp(t, [0, 55, 250, 300], [0, 0.7, 0.4, 0]) * 0.5
    return S.norm(S.stereo(x, side, 0.45))


def type_():
    """Máquina de escribir: dos clicks metálicos secos seguidos (tecla abajo y retorno)."""
    n = S.N(220)
    x = np.zeros(n)
    for at_ms, hz, amp in [(8, 3100, 0.9), (14, 1750, 0.7), (185, 2900, 0.8), (192, 1600, 0.6)]:
        a = S.N(at_ms)
        m = n - a
        if m <= 0:
            continue
        tt = np.arange(m) / S.SR * 1000
        tono = np.sin(2 * np.pi * hz * np.arange(m) / S.SR) * np.exp(-tt / 7.0)
        tono += np.sin(2 * np.pi * hz * 2.3 * np.arange(m) / S.SR) * np.exp(-tt / 4.0) * 0.4
        # La tecla: un poco de ruido por delante.
        ruido = S.burst(m, 0, S.rng(at_ms + 100), core=0.9, tail=4.0, tail_db=-30, attack=0.15)
        ruido = S.eq(ruido, hp=1500, lp=10000)
        x[a:] += (tono * 0.35 + ruido * 0.5) * amp
    x = S.eq(x, hp=500, lp=12000)
    return S.norm(S.stereo(x, S.burst(n, 2, S.rng(41), core=1.0, tail=4.0, tail_db=-40, attack=0.2) * S.eq(np.ones(n), hp=2000, lp=11000) * 0.3, 0.4))


def squeak():
    """Marcador sobre papel: chirrido corto que sube y rasga, ~180 ms."""
    n = S.N(200)
    t = np.arange(n) / S.SR * 1000
    r = S.rng(51)
    # El chirrido: ruido agudo con vibrato irregular.
    x = S.burst(n, 5, r, core=6.0, tail=60.0, tail_db=-18, attack=8.0)
    x = S.eq(x, hp=2800, lp=10000, tilt=-2)
    x *= np.interp(t, [0, 30, 160, 200], [-60, -2, -5, -60]) / 10 ** (-2 / 20)
    # El arrastre del marcador: tono grave con trémolo.
    tt = np.arange(n) / S.SR
    f = 180 + 60 * np.sin(2 * np.pi * 28 * tt) + 40 * np.sin(2 * np.pi * 57 * tt)
    arr = S.osc(n, np.clip(f, 90, 400), 'saw') * 0.06
    arr = S.eq(arr, hp=150, lp=1200)
    arr *= np.interp(t, [0, 40, 170, 200], [0, 1, 1, 0])
    x += arr
    side = S.burst(n, 12, S.rng(52), core=8.0, tail=55.0, tail_db=-30, attack=10.0)
    side = S.eq(side, hp=3000, lp=10000) * np.interp(t, [0, 35, 170, 200], [0, 0.6, 0.5, 0]) * 0.4
    return S.norm(S.stereo(x, side, 0.4))


def stamp():
    """Sello de goma que estampa: golpe sordo + el «thock» de la goma, con cuerpo grave."""
    n = S.N(340)
    t = np.arange(n) / S.SR * 1000
    # El impacto: grave que cae rápido.
    f = S.glide(n, [(0, 160), (45, 70), (340, 48)])
    x = S.osc(n, f, 'sine') * np.exp(-t / 48.0) * 1.0
    x += S.osc(n, f * 2.1, 'sine') * np.exp(-t / 24.0) * 0.25
    # La goma: un golpe medio con cuerpo (resonancia ~500 Hz que muere).
    m = S.N(120)
    tt = np.arange(m) / S.SR * 1000
    goma = np.sin(2 * np.pi * 480 * np.arange(m) / S.SR) * np.exp(-tt / 30.0) * 0.4
    goma += np.sin(2 * np.pi * 720 * np.arange(m) / S.SR) * np.exp(-tt / 18.0) * 0.2
    x[:m] += goma
    aire = S.burst(n, 0, S.rng(61), core=2.2, tail=10.0, tail_db=-20, attack=0.15) * np.exp(-t / 55.0)
    aire = S.eq(aire, hp=200, lp=4000)
    x = S.eq(x + aire * 0.8, hp=50, lp=5000)
    side = S.burst(n, 5, S.rng(62), core=3.0, tail=12.0, tail_db=-28, attack=0.2) * np.exp(-t / 60.0) * 0.5
    return S.norm(S.stereo(x, side, 0.35))


def whoosh():
    """Látigo de cámara entre piezas lejanas: barrido de aire que pasa, ~300 ms."""
    n = S.N(340)
    t = np.arange(n) / S.SR * 1000
    x = np.zeros(n)
    # Tres soplos en bandas que suben, como el del stickman pero más corto.
    for at, lo, hi in [(0, 300, 1400), (70, 900, 3200), (160, 2000, 5200)]:
        b = S.burst(n, at, S.rng(at + 71), core=25.0, tail=60.0, tail_db=-16, attack=12.0)
        x += S.eq(b, hp=lo, lp=hi, order=2)
    x *= np.interp(t, [0, 60, 270, 340], [-60, -3, -7, -60]) / 10 ** (-3 / 20)
    x = S.eq(x, hp=150, lp=8000, order=2)
    side = S.burst(n, 8, S.rng(72), core=30.0, tail=70.0, tail_db=-24, attack=16.0)
    side = S.eq(side, hp=500, lp=6000) * np.interp(t, [0, 70, 280, 340], [0, 0.5, 0.3, 0]) * 0.6
    return S.norm(S.stereo(x, side, 0.4))


def rattle():
    """Proyector de película antigua bajo la vineta sepia: traqueteo metálico irregular."""
    n = S.N(700)
    r = S.rng(81)
    x = np.zeros(n)
    # El traqueteo: golpes metálicos cada ~50–90 ms, más densos al principio.
    at = 10.0
    while at < 660:
        largo = float(r.uniform(4, 14))
        amp = float(r.uniform(0.25, 0.8)) * np.interp(at, [10, 300, 660], [1, 0.55, 0.3])
        b = S.burst(n, at, r, core=largo / 3, tail=largo, tail_db=-20, attack=0.3)
        b = S.eq(b, hp=1800, lp=9500, tilt=-3)
        x += b * amp
        at += float(r.uniform(28, 95))
    # El zumbido del proyector debajo: 24 Hz de fondo con armónicos.
    tt = np.arange(n) / S.SR
    zumb = np.sin(2 * np.pi * 96 * tt) * 0.05 + np.sin(2 * np.pi * 192 * tt) * 0.03
    zumb *= np.interp(np.arange(n) / S.SR * 1000, [0, 60, 640, 700], [0, 1, 1, 0])
    x += zumb
    x = S.eq(x, hp=400, lp=10000)
    return S.norm(S.stereo(x, S.burst(n, 15, S.rng(82), core=6.0, tail=30.0, tail_db=-30, attack=3.0) * S.eq(np.ones(n), hp=1000, lp=8000) * np.interp(np.arange(n) / S.SR * 1000, [0, 80, 620, 700], [0, 0.8, 0.7, 0]) * 0.5, 0.45))


def glitch():
    """El glitch del título: ráfaga digital — chasquidos de bits + barrido de ruido blanco."""
    n = S.N(320)
    t = np.arange(n) / S.SR * 1000
    r = S.rng(91)
    x = np.zeros(n)
    # Chasquidos de datos: ráfagas cortas en banda ancha, irregulares.
    for _ in range(16):
        at = float(r.uniform(0, 280))
        largo = float(r.uniform(4, 26))
        b = S.burst(n, at, r, core=largo / 4, tail=largo, tail_db=-18, attack=0.4)
        b = S.eq(b, hp=1200, lp=14000, tilt=-2)
        x += b * float(r.uniform(0.2, 0.7))
    # El barrido: ruido que sube y cae rápido.
    barr = S.burst(n, 0, S.rng(92), core=15.0, tail=120.0, tail_db=-16, attack=8.0)
    barr = S.eq(barr, hp=900, lp=13000, tilt=-3)
    barr *= np.interp(t, [0, 60, 240, 320], [-60, -2.5, -6, -60]) / 10 ** (-2.5 / 20)
    x += barr * 0.8
    # Un tono digital que se rompe al final.
    f = S.glide(n, [(0, 1400), (200, 700), (320, 300)])
    tono = S.osc(n, f, 'square') * np.interp(t, [0, 30, 260, 320], [0, 0.12, 0.08, 0])
    tono = S.eq(tono, hp=500, lp=5000)
    x += tono
    x = S.eq(x, hp=300, lp=15000)
    side = S.burst(n, 6, S.rng(93), core=18.0, tail=130.0, tail_db=-26, attack=10.0)
    side = S.eq(side, hp=1500, lp=13000) * np.interp(t, [0, 70, 250, 320], [0, 0.5, 0.3, 0]) * 0.6
    return S.norm(S.stereo(x, side, 0.5))


def chime():
    """Campana grave de año/intertítulo: nota menor con armónicos que decaen, ~1.4 s."""
    n = S.N(1400)
    t = np.arange(n) / S.SR
    x = np.zeros(n)
    # La menor: la, do#, mi — el aire de documental frío.
    for hz, g, dec in [(220.0, 1.0, 1.1), (261.63, 0.6, 0.8), (329.63, 0.4, 0.6), (440.0, 0.22, 0.45)]:
        x += np.sin(2 * np.pi * hz * t) * np.exp(-t / dec) * g
        x += np.sin(2 * np.pi * hz * 2.01 * t) * np.exp(-t / (dec * 0.55)) * g * 0.22
    x *= np.minimum(1, t / 0.01)
    # Un aire grave debajo que da el cuerpo.
    grave = S.osc(n, 55, 'sine') * np.exp(-t / 1.0) * 0.5
    x = S.eq(x * 0.35 + grave * 0.3, hp=35, lp=6000)
    side = S.burst(n, 8, S.rng(95), core=300.0, tail=1000.0, tail_db=-36, attack=150.0)
    side = S.eq(side, hp=150, lp=3000) * np.exp(-t / 1.2) * 0.5
    return S.norm(S.stereo(x, side, 0.35))


def thud():
    """El golpe seco de la tesis / remate: sub grave corto con corte de aire."""
    n = S.N(300)
    t = np.arange(n) / S.SR * 1000
    f = S.glide(n, [(0, 120), (60, 48), (300, 38)])
    x = S.osc(n, f, 'sine') * np.exp(-t / 40.0) * 1.0
    x += S.osc(n, f * 1.5, 'sine') * np.exp(-t / 22.0) * 0.2
    aire = S.burst(n, 0, S.rng(97), core=2.0, tail=9.0, tail_db=-26, attack=0.2) * np.exp(-t / 50.0) * 0.8
    aire = S.eq(aire, hp=60, lp=3000)
    x = S.eq(x + aire, hp=35, lp=4000)
    side = S.burst(n, 3, S.rng(98), core=2.5, tail=10.0, tail_db=-34, attack=0.2) * np.exp(-t / 55.0) * 0.4
    return S.norm(S.stereo(x, side, 0.3))


def main():
    kit = {
        'paper': paper,
        'pin': pin,
        'zip': zip,
        'type': type_,
        'squeak': squeak,
        'stamp': stamp,
        'whoosh': whoosh,
        'rattle': rattle,
        'glitch': glitch,
        'chime': chime,
        'thud': thud,
    }
    for nombre, build in kit.items():
        st = build()
        for salida in SALIDAS:
            S.write(os.path.join(salida, f'{nombre}.wav'), st)
        print(f'{nombre}.wav')
    print('kit listo en', SALIDAS[0])


if __name__ == '__main__':
    sys.exit(main())
