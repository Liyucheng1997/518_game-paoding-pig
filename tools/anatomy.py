"""骨骼与脏器。每个函数接收 Grid 返回 SDF；坐标系与 body.py 一致。"""
import numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline
from sdf import *
from body import J

CAV = np.array([  # x, top, bot, halfw, mid, n
    (-.500, .592, .540, .016, .565, 2.0),
    (-.440, .612, .475, .045, .55, 2.0),
    (-.370, .622, .400, .080, .53, 2.1),
    (-.280, .627, .358, .110, .50, 2.2),
    (-.180, .629, .338, .126, .49, 2.3),
    (-.050, .630, .324, .133, .48, 2.3),
    (.070, .630, .316, .128, .48, 2.2),
    (.170, .628, .322, .102, .48, 2.1),
    (.250, .622, .345, .072, .49, 2.0),
    (.315, .610, .400, .042, .51, 2.0),
    (.355, .598, .470, .018, .54, 2.0)])
_c = [PchipInterpolator(CAV[:, 0], CAV[:, i]) for i in range(1, 6)]
def cavity(g): return loft(g, CAV)

def cav_point(x, th, off=0.):
    """腔壁上一点；th=0 顶，pi 底"""
    top, bot, w, mid, n = [float(c(np.clip(x, CAV[0, 0], CAV[-1, 0]))) for c in _c]
    s, c = np.sin(th), np.cos(th)
    r = (abs(s) ** n + abs(c) ** n) ** (-1 / n)
    h = (top - mid) if c > 0 else (mid - bot)
    return np.array([x, mid + (h + off) * c * r, (w + off) * s * r])

# ---------------------------------------------------------------- 脊柱
def spine_y(x): return float(PchipInterpolator([-.66, -.60, -.52, -.44, -.36, -.1, .30, .38, .46], [.56, .612, .628, .640, .649, .651, .650, .632, .602])(x))
CERV = [(.449 - i * .0205) for i in range(7)]
THOR = [(.3015 - i * .0305) for i in range(14)]
LUMB = [(-.130 - i * .0395) for i in range(6)]

def vertebra(kind, i, x, L):
    y = spine_y(x)
    def f(g):
        r = dict(C=.0165, T=.0155, L=.0185)[kind]
        b = cone(g, (x - L * .36, y, 0), (x + L * .36, y + (spine_y(x + .01) - spine_y(x - .01)) * L * 36, 0), r, r * .97)
        b = smax(b, np.abs(g.x - F(x)) - F(L * .455), .004)
        b = b + F(.0022) * np.exp(-((g.x - F(x)) / F(L * .25)) ** 2)
        yc = y + r + .0065
        arch = cone(g, (x - L * .30, yc + .002, 0), (x + L * .26, yc + .002, 0), .0150, .0150)
        d = smin(b, arch, .008)
        # 棘突
        if kind == 'T':
            h = .066 - i * .0022; lean = -.034 + i * .0028
            top = min(y + r + h, .741 - .02 * (i == 0))
            sp = cone(g, (x - .002, yc + .008, 0), (x + lean, top, 0), .0068, .0062, .52)
        elif kind == 'L':
            sp = cone(g, (x, yc + .008, 0), (x + .006, y + .062, 0), .0125, .0135, .36)
        else:
            h = [.012, .040, .024, .026, .030, .036, .046][i]
            sp = cone(g, (x, yc + .006, 0), (x - .004 + (.010 if i == 1 else 0), yc + h, 0), .0080, .0065, .5)
        d = smin(d, sp, .008)
        # 横突
        if kind == 'L':
            tp = cone(g, (x, y + .004, .014), (x + .006, y - .002, .066 - .004 * abs(i - 2.5)), .0100, .0085, .30, (0, 1, .05))
        elif kind == 'T':
            tp = cone(g, (x, yc - .002, .012), (x - .002, yc + .003, .030), .0070, .0068)
        else:
            tp = cone(g, (x, y, .014), (x - .008, y - .008, .044 if i == 0 else .034), .0085 if i else .013, .0060 if i else .010, .55, (0, 1, 0))
        d = smin(d, tp, .007)
        for s in (-1, 1):   # 关节突
            d = smin(d, ellipsoid(g, (x + s * L * .42, yc + .008, .0125), (.0085, .0062, .0052)), .005)
        canal = np.sqrt((g.y - F(yc)) ** 2 + g.z ** 2) - F(.0068)
        return smax(d, -canal, .002)
    return f, ((x - .062, y - .034, -.006), (x + .045, .760, .085))

def sacrum():
    xs = np.linspace(-.372, -.500, 4)
    def f(g):
        d = chain(g, [(x, spine_y(x), 0, .0185 - .0030 * i) for i, x in enumerate(xs)], .01)
        d = smin(d, ellipsoid(g, (-.392, spine_y(-.392) + .004, .024), (.030, .011, .036), (1, .1, -.45)), .014)
        d = smin(d, chain(g, [(x, spine_y(x) + .018 - .002 * i, 0, .0095 - .001 * i) for i, x in enumerate(xs)], .01), .01)
        for i, x in enumerate(xs[:3] - .021):
            d = smax(d, -ellipsoid(g, (x, spine_y(x) + .008, .018), (.0045, .02, .0045)), .004)
            d = smax(d, -ellipsoid(g, (x, spine_y(x) - .02, 0), (.0018, .012, .03)), .004)
        yc = lambda x: .024
        return d
    return f, ((-.53, .59, -.006), (-.35, .69, .075))

