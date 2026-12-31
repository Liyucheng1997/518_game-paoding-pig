"""离线生成整头猪：肉块（带膘/瘦/骨切面属性）、骨骼、脏器、剖切体数据。
用法: python tools/build_pig.py   → public/assets/pig.bin / pig.json / vol.bin"""
import json, os, sys, time, traceback
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(__file__))
from sdf import *
import body as B, anatomy as A

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, '.venv', 'pigcache'); OUT = os.path.join(ROOT, 'public', 'assets')
H = .005

# ------------------------------------------------------------------ 分割面（f<0 为内）
def sp(t, k): return np.logaddexp(0, t / k) * k
def el(x, y, z, c, r): return (np.sqrt(((x - c[0]) / r[0]) ** 2 + ((y - c[1]) / r[1]) ** 2 + ((z - c[2]) / r[2]) ** 2) - 1) * min(r)
def _smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def seg(x, y, z, P, r):
    d = 9.
    for (ax, ay), (bx, by) in zip(P[:-1], P[1:]):
        ux, uy = bx - ax, by - ay; t = np.clip(((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy), 0, 1); d = np.minimum(d, np.sqrt((x - ax - t * ux) ** 2 + (y - ay - t * uy) ** 2 + z * z))
    return d - r
CAVT = A.CAV
def cavd(x, y, z):
    """点上的腔距（解析，供分割面用）"""
    top, bot, w, mid, n = [c(np.clip(x, CAVT[0, 0], CAVT[-1, 0])) for c in A._c]
    h = np.where(y > mid, top - mid, mid - bot)
    q = ((np.abs(z) / w) ** n + (np.abs(y - mid) / h) ** n) ** (1 / n)
    rr = np.sqrt(z * z + (y - mid) ** 2)
    return rr * (1 - 1 / np.maximum(q, 1e-3))
R = dict(
    half=lambda x, y, z: -z + 0 * x,
    head=lambda x, y, z: .455 + .10 * (y - .60) - .10 * z - x + .006 * np.sin(y * 14),
    tail=lambda x, y, z: seg(x, y, z, [(-.608, .620), (-.632, .590), (-.645, .552), (-.640, .515), (-.634, .47), (-.634, .42)], .0235),
    hfoot=lambda x, y, z: np.maximum(y - .213 + .28 * (x + .48), x + .2),
    hshank=lambda x, y, z: np.maximum(y - .332 + .37 * (x + .352) + .010 * np.sin(x * 30), x + .1),
    ffoot=lambda x, y, z: np.maximum(y - .192 - .05 * (x - .26), -x),
    fshank=lambda x, y, z: -_smin(-_smin(-(y - .326 - .12 * (x - .25)), -(.050 - z), -.0) if False else _smin(.326 + .12 * (x - .25) - y, z - .050, .02), .088 - np.abs(x - .252), .02),
    ham=lambda x, y, z: x + .352 - .42 * sp(.60 - y, .03),
    rump=lambda x, y, z: .545 + .22 * (x + .425) + .05 * np.sin((x + .5) * 9) - y,
    front=lambda x, y, z: .160 + .06 * (y - .5) - x,
    arm=lambda x, y, z: _smin(el(x + .30 * (y - .53), y, z + .16 * (y - .50), (.262, .530, .190), (.112, .205, .096)), el(x - .25 * (y - .38), y, z, (.292, .385, .125), (.078, .085, .062)), .06),
    neck=lambda x, y, z: .362 + .16 * (y - .5) - x,
    mei=lambda x, y, z: .566 - .10 * z - y,
    loin=lambda x, y, z: .613 - .22 * z - y,
    rib=lambda x, y, z: -_smin(_smin(.0225 - cavd(x, y, z), x + .118 + .12 * (y - .5), .012), y - .352, .012),
    nai=lambda x, y, z: y - .352 - .03 * np.sin((x + .1) * 7),
)
def inv(n): return lambda x, y, z: -R[n](x, y, z)
P_ = lambda *a: [(n.lstrip('!'), -1 if n[0] == '!' else 1) for n in ('half',) + a]
CUTS = {   # 名: (约束, 分辨率)
    'head': (P_('head'), .0032),
    'tail': (P_('!head', 'tail'), .0032),
    'hfoot': (P_('hfoot'), .0030),
    'ffoot': (P_('ffoot'), .0030),
    'hshank': (P_('!hfoot', 'hshank'), .0040),
    'fshank': (P_('!ffoot', 'fshank'), .0040),
    'ham': (P_('!tail', '!hshank', 'ham', '!rump'), .005),
    'rump': (P_('!tail', '!hshank', 'ham', 'rump'), .005),
    'arm': (P_('!head', '!fshank', '!ffoot', 'front', 'arm'), .005),
    'neck': (P_('!head', '!fshank', 'front', '!arm', 'neck'), .005),
    'mei': (P_('!head', '!fshank', 'front', '!arm', '!neck', 'mei'), .005),
    'brisket': (P_('!head', '!fshank', '!ffoot', 'front', '!arm', '!neck', '!mei'), .005),
    'loin': (P_('!ham', '!front', 'loin'), .005),
    'ribs': (P_('!ham', '!front', '!loin', 'rib'), .004),
    'belly': (P_('!ham', '!hshank', '!front', '!fshank', '!loin', '!rib', '!nai'), .005),
    'nai': (P_('!ham', '!hshank', '!front', '!fshank', '!loin', '!rib', 'nai'), .005),
}
BOX = dict(head=((.40, .35, -.012), (.82, .80, .215)), tail=((-.69, .39, -.012), (-.56, .68, .080)), hfoot=((-.55, -.006, .05), (-.38, .25, .17)), ffoot=((.20, -.006, .05), (.35, .22, .17)),
           hshank=((-.57, .18, -.012), (-.20, .42, .20)), fshank=((.14, .17, .02), (.36, .36, .20)))
FULL = ((-.70, -.012, -.012), (.86, .84, .225))

# ------------------------------------------------------------------ 骨骼清单: 名 -> (f, bbox, h, 模式, 分组, 是否按肉块再切)
def bones():
    out = {}
    def put(n, fb, h=.0025, mode='L', red=.68): out[n] = (*fb, h, mode, red)
    for i, x in enumerate(A.CERV): put(f'C{i+1}', A.vertebra('C', i, x, .0205), .0022, 'M')
    for i, x in enumerate(A.THOR): put(f'T{i+1}', A.vertebra('T', i, x, .0305), .0024, 'M')
    for i, x in enumerate(A.LUMB): put(f'L{i+1}', A.vertebra('L', i, x, .0395), .0026, 'M')
    put('sacrum', A.sacrum(), .0025, 'M'); put('caudal', A.caudal(), .0020, 'W')
    for i in range(14): put(f'rib{i+1}', A.rib(i), .0024, 'L')
    put('cartilage', A.cartil(), .0028, 'L'); put('sternum', A.sternum(), .0022, 'M')
    put('scapula', A.scapula(), .0024); put('humerus', A.humerus(), .0024); put('radius', A.radius_ulna(), .0022); put('carpus', A.carpus(), .0016)
    put('manus', A.manus(0, 0, .106, .272, True), .0018); put('pes', A.manus(0, 0, .108, -.462, False), .0018)
    put('pelvis', A.pelvis(), .0026, 'M'); put('femur', A.femur(), .0024); put('patella', A.patella(), .0020); put('tibia', A.tibia(), .0024); put('tarsus', A.tarsus(), .0018)
    put('skull', A.skull(), .0021, 'W', .5); put('mandible', A.mandible(), .0021, 'W', .5)
    return out
def organs():
    o = {}
    def put(n, f, lo, hi, h=.003, mode='W', red=.62): o[n] = (f, (lo, hi), h, mode, red)
    put('heart', A.heart, (.13, .33, -.06), (.29, .52, .075), .0017)
    for n, s in (('lungL', 1), ('lungR', -1)):
        f, b = A.lung(s); put(n, f, *b)
    put('trachea', A.trachea, (.10, .47, -.07), (.545, .56, .07), .0019, red=.45)
    put('diaphragm', A.diaphragm, (-.09, .31, -.14), (.21, .64, .14), .0026)
    put('liver', A.liver, (-.12, .31, -.14), (.205, .63, .12), .0030)
    put('gall', A.gallbladder, (-.035, .38, -.068), (.055, .52, -.012), .0018)
    put('stomach', A.stomach, (-.14, .33, -.11), (.04, .60, .135), .0032)
    put('spleen', A.spleen, (-.15, .34, .05), (-.01, .61, .14), .0024)
    put('pancreas', A.pancreas, (-.12, .47, -.105), (-.03, .59, .095), .0020)
    for n, s in (('kidneyL', 1), ('kidneyR', -1)):
        f, b = A.kidney(s); put(n, f, *b, .0022)
    put('bladder', A.bladder, (-.58, .39, -.045), (-.27, .56, .045), .0026)
    put('tenderloin', A.tenderloin, (-.425, .57, .01), (-.07, .645, .072), .0024, 'L')
    put('leaflard', A.leaflard, (-.37, .42, .01), (-.04, .635, .14), .0032, 'L')
    put('tongue', A.tongue, (.51, .41, -.035), (.76, .51, .035), .0022)
    put('brain', A.brain, (.44, .57, -.036), (.56, .64, .036), .0013, red=.6)
    put('eyes', A.eyes, (.555, .535, .015), (.615, .575, .075), .0014, 'L')
    return o
SWEEPS = dict(intestine=A.small_intestine, colon=A.colon, esophagus=A.esophagus, cord=A.cord)

# ------------------------------------------------------------------ 网格工具
def clip(V, T, val):
    """按 val<0 裁剪三角网（线性插值新顶点）"""
    ins = val < 0; k = ins[T].sum(1)
    if k.min(initial=3) == 3: return V, T
    keep = [T[k == 3]]; E = {}; nv = []; base = len(V)
    A_, B_ = [], []
    for cnt in (1, 2):
        t = T[k == cnt]
        if not len(t): continue
        odd = ins[t] if cnt == 1 else ~ins[t]
        r = odd.argmax(1); a = t[np.arange(len(t)), r]; b = t[np.arange(len(t)), (r + 1) % 3]; c = t[np.arange(len(t)), (r + 2) % 3]
        A_.append((cnt, a, b, c))
    edges = np.concatenate([np.concatenate([np.stack([a, b], 1), np.stack([a, c], 1)]) for _, a, b, c in A_]) if A_ else np.zeros((0, 2), int)
    if len(edges):
        es = np.sort(edges, 1); key = es[:, 0].astype(np.int64) * len(V) + es[:, 1]; uq, first, invx = np.unique(key, return_index=True, return_inverse=True)
        e = es[first]; va, vb = val[e[:, 0]], val[e[:, 1]]; t = (va / (va - vb))[:, None]
        nv = V[e[:, 0]] * (1 - t) + V[e[:, 1]] * t; idx = base + invx; p = 0
        for cnt, a, b, c in A_:
            n = len(a); ab, ac = idx[p:p + n], idx[p + n:p + 2 * n]; p += 2 * n
            if cnt == 1: keep.append(np.stack([a, ab, ac], 1))
            else: keep += [np.stack([ab, b, c], 1), np.stack([ab, c, ac], 1)]
        V = np.vstack([V, nv])
    T = np.vstack(keep); return compact(V, T)
def compact(V, T):
    u, i = np.unique(T, return_inverse=True); T = i.reshape(-1, 3)
    if len(T): T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    return V[u], T
def orient(V, T, N):
    if not len(T): return T
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); s = np.sum(fn * N[T].sum(1), 1)
    return T if s.sum() >= 0 else T[:, [0, 2, 1]]
