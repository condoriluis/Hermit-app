"""
La música del video «máquina en píxeles»: sin voz, la pista ES el video. En orden:

    python -B -X utf8 <skill>/scripts/musica.py        (desde la raíz del proyecto)

Lee `src/datos/escena.json` (`compases`, `bpm` opcional, `pista` opcional, `tema`) y deja:
- `src/datos/ritmo.json`: {bpm, compases, duracion} — la parrilla que usa el director (todo en negras).
- `public/musica.wav`: 48 kHz estéreo, del largo exacto de los compases.

Con `pista` (la música que trajo el usuario, en `fuentes/` o ruta absoluta): la pasa a WAV, detecta el
BPM por autocorrelación del flujo de onset (numpy+scipy, sin librosa), corta desde el primer downbeat
y la repite con crossfade si es más corta que el video. Sin `pista`: sintetiza un loop chiptune/synthwave
a el BPM pedido (por omisión 120), con bombo en cada negra, platos en contratiempos, bajo, arpegio y pad,
diseñado para cerrar el loop sin costura (todos los eventos caen en la parrilla).

Necesita numpy y scipy (los mismos de video-base). Sale con 1 si la pista no se puede leer.
"""

import json
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

SR = 48000
HERE = Path(__file__).resolve().parent
RAIZ = Path.cwd()
DATOS = RAIZ / "src" / "datos"
PUBLIC = RAIZ / "public"


def leer_escena() -> dict:
    return json.loads((DATOS / "escena.json").read_text(encoding="utf-8"))


def ffmpeg_a_wav(entrada: Path, salida: Path, mono: bool = False) -> None:
    args = ["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(entrada)]
    if mono:
        args += ["-ac", "1"]
    args += ["-ar", str(SR), "-f", "wav", str(salida)]
    subprocess.run(args, check=True)


def escribir_wav(ruta: Path, x: np.ndarray) -> None:
    """x: (n, 2) float en [-1, 1] → WAV 16-bit estéreo."""
    x = np.clip(x, -1, 1)
    pcm = (x * 32767).astype(np.int16)
    with wave.open(str(ruta), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


# ---------------- detección de BPM ----------------

def onset_envelope(wav: Path) -> tuple[np.ndarray, float]:
    """Flujo espectral mono a 22050 Hz: suficiente para tempo, la mitad de datos."""
    crudo = RAIZ / "fuentes" / "_onset.wav"
    crudo.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(wav), "-ac", "1", "-ar", "22050", "-f", "wav", str(crudo)],
        check=True,
    )
    with wave.open(str(crudo), "rb") as w:
        n = w.getnframes()
        x = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768
    from scipy.signal import stft

    f, t, Z = stft(x, fs=22050, nperseg=1024, noverlap=512)
    mag = np.abs(Z)
    flujo = np.maximum(0, np.diff(np.log1p(mag * 1000), axis=1)).sum(axis=0)
    flujo = flujo - flujo.mean()
    flujo[flujo < 0] = 0
    return flujo, 22050 / 512  # Hz de la envolvente


def detectar_bpm(flujo: np.ndarray, fs_env: float) -> float:
    """Autocorrelación sobre 95–160 BPM; el mejor lag, refinado parabólicamente."""
    if flujo.size < 64:
        return 120.0
    flujo = flujo - flujo.mean()
    n = len(flujo)
    # normaliza por solape
    corr = np.correlate(flujo, flujo, mode="full")[n - 1 :]
    corr /= np.arange(n, 0, -1) + 1e-9
    lag_min = int(fs_env * 60 / 160)
    lag_max = int(fs_env * 60 / 95)
    if lag_max >= n:
        lag_max = n - 1
    zona = corr[lag_min:lag_max]
    if zona.size == 0:
        return 120.0
    i = int(np.argmax(zona)) + lag_min
    # refinado parabólico
    if 0 < i < n - 1:
        a, b, c = corr[i - 1], corr[i], corr[i + 1]
        den = a - 2 * b + c
        if abs(den) > 1e-9:
            i = i + 0.5 * (a - c) / den
    return 60.0 * fs_env / i