def caudal():
    def f(g):
        from body import tail
        d = None
        pts = [(-.522, .628, 0, .0095), (-.546, .627, 0, .0085), (-.569, .626, 0, .0075), (-.591, .622, 0, .0064), (-.611, .611, 0, .0055), (-.627, .592, 0, .0048), (-.6365, .568, 0, .0042), (-.6385, .543, 0, .0036), (-.635, .520, 0, .0030)]
        for a, b in zip(pts[:-1], pts[1:]):
            a_, b_ = np.array(a), np.array(b); m = (a_ + b_) / 2; u = (b_ - a_) * .33
            c = cone(g, m[:3] - u[:3], m[:3] + u[:3], m[3], m[3] * .95)
            c = smin(ellipsoid(g, m[:3] - u[:3] * 1.1, (m[3] * 1.18,) * 3), c, .003); c = smin(ellipsoid(g, m[:3] + u[:3] * 1.1, (m[3] * 1.12,) * 3), c, .003)
            d = c if d is None else np.minimum(d, c)
        return d
    return f, ((-.66, .50, -.02), (-.50, .65, .03))

# ---------------------------------------------------------------- 胸廓
def rib_path(i):
    """返回 骨段点列, 软骨点列"""
    x0 = THOR[i]; sweep = .030 + .0060 * i
    n = 26; th = np.linspace(.42, np.pi * .985, n)
    P = []
    for k, t in enumerate(th):
        s = k / (n - 1)
        x = x0 - .004 - sweep * np.sin(min(1, s * 1.25) * np.pi / 2) + (.050 + .004 * i) * max(0, s - .66) / .34 * (1 if i < 8 else .9)
        P.append(cav_point(x, t, .0068))
    P = np.array(P)
    head = np.array([[x0 + .009, spine_y(x0) + .004, .0165], [x0 + .002, spine_y(x0) + .008, .030]])
    end = int(n * (.70 - (.0 if i < 7 else .022 * (i - 6)))); 
    bone = np.vstack([head, P[1:end]])
    cend = n if i < 7 else min(n, end + 5)
    return bone, P[end - 1:cend]

def rib(i):
    B, C = rib_path(i)
    r = .0088 - .00022 * i
    def f(g):
        pts = [(*p, .0062 if k == 0 else (.0054 if k < 2 else r * (1 - .10 * abs(k / len(B) - .5)))) for k, p in enumerate(B)]
        d = None
        for k, (p, q) in enumerate(zip(pts[:-1], pts[1:])):   # 截面压扁：沿腔壁法向薄
            m = (np.array(p[:3]) + q[:3]) / 2; nrm = np.array([0, m[1] - .48, m[2]]); 
            c = cone(g, p[:3], q[:3], p[3], q[3], .56 if k > 2 else .8, nrm)
            d = c if d is None else smin(d, c, .004)
        return d
    lo, hi = B.min(0) - .016, B.max(0) + .016
    return f, (lo, hi)

def cartil(g_only=None):
    def f(g):
        d = None
        for i in range(14):
            _, C = rib_path(i)
            if len(C) < 2: continue
            C = C[::2] if len(C) > 5 else C
            c = chain(g, [(*p, .0068 if i < 7 else .0058 - .0022 * k / len(C)) for k, p in enumerate(C)], .003)
            d = c if d is None else smin(d, c, .004)
        # 肋弓
        arch = []
        for i in range(6, 13):
            _, C = rib_path(i); arch.append((*C[-1], .0062 - .0004 * (i - 6)))
        d = smin(d, chain(g, arch, .004), .006)
        return d
    return f, ((-.17, .29, -.004), (.32, .52, .16))

def sternum():
    xs = [.292, .262, .230, .198, .166, .136]
    def f(g):
        d = None
        for i, x in enumerate(xs):
            y = float(_c[1](x)) - .0085
            y2 = float(_c[1](x - .010)) - .0085
            c = cone(g, (x + .008, float(_c[1](x + .01)) - .0085, 0), (x - .008, y2, 0), .0092, .0095, 1.0 + .30 * i, (0, 0, 1))
            c = c + F(.0012) * np.exp(-((g.x - F(x)) / F(.006)) ** 2)
            d = c if d is None else smin(d, c, .0015)
        y = float(_c[1](.10)) - .006
        d = smin(d, cone(g, (.120, y, 0), (.082, y - .002, 0), .0060, .0090, 1.9), .003)
        d = smin(d, cone(g, (.300, .385, 0), (.322, .405, 0), .0075, .0050), .003)
        return d
    return f, ((.06, .285, -.006), (.34, .43, .05))

# ---------------------------------------------------------------- 四肢
def scapula():
    a = np.array(J['shoulder']); 
    def f(g):
        # 三角形薄板：上缘宽，下端收窄为关节盂；整体随胸壁略弯
        t = np.clip((g.y - F(.450)) / F(.245), 0, 1)
        xc = F(.328) - F(.112) * t; w = F(.0145) + F(.062) * t ** .8
        zc = F(.1165) + F(.012) * np.sin(t * np.pi) - F(.034) * t ** 1.6
        u = g.x - xc
        plate = np.maximum(np.abs(g.z - zc) - F(.0032) - F(.0055) * (1 - t) ** 3, np.abs(u) - w)
        plate = np.maximum(plate, np.maximum(F(.450) - g.y, g.y - F(.690) + F(4) * u * u))
        sp_h = F(.019) * np.maximum(np.sin(np.clip((t - .12) / .82, 0, 1) * np.pi), 0) ** .7
        spine = np.maximum(np.abs(u - F(.004) - F(.006) * t) - F(.0024) - F(.002) * t, np.maximum(zc - g.z, g.z - zc - sp_h))
        spine = np.maximum(spine, np.maximum(F(.475) - g.y, g.y - F(.675)))
        d = smin(plate.astype(F) - F(.0012), spine.astype(F) - F(.001), .008)
        d = smin(d, ellipsoid(g, (.334, .450, .1155), (.0215, .0145, .0165)), .014)
        d = smax(d, -ellipsoid(g, (.337, .431, .114), (.0185, .014, .0145)), .004)
        return normalize(d, g.h, .6)
    return f, ((.11, .415, .055), (.375, .705, .165))