def gradn(g, f, V, s=.7):
    G = [gaussian_filter(np.gradient(f, axis=i), s) for i in range(3)]
    n = np.stack([tri(g, q, V) for q in G], 1); return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
def vnorm(V, T):
    n = np.zeros_like(V); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    for i in range(3): np.add.at(n, T[:, i], fn)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
def fn_normal(f, V, e=.0006):
    n = np.stack([f(*(V + e * np.eye(3)[i]).T) - f(*(V - e * np.eye(3)[i]).T) for i in range(3)], 1); return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
def sdf_ao(g, f, V, N):
    o = 1.
    for d, w in ((.004, .35), (.010, .40), (.022, .25)): o = o - w * np.clip((d - tri(g, f, V + N * d)) / d, 0, 1)
    return np.clip(o, 0, 1)
def cached(name, fn):
    p = os.path.join(CACHE, name + '.npy')
    if os.path.exists(p): return np.load(p)
    v = fn(); np.save(p, v); return v

# ------------------------------------------------------------------ 体素场
def field(job):
    """在给定盒/精度上求 皮外形 或 骨并集"""
    name, box, h, what = job; g = Grid(*box, h); t = time.time()
    if what == 'skin': f = normalize(B.skin(g), h)
    elif what == 'cav':
        f = A.cavity(g)
    else:
        f = g.full(.06)
        for n, (fn, bb, *_ ) in bones().items():
            if what == 'ribs' and not n.startswith('rib'): continue
            a = np.maximum(np.floor((np.array(bb[0]) - .035 - g.lo) / h).astype(int), 0); b = np.minimum(np.ceil((np.array(bb[1]) + .035 - g.lo) / h).astype(int) + 1, g.n)
            if np.any(b - a < 3): continue
            s = Grid(g.lo + a * h, g.lo + (b - 1) * h, h); s.n = b - a; s.shape = tuple(b - a)
            s.ax = [(s.lo[i] + np.arange(s.n[i]) * h).astype(F) for i in range(3)]; s.x = s.ax[0][:, None, None]; s.y = s.ax[1][None, :, None]; s.z = s.ax[2][None, None]
            q = np.broadcast_to(fn(s), s.shape); sl = tuple(slice(a[i], b[i]) for i in range(3)); f[sl] = np.minimum(f[sl], q)
    np.save(os.path.join(CACHE, name + '.npy'), f.astype(F)); return name, round(time.time() - t, 1)