def primer_downbeat(wav: Path, bpm: float) -> float:
    """El primer onset fuerte tras 0.2 s: ahí empieza la música (lo que se recorta)."""
    crudo = RAIZ / "fuentes" / "_onset.wav"
    with wave.open(str(crudo), "rb") as w:
        n = w.getnframes()
        x = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768
    from scipy.signal import stft

    f, t, Z = stft(x, fs=22050, nperseg=1024, noverlap=512)
    mag = np.abs(Z)
    flujo = np.maximum(0, np.diff(np.log1p(mag * 1000), axis=1)).sum(axis=0)
    if flujo.size == 0:
        return 0.0
    umbral = flujo.max() * 0.45
    salto = int(22050 / 512 * 0.2)
    for i in range(salto, flujo.size):
        if flujo[i] >= umbral and flujo[i] == flujo[max(0, i - 2) : i + 3].max():
            return float(t[min(i, t.size - 1)])
    return 0.0


def pista_del_usuario(escena: dict) -> Path | None:
    pista = escena.get("pista")
    if not pista:
        return None
    p = Path(str(pista))
    for candidato in (p if p.is_absolute() else RAIZ / p, RAIZ / "fuentes" / p, PUBLIC / p):
        if candidato.is_file():
            return candidato
    sys.exit(f"✗ pista no encontrada: {pista} (déjala en fuentes/ o pasa la ruta completa)")