def humerus():
    a, b = np.array(J['shoulder']), np.array(J['elbow'])
    def f(g):
        d = chain(g, [(.330, .424, .112, .0215), (.312, .402, .1115, .0165), (.285, .372, .110, .0132), (.262, .350, .108, .0150)], .02)
        d = smin(d, ellipsoid(g, (.350, .418, .1255), (.017, .021, .012)), .010)     # 大结节
        d = smin(d, cone(g, (.250, .341, .094), (.250, .341, .122), .0142, .0132), .012)
        d = smax(d, -ellipsoid(g, (.236, .352, .108), (.010, .012, .007)), .004)
        d = smin(d, ellipsoid(g, (.300, .398, .124), (.010, .020, .006), (.8, .6, 0)), .010)
        return d
    return f, ((.215, .310, .075), (.385, .455, .150))

def radius_ulna():
    def f(g):
        d = chain(g, [(.254, .318, .107, .0148), (.262, .292, .107, .0112), (.270, .250, .106, .0105), (.270, .214, .106, .0142)], .015, 1.2)
        ul = chain(g, [(.212, .366, .108, .0098), (.226, .330, .1085, .0110), (.238, .285, .109, .0082), (.247, .225, .110, .0080), (.250, .206, .110, .0085)], .012, .8)
        ul = smax(ul, -ellipsoid(g, (.248, .341, .108), (.0168, .0168, .02)), .003)
        return smin(d, ul, .003)
    return f, ((.19, .185, .08), (.30, .39, .135))

def carpus():
    def f(g):
        d = None
        rng = np.random.default_rng(3)
        for r, (y, n) in enumerate(((.1965, 3), (.1805, 3))):
            for k in range(n):
                z = .106 + (k - 1) * .0115; x = .268 + .0015 * (k == 1)
                c = ellipsoid(g, (x, y, z), (.0130, .0076, .0064)); 
                c = smax(c, np.abs(g.y - F(y)) - F(.0066), .003)
                d = c if d is None else np.minimum(d, c)
        return np.minimum(d, cone(g, (.250, .194, .112), (.236, .190, .114), .0062, .0080))
    return f, ((.215, .160, .08), (.295, .215, .135))

def manus(x0, y0, zc, xf, front=True):
    """掌(跖)骨与趾骨：III、IV 粗，II、V 细"""
    top = .169 if front else .160
    xt = .268 if front else -.478
    def f(g):
        d = None
        def add(c, k=0):
            nonlocal d
            d = c if d is None else (smin(d, c, k) if k else np.minimum(d, c))
        for s in (-1, 1):
            z = zc + s * .0092
            c = chain(g, [(xt, top, z, .0092), ((xt + xf) / 2, (top + .092) / 2, z, .0068), (xf, .092, zc + s * .0105, .0090)], .008); add(c)
            c = chain(g, [(xf + .003, .0755, zc + s * .0125, .0086), (xf + .010, .0600, zc + s * .0142, .0062), (xf + .014, .0510, zc + s * .0152, .0074)], .006); add(c)
            c = chain(g, [(xf + .018, .0400, zc + s * .0162, .0072), (xf + .024, .0290, zc + s * .0170, .0066)], .004); add(c)
            c = cone(g, (xf + .028, .0185, zc + s * .0178), (xf + .048, .0095, zc + s * .0178), .0080, .0036); add(smax(c, F(.0045) - g.y, .003))
            z = zc + s * .0185
            c = chain(g, [(xt - .012, top - .004, zc + s * .0150, .0052), (xf - .018, .098, z, .0040), (xf - .021, .091, z, .0052)], .006); add(c)
            c = cone(g, (xf - .026, .0795, z + s * .0015), (xf - .032, .0670, z + s * .0030), .0046, .0038); add(c)
            c = cone(g, (xf - .036, .0590, z + s * .004), (xf - .041, .0530, z + s * .005), .0040, .0026); add(c)
        return d
    return f, ((min(xt, xf) - .062, -.004, zc - .04), (max(xt, xf) + .07, top + .016, zc + .04))

def pelvis():
    def f(g):
        # 髂骨翼 → 髂骨体 → 髋臼 → 坐骨；耻骨向中线
        wing = ellipsoid(g, (-.352, .652, .062), (.050, .0075, .040), (.95, .30, .12), (-.25, .72, .65))
        d = smin(wing, chain(g, [(-.372, .640, .060, .0125), (-.400, .580, .064, .0110), (-.424, .518, .068, .0190)], .015, .8), .022)
        d = smin(d, chain(g, [(-.436, .512, .066, .0160), (-.488, .528, .058, .0120), (-.535, .540, .055, .0165)], .015, .75), .016)
        d = smin(d, ellipsoid(g, (-.545, .543, .052), (.018, .014, .024)), .012)
        d = smin(d, chain(g, [(-.428, .500, .054, .0100), (-.436, .478, .026, .0085), (-.448, .472, .002, .0100)], .01), .012)
        d = smin(d, chain(g, [(-.448, .472, .004, .0095), (-.490, .488, .004, .0085), (-.512, .508, .030, .0085), (-.532, .532, .048, .0100)], .012), .010)
        d = smax(d, -ellipsoid(g, (-.425, .505, .086), (.0170, .0170, .0165)), .003)
        return d
    return f, ((-.575, .45, -.006), (-.29, .69, .115))

def femur():
    def f(g):
        d = ellipsoid(g, (-.425, .505, .0850), (.0150, .0150, .0150))
        d = smin(d, cone(g, (-.423, .503, .090), (-.415, .492, .106), .0110, .0140), .010)
        d = smin(d, ellipsoid(g, (-.424, .512, .1185), (.0150, .0210, .0110), (0, 1, 0), (1, 0, 0)), .012)
        d = smin(d, chain(g, [(-.414, .490, .108, .0165), (-.385, .455, .112, .0135), (-.352, .413, .116, .0140), (-.330, .388, .117, .0185)], .02), .015)
        for s in (-1, 1):
            d = smin(d, ellipsoid(g, (-.333, .372, .117 + s * .0130), (.0190, .0165, .0105)), .008)
        d = smin(d, ellipsoid(g, (-.313, .384, .117), (.0105, .0190, .0120), (.6, -.8, 0)), .010)
        return smax(d, -ellipsoid(g, (-.340, .356, .117), (.017, .014, .0045)), .004)
    return f, ((-.460, .335, .06), (-.285, .545, .145))