MUS = [  # 名, x, y, rx, ry, 角度(纤维), 腱膜
    ('颞肌', .545, .612, .040, .030, 100, 0), ('咬肌', .528, .505, .050, .062, 105, 0), ('鼻唇提肌', .655, .525, .070, .022, -36, 0), ('口轮匝肌', .715, .440, .070, .030, -12, 0), ('颧肌', .615, .470, .040, .022, 25, 0),
    ('胸头肌', .430, .420, .085, .045, 20, 0), ('臂头肌', .392, .520, .055, .110, 118, 0), ('颈斜方肌', .375, .660, .085, .050, 35, 0), ('胸斜方肌', .215, .705, .085, .042, 125, 0),
    ('冈上肌', .322, .560, .028, .080, 112, 0), ('三角肌', .262, .530, .035, .070, 60, 0), ('臂三头肌长头', .215, .440, .050, .062, 48, 0), ('臂三头肌外侧头', .290, .425, .045, .050, 60, 0),
    ('背阔肌', .060, .600, .130, .085, 28, 0), ('腹侧锯肌', .120, .440, .060, .060, 150, 0), ('胸深肌', .080, .335, .140, .040, 8, 0), ('腹外斜肌', -.110, .470, .150, .095, -32, 0), ('腹直肌鞘', -.130, .335, .170, .034, 2, .9),
    ('胸腰筋膜', -.110, .715, .170, .048, 0, .85), ('阔筋膜张肌', -.318, .480, .050, .110, 75, .35), ('臀中肌', -.395, .665, .085, .055, 20, 0), ('臀股二头肌', -.455, .480, .060, .130, 70, 0),
    ('半腱肌', -.560, .480, .038, .130, 82, 0), ('腓肠肌', -.455, .325, .040, .050, 50, 0), ('趾长伸肌', -.385, .305, .040, .055, 45, 0), ('腕桡侧伸肌', .283, .270, .020, .060, 85, 0), ('指屈肌', .240, .260, .022, .060, 92, 0), ('髂腰筋膜', -.250, .690, .060, .055, 12, .8)]
