"""Mörka lägenheten (mork.webp) ur den ljusa (dag.webp): samma bild i dagsljus, men väggar i grafit och dova färger.
Kör i repots rot: python3 tools/hem3d/mork.py"""
import numpy as np
from PIL import Image
i = Image.open('tv/hem3d/dag.webp').convert('RGBA')
a = np.asarray(i).astype(float) / 255
rgb, al = a[..., :3], a[..., 3:]
y = (rgb @ [0.2126, 0.7152, 0.0722])[..., None]
mx, mn = rgb.max(-1, keepdims=True), rgb.min(-1, keepdims=True)
s = (mx - mn) / np.maximum(mx, 1e-3)
f = np.clip((s - 0.10) / 0.25, 0, 1)                 # 0 = vägg/vitt (blir grafit), 1 = trä och textil (behåller färgen)
k = (0.44 + 0.22 * f) * np.power(np.maximum(y, 1e-3), 0.35)
ton = y + (rgb - y) * (0.45 + 0.50 * f)
ut = np.clip(ton * k + 0.018 * np.array([0.9, 1.0, 1.1]), 0, 1)
o = Image.fromarray((np.concatenate([ut, al], -1) * 255 + 0.5).astype('uint8'), 'RGBA')
o.save('tv/hem3d/mork.webp', quality=84, method=6)
