#!/usr/bin/env python3
"""synth-sfx.py — los golpes del estilo «máquina en píxeles», sintetizados. Sin muestras.

    python -I -B -X utf8 <skill>/scripts/synth-sfx.py   ->  sfx/*.wav (y copia a plantilla/public/sfx/)

Reutiliza los helpers de video-documental (ruido con semilla, osciladores, envolventes, filtros).
Sonidos cortos y secos, a −18 dB bajo la música: pip (etiqueta), chirp (x2 FASTER!), boom (sticker),
whoosh (el buzo), slam (REAL SPEED), pop y tick (red de seguridad).

48 kHz estéreo 16-bit, pico −1 dBFS. Bit-idénticos en cada corrida.
"""
import importlib.util
import os
import sys

import numpy as np

_sfx_py = os.path.normpath(os.path.join(
    os.path.dirname(os.path.abspath(__file__)), '..', '..', 'video-documental', 'scripts', 'synth-sfx.py'))
_spec = importlib.util.spec_from_file_location('synth_sfx', _sfx_py)
S = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(S)  # noqa: E402

AQUI = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SALIDAS = [os.path.join(AQUI, 'sfx'), os.path.join(AQUI, 'plantilla', 'public', 'sfx')]


def pip():
    """El pitido de una etiqueta: blip cuadrado de 2 tonos ascendentes, 60 ms."""
    n = S.N(60)
    t = np.arange(n) / S.SR
    f = np.where(t < 0.03, 1400.0, 1900.0)
    x = S.osc(n, f, 'square') * S.env_db(n, [(0, -30), (2, -4), (30, -8), (60, -60)])
    x = S.eq(x, hp=800, lp=6000, order=2)
    return S.norm(S.stereo(S.sat(x, 1.4)))


def chirp():
    """El barrido del «x2 FASTER!»: sirena ascendente de 180 ms."""
    n = S.N(180)
    t = np.arange(n) / S.SR
    f = S.glide(n, [(0, 500), (120, 1800), (180, 2400)])
    x = S.osc(n, f, 'square') * S.env_db(n, [(0, -40), (8, -3), (140, -6), (180, -60)])
    x = S.eq(x, hp=400, lp=7000, order=2)
    return S.norm(S.stereo(S.sat(x, 1.2)))


def boom():
    """El golpe del sticker: cuerpo grave + ruido seco, 220 ms."""
    n = S.N(220)
    t = np.arange(n) / S.SR
    f = S.glide(n, [(0, 160), (40, 55), (220, 40)])
    cuerpo = S.osc(n, f, 'sine') * S.env_db(n, [(0, -6), (30, -12), (220, -60)])
    ruido = S.burst(n, 0, S.rng(31), core=18.0, tail=40.0, tail_db=-18, attack=0.3)
    ruido = S.eq(ruido, hp=200, lp=4000, order=2) * S.env_db(n, [(0, -8), (60, -30), (220, -60)])
    x = cuerpo * 0.9 + ruido * 0.5
    return S.norm(S.stereo(x))


def whoosh():
    """El barrido del buzo: ruido que sube y baja en 500 ms."""
    n = S.N(500)
    r = S.rng(77)
    x = S.burst(n, 0, r, core=60.0, tail=120.0, tail_db=-24, attack=30.0)
    t = np.arange(n) / S.SR * 1000
    x *= 10 ** (np.interp(t, [0, 150, 350, 500], [-60, -4, -8, -60]) / 20)
    x = S.eq(x, hp=300, lp=5000, order=2)
    return S.norm(S.stereo(S.sat(x, 1.1)))


def slam():
    """El sello REAL SPEED: golpe metálico seco con cola de chip, 300 ms."""
    n = S.N(300)
    t = np.arange(n) / S.SR
    f = S.glide(n, [(0, 300), (25, 90), (300, 60)])
    cuerpo = S.osc(n, f, 'triangle' if False else 'sine') * S.env_db(n, [(0, -4), (50, -14), (300, -60)])
    chip = S.burst(n, 0, S.rng(55), core=8.0, tail=25.0, tail_db=-14, attack=0.2)
    chip = S.eq(chip, hp=1500, lp=9000, order=2) * S.env_db(n, [(0, -6), (80, -40), (300, -60)])
    x = cuerpo + chip * 0.5
    return S.norm(S.stereo(x))


def pop():
    """El pop genérico de respaldo: blip corto grave→agudo, 80 ms."""
    n = S.N(80)
    t = np.arange(n) / S.SR
    f = S.glide(n, [(0, 400), (80, 900)])
    x = S.osc(n, f, 'square') * S.env_db(n, [(0, -20), (5, -2), (80, -60)])
    x = S.eq(x, hp=300, lp=5000, order=2)
    return S.norm(S.stereo(x))


def tick():
    """El tic del medidor: click mínimo de 25 ms."""
    n = S.N(25)
    x = S.burst(n, 0, S.rng(91), core=3.0, tail=8.0, tail_db=-20, attack=0.1)
    x = S.eq(x, hp=2000, lp=10000, order=2) * S.env_db(n, [(0, -4), (25, -60)])
    return S.norm(S.stereo(x))


def main():
    kit = {
        'pip': pip,
        'chirp': chirp,
        'boom': boom,
        'whoosh': whoosh,
        'slam': slam,
        'pop': pop,
        'tick': tick,
    }
    for nombre, build in kit.items():
        st = build()
        for salida in SALIDAS:
            S.write(os.path.join(salida, f'{nombre}.wav'), st)
        print(f'{nombre}.wav')
    print('kit listo en', SALIDAS[0])


if __name__ == '__main__':
    sys.exit(main())