def muscles(V, N):
    M = np.array([m[1:] for m in MUS], float)
    w = np.stack([np.sin(V[:, 0] * 23 + V[:, 1] * 17), np.sin(V[:, 1] * 27 - V[:, 0] * 11)], 1) * .006
    d = []
    for m in M:
        a = np.deg2rad(m[4]) * 0; dx, dy = V[:, 0] + w[:, 0] - m[0], V[:, 1] + w[:, 1] - m[1]; d.append(np.sqrt((dx / m[2]) ** 2 + (dy / m[3]) ** 2))
    d = np.array(d).T; o = np.argsort(d, 1); i0, i1 = o[:, 0], o[:, 1]; k = np.arange(len(V))
    r = np.minimum(M[i0, 2], M[i0, 3]); gap = (d[k, i1] - d[k, i0]) * r * .5
    a = np.deg2rad(M[:, 4]); D = np.stack([np.cos(a), np.sin(a), 0 * a], 1)
    fw = np.exp(-((d - d.min(1, keepdims=True)) / .10) ** 2) * 0; fd = D[i0]
    fd = fd - N * np.sum(fd * N, 1, keepdims=True); fd /= np.linalg.norm(fd, axis=1, keepdims=True) + 1e-6
    leg = np.clip((.235 - V[:, 1]) / .04, 0, 1); ap = np.maximum(M[i0, 5], leg)
    return i0, np.clip(gap / .010, 0, 1), fd, ap

