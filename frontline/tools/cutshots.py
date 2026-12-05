# Cut single gunshots out of long field recordings (the CC0 "Free Firearm Sound Library") into short mono MP3s.
# python3 tools/cutshots.py <in.wav> <out-prefix> <how many> [length s]
import sys, subprocess, numpy as np
src, prefix, want = sys.argv[1], sys.argv[2], int(sys.argv[3]); L = float(sys.argv[4]) if len(sys.argv) > 4 else 0.75
SR = 44100
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
x = np.frombuffer(raw, dtype=np.float32).copy()
env = np.convolve(np.abs(x), np.ones(64) / 64, mode='same'); thr = env.max() * 0.16
onsets, i, gap = [], 0, int(0.22 * SR)
while i < len(env):
    if env[i] > thr: onsets.append(i); i += gap
    else: i += 1
shots = []
for k, o in enumerate(onsets):
    s = max(0, o - int(0.004 * SR)); e = min(len(x), s + int(L * SR)); nxt = onsets[k + 1] - int(0.01 * SR) if k + 1 < len(onsets) else len(x); e = min(e, nxt)
    if e - s < int(0.18 * SR): continue
    seg = x[s:e].copy(); f = min(len(seg), int(0.08 * SR)); seg[-f:] *= np.linspace(1, 0, f); seg /= max(1e-6, np.abs(seg).max()); seg *= 0.95
    shots.append((env[o], seg))
shots.sort(key=lambda t: -t[0])
for n, (_, seg) in enumerate(shots[:want]):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '80k', f'{prefix}{n}.mp3'], input=seg.astype(np.float32).tobytes(), check=True)
print(src, 'onsets', len(onsets), 'kept', min(want, len(shots)))
