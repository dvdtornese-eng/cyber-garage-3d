"""Ricava le tre musiche del gioco da brani già pubblicati dai loro autori, CC0. Serve solo per cambiarle.

Gli originali si scaricano a mano dalle pagine indicate in BRANI, in una cartella, con il nome della chiave
(music-campus.mp3 …). Prima di cambiare un brano si legge la licenza sulla sua pagina: solo CC0.

  pip install numpy scipy soundfile pyloudnorm pedalboard      (serve anche ffmpeg)
  python3 scripts/audio/musica.py <cartella degli originali>
  npx prettier --write src/audio/loops.ts
"""

import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import pyloudnorm
import soundfile as sf
from pedalboard import HighpassFilter, Limiter, Pedalboard
from scipy.signal import resample_poly

RADICE = Path(__file__).resolve().parents[2]
RATE = 44100
# Margine ripetuto prima e dopo il giro: assorbe il riempimento aggiunto dall'MP3.
MARGINE = 0.5

# inizio e durata del giro in secondi, sulle battute; lufs: l'attività sta 3 dB sotto.
BRANI = {
    # Yippee !, Loyalty Freak Music: 28 battute
    # https://freemusicarchive.org/music/Loyalty_Freak_Music/POSITIVE_ATTITUDE_/Loyalty_Freak_Music_-_POSITIVE_ATTITUDE__-_08_Yippee_/
    "music-campus": {"inizio": 25.985, "durata": 74.667, "battute": 28, "bpm": 90, "lufs": -18},
    # Poor Man's Groove, Mr Smith: 24 battute
    # https://freemusicarchive.org/music/mr-smith/hope-lights-the-horizon/poor-mans-groove/
    "music-garage": {"inizio": 29.3089, "durata": 65.829, "battute": 24, "bpm": 175, "lufs": -18},
    # Champ de tournesol, Komiku: 32 battute
    # https://freemusicarchive.org/music/Komiku/Its_time_for_adventure_/Komiku_-_Its_time_for_adventure_-_03_Champ_de_tournesol/
    "music-activity": {"inizio": 28.6256, "durata": 73.091, "battute": 32, "bpm": 105.13, "lufs": -21},
}


def giro(x, brano):
    """Ritaglia il giro e scioglie l'ultimo mezzo movimento in ciò che precede l'inizio, a potenza costante."""
    inizio, durata = round(brano["inizio"] * RATE), round(brano["durata"] * RATE)
    k = int(30 / brano["bpm"] * RATE)
    y = x[inizio : inizio + durata].copy()
    t = (np.arange(k) / k * np.pi / 2)[:, None]
    y[-k:] = y[-k:] * np.cos(t) + x[inizio - k : inizio] * np.sin(t)
    return y


def picco(x):
    return 20 * np.log10(np.abs(resample_poly(x, 4, 1, axis=0)).max())


def finitura(y, lufs):
    """Porta il giro alla sonorità voluta. I bordi ripetuti evitano un gradino alla giunzione."""
    bordo, n = 4 * RATE, len(y)
    z = np.concatenate([y[-bordo:], y, y[:bordo]]).astype("float32")
    z = Pedalboard([HighpassFilter(30)])(z.T, RATE).T
    for _ in range(3):
        z = z * 10 ** ((lufs - pyloudnorm.Meter(RATE).integrated_loudness(z[bordo : bordo + n])) / 20)
        if picco(z) > -1.6:
            z = Pedalboard([Limiter(threshold_db=-3, release_ms=120)])(z.T.astype("float32"), RATE).T
            z = z * 10 ** (min(0, -1.6 - picco(z)) / 20)
    return z[bordo : bordo + n]


def scrivi(y, uscita):
    k = int(MARGINE * RATE)
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        sf.write(wav.name, np.concatenate([y[-k:], y, y[:k]]), RATE, subtype="PCM_24")
        comando = ["ffmpeg", "-v", "error", "-y", "-i", wav.name, "-map_metadata", "-1"]
        subprocess.run([*comando, "-c:a", "libmp3lame", "-b:a", "128k", uscita], check=True)
    print(f"{uscita.name}: {uscita.stat().st_size / 1024:.0f} KB")


def main(originali):
    for nome, brano in BRANI.items():
        x, rate = sf.read(Path(originali) / f"{nome}.mp3", always_2d=True)
        if rate != RATE:
            x = resample_poly(x, RATE, rate, axis=0)
        scrivi(finitura(giro(x, brano), brano["lufs"]), RADICE / f"src/assets/audio/{nome}.mp3")
    righe = [f"'{n}': {{ start: {MARGINE}, length: {b['durata']}, bar: {round(b['durata'] / b['battute'], 6)} }}," for n, b in BRANI.items()]
    (RADICE / "src/audio/loops.ts").write_text(
        "// Scritto da scripts/audio/musica.py: si modifica lì.\n"
        "/** Punto di inizio, durata del giro dentro ogni MP3 e durata di una battuta, in secondi. */\n"
        "export const LOOPS: Readonly<Record<string, { start: number; length: number; bar?: number }>> = {\n"
        + "\n".join(righe)
        + "\n};\n"
    )


if __name__ == "__main__":
    main(*sys.argv[1:])