def q8(a, s): return np.clip(np.round(a * s), 0, 255).astype(np.uint8)

def part_cut(name):
    try:
        cons, h = CUTS[name]; hi = name in BOX; box = BOX.get(name, FULL); g = Grid(*box, h if hi else H)
        L = lambda k: np.load(os.path.join(CACHE, f'{name if hi else "main"}_{k}.npy'))
        out, cav, bone, rb = L('skin'), L('cav'), L('bone'), L('ribs')
        cv = smax(cav, -(rb - F(.0016)), .006)             # 肋骨在腔壁上隆起
        bd = np.maximum(out, -cv); sgn = [(R[n], s) for n, s in cons]
        Vs, Ns, Ts, K, off = [], [], [], [], 0
        def push(V, T, N, kind):
            nonlocal off
            if len(T): Vs.append(V); Ns.append(N); Ts.append(orient(V, T, N) + off); K.append(np.full(len(V), kind)); off += len(V)
        for f, lab in ((out, 0), (-cv, 1)):
            V, T = mc(g, f)
            for fn, s in sgn:
                if len(T): V, T = clip(V, T, s * fn(*V.T))
            if len(T): push(V, T, gradn(g, f, V), lab)
        for i, (fn, s) in enumerate(sgn):
            q = np.broadcast_to(fn(g.x.astype(float), g.y.astype(float), g.z.astype(float)), g.shape).astype(F)
            V, T = mc(g, q)
            if len(T): V, T = clip(V, T, tri(g, out, V))
            if len(T): V, T = clip(V, T, -tri(g, cv, V))
            for j, (f2, s2) in enumerate(sgn):
                if j != i and len(T): V, T = clip(V, T, s2 * f2(*V.T))
            if len(T): push(V, T, fn_normal(fn, V) * s, 2)
        V, N, T, K = np.vstack(Vs), np.vstack(Ns), np.vstack(Ts), np.concatenate(K)
        tree = cKDTree(np.load(os.path.join(CACHE, 'skinpts.npy'))); ds = tri(g, out, V); dk = tree.query(V)[0]
        w = np.clip((dk - .006) / .006, 0, 1); dep = np.where(K == 0, 0, -ds * (1 - w) + dk * w)
        cd = np.abs(tri(g, cav, V)); bo = tri(g, bone, V)
        ao = np.where(K == 2, 1, sdf_ao(g, bd, V, N))
        thick = np.zeros(len(V))
        for t in np.linspace(.004, .06, 15): thick = np.where((tri(g, bd, V - N * t) < 0) & (thick >= t - .0045), t, thick)
        peel = np.minimum(.0125, thick * .30) * np.clip((V[:, 1] - .12) / .10, .1, 1) * (K == 0)
        if (K == 2).any() and (K == 0).any(): peel[K == 2] = peel[K == 0][cKDTree(V[K == 0]).query(V[K == 2])[1]]
        mid, grv, fib, ap = muscles(V, N)
        a0 = np.stack([q8(np.clip(dep, 0, .0637), 4000), q8(np.clip(cd, 0, .0637), 4000), q8(np.clip(bo + .0125, 0, .0637), 4000), q8(K, 100)], 1)
        a1 = np.stack([q8(ao, 255), q8(peel, 16000), q8(grv, 255), q8(ap, 255)], 1)
        a2 = np.concatenate([np.clip(fib * 127, -127, 127).astype(np.int8).view(np.uint8), mid[:, None].astype(np.uint8)], 1)
        return name, dict(V=V, N=N, T=T, a0=a0, a1=a1, a2=a2, mode='L', kind='cut')
    except Exception: traceback.print_exc(); return name, None

def split_bone(name, d):
    return d