def usar_pista(escena: dict, compases: int) -> tuple[float, float]:
    """Devuelve (bpm, desfase ya aplicado en el wav escrito). Escribe public/musica.wav y ritmo.json."""
    src = pista_del_usuario(escena)
    assert src is not None
    wav = RAIZ / "fuentes" / "_pista.wav"
    ffmpeg_a_wav(src, wav)
    flujo, fs_env = onset_envelope(wav)
    bpm = float(escena.get("bpm") or detectar_bpm(flujo, fs_env))
    if not 90 <= bpm <= 160:
        print(f"⚠ bpm detectado {bpm:.1f} fuera de 90–160: la parrilla puede ir mal; confirma escena.bpm")
    desfase = primer_downbeat(wav, bpm)
    negra = 60.0 / bpm
    total = compases * 4 * negra

    with wave.open(str(wav), "rb") as w:
        sr = w.getframerate()
        n = w.getnframes()
        x = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768
        canales = w.getnchannels()
    if canales == 1:
        x = np.stack([x, x], axis=1)
    else:
        x = x.reshape(-1, canales)[:, :2]

    i0 = int(desfase * sr)
    i1 = int((desfase + total) * sr)
    trozo = x[i0:i1]
    if trozo.shape[0] < int(total * sr):
        # la pista es más corta que el video: se repite con un crossfade de 8 ms
        repeticiones = int(np.ceil(total * sr / max(1, trozo.shape[0])))
        trozo = np.tile(trozo, (repeticiones, 1))[: int(total * sr)]
        fin = min(trozo.shape[0], int(total * sr))
        xfade = int(0.008 * sr)
        trozo = trozo[:fin].copy()
        # fundido del final con el principio del bucle
        nxf = min(xfade, fin // 4)
        if nxf > 0:
            a = np.linspace(1, 0, nxf)[:, None]
            trozo[-nxf:] = trozo[-nxf:] * a + trozo[:nxf] * (1 - a)
    else:
        trozo = trozo[: int(total * sr)]
    # fundido de entrada de 5 ms para que no arranque en seco
    n5 = int(0.005 * sr)
    trozo[:n5] *= np.linspace(0, 1, n5)[:, None]
    # nivel: pico a −1 dBFS
    pico = np.abs(trozo).max() or 1.0
    trozo = trozo * (0.89 / pico)
    escribir_wav(PUBLIC / "musica.wav", trozo)
    (DATOS / "ritmo.json").write_text(
        json.dumps({"bpm": round(bpm, 2), "compases": compases, "duracion": round(total, 3)}, ensure_ascii=False) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    print(f"pista del usuario: {bpm:.1f} BPM, corte en {desfase:.2f} s, {total:.1f} s → public/musica.wav")
    return bpm, total


# ---------------- la pista sintetizada ----------------

def sintetizar(bpm: float, compases: int, tema: str) -> tuple[np.ndarray, float]:
    """Loop chiptune/synthwave: bombo cada negra, platos en contratiempos, bajo en 8avos, arpegio en 16avos
    y pad de fondo. Todo alineado a la parrilla → el último compás empata con el primero."""
    negra = 60.0 / bpm
    negra16 = negra / 4
    total = compases * 4 * negra
    n = int(total * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))

    def vaciar(seg: int) -> np.ndarray:
        return np.zeros((int(seg * SR), 2))

    def poner(dst: np.ndarray, ini: float, sig: np.ndarray, ganancia: float = 1.0, pane: float = 0.0):
        i0 = int(ini * SR)
        m = min(sig.shape[0], n - i0)
        if m <= 0:
            return
        l = np.sqrt(0.5 * (1 - pane))
        r = np.sqrt(0.5 * (1 + pane))
        dst[i0 : i0 + m, 0] += sig[:m, 0] * ganancia * l
        dst[i0 : i0 + m, 1] += sig[:m, 1] * ganancia * r

    def bombo(dur=0.28):
        nn = int(dur * SR)
        tt = np.arange(nn) / SR
        f = 42 + 110 * np.exp(-tt * 32)
        fase = 2 * np.pi * np.cumsum(f) / SR
        env = np.exp(-tt * 14)
        sig = np.sin(fase) * env
        sig[: int(0.004 * SR)] *= np.linspace(0, 1, int(0.004 * SR))
        return np.stack([sig, sig], axis=1) * 0.9

    def plato(dur=0.09, hp=6000):
        nn = int(dur * SR)
        ruido = np.random.default_rng(7).standard_normal(nn)
        from scipy.signal import butter, sosfilt

        sos = butter(2, hp, "highpass", fs=SR, output="sos")
        sig = sosfilt(sos, ruido)
        env = np.exp(-np.arange(nn) / SR * 60)
        sig *= env
        return np.stack([sig, np.roll(sig, 40)], axis=1) * 0.16

    def bajo(freq: float, dur: float):
        nn = int(dur * SR)
        tt = np.arange(nn) / SR
        # sawtooth + sub, con filtro paso-bajo simple por promedio móvil
        saw = 2 * (tt * freq % 1) - 1
        sub = np.sin(2 * np.pi * freq * tt)
        k = int(0.006 * SR)
        if k > 1:
            kernel = np.ones(k) / k
            saw = np.convolve(saw, kernel, mode="same")
        env = np.minimum(1, tt / 0.005) * np.exp(-tt * 3)
        sig = (saw * 0.5 + sub * 0.8) * env * 0.5
        return np.stack([sig, sig], axis=1)

    def arpe(freqs: list[float], dur: float, pane: float = 0.0):
        nn = int(dur * SR)
        tt = np.arange(nn) / SR
        sig = np.zeros(nn)
        for fq in freqs:
            sig += np.sin(2 * np.pi * fq * tt + fq) * 0.25 + np.sin(4 * np.pi * fq * tt) * 0.08
        env = np.minimum(1, tt / 0.004) * np.exp(-tt * 9)
        s = sig * env * 0.3
        return np.stack([s * np.sqrt(0.5 * (1 - pane)), s * np.sqrt(0.5 * (1 + pane))], axis=1)

    def pad(freqs: list[float], dur: float):
        nn = int(dur * SR)
        tt = np.arange(nn) / SR
        sig = np.zeros(nn)
        for fq in freqs:
            for det in (-4, 4):
                sig += np.sin(2 * np.pi * (fq + det) * tt) * 0.5
        env = np.minimum(1, tt / 0.4) * np.minimum(1, (dur - tt) / 0.4).clip(0, 1)
        from scipy.signal import butter, sosfilt

        sos = butter(2, 1400, "lowpass", fs=SR, output="sos")
        sig = sosfilt(sos, sig)
        s = sig * env * 0.06
        return np.stack([s, s], axis=1)

    # progresión menor: Am – F – C – G (taller) / Cm – Ab – Eb – Bb (synthwave)
    if tema == "synthwave":
        raiz_hz = [130.81, 103.83, 77.78, 58.27]  # C3 Ab2 Eb2 Bb1
        arps = [[261.6, 311.1, 392.0], [220.0, 261.6, 329.6], [155.6, 185.0, 233.1], [116.5, 138.6, 174.6]]
    else:
        raiz_hz = [110.0, 87.31, 130.81, 98.0]  # A2 F2 C3 G2
        arps = [[220.0, 261.6, 329.6], [174.6, 220.0, 261.6], [261.6, 329.6, 392.0], [196.0, 246.9, 293.7]]

    beats_total = compases * 4
    for b in range(beats_total):
        t0 = b * negra
        comp = b // 4
        poner(out, t0, bombo())
        # platos en los contratiempos (8avos impares)
        if b % 1 == 0:
            poner(out, t0 + negra / 2, plato())
        # bajo en 8avos
        fq = raiz_hz[comp % 4] * (2 if (b // 2) % 2 else 1)
        poner(out, t0, bajo(fq, negra * 0.9), 0.8)
        poner(out, t0 + negra / 2, bajo(fq, negra * 0.45), 0.5)
        # arpegio en 16avos
        acorde = arps[comp % 4]
        for k in range(4):
            fq = acorde[(b * 4 + k) % 3] * 2
            poner(out, t0 + k * negra16, arpe([fq], negra16 * 1.6, pane=0.3 if k % 2 else -0.3), 0.55)
    # pad: un acorde por compás
    for c in range(compases):
        acordes_pad = arps[c % 4]
        poner(out, c * 4 * negra, pad(acordes_pad, 4 * negra))
    # master: soft clip + fades
    out = np.tanh(out * 1.1) * 0.89
    fin = int(0.02 * SR)
    out[:fin] *= np.linspace(0, 1, fin)[:, None]
    out[-fin:] *= np.linspace(1, 0, fin)[:, None]
    return out, total


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    escena = leer_escena()
    compases = int(escena.get("compases") or 16)
    if not 4 <= compases <= 24:
        sys.exit(f"✗ compases {compases}: entre 4 y 24 (la hoja del estilo usa 12–18)")
    bpm_pedido = escena.get("bpm")
    if bpm_pedido is not None and not (90 <= float(bpm_pedido) <= 160):
        print(f"⚠ bpm {bpm_pedido} fuera de 90–160: el estilo pide 115–130")

    if escena.get("pista"):
        bpm, total = usar_pista(escena, compases)
    else:
        bpm = float(bpm_pedido or 120)
        if not 100 <= bpm <= 140:
            print(f"⚠ bpm {bpm}: el estilo medido usa 115–130; sigo igual")
        x, total = sintetizar(bpm, compases, escena.get("tema", "taller"))
        escribir_wav(PUBLIC / "musica.wav", x)
        (DATOS / "ritmo.json").write_text(
            json.dumps({"bpm": bpm, "compases": compases, "duracion": round(total, 3)}, ensure_ascii=False) + "\n",
            encoding="utf-8",
            newline="\n",
        )
        print(f"música sintetizada: {bpm:.1f} BPM × {compases} compases = {total:.1f} s → public/musica.wav")


main()
