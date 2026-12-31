"""小型 SDF 造型库：在规则网格上求值（float32），再用 marching cubes 取面。"""
import numpy as np
from scipy.interpolate import PchipInterpolator

F = np.float32

class Grid:
    def __init__(self, lo, hi, h):
        self.lo = np.array(lo, float); self.h = float(h)
        self.n = np.ceil((np.array(hi, float) - self.lo) / h).astype(int) + 1
        ax = [(self.lo[i] + np.arange(self.n[i]) * h).astype(F) for i in range(3)]
        self.ax = ax
        self.x = ax[0][:, None, None]; self.y = ax[1][None, :, None]; self.z = ax[2][None, None, :]
        self.shape = tuple(self.n)
    def full(self, v): return np.full(self.shape, v, F)

def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25
def smax(a, b, k): return -smin(-a, -b, k)

def normalize(f, h, lo=0.35):
    """f/|∇f|：把任意隐函数近似变回距离。"""
    gx, gy, gz = np.gradient(f, h, h, h)
    return (f / np.maximum(np.sqrt(gx * gx + gy * gy + gz * gz), lo)).astype(F)

def frame(axis, up=(0, 1, 0)):
    a = np.array(axis, float); a /= np.linalg.norm(a)
    u = np.array(up, float); u = u - a * u.dot(a)
    if np.linalg.norm(u) < 1e-5: u = np.array([1., 0, 0]) - a * a[0]
    u /= np.linalg.norm(u)
    return a, u, np.cross(a, u)

def ellipsoid(g, c, r, axis=(1, 0, 0), up=(0, 1, 0)):
    a, u, v = frame(axis, up)
    x, y, z = g.x - F(c[0]), g.y - F(c[1]), g.z - F(c[2])
    p = [F(e[0]) * x + F(e[1]) * y + F(e[2]) * z for e in (a, u, v)]
    k0 = np.sqrt(sum((p[i] / F(r[i])) ** 2 for i in range(3)))
    k1 = np.sqrt(sum((p[i] / F(r[i] ** 2)) ** 2 for i in range(3)))
    return (k0 * (k0 - 1) / np.maximum(k1, 1e-6)).astype(F)

def cone(g, a, b, ra, rb, sq=None, side=(0, 0, 1)):
    """圆锥胶囊；sq=(s, dir) 让截面沿 dir 压扁/拉宽 s 倍。"""
    a = np.array(a, float); b = np.array(b, float); d = b - a; L2 = d.dot(d)
    x, y, z = g.x - F(a[0]), g.y - F(a[1]), g.z - F(a[2])
    t = np.clip((x * F(d[0]) + y * F(d[1]) + z * F(d[2])) / F(L2), 0, 1)
    px, py, pz = x - t * F(d[0]), y - t * F(d[1]), z - t * F(d[2])
    if sq is not None:
        s = np.array(side, float); s /= np.linalg.norm(s)
        k = px * F(s[0]) + py * F(s[1]) + pz * F(s[2]); m = F(1 / sq - 1)
        px, py, pz = px + k * m * F(s[0]), py + k * m * F(s[1]), pz + k * m * F(s[2])
    dist = np.sqrt(px * px + py * py + pz * pz)
    out = dist - (F(ra) + t * F(rb - ra))
    if sq is not None and sq < 1: out = out * F(min(1, sq * 1.3))
    return out.astype(F)

def chain(g, pts, k=0.01, sq=None, side=(0, 0, 1)):
    """pts: [(x,y,z,r), ...] 平滑相连的锥链"""
    out = None
    for p, q in zip(pts[:-1], pts[1:]):
        c = cone(g, p[:3], q[:3], p[3], q[3], sq, side)
        out = c if out is None else smin(out, c, k)
    return out

def loft(g, st, n=2.3, cols=None):
    """沿 x 的放样：每站 (x, ytop, ybot, halfw, ymid, n)"""
    st = np.array(st, float); X = g.ax[0].astype(float)
    f = [PchipInterpolator(st[:, 0], st[:, i], extrapolate=True)(np.clip(X, st[0, 0], st[-1, 0])) for i in range(1, st.shape[1])]
    x0, x1 = st[0, 0], st[-1, 0]
    sh = lambda a: a.astype(F)[:, None, None]
    top, bot, w, mid = map(sh, f[:4]); e = sh(f[4]) if len(f) > 4 else F(n)
    hgt = np.where(g.y > mid, top - mid, mid - bot)
    q = ((np.abs(g.z) / np.maximum(w, 1e-3)) ** e + (np.abs(g.y - mid) / np.maximum(hgt, 1e-3)) ** e) ** (1 / e)
    d = normalize(((q - 1) * np.minimum(w, hgt)).astype(F), g.h)
    ends = np.maximum(F(x0) - g.x, g.x - F(x1))
    return np.maximum(d, ends).astype(F)

def tri(g, f, p):
    """在点 p(N,3) 处三线性采样"""
    from scipy.ndimage import map_coordinates
    q = (np.asarray(p) - g.lo) / g.h
    return map_coordinates(f, q.T, order=1, mode='nearest')

def mc(g, f, level=0.0):
    from skimage.measure import marching_cubes
    if f.min() >= level or f.max() <= level: return np.zeros((0, 3)), np.zeros((0, 3), int)
    v, t, _, _ = marching_cubes(f, level, spacing=(g.h,) * 3, gradient_direction='ascent')
    return v + g.lo, t[:, ::-1] if False else t

def preview(g, f, path, axes=('z', 'y', 'x'), col=(236, 190, 178)):
    """正交“首次命中”预览图，几十毫秒就能看轮廓。"""
    from PIL import Image
    ims = []
    gr = np.stack(np.gradient(f, g.h), 0)
    for a in axes:
        i = 'xyz'.index(a)
        m = np.flip(f < 0, i); hit = m.any(i); k = f.shape[i] - 1 - m.argmax(i)
        n = np.stack([np.take_along_axis(gr[j], np.expand_dims(k, i), i).squeeze(i) for j in range(3)], -1)
        n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-6
        L = {'z': (.35, .6, .72), 'y': (.3, .75, .6), 'x': (.6, .6, .5)}[a]
        s = np.clip(n @ np.array(L), 0, 1) * .85 + .15
        im = np.where(hit[..., None], s[..., None] * np.array(col), 28)
        im = im.transpose(1, 0, 2)
        if a in 'zx': im = im[::-1]
        ims.append(im.astype('uint8'))
    H = sum(i.shape[0] for i in ims[:2]) if len(ims) > 1 else ims[0].shape[0]
    W = max(i.shape[1] for i in ims[:2]) + (ims[2].shape[1] if len(ims) > 2 else 0)
    out = np.full((H, W, 3), 28, 'uint8'); y = 0
    for im in ims[:2]: out[y:y + im.shape[0], :im.shape[1]] = im; y += im.shape[0]
    if len(ims) > 2: out[:ims[2].shape[0], -ims[2].shape[1]:] = ims[2]
    Image.fromarray(out).resize((W * 2, H * 2), 1).save(path)