def part_solid(job):
    cls, name = job
    try:
        fn, (lo, hi), h, mode, red = (bones() if cls == 'bone' else organs())[name]
        g = Grid(np.array(lo) - h * 2, np.array(hi) + h * 2, h); f = np.array(np.broadcast_to(fn(g), g.shape))
        for ax in range(3):   # 封边
            i = [slice(None)] * 3
            for e in (0, -1):
                i[ax] = e
                if not (mode == 'M' and ax == 2 and e == 0): f[tuple(i)] = np.maximum(f[tuple(i)], h * .5)
        V, T = mc(g, f)
        import fast_simplification as fs
        if red: V, T = fs.simplify(V.astype(np.float32), T.astype(np.int32), target_reduction=red); V = V.astype(float)
        cap = np.zeros(len(V))
        if mode == 'M':
            V, T = clip(V, T, -V[:, 2]); N = gradn(g, f, V, .5); T = orient(V, T, N)
            g2 = Grid((g.lo[0], g.lo[1], -h), (g.lo[0] + (g.n[0] - 1) * h, g.lo[1] + (g.n[1] - 1) * h, h), h)
            C, Tc = mc(g2, np.broadcast_to(-g2.z, g2.shape).astype(F)); C, Tc = clip(C, Tc, tri(g, f, C)); Nc = np.tile([0, 0, -1.], (len(C), 1))
            Tc = orient(C, Tc, Nc); T = np.vstack([T, Tc + len(V)]); cap = np.r_[np.zeros(len(V)), np.ones(len(C))]; V = np.vstack([V, C]); N = np.vstack([N, Nc])
        else: N = gradn(g, f, V, .5); T = orient(V, T, N)
        ao = np.where(cap > 0, 1, sdf_ao(g, f, V, N)); dep = np.clip(-tri(g, f, V), 0, .06)
        out = [(name, dict(V=V, N=N, T=T, ao=ao, cap=cap, dep=dep, mode=mode, kind=cls))]
        # 肋骨、肩胛按肉块切开
        if cls == 'bone' and (name.startswith('rib') or name == 'cartilage'):
            out = []
            i = int(name[3:]) if name.startswith('rib') else 0
            splits = dict(rib=[('front', [('mei', 'mei'), ('', 'brisket')]), ('!front', [('loin', 'loin'), ('', 'ribs')])])['rib']
            for sgn_, subs in splits:
                s = -1 if sgn_[0] == '!' else 1; V1, T1 = clip(V, T, s * R['front'](*V.T))
                for fnm, tgt in subs:
                    V2, T2 = V1, T1
                    oth = subs[0][0]; s2 = 1 if fnm else -1
                    if len(T2): V2, T2 = clip(V2, T2, s2 * R[oth](*V2.T))
                    if len(T2) < 12: continue
                    N2 = gradn(g, f, V2, .5); T2 = orient(V2, T2, N2); a2 = sdf_ao(g, f, V2, N2); c2 = np.zeros(len(V2)); d2 = np.zeros(len(V2))
                    for rn, rs in ((sgn_.lstrip('!'), s), (oth, s2)):
                        q = np.broadcast_to(R[rn](g.x.astype(float), g.y.astype(float), g.z.astype(float)), g.shape).astype(F); C, Tc = mc(g, q)
                        if len(Tc): C, Tc = clip(C, Tc, tri(g, f, C))
                        for ro, so in ((sgn_.lstrip('!'), s), (oth, s2)):
                            if ro != rn and len(Tc): C, Tc = clip(C, Tc, so * R[ro](*C.T))
                        if len(Tc):
                            Nc = fn_normal(R[rn], C) * rs; Tc = orient(C, Tc, Nc); T2 = np.vstack([T2, Tc + len(V2)]); V2 = np.vstack([V2, C]); N2 = np.vstack([N2, Nc]); a2 = np.r_[a2, np.ones(len(C))]; c2 = np.r_[c2, np.ones(len(C))]; d2 = np.r_[d2, np.clip(-tri(g, f, C), 0, .06)]
                    out.append((f'{name}@{tgt}', dict(V=V2, N=N2, T=T2, ao=a2, cap=c2, dep=d2, mode=mode, kind=cls)))
        return out
    except Exception: traceback.print_exc(); return [(name, None)]