def patella():
    def f(g): return ellipsoid(g, (-.2925, .3830, .118), (.0165, .0085, .0110), (.45, -1, 0))
    return f, ((-.32, .355, .10), (-.27, .41, .14))

def tibia():
    def f(g):
        d = ellipsoid(g, (-.330, .346, .117), (.0215, .0105, .0245), (1, .25, 0))
        d = smin(d, chain(g, [(-.335, .338, .116, .0175), (-.362, .310, .114, .0125), (-.408, .272, .111, .0098), (-.452, .238, .109, .0135)], .02), .014)
        d = smin(d, ellipsoid(g, (-.316, .331, .117), (.0085, .016, .0075), (.4, 1, 0), (1, 0, 0)), .010)
        fib = chain(g, [(-.342, .340, .143, .0070), (-.385, .297, .134, .0042), (-.452, .236, .1235, .0058)], .012, .7)
        return smin(d, fib, .003)
    return f, ((-.49, .205, .08), (-.29, .375, .165))

def tarsus():
    def f(g):
        d = chain(g, [(-.465, .216, .108, .0142), (-.474, .200, .107, .0135)], .01)                                   # 距骨
        cal = chain(g, [(-.523, .262, .113, .0105), (-.505, .228, .113, .0085), (-.489, .196, .114, .0105)], .012, .85)  # 跟骨
        d = np.minimum(d, cal)
        for x, z, r in ((-.474, .100, .0092), (-.480, .114, .0088), (-.468, .108, .0085)):
            c = ellipsoid(g, (x, .1795, z), (.0110, .0072, r)); d = np.minimum(d, c)
        return d
    return f, ((-.55, .155, .08), (-.43, .29, .14))

# ---------------------------------------------------------------- 头骨
def skull():
    class A: pass
    def f(g0):
        g = A(); g.__dict__.update(g0.__dict__); g.z = np.abs(g0.z)
        d = ellipsoid(g, (.512, .598, 0), (.052, .040, .043))
        occ = ellipsoid(g, (.474, .640, 0), (.0125, .040, .040), (1, .35, 0)); d = smin(d, occ, .030)
        roof = chain(g, [(.480, .660, .010, .017), (.545, .622, .024, .019), (.610, .570, .023, .0165), (.690, .507, .013, .0130), (.758, .464, .0065, .0085)], .02, 1.15); d = smin(d, roof, .022)
        mx = chain(g, [(.560, .535, .020, .026), (.620, .510, .023, .0235), (.690, .474, .0165, .0190), (.752, .441, .010, .0115)], .02); d = smin(d, mx, .018)
        bas = chain(g, [(.468, .582, 0, .020), (.530, .556, 0, .018), (.585, .535, 0, .018)], .02); d = smin(d, bas, .015)
        d = smin(d, ellipsoid(g, (.466, .583, .0145), (.012, .013, .0085)), .005)      # 枕髁
        zy = chain(g, [(.622, .512, .036, .0110), (.590, .512, .058, .0090), (.548, .524, .068, .0085), (.515, .546, .062, .0080), (.498, .564, .046, .0100)], .012, .62, (0, 0, 1))
        d = smin(d, zy, .010)
        d = smin(d, chain(g, [(.590, .592, .040, .0090), (.566, .583, .054, .0062), (.556, .566, .060, .0040)], .008), .008)   # 眶后突
        orb = ellipsoid(g, (.590, .554, .060), (.0220, .0205, .0260), (1, -.4, 0)); d = smax(d, -orb, .005)
        tf = ellipsoid(g, (.532, .580, .062), (.030, .034, .0215), (1, -.2, 0)); d = smax(d, -tf, .008)
        d = smax(d, -ellipsoid(g, (.774, .457, 0), (.040, .0105, .0085), (1, -.55, 0)), .004)   # 鼻孔
        d = smax(d, -ellipsoid(g, (.655, .497, .036), (.006, .004, .008)), .003)               # 眶下孔
        d = smax(d, -ellipsoid(g, (.452, .583, 0), (.018, .010, .0095)), .003)                 # 枕骨大孔
        d = smax(d, -ellipsoid(g, (.512, .600, 0), (.040, .029, .031)), .003)                 # 颅腔
        for k in range(7):                                                                     # 颊齿
            t = k / 6; r = .0088 - .0036 * t
            c = (.592 + .098 * t, .4895 - .0420 * t, .0262 - .0065 * t)
            tt = ellipsoid(g, c, (r, .0110, .0066 - .002 * t)); tt = smax(tt, F(c[1] - .0072) - g.y, .002); d = smin(d, tt, .0015)
        d = smin(d, cone(g, (.716, .447, .021), (.722, .434, .0275), .0062, .0032), .003)      # 犬齿
        for k in range(3): d = smin(d, cone(g, (.744 + .010 * k, .438 - .003 * k, .0105 - .003 * k), (.750 + .011 * k, .4265 - .003 * k, .0095 - .003 * k), .0038, .0024), .002)
        return d
    return f, ((.435, .415, -.085), (.790, .695, .085))

def mandible():
    class A: pass
    def f(g0):
        g = A(); g.__dict__.update(g0.__dict__); g.z = np.abs(g0.z)
        d = chain(g, [(.742, .4185, .0060, .0105), (.700, .4190, .0130, .0135), (.640, .4290, .0240, .0160), (.580, .4380, .0350, .0180), (.548, .4500, .0415, .0170)], .014, .72, (0, 0, 1))
        ram = ellipsoid(g, (.533, .492, .0455), (.0290, .0600, .0050), (1, .20, 0)); d = smin(d, ram, .016)
        d = smin(d, ellipsoid(g, (.516, .5455, .0475), (.0085, .0070, .0140)), .009)
        d = smin(d, cone(g, (.546, .530, .0435), (.549, .556, .0420), .0080, .0040, .6), .008)
        for k in range(7):
            t = k / 6; r = .0086 - .0036 * t
            c = (.592 + .096 * t, .4660 - .0330 * t, .0272 - .0090 * t)
            tt = ellipsoid(g, c, (r, .0110, .0056 - .0018 * t)); tt = smax(tt, g.y - F(c[1] + .0065), .002); d = smin(d, tt, .0015)
        d = smin(d, chain(g, [(.711, .4210, .0160, .0056), (.716, .4400, .0250, .0046), (.710, .4560, .0310, .0020)], .004), .003)
        for k in range(3): d = smin(d, cone(g, (.742 + .004 * k, .4180, .0095 - .0035 * k), (.762 + .004 * k, .4255, .0085 - .003 * k), .0038, .0026), .002)
        return d
    return f, ((.485, .385, -.075), (.790, .575, .075))

