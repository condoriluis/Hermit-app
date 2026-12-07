#!/usr/bin/env python3
"""synth-sfx.py — el kit de sonido del estilo stickman-3d, sintetizado. Sin muestras.

    python -I -B -X utf8 <skill>/scripts/synth-sfx.py   ->  sfx/*.wav (y copia a plantilla/public/sfx/)

Reutiliza los helpers del documental (`synth-sfx.py` de video-documental): ruido con
semilla, osciladores, envolventes en dB, filtros en el dominio de la frecuencia y
estéreo decorrelado. Todo es royalty-free y bit-idéntico en cada corrida.

El carácter del kit: sonidos de caricatura 3D — secos, con cuerpo y cola corta, nada
de drones ni impactos pesados de documental. Son los que Video.tsx pide por nombre
(`SFX`): whoosh, pop, thud, sparkle, cash, slam, crackle, shimmer, ice, alarm,
scrape, chime, click, splat, whoomp.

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


def whoosh(seed: int):
    """El barrido de una transición: tres soplos de ruido en bandas que suben."""
    ms = 480
    n = S.N(ms)
    r = S.rng(seed)
    partes = [(0, 300, 1200), (80, 800, 2800), (170, 1800, 4600)]
    x = np.zeros(n)
    for at, lo, hi in partes:
        b = S.burst(n, at, r, core=30.0, tail=55.0, tail_db=-16, attack=15.0)
        x += S.eq(b, hp=lo, lp=hi, order=2)
    t = np.arange(n) / S.SR * 1000
    x *= 10 ** (np.interp(t, [0, 60, 260, ms], [-60, -4, -9, -60]) / 20)
    x = S.eq(x, hp=160, lp=8000, order=2)
    side = S.burst(n, 5, S.rng(seed + 1), core=28.0, tail=50.0, tail_db=-22, attack=20.0)
    side = S.eq(side, hp=400, lp=5200)
    side *= np.interp(t, [0, 60, 260, ms], [0, 0.4, 0.25, 0]) * 0.6
    return S.norm(S.stereo(S.sat(x, 1.05), side, 0.3))


def pop():
    """El pop corto de un prop que aparece: cuerpo grave que cae + click mínimo."""
    n = S.N(190)
    r = S.rng(20261208)
    t = np.arange(n) / S.SR * 1000
    f = S.glide(n, [(0, 210), (55, 95), (190, 68)])
    cuerpo = S.osc(n, f, 'sine') * np.exp(-t / 34.0)
    aire = S.burst(n, 0, r, core=1.0, tail=4.0, tail_db=-28, attack=0.3) * np.exp(-t / 40.0) * 0.5
    x = cuerpo + aire
    x = S.eq(x, hp=55, lp=4200)
    x *= np.where(t < 6, t / 6, 1.0) * np.exp(-np.maximum(0, t - 6) / 55.0)
    return S.norm(S.stereo(x, S.burst(n, 1, S.rng(98), core=2.0, tail=7.0, tail_db=-36, attack=0.2) * 0.15, 0.3))


def thud():
    """Golpe seco en el piso: grave corto con armónico medio y un golpe de aire."""
    n = S.N(240)
    t = np.arange(n) / S.SR * 1000
    f = S.glide(n, [(0, 140), (80, 55), (240, 40)])
    x = S.osc(n, f, 'sine') * np.exp(-t / 42.0)
    x += S.osc(n, f * 2.02, 'sine') * np.exp(-t / 22.0) * 0.3
    aire = S.burst(n, 0, S.rng(7), core=2.5, tail=9.0, tail_db=-24, attack=0.2) * np.exp(-t / 45.0)
    x = S.eq(x + aire, hp=40, lp=2600)
    side = S.burst(n, 2, S.rng(8), core=3.0, tail=10.0, tail_db=-30, attack=0.2) * np.exp(-t / 50.0) * 0.4
    return S.norm(S.stereo(x, side, 0.35))


def sparkle():
    """Destellos de dinero y brillos: campanitas agudas en arpegio rápido."""
    n = S.N(650)
    t = np.arange(n) / S.SR
    notas = [(0.0, 1568.0), (70, 2093.0), (140, 2637.0), (230, 3136.0)]   # G6 B6 D7 G7
    x = np.zeros(n)
    for at_ms, hz in notas:
        a = S.N(at_ms)
        m = n - a
        tt = np.arange(m) / S.SR
        env = np.minimum(1, tt / 0.006) * np.exp(-tt / 0.22)
        x[a:] += (np.sin(2 * np.pi * hz * tt) + 0.4 * np.sin(4 * np.pi * hz * tt) * np.exp(-tt / 0.1)) * env * 0.3
    x = S.eq(x, hp=800, lp=12000, order=1)
    side = S.burst(n, 4, S.rng(55), core=4.0, tail=14.0, tail_db=-26, attack=0.5) * np.exp(-np.arange(n) / S.SR / 0.3) * 0.25
    side = S.eq(side, hp=2000, lp=10000)
    return S.norm(S.stereo(x, side, 0.4))


def cash():
    """El «cha-ching» del dinero: dos campanas rápidas y un arrastre de monedas."""
    n = S.N(560)
    t = np.arange(n) / S.SR
    x = np.zeros(n)
    for at_ms, hz in [(0, 987.77), (95, 1318.5)]:   # B5 E6
        a = S.N(at_ms)
        m = n - a
        tt = np.arange(m) / S.SR
        env = np.minimum(1, tt / 0.005) * np.exp(-tt / 0.3)
        x[a:] += (np.sin(2 * np.pi * hz * tt) + 0.5 * np.sin(2 * np.pi * hz * 2.76 * tt) * np.exp(-tt / 0.15)) * env * 0.32
    # Arrastre: ruido brillante muy corto detrás.
    arr = S.burst(n, 20, S.rng(61), core=6.0, tail=18.0, tail_db=-20, attack=2.0)
    arr = S.eq(arr, hp=2500, lp=11000)
    arr *= np.exp(-np.arange(n) / S.SR / 0.16)
    x += arr * 0.5
    side = S.burst(n, 8, S.rng(62), core=5.0, tail=15.0, tail_db=-28, attack=1.0)
    side = S.eq(side, hp=2000, lp=10000) * np.exp(-np.arange(n) / S.SR / 0.14) * 0.4
    return S.norm(S.stereo(x, side, 0.3))


def slam():
    """Puerta que se cierra de golpe: impacto grave + golpe de madera + rebote corto."""
    n = S.N(430)
    t = np.arange(n) / S.SR * 1000
    f = S.glide(n, [(0, 180), (50, 60), (430, 45)])
    x = S.osc(n, f, 'sine') * np.exp(-t / 55.0) * 0.9
    # Madera: dos resonancias medias cortas.
    for hz, at, dec in [(420, 4, 30), (640, 12, 45)]:
        a = S.N(at)
        m = n - a
        tt = np.arange(m) / S.SR * 1000
        x[a:] += np.sin(2 * np.pi * hz * np.arange(m) / S.SR) * np.exp(-tt / dec) * 0.28
    aire = S.burst(n, 0, S.rng(71), core=1.8, tail=8.0, tail_db=-22, attack=0.15)
    aire = S.eq(aire, hp=300, lp=5000)
    aire *= np.exp(-t / 60.0)
    x += aire * 0.7
    # Rebote a los ~120 ms: eco más suave.
    reb = S.osc(n, 90, 'sine') * np.exp(-np.maximum(0, t - 110) / 40.0) * (t > 110) * 0.3
    x = S.eq(x + reb, hp=45, lp=5200)
    side = S.burst(n, 3, S.rng(72), core=2.0, tail=9.0, tail_db=-30, attack=0.2) * np.exp(-t / 65.0) * 0.5
    return S.norm(S.stereo(x, side, 0.35))


def crackle(seed: int):
    """Chispas / fuego: ráfagas de chasquidos irregulares sobre un soplo grave."""
    n = S.N(750)
    r = S.rng(seed)
    x = np.zeros(n)
    for _ in range(26):
        at = float(r.uniform(0, 700))
        largo = float(r.uniform(3, 22))
        amp = float(r.uniform(0.15, 0.6))
        b = S.burst(n, at, r, core=largo / 3, tail=largo, tail_db=-18, attack=0.2)
        b = S.eq(b, hp=1400, lp=9000)
        x += b * amp
    x *= 0.5
    # Soplo grave continuo.
    soplo = S.burst(n, 0, S.rng(seed + 1), core=200.0, tail=600.0, tail_db=-24, attack=80.0)
    soplo = S.eq(soplo, hp=80, lp=900)
    soplo *= np.minimum(1, np.arange(n) / S.SR / 0.2) * np.exp(-np.arange(n) / S.SR / 0.55)
    x += soplo * 0.8
    x = S.eq(x, hp=60, lp=9500)
    return S.norm(S.stereo(x, S.burst(n, 9, S.rng(seed + 2), core=250.0, tail=700.0, tail_db=-30, attack=100.0) * S.eq(np.ones(n), hp=60, lp=800) * 0.4, 0.3))


def shimmer():
    """Brillo etéreo: dos notas agudas con batido lento y aire brillante."""
    n = S.N(1050)
    t = np.arange(n) / S.SR
    x = np.zeros(n)
    for hz, g in [(1046.5, 1.0), (1568.0, 0.7), (2093.0, 0.45)]:   # C6 G6 C7
        x += np.sin(2 * np.pi * hz * t) * np.exp(-t / 0.5) * g
        x += np.sin(2 * np.pi * (hz * 1.007) * t) * np.exp(-t / 0.45) * g * 0.4  # batido
    aire = S.burst(n, 10, S.rng(91), core=300.0, tail=900.0, tail_db=-26, attack=150.0)
    aire = S.eq(aire, hp=3000, lp=12000)
    aire *= np.minimum(1, t / 0.2) * np.exp(-t / 0.55)
    x = S.eq(x * 0.35 + aire * 0.5, hp=500, lp=14000)
    side = S.burst(n, 20, S.rng(92), core=350.0, tail=1000.0, tail_db=-30, attack=180.0)
    side = S.eq(side, hp=3500, lp=13000) * np.exp(-t / 0.5) * 0.5
    return S.norm(S.stereo(x, side, 0.45))


def ice():
    """Hielo que cruje: chasquidos metálicos agudos + capa brillante que baja."""
    n = S.N(620)
    r = S.rng(303)
    x = np.zeros(n)
    # Capa brillante descendente.
    t = np.arange(n) / S.SR * 1000
    x += S.burst(n, 0, r, core=18.0, tail=120.0, tail_db=-14, attack=4.0)
    x = S.eq(x, hp=2500, lp=14000)
    x *= np.interp(t, [0, 80, 620], [0, 1, 0]) * 0.55
    # Chasquidos metálicos.
    for _ in range(14):
        at = float(r.uniform(10, 560))
        f0 = float(r.uniform(2400, 5200))
        m = int(S.N(40))
        a = S.N(at)
        if a + m > n:
            continue
        tt = np.arange(m) / S.SR
        tono = np.sin(2 * np.pi * f0 * tt) * np.exp(-tt / 0.025) + np.sin(2 * np.pi * f0 * 1.51 * tt) * np.exp(-tt / 0.018) * 0.5
        x[a:a + m] += tono * float(r.uniform(0.1, 0.35))
    return S.norm(S.stereo(x, S.burst(n, 6, S.rng(304), core=20.0, tail=140.0, tail_db=-20, attack=5.0) * S.eq(np.ones(n), hp=2500, lp=14000) * 0.4, 0.3))


def alarm():
    """Alarma corta de dos pitidos: sirena de caricatura, no de hospital."""
    n = S.N(640)
    t = np.arange(n) / S.SR
    x = np.zeros(n)
    for a, b in [(0.0, 0.16), (0.22, 0.38)]:
        i0, i1 = int(a * S.SR), int(b * S.SR)
        tt = np.arange(i1 - i0) / S.SR
        f = 660 + 140 * np.sin(2 * np.pi * 6 * tt)   # vibrato
        tono = S.osc(i1 - i0, f, 'square') * 0.5 + S.osc(i1 - i0, f * 2, 'sine') * 0.3
        env = np.minimum(1, tt / 0.01) * np.exp(-tt / 0.12)
        x[i0:i1] += tono * env * 0.4
    x = S.eq(x, hp=300, lp=5000)
    side = np.zeros(n)
    return S.norm(S.stereo(x, side, 0.2))


def scrape():
    """Raspado: ruido filtrado que sube y baja de tono, como arrastrar algo."""
    n = S.N(420)
    r = S.rng(404)
    t = np.arange(n) / S.SR * 1000
    x = np.zeros(n)
    for _ in range(3):
        b = S.burst(n, float(r.uniform(0, 60)), r, core=8.0, tail=30.0, tail_db=-16, attack=6.0)
        x += b
    x = S.eq(x, hp=900, lp=6000, order=3, tilt=-4)
    x *= np.interp(t, [0, 60, 300, 420], [-60, -2, -4, -60]) / 10 ** (-4 / 20)
    return S.norm(S.stereo(x, S.burst(n, 11, S.rng(405), core=9.0, tail=32.0, tail_db=-24, attack=7.0) * S.eq(np.ones(n), hp=800, lp=6000) * 0.3, 0.35))


def chime():
    """Campana suave: una nota con armónicos que decaen a ritmos distintos."""
    n = S.N(1150)
    t = np.arange(n) / S.SR
    x = np.zeros(n)
    for hz, g, dec in [(523.25, 1.0, 0.7), (1046.5, 0.5, 0.4), (1568.0, 0.3, 0.25), (2093.0, 0.18, 0.15)]:   # do mayor
        x += np.sin(2 * np.pi * hz * t) * np.exp(-t / dec) * g
        x += np.sin(2 * np.pi * hz * 2.01 * t) * np.exp(-t / (dec * 0.6)) * g * 0.25
    x *= np.minimum(1, t / 0.008)
    x = S.eq(x * 0.4, hp=200, lp=8000)
    side = S.burst(n, 5, S.rng(88), core=200.0, tail=700.0, tail_db=-34, attack=80.0) * S.eq(np.ones(n), hp=800, lp=6000) * np.exp(-t / 0.6) * 0.5
    return S.norm(S.stereo(x, side, 0.3))


def click():
    """Click seco de interfaz/cierre: transitorio mínimo, casi solo agudo."""
    n = S.N(70)
    r = S.rng(505)
    x = S.burst(n, 0, r, core=0.8, tail=3.0, tail_db=-30, attack=0.2)
    x = S.eq(x, hp=1800, lp=12000)
    x *= np.where(np.arange(n) / S.SR * 1000 < 3, np.arange(n) / S.N(3), 1.0) * np.exp(-np.arange(n) / S.SR / 0.02)
    return S.norm(S.stereo(x * 0.9, S.burst(n, 1, S.rng(506), core=1.0, tail=3.5, tail_db=-40, attack=0.2) * S.eq(np.ones(n), hp=2000, lp=12000) * 0.3, 0.4))


def splat():
    """Salpicadura: golpe grave corto + gotas de ruido que caen."""
    n = S.N(300)
    t = np.arange(n) / S.SR * 1000
    f = S.glide(n, [(0, 220), (60, 70), (300, 50)])
    x = S.osc(n, f, 'sine') * np.exp(-t / 45.0) * 0.8
    aire = S.burst(n, 0, S.rng(606), core=3.0, tail=12.0, tail_db=-22, attack=0.3)
    aire = S.eq(aire, hp=500, lp=7000)
    aire *= np.exp(-t / 55.0)
    x += aire * 0.6
    # Gotas: mini-bursts después del impacto.
    for at, amp in [(70, 0.3), (120, 0.2), (180, 0.12)]:
        g = S.burst(n, at, S.rng(int(at)), core=1.5, tail=6.0, tail_db=-26, attack=0.2)
        g = S.eq(g, hp=1200, lp=8000)
        x += g * amp * np.exp(-np.maximum(0, t - at) / 40.0)
    x = S.eq(x, hp=60, lp=9000)
    side = S.burst(n, 4, S.rng(607), core=3.5, tail=14.0, tail_db=-30, attack=0.3) * np.exp(-t / 60.0) * 0.45
    return S.norm(S.stereo(x, side, 0.35))


def whoomp():
    """El «whoomp» de entrada épica: barrido grave que sube con cuerpo redondo."""
    n = S.N(800)
    t = np.arange(n) / S.SR * 1000
    f = S.glide(n, [(0, 60), (350, 240), (800, 480)])
    x = S.osc(n, f, 'sine') * np.interp(t, [0, 120, 800], [0, 1, 0.4]) * 0.8
    x += S.osc(n, f * 0.5, 'sine') * np.interp(t, [0, 150, 800], [0, 0.8, 0.3]) * 0.5
    # Aire que acompaña el barrido.
    aire = S.burst(n, 30, S.rng(707), core=60.0, tail=200.0, tail_db=-20, attack=60.0)
    aire = S.eq(aire, hp=150, lp=3000, tilt=3)
    aire *= np.interp(t, [0, 150, 800], [0, 1, 0])
    x = S.eq(x + aire * 0.7, hp=40, lp=4000)
    side = S.burst(n, 40, S.rng(708), core=70.0, tail=220.0, tail_db=-28, attack=70.0) * S.eq(np.ones(n), hp=120, lp=2500) * np.interp(t, [0, 150, 800], [0, 0.8, 0]) * 0.5
    return S.norm(S.stereo(x, side, 0.35))


def main():
    kit = {
        'whoosh': lambda: whoosh(11),
        'pop': pop,
        'thud': thud,
        'sparkle': sparkle,
        'cash': cash,
        'slam': slam,
        'crackle': lambda: crackle(21),
        'shimmer': shimmer,
        'ice': ice,
        'alarm': alarm,
        'scrape': scrape,
        'chime': chime,
        'click': click,
        'splat': splat,
        'whoomp': whoomp,
    }
    for nombre, build in kit.items():
        st = build()
        for salida in SALIDAS:
            S.write(os.path.join(salida, f'{nombre}.wav'), st)
        print(f'{nombre}.wav')
    print('kit listo en', SALIDAS[0])


if __name__ == '__main__':
    sys.exit(main())