def part_sweep(name):
    if name in ('artery', 'vein'): V, T = A.vessels(name == 'artery'); P = None
    elif name == 'omentum': V, T = A.omentum(); P = None
    else: P, r, (V, T) = SWEEPS[name](); 
    N = vnorm(V, T); c = V.mean(0)
    # 朝外：扫掠体用体积符号
    vol = np.sum(np.cross(V[T[:, 0]], V[T[:, 1]]) * V[T[:, 2]])
    if vol < 0: T = T[:, [0, 2, 1]]; N = -N
    ao = np.ones(len(V))
    if name in ('intestine', 'colon'):
        t = cKDTree(P); rr = np.broadcast_to(r, len(P))
        for d, w in ((.006, .45), (.014, .45)):
            q, i = t.query(V + N * d); ao -= w * np.clip((d - (q - rr[i])) / d, 0, 1)
    cl = (P, np.broadcast_to(r, len(P)).copy()) if P is not None else None
    return [(name, dict(V=V, N=N, T=T, ao=np.clip(ao, 0, 1), cap=np.zeros(len(V)), dep=np.zeros(len(V)), mode='W', kind='organ', line=cl))]

VOLH = .0062
VOLBOX = ((-.68, -.006, -.205), (.82, .775, .205))
ORG_ID = ['heart', 'lungL', 'lungR', 'trachea', 'diaphragm', 'liver', 'gall', 'stomach', 'spleen', 'pancreas', 'kidneyL', 'kidneyR', 'bladder', 'tenderloin', 'leaflard', 'tongue', 'brain', 'eyes', 'intestine', 'colon', 'esophagus', 'cord']
def vol_part(job):
    n, line = job; g = Grid(*VOLBOX, VOLH)
    if n in ('skin', 'cav', 'bone'):
        gh = Grid((VOLBOX[0][0], VOLBOX[0][1], 0), VOLBOX[1], VOLH); 
        if n == 'skin': f = normalize(B.skin(gh), VOLH)
        elif n == 'cav': f = A.cavity(gh)
        else:
            f = gh.full(.06)
            for k, (fn, bb, *_ ) in bones().items():
                f = np.minimum(f, np.where((gh.x > bb[0][0] - .03) & (gh.x < bb[1][0] + .03), fn(gh), 1).astype(F))
        zi = np.abs(g.ax[2]) / VOLH; i0 = np.clip(np.floor(zi).astype(int), 0, gh.n[2] - 2); w = (zi - i0).astype(F)
        return n, f[:, :, i0] * (1 - w) + f[:, :, i0 + 1] * w
    if line is not None:
        P, r = line; X = np.stack(np.meshgrid(*g.ax, indexing='ij'), -1).reshape(-1, 3); d, i = cKDTree(P).query(X, distance_upper_bound=.04); i = np.minimum(i, len(P) - 1)
        return n, np.minimum(d - r[i], .06).reshape(g.shape).astype(F)
    fn, bb, h, mode, _ = organs()[n]; f = np.broadcast_to(fn(g), g.shape).astype(F)
    if mode == 'L': f = np.minimum(f, f[:, :, ::-1]) if abs(g.lo[2] + g.ax[2][-1]) < 2 * VOLH else f
    m = np.ones(g.shape, bool)
    for a, ax in enumerate((g.x, g.y, g.z if mode != 'L' else np.abs(g.z))): m &= (ax > bb[0][a] - .004) & (ax < bb[1][a] + .004)
    return n, np.where(m, f, .06).astype(F)