# ---------------------------------------------------------------- 脏器
def dome_x(y, z):
    """膈的穹顶面 x = d(y,z)"""
    yy = np.clip((y - F(.322)) / F(.305), 0, 1.05)
    rho2 = (z / F(.128)) ** 2 + ((y - F(.465)) / F(.155)) ** 2
    return F(.098) - F(.165) * yy ** 1.35 + F(.100) * np.sqrt(np.clip(1 - rho2 * F(.92), 0, 1)) , rho2

def diaphragm(g):
    xd, r2 = dome_x(g.y, g.z)
    d = np.abs(g.x - xd) * F(.55) - F(.0019)
    return smax(d.astype(F), cavity(g) - F(.001), .002)

def heart_core(g):
    d = ellipsoid(g, (.207, .408, .010), (.062, .045, .042), (-.62, -1, .28), (1, -.4, .1))
    d = smin(d, ellipsoid(g, (.228, .425, -.014), (.036, .034, .030)), .022)
    return d
def heart(g):
    d = heart_core(g)
    # 冠状沟与室间沟
    d = smin(d, ellipsoid(g, (.212, .462, .032), (.030, .017, .014), (1, -.3, .4)), .008)
    d = smin(d, ellipsoid(g, (.246, .455, -.026), (.027, .021, .017)), .008)
    ax = np.array([-.52, -.84, .235]); ax /= np.linalg.norm(ax)
    s = (g.x - F(.207)) * F(ax[0]) + (g.y - F(.408)) * F(ax[1]) + (g.z - F(.010)) * F(ax[2])
    d = d + F(.0030) * np.exp(-((s + F(.026)) / F(.0048)) ** 2)
    iv = (g.z - F(.012)) * F(.86) + (g.x - F(.207)) * F(.45) + F(.35) * (g.y - F(.41)) * F(.3)
    d = d + (F(.0016) * np.exp(-(iv / F(.0032)) ** 2) * (s > -.02)).astype(F)
    v = chain(g, [(.216, .448, .006, .0135), (.232, .480, .006, .0130), (.226, .505, .004, .0120)], .012); d = smin(d, v, .010)
    p = chain(g, [(.236, .448, .020, .0120), (.222, .478, .022, .0112), (.200, .492, .014, .0100)], .012); d = smin(d, p, .006)
    vc = chain(g, [(.250, .470, -.020, .0100), (.274, .490, -.016, .0092)], .01); d = smin(d, vc, .006)
    for a, b in (((.226, .497, .004), (.226, .512, .004)), ((.206, .490, .015), (.194, .496, .013)), ((.272, .489, -.016), (.281, .495, -.015))):
        d = smax(d, -cone(g, a, b, .0050, .0056), .0020)
    return d

def lung(side):
    def f(g):
        xd, r2 = dome_x(g.y, g.z)
        c = cavity(g)
        d = smax(c + F(.0045), (xd + F(.0055) - g.x).astype(F) * F(.7), .012)
        d = smax(d, -(heart_core(g) - F(.0050)), .012)
        d = smax(d, (F(.0075) - side * g.z).astype(F) if side > 0 else (F(.0075) + g.z).astype(F), .012)
        # 腹侧缘：斜向上，下缘薄
        d = smax(d, ((F(.352) + F(.10) * np.abs(g.x - F(.16)) + F(.03) * np.sin(g.x * F(55))) - g.y).astype(F), .010)
        d = smax(d, g.x - F(.318), .02)
        # 叶间裂
        def cut(p, n, w=.0016):
            n = np.array(n, float); n /= np.linalg.norm(n)
            s = (g.x - F(p[0])) * F(n[0]) + (g.y - F(p[1])) * F(n[1]) + (g.z) * F(n[2]) * .4
            s = s + F(.004) * np.sin(g.y * F(70))
            return np.maximum(np.abs(s) - F(w), g.y - F(p[2]))
        d = smax(d, -cut((.232, .47, .535), (1, .35, 0)).astype(F), .010)
        d = smax(d, -cut((.150, .45, .525), (1, .75, 0)).astype(F), .012)
        n = np.sin(g.x * F(210) + np.sin(g.y * F(130)) * 1.3) * np.sin(g.y * F(190) + g.z * F(120)) * F(.0007)
        return d + n.astype(F)
    z = (.004, .125) if side > 0 else (-.125, -.004)
    return f, ((-.09, .315, z[0]), (.335, .635, z[1]))

def liver(g):
    xd, r2 = dome_x(g.y, g.z)
    front = xd - F(.0055)
    zc = g.z + F(.022)
    rho = np.sqrt((zc / F(.118)) ** 2 + ((g.y - F(.468)) / F(.142)) ** 2)
    th = F(.072) * np.sqrt(np.clip(1 - rho ** 2, 0, 1)) + F(.006)
    d = np.maximum(g.x - front, front - th - g.x) * F(.62)
    d = smax(d.astype(F), ((rho - 1) * F(.115)).astype(F), .010)
    d = smax(d, cavity(g) + F(.0045), .010)
    ang = np.arctan2(g.y - F(.505), zc)
    for a, r0 in ((-1.57, .22), (-.92, .36), (-2.25, .36)):
        da = (ang - F(a) - F(.10) * np.sin(rho * 5)) * np.maximum(rho, .05) * F(.12)
        cut = np.maximum(np.abs(da) - F(.0014), (F(r0) - rho) * F(.12)); d = smax(d, -cut.astype(F), .010)
    d = smax(d, -cone(g, (.10, .600, -.012), (-.12, .612, -.012), .017, .017), .010)
    return d

