import sys, numpy as np
from scipy.io import wavfile
from scipy import signal
from PIL import Image, ImageDraw
name = sys.argv[1]
sr, d = wavfile.read(f'/tmp/{name}.wav'); x = d.astype(float) / 32768
m = x.mean(axis=1) if x.ndim > 1 else x
print(name, 'dur', len(m) / sr, 'peak', np.abs(x).max().round(3), 'rms', np.sqrt((m ** 2).mean()).round(3),
      'loop-jump', np.abs(x[0] - x[-1]).max().round(4), 'max sample diff', np.abs(np.diff(m)).max().round(3))
f, t, S = signal.spectrogram(m, sr, nperseg=2048, noverlap=1024)
S = 10 * np.log10(S + 1e-12); S = S[f < 8000]
S = np.clip((S - S.max() + 80) / 80, 0, 1)
img = Image.fromarray((S[::-1] * 255).astype(np.uint8)).resize((1200, 300))
env = np.sqrt(np.convolve(m ** 2, np.ones(4410) / 4410, mode='same'))[::441]
canvas = Image.new('L', (1200, 420), 0); canvas.paste(img, (0, 0))
dr = ImageDraw.Draw(canvas)
pts = [(i * 1200 / len(env), 419 - env[i] / env.max() * 110) for i in range(len(env))]
dr.line(pts, fill=255)
canvas.save(f'/tmp/{name}_spec.png')