def write(parts, vols):
    man, blobs, off = {}, [], 0
    def add(a):
        nonlocal off
        b = a.tobytes(); b += b'\0' * (-len(b) % 4); o = off; blobs.append(b); off += len(b); return o
    tri_n = 0
    for n, d in parts.items():
        V, N, T = d['V'], d['N'], d['T']; lo, hi = V.min(0), V.max(0); s = np.maximum(hi - lo, 1e-5)
        # 顶点按首次使用排序，利于缓存
        q = np.round((V - lo) / s * 65535).astype(np.uint16); q = np.c_[q, np.zeros(len(q), np.uint16)]
        nn = np.c_[np.clip(N * 127, -127, 127).astype(np.int8), np.zeros(len(N), np.int8)]
        if d['kind'] == 'cut': a0, a1, a2 = d['a0'], d['a1'], d['a2']
        else: a0 = np.stack([q8(d['dep'], 4000), q8(d['cap'], 255), 0 * q8(d['cap'], 1), 0 * q8(d['cap'], 1)], 1); a1 = np.stack([q8(d['ao'], 255)] + [np.zeros(len(V), np.uint8)] * 3, 1); a2 = None
        idx = T.astype(np.uint32 if len(V) > 65535 else np.uint16)
        e = dict(kind=d['kind'], mode=d['mode'], lo=[round(float(x), 6) for x in lo], size=[round(float(x), 6) for x in s], nv=len(V), ni=int(idx.size), i32=idx.dtype == np.uint32,
                 pos=add(q), nor=add(nn), a0=add(a0), a1=add(a1), idx=add(idx))
        if a2 is not None: e['a2'] = add(a2)
        man[n] = e; tri_n += len(T)
    # 切割引导线（以 z≈0 或腿中面的切痕）
    g = Grid(*FULL, H)
    json.dump(dict(parts=man, muscles=[m[0] for m in MUS], vol=vols), open(os.path.join(OUT, 'pig.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    open(os.path.join(OUT, 'pig.bin'), 'wb').write(b''.join(blobs)); print('tris', tri_n, 'MB', round(off / 1e6, 1))

if __name__ == '__main__':
    t0 = time.time(); os.makedirs(CACHE, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    fresh = '--fresh' in sys.argv; only = [a for a in sys.argv[1:] if a[0] != '-']
    with ProcessPoolExecutor(14) as ex:
        jobs = [('main_' + k, FULL, H, k) for k in ('skin', 'cav', 'bone', 'ribs')] + [(f'{n}_{k}', BOX[n], CUTS[n][1], k) for n in BOX for k in ('skin', 'cav', 'bone', 'ribs')]
        jobs = [j for j in jobs if fresh or not os.path.exists(os.path.join(CACHE, j[0] + '.npy'))]
        slow = sorted(ex.map(field, jobs), key=lambda r: -r[1])[:4]; print('fields', round(time.time() - t0), slow, flush=True)
        g = Grid(*FULL, H); V, _ = mc(g, np.load(os.path.join(CACHE, 'main_skin.npy'))); hv = [V]
        for n in ('head', 'hfoot', 'ffoot', 'tail'): hv.append(mc(Grid(*BOX[n], CUTS[n][1]), np.load(os.path.join(CACHE, n + '_skin.npy')))[0])
        P = np.vstack(hv); np.save(os.path.join(CACHE, 'skinpts.npy'), np.vstack([P, P * [1, 1, -1]]).astype(np.float32))
        fc = [ex.submit(part_cut, n) for n in CUTS]
        fs_ = [ex.submit(part_solid, ('bone', n)) for n in bones()] + [ex.submit(part_solid, ('organ', n)) for n in organs()] + [ex.submit(part_sweep, n) for n in list(SWEEPS) + ['artery', 'vein', 'omentum']]
        parts = {}
        for f in fc: n, d = f.result(); parts[n] = d
        for f in fs_:
            for n, d in f.result(): parts[n] = d
        bad = [n for n, d in parts.items() if d is None]; print('parts', len(parts), 'bad', bad, round(time.time() - t0), flush=True)
        vm = None
        if '--novol' in sys.argv and os.path.exists(os.path.join(OUT, 'pig.json')): vm = json.load(open(os.path.join(OUT, 'pig.json'), encoding='utf8'))['vol']
        if vm is None:
            jobs = [(n, None) for n in ('skin', 'cav', 'bone')] + [(n, parts[n].get('line')) for n in ORG_ID]
            vf = dict(ex.map(vol_part, jobs)); st = np.stack([vf[n] for n in ORG_ID]); idd = st.argmin(0); om = st.min(0)
            enc = lambda f: np.clip(np.round(f * 2500 + 128), 0, 255).astype(np.uint8)   # ±0.05 m
            rgba = np.stack([enc(vf['skin']), enc(vf['bone']), enc(vf['cav']), enc(om)], -1).transpose(2, 1, 0, 3); ids = (idd + 1).astype(np.uint8).transpose(2, 1, 0)
            open(os.path.join(OUT, 'vol.bin'), 'wb').write(rgba.tobytes() + ids.tobytes()); g = Grid(*VOLBOX, VOLH)
            vm = dict(n=[int(x) for x in g.n], lo=[float(x) for x in g.lo], h=VOLH, ids=ORG_ID)
        write({k: v for k, v in parts.items() if v is not None}, vm); print('done', round(time.time() - t0))