def gallbladder(g):
    return smin(chain(g, [(.004, .408, -.040, .0125), (.022, .432, -.036, .0155), (.036, .455, -.032, .0090)], .015), chain(g, [(.036, .455, -.032, .0062), (.010, .485, -.040, .0036), (-.020, .500, -.050, .0034)], .008), .008)

def stomach(g):
    d = chain(g, [(.006, .548, .016, .0230), (-.034, .520, .062, .0420), (-.052, .462, .078, .0480), (-.056, .410, .044, .0460), (-.050, .388, -.010, .0360), (-.030, .404, -.054, .0240), (-.020, .432, -.074, .0165)], .055)
    d = smin(d, ellipsoid(g, (-.050, .556, .078), (.024, .020, .020)), .025)   # 胃憩室
    d = smin(d, chain(g, [(-.020, .432, -.074, .0145), (-.040, .470, -.084, .0125), (-.075, .490, -.086, .0115)], .01), .01)
    n = np.sin(g.x * F(120) + g.y * F(70)) * np.sin(g.y * F(95) - g.z * F(110)) * F(.0010)
    return smax(d + n.astype(F), cavity(g) + F(.003), .006)

def spleen(g):
    p = [(-.040, .582, .088), (-.078, .530, .112), (-.098, .470, .121), (-.100, .410, .113), (-.090, .368, .092)]
    d = None
    for i, (a, b) in enumerate(zip(p[:-1], p[1:])):
        r = [.020, .0265, .029, .027, .017]
        n = np.array([0, (a[1] + b[1]) / 2 - .48, .13]); c = cone(g, a, b, r[i], r[i + 1], .27, n)
        d = c if d is None else smin(d, c, .015)
    return smax(d, cavity(g) + F(.0015), .004)

def pancreas(g):
    d = chain(g, [(-.060, .500, -.082, .0125), (-.082, .540, -.050, .0150), (-.092, .556, 0, .0145), (-.096, .560, .046, .0125), (-.092, .556, .074, .0080)], .02, .6, (0, 1, .1))
    n = np.sin(g.x * F(480)) * np.sin(g.y * F(520)) * np.sin(g.z * F(430)) * F(.0030)
    return d + n.astype(F)

def kidney(side):
    def f(g):
        c = (-.182 + (.010 if side < 0 else 0), .578, side * .056)
        d = ellipsoid(g, c, (.058, .0190, .0300), (1, 0, 0), (0, 1, -.35 * side))
        d = smax(d, -ellipsoid(g, (c[0], c[1] - .002, side * .024), (.019, .020, .0125)), .016)
        ur = chain(g, [(c[0], c[1] - .002, side * .036, .0052), (c[0] - .030, .585, side * .028, .0030), (-.300, .580, side * .026, .0026), (-.372, .500, side * .014, .0026)], .006)
        return smin(d, ur, .006)
    z = (.004, .10) if side > 0 else (-.10, -.004)
    return f, ((-.385, .485, z[0]), (-.11, .615, z[1]))

def bladder(g):
    d = ellipsoid(g, (-.338, .438, 0), (.050, .033, .035), (1, -.35, 0))
    return smin(d, chain(g, [(-.375, .462, 0, .0120), (-.430, .492, 0, .0068), (-.500, .520, 0, .0060), (-.560, .545, 0, .0070)], .01), .02)

def tenderloin(g):
    d = chain(g, [(-.395, .598, .046, .0150), (-.330, .610, .038, .0215), (-.240, .614, .036, .0200), (-.150, .616, .034, .0140), (-.085, .620, .031, .0060)], .03, .80, (0, 1, .2))
    return d + (np.sin(np.arctan2(g.z - F(.036), g.y - F(.612)) * 9 + g.x * 20) * F(.0004)).astype(F)

def leaflard(g):
    c = cavity(g)
    el = ellipsoid(g, (-.205, .530, .100), (.150, .092, .090))
    lob = np.sin(g.x * F(150) + 1.2 * np.sin(g.y * F(90))) * np.sin(g.y * F(140)) * F(.0016)
    th = F(.0150) * np.sqrt(np.clip(-el / F(.05), 0, 1)) + F(.001)
    d = np.maximum(c + F(.0010), -(c + th))
    return smax((d + lob).astype(F), el, .008)

def tongue(g):
    d = chain(g, [(.555, .478, 0, .0200), (.600, .466, 0, .0190), (.670, .444, 0, .0150), (.738, .425, 0, .0085)], .03, 1.18, (0, 0, 1))
    d = smin(d, ellipsoid(g, (.548, .462, 0), (.030, .030, .017)), .02)
    return d + (F(.0012) * np.exp(-(g.z / F(.0016)) ** 2) * (g.y > .45)).astype(F)

def brain(g):
    d = np.minimum(ellipsoid(g, (.522, .607, .0145), (.0290, .0215, .0155)), ellipsoid(g, (.522, .607, -.0145), (.0290, .0215, .0155)))
    d = smin(d, ellipsoid(g, (.486, .598, 0), (.0135, .0165, .0190)), .003)
    d = smin(d, chain(g, [(.500, .588, 0, .0085), (.470, .584, 0, .0062), (.452, .587, 0, .0050)], .006), .005)
    q = np.sin(g.x * F(420) + 2.2 * np.sin(g.y * F(330) + 1.7 * np.sin(np.abs(g.z) * F(390)))) 
    return d + (F(.0013) * (1 - np.abs(q)) ** 2).astype(F)

def eyes(g):
    d = ellipsoid(g, (.592, .556, .0560), (.0122, .0122, .0122))
    d = smin(d, ellipsoid(g, (.596, .557, .0625), (.0072, .0072, .0072)), .003)
    return smin(d, cone(g, (.588, .554, .046), (.566, .546, .024), .0030, .0024), .004)

