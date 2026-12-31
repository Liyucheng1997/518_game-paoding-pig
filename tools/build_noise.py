"""可平铺 3D 泰森纹：128^3，16 格；R=F1 G=F2-F1 B=格随机"""
import numpy as np, os
from scipy.spatial import cKDTree
C, N = 16, 128; r = np.random.default_rng(5); g = np.stack(np.meshgrid(*[np.arange(C)] * 3, indexing='ij'), -1).reshape(-1, 3) + r.random((C ** 3, 3))
t = cKDTree(g, boxsize=C); x = (np.arange(N) + .5) / N * C; P = np.stack(np.meshgrid(x, x, x, indexing='ij'), -1).reshape(-1, 3)
d, i = t.query(P, k=2, workers=-1); idr = r.random(len(g))
o = np.stack([d[:, 0], (d[:, 1] - d[:, 0]) , idr[i[:, 0]], 0 * d[:, 0]], 1); o = np.clip(np.round(o * 200), 0, 255).astype(np.uint8)
o[:, 2] = np.round(idr[i[:, 0]] * 255); open(os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'voro.bin'), 'wb').write(o.reshape(N, N, N, 4).transpose(2, 1, 0, 3).tobytes())
