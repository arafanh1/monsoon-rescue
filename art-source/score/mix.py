"""Prepare two tempo-aligned, seamless, stereo 48 s game loops from our original Sound masters."""
from pathlib import Path
import subprocess
import tempfile

import numpy as np
import soundfile as sf

here = Path(__file__).resolve().parent
assets = here.parents[1] / 'dist' / 'assets'

for key, gain in [('ridge', 5.7), ('signal', 1.6)]:
    master, rate = sf.read(here / (key + '.wav'))
    assert rate == 48000 and master.shape == (52 * rate, 2)
    length = 48 * rate
    if key == 'ridge':
        # Sustain the room tail under the returning opening piano note.
        out = master[:length].copy()
        out[:rate * 4] += master[length:] * np.linspace(1, 0, 4 * rate)[:, None]
    else:
        # Overlap two matching drum measures, avoiding a change on the attack.
        start = round(1.94 * rate)
        size = round(0.37 * rate)
        x = np.linspace(0, np.pi, size)[:, None]
        fade = 0.5 + 0.5 * np.cos(x)
        out = master[start:start + length].copy()
        out[:size] = out[:size] * (1 - fade) + master[start + length:start + length + size] * fade
    out *= 10 ** (gain / 20)
    assert np.abs(out).max() < 0.92
    with tempfile.TemporaryDirectory() as folder:
        wav = Path(folder) / (key + '.wav')
        sf.write(wav, out, rate, subtype='PCM_24')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', str(wav),
                        '-codec:a', 'libmp3lame', '-q:a', '2', str(assets / (key + '.mp3'))], check=True)