def trachea(g):
    P = [(.468, .500, 0), (.420, .515, 0), (.370, .532, 0), (.320, .541, 0), (.270, .537, 0), (.236, .528, 0)]
    d = chain(g, [(*p, .0128) for p in P], .02, 1.08)
    s = None
    for a, b in zip(P[:-1], P[1:]):
        pass
    arc = (g.x * F(.965) - g.y * F(.15))
    d = d - (F(.0014) * np.sin(arc * F(720))).astype(F)
    for sd in (1, -1):
        d = smin(d, chain(g, [(.236, .528, 0, .0110), (.205, .515, sd * .024, .0088), (.165, .512, sd * .044, .0062), (.120, .520, sd * .055, .0042)], .01), .006)
        d = smin(d, chain(g, [(.215, .520, sd * .018, .0062), (.215, .490, sd * .045, .0040)], .01), .005)
    lar = smin(ellipsoid(g, (.486, .492, 0), (.024, .0215, .0185), (1, -.25, 0)), ellipsoid(g, (.512, .488, 0), (.017, .0170, .0130), (1, .5, 0)), .008)
    d = smin(d, lar, .006)
    return smax(d, -ellipsoid(g, (.524, .500, 0), (.018, .008, .0055)), .003)

# ---------------------------------------------------------------- 管状结构（扫掠）
def spline(P, n):
    P = np.array(P, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, :3], axis=0), axis=1))]
    return CubicSpline(t, P)(np.linspace(0, t[-1], n))

def tube(P, r, sides=14, bump=None):
    """平行移动标架扫掠；r 标量或数组；bump(s,theta)->半径倍率"""
    P = np.asarray(P, float); n = len(P); r = np.broadcast_to(r, (n,)).copy()
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    N = np.zeros_like(P); u = np.cross(T[0], [0.3, 1, .2]); N[0] = u / np.linalg.norm(u)
    for i in range(1, n):
        v = N[i - 1] - T[i] * N[i - 1].dot(T[i]); N[i] = v / np.linalg.norm(v)
    B = np.cross(T, N)
    th = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    r[0] *= .55; r[-1] *= .55
    R = r[:, None] * (np.ones((n, sides)) if bump is None else bump(s[:, None], th[None]))
    V = P[:, None] + R[..., None] * (N[:, None] * np.cos(th)[None, :, None] + B[:, None] * np.sin(th)[None, :, None])
    V = V.reshape(-1, 3); T_ = []
    a = np.arange(n - 1)[:, None] * sides + np.arange(sides); b = np.arange(n - 1)[:, None] * sides + (np.arange(sides) + 1) % sides
    T_ = np.concatenate([np.stack([a, b, a + sides], -1).reshape(-1, 3), np.stack([b, b + sides, a + sides], -1).reshape(-1, 3)])
    c0, c1 = len(V), len(V) + 1
    V = np.vstack([V, P[0], P[-1]]); k = np.arange(sides); e = (n - 1) * sides
    T_ = np.vstack([T_, np.stack([np.full(sides, c0), (k + 1) % sides, k], -1), np.stack([np.full(sides, c1), e + k, e + (k + 1) % sides], -1)])
    return V, T_

def small_intestine():
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(11)
    c, R = np.array([-.198, .432, -.036]), np.array([.128, .086, .078])
    N = 620; seg = .0100; rad = .0098
    # 初始：三层来回的蛇形，再做松弛
    t = np.linspace(0, 1, N); lay = 3
    u = t * lay; k = np.floor(np.clip(u, 0, lay - 1e-6)); f = u - k
    x = np.where(k % 2 == 0, f, 1 - f) * 2 - 1
    y = np.sin(f * np.pi * 21) ; z = (k - 1) * .75 + .10 * np.sin(f * 40)
    P = c + R * np.stack([x * .85, y * .72, z * .75], 1) + rng.normal(0, .004, (N, 3))
    P[0] = (-.078, .485, -.085)
    for it in range(260):
        a = 1 - it / 260
        d = np.diff(P, axis=0); L = np.linalg.norm(d, axis=1, keepdims=True); m = d * (1 - seg / L) * .45
        P[:-1] += m; P[1:] -= m
        P[1:-1] += (.5 * (P[:-2] + P[2:]) - P[1:-1]) * (.10 + .05 * a)
        pr = cKDTree(P).query_pairs(rad * 2.02, output_type='ndarray'); pr = pr[np.abs(pr[:, 0] - pr[:, 1]) > 3]
        if len(pr):
            d = P[pr[:, 1]] - P[pr[:, 0]]; L = np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; m = d / L * (rad * 2.02 - L) * .32
            np.add.at(P, pr[:, 0], -m); np.add.at(P, pr[:, 1], m)
        q = (P - c) / R; l = np.linalg.norm(q, axis=1, keepdims=True); P = np.where(l > 1, c + q / l * R, P)
        P[0] = (-.078, .485, -.085)
    P = spline(P, N * 3)
    bump = lambda s, th: 1 + .055 * np.sin(s * 150 + 1.3 * np.sin(s * 37)) + .035 * np.sin(s * 61 + th)
    return P, rad * .97, tube(P, rad * .97, 12, bump)

def colon():
    """盲肠 → 结肠圆锥（猪特有的螺旋结肠）→ 降结肠 → 直肠"""
    c = np.array([-.182, .462, .0]); tw = 3.35
    P = []
    P += [(-.285, .405, .060, .021), (-.268, .398, .040, .0235), (-.245, .395, .035, .022)]
    for k in range(64):   # 向心
        t = k / 63; a = 2.6 - t * tw * 2 * np.pi; R = .074 - .046 * t
        P.append((c[0] + R * np.cos(a) * 1.12, c[1] + R * np.sin(a) * .98, .094 - .062 * t, .0178 - .0050 * t))
    a0 = 2.6 - tw * 2 * np.pi
    for k in range(1, 40):   # 离心，夹在内侧
        t = k / 39; a = a0 + t * 2.0 * 2 * np.pi; R = .028 + .034 * t
        P.append((c[0] + R * np.cos(a) * 1.05, c[1] + R * np.sin(a) * .95, .030 - .004 * t, .0098))
    P += [(-.105, .520, .010, .0105), (-.115, .572, .014, .0110), (-.20, .588, .010, .0112), (-.32, .584, .006, .0118), (-.43, .578, 0, .0135), (-.52, .588, 0, .0150), (-.578, .602, 0, .0105)]
    S = spline(P, 1100)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(S[:, :3], axis=0), axis=1))]
    fat = np.clip((S[:, 3] - .0115) / .005, 0, 1)
    def bump(ss, th): return 1 + fat[:, None] * (.10 * np.abs(np.sin(ss * 105)) ** .6 * (.6 + .4 * np.cos(th * 2)) - .06)
    return S[:, :3], S[:, 3], tube(S[:, :3], S[:, 3], 18, bump)

def esophagus():
    S = spline([(.500, .512, .002), (.420, .533, .010), (.330, .562, .010), (.220, .576, .004), (.110, .572, .004), (.045, .562, .008), (.004, .550, .014)], 140)
    return S, .0072, tube(S, .0072, 12, lambda s, t: 1 + .07 * np.sin(t * 5) + .03 * np.sin(s * 90))

def vessels(art=True):
    T = []
    def add(P, r0, r1, n=60, mirror=False):
        for m in ((1, -1) if mirror else (1,)):
            S = spline(np.array(P) * [1, 1, m], n); T.append(tube(S, np.linspace(r0, r1, n), 10))
    z = .007 if art else -.012; k = 1 if art else 1.15; o = 0 if art else .009
    if art: add([(.226, .500, .004), (.238, .545, .006), (.215, .590, .010), (.150, .614, .011), (0, .622, .010), (-.20, .621, .008), (-.345, .614, .005)], .0098, .0062, 160)
    else:
        add([(.250, .470, -.020), (.300, .520, -.012), (.345, .556, -.010)], .0095, .0070, 50)
        add([(.226, .440, -.020), (.150, .500, -.022), (.060, .570, -.018), (-.050, .612, -.014), (-.20, .614, -.012), (-.345, .606, -.006)], .0100, .0068, 140)
    # 颈、头
    add([(.236 if art else .33, .540, .006), (.340, .528, .016 + o), (.420, .505, .022 + o), (.480, .500, .030 + o), (.540, .500, .046 + o), (.590, .485, .055 + o), (.660, .465, .046 + o), (.730, .440, .030 + o)], .0056 * k, .0016, 90, True)
    add([(.480, .500, .030 + o), (.500, .545, .050 + o), (.515, .610, .070 + o), (.545, .668, .105 + o), (.585, .705, .140 + o)], .0034, .0010, 50, True)
    # 前肢
    add([(.250, .520, .008), (.300, .480, .040 + o), (.315, .432, .085 + o), (.270, .365, .088 + o), (.262, .290, .090 + o), (.256, .200, .094 + o), (.258, .110, .098 + o), (.285, .045, .100 + o)], .0052 * k, .0014, 90, True)
    # 后肢
    add([(-.340, .614, .004), (-.385, .560, .034 + o), (-.395, .490, .066 + o), (-.372, .420, .088 + o), (-.372, .345, .096 + o), (-.425, .272, .094 + o), (-.472, .200, .096 + o), (-.460, .100, .100 + o), (-.435, .045, .102 + o)], .0056 * k, .0014, 100, True)
    add([(-.340, .612, .003), (-.440, .600, .022 + o), (-.520, .590, .034 + o), (-.565, .575, .050 + o)], .0038, .0012, 40, True)
    # 肾、肠系膜、肋间
    add([(-.165, .620, .006), (-.172, .600, .024), (-.182, .580, .036)], .0038 * k, .0030, 24, True)
    if art:
        add([(-.110, .621, .008), (-.118, .570, .006), (-.150, .510, .010), (-.185, .470, .030)], .0044, .0020, 40)
        add([(-.085, .621, .008), (-.075, .580, .010), (-.060, .555, .030), (-.075, .500, .095)], .0040, .0014, 40)
    else:
        add([(-.185, .470, .024), (-.140, .520, -.012), (-.080, .530, -.026), (-.010, .510, -.026), (.030, .500, -.024)], .0030, .0066, 50)
    for i in range(1, 13, 1):
        B, _ = rib_path(i); Q = B[2:15].copy(); Q[:, 0] -= .011 + (0 if art else .003)
        Q = np.vstack([[THOR[i] - .010, .624, .010], Q]); add(Q, .0017, .0008, 26, True)
    if art:   # 冠脉
        add([(.222, .462, .020), (.205, .440, .050), (.182, .405, .054), (.168, .372, .046)], .0022, .0008, 26)
    V, I, n = [], [], 0
    for v, t in T: V.append(v); I.append(t + n); n += len(v)
    return np.vstack(V), np.vstack(I)

def cord():
    x = np.linspace(.468, -.36, 150); P = np.stack([x, [spine_y(a) + (.0235 if a < .31 else .0235) for a in x], 0 * x], 1)
    r = np.where(x > -.28, .0050, .0050 * np.clip((x + .37) / .09, .2, 1)); return P, r, tube(P, r, 10)

def omentum():
    """网油：罩在肠前的花边状脂肪膜"""
    nx, nt = 90, 70; V = []
    for i in range(nx):
        x = -.030 - .235 * i / (nx - 1)
        for j in range(nt):
            a = -1.05 + 2.10 * j / (nt - 1)
            p = cav_point(x, np.pi + a, -.0085 - .0035 * np.sin(i * .5 + 1.6 * np.sin(j * .23)) - .002 * np.sin(j * .6)); V.append(p)
    V = np.array(V); a = (np.arange(nx - 1)[:, None] * nt + np.arange(nt - 1)).ravel()
    return V, np.vstack([np.stack([a, a + 1, a + nt], 1), np.stack([a + 1, a + nt + 1, a + nt], 1)])
