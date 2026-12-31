"""猪体外形（左半 z>=0，镜像得到右半）。x 向前，y 向上，单位：米。"""
import numpy as np
from sdf import *

# 关节参考点 ------------------------------------------------------------
J = dict(
    hip=(-.425, .505, .082), stifle=(-.315, .365, .118), hock=(-.480, .215, .108), hfet=(-.462, .085, .108),
    shoulder=(.335, .435, .112), elbow=(.240, .335, .108), carpus=(.268, .190, .106), ffet=(.272, .080, .106),
    scapT=(.190, .690, .060))

def foot(g, x, zc, r=.0255):
    """蹄：两主趾 + 两悬蹄"""
    d = chain(g, [(x - .012, .112, zc, r * 1.06), (x, .075, zc, r * 1.12), (x + .012, .050, zc, r)], .02, 1.12, (0, 0, 1))
    for s in (-1, 1):
        z = zc + s * .0168
        toe = cone(g, (x + .010, .052, z), (x + .032, .020, z + s * .003), .0175, .0135)
        claw = cone(g, (x + .012, .018, z + s * .002), (x + .055, .008, z + s * .001), .0175, .0060)
        claw = smax(claw, -(g.y - F(.0015)), .004)
        toe = smin(toe, claw, .006)
        d = smin(d, toe, .010)
        dew = cone(g, (x - .030, .078, zc + s * .019), (x - .044, .050, zc + s * .024), .0100, .0058)
        d = smin(d, dew, .008)
    cleft = ellipsoid(g, (x + .040, .012, zc), (.040, .040, .0034))
    return smax(d, -cleft, .005)

def ear(g):
    base = np.array([.490, .652, .066]); tip = np.array([.628, .728, .176])
    a = tip - base; L = np.linalg.norm(a); a /= L
    nrm = np.array([.66, -.62, .30]); nrm -= a * nrm.dot(a); nrm /= np.linalg.norm(nrm)
    b = np.cross(a, nrm)
    x, y, z = g.x - F(base[0]), g.y - F(base[1]), g.z - F(base[2])
    dot = lambda e: F(e[0]) * x + F(e[1]) * y + F(e[2]) * z
    u, v, w = dot(a) / F(L), dot(b), dot(nrm)
    uc = np.clip(u, 0, 1)
    W = F(.080) * np.sqrt(np.clip(1 - uc, 0, 1)) * (F(.72) + F(1.15) * uc * (1 - uc) * 1.6) + F(.002)
    curve = F(4.6) * v * v * (1 - F(.5) * uc) + F(.030) * uc * uc + F(.008) * np.sin(uc * 5 + v * 26) * uc
    th = F(.0085) * (1 - F(.60) * uc) + F(.0010)
    d = np.sqrt(np.maximum(np.abs(v) - W + F(.004), 0) ** 2 + np.maximum(np.abs(w - curve) * F(.82) - th + F(.003), 0) ** 2) - F(.0035)
    d = np.maximum(d, np.maximum(-u, u - 1) * F(L))
    return d.astype(F)

def head(g):
    sk = chain(g, [(.450, .594, 0, .104), (.530, .592, 0, .100), (.596, .552, 0, .084), (.655, .504, 0, .0665), (.765, .450, 0, .0480)], .045)
    # 面颊、下颌垂肉
    d = smin(sk, ellipsoid(g, (.505, .508, .064), (.115, .098, .066), (1, -.35, 0)), .045)
    d = smin(d, ellipsoid(g, (.480, .434, .034), (.110, .068, .084), (1, .2, 0)), .05)
    d = smin(d, chain(g, [(.545, .452, .012, .058), (.640, .432, .010, .042), (.732, .409, .004, .0290)], .03, 1.15), .022)
    # 眉弓 / 颧部
    d = smin(d, ellipsoid(g, (.585, .602, .058), (.045, .022, .028), (1, -.55, 0)), .025)
    d = smin(d, ellipsoid(g, (.620, .515, .058), (.055, .032, .024), (1, -.5, 0)), .025)
    # 鼻盘
    ax = np.array([.90, -.16, 0.])
    x, y = g.x - F(.792), g.y - F(.446)
    a = ax / np.linalg.norm(ax)
    al = F(a[0]) * x + F(a[1]) * y; up = -F(a[1]) * x + F(a[0]) * y
    rr = np.sqrt((g.z / F(1.10)) ** 2 + (up / F(.96)) ** 2)
    disc = np.sqrt(np.maximum(rr - F(.0390), 0) ** 2 + np.maximum(np.abs(al + F(2.2) * rr * rr) - F(.0045), 0) ** 2) - F(.0065)
    d = smin(d, disc.astype(F), .014)
    nos = ellipsoid(g, (.800, .448, .0165), (.026, .0115, .0078), (1, -.12, -.12), (0, 1, .25))
    d = smax(d, -nos, .006)
    # 口裂：沿嘴线的一道窄沟
    xs = g.x; ym = F(.4235) + (F(.780) - xs) * F(.200) + F(.012) * np.sin((F(.78) - xs) * F(26)) * np.clip((F(.78) - xs) * 8, 0, 1)
    ym = ym + F(.75) * np.clip(F(.655) - xs, 0, 1) ** 1.35
    slit = np.maximum(np.abs(g.y - ym) * F(.93) - F(.0019), np.maximum(F(.618) - xs, xs - F(.80)))
    slit = np.maximum(slit, -(d + F(.011)))
    d = smax(d, -slit.astype(F), .0055)
    # 眼：闭合的上下眼睑
    e = (.606, .5600, .0745)
    d = smin(d, ellipsoid(g, e, (.0215, .0165, .0155), (1, -.45, -.25), (0, 1, .5)), .012)
    ex = g.x - F(e[0]); ey = g.y - F(e[1]) + F(.45) * ex
    lid = np.abs(ey + F(.0035) - F(11) * ex * ex) - F(.0011)
    lid = np.maximum(lid, np.abs(ex) - F(.0185)); lid = np.maximum(lid, -(d + F(.0045)))
    d = smax(d, -np.where(g.z > .03, lid, 1).astype(F), .0030)
    for o, s in ((.0135, .0014), (-.0165, .0012)):   # 眼周褶
        fo = np.abs(ey - F(o) - F(6 if o > 0 else 13) * ex * ex) - F(s)
        fo = np.maximum(np.maximum(fo, np.abs(ex) - F(.026)), -(d + F(.0022)))
        d = smax(d, -np.where(g.z > .03, fo, 1).astype(F), .004)
    # 吻背横皱
    t = (g.x - F(.655)) / F(.125)
    s_ = (g.x * F(.82) - g.y * F(.57))
    wr = np.sin(s_ * F(300) + g.z * g.z * F(1100) + np.sin(g.z * 60) * 1.2) * F(.0008) * np.clip(np.sin(np.clip(t, 0, 1) * np.pi), 0, 1) * (g.y > .44)
    d = d + (wr * np.exp(-(d / F(.02)) ** 2)).astype(F)
    # 耳
    er = ear(g)
    d = smin(d, chain(g, [(.478, .632, .055, .036), (.500, .664, .074, .029)], .02), .03)
    canal = ellipsoid(g, (.532, .640, .098), (.026, .010, .012), (.62, .1, .7))
    d = smin(d, er, .016)
    d = smax(d, -canal, .010)
    return d

TORSO = [
    # x     top   bot   halfw  mid   n
    (-.600, .612, .520, .045, .57, 2.0),
    (-.565, .668, .440, .098, .57, 2.1),
    (-.490, .716, .375, .142, .56, 2.3),
    (-.380, .742, .345, .160, .55, 2.4),
    (-.250, .754, .328, .166, .54, 2.5),
    (-.100, .760, .306, .173, .53, 2.5),
    (.050, .758, .290, .176, .53, 2.5),
    (.180, .747, .284, .172, .53, 2.45),
    (.290, .733, .296, .160, .53, 2.4),
    (.370, .716, .330, .142, .54, 2.3),
    (.440, .698, .368, .124, .55, 2.2),
    (.520, .672, .410, .098, .55, 2.1)]

def hindleg(g):
    h, s, k, f = J['hip'], J['stifle'], J['hock'], J['hfet']
    d = ellipsoid(g, (-.448, .520, .092), (.150, .165, .082), (.25, 1, 0), (-1, .25, 0))
    d = smin(d, ellipsoid(g, (-.385, .410, .112), (.155, .098, .066), (.55, 1, 0.05), (1, -.55, 0)), .06)
    d = smin(d, chain(g, [(-.350, .375, .118, .078), (-.415, .295, .114, .060), (-.468, .222, .109, .0390)], .05, .9), .06)
    # 跟腱
    d = smin(d, chain(g, [(-.485, .330, .112, .030), (-.508, .262, .110, .017), (-.512, .228, .109, .016)], .02, .8), .035)
    d = smin(d, chain(g, [(-.488, .218, .108, .0355), (-.474, .150, .108, .0285), (-.464, .092, .108, .0285)], .04), .035)
    return smin(d, foot(g, -.462, .108, .0285), .016)

def foreleg(g):
    d = ellipsoid(g, (.265, .500, .104), (.165, .112, .066), (.30, 1, -.18), (1, -.3, 0))
    d = smin(d, chain(g, [(.300, .415, .118, .080), (.256, .330, .110, .064), (.262, .255, .107, .049), (.268, .196, .106, .0375)], .05, .92), .05)
    d = smin(d, ellipsoid(g, (.205, .352, .110), (.030, .045, .030)), .035)     # 肘突
    d = smin(d, chain(g, [(.268, .192, .106, .0365), (.268, .140, .106, .0290), (.271, .085, .106, .0290)], .04), .035)
    return smin(d, foot(g, .272, .106, .0290), .016)

def skin(g):
    t = loft(g, TORSO)
    # 颈
    d = smin(t, chain(g, [(.36, .575, .015, .128), (.47, .578, .010, .112)], .05), .06)
    d = smin(d, head(g), .035)
    hl, fl = hindleg(g), foreleg(g)
    d = smin(d, hl, .055); d = smin(d, fl, .050)
    # 腋下/腹股沟皮褶、颈褶、尾根
    d = smin(d, ellipsoid(g, (-.245, .355, .105), (.085, .050, .040), (1, .55, 0)), .06)
    neck = np.exp(-((g.x - F(.395) - F(.10) * (g.y - F(.5))) / F(.009)) ** 2) * F(.0050) + np.exp(-((g.x - F(.432) - F(.05) * (g.y - F(.5))) / F(.007)) ** 2) * F(.0035)
    d = d + (neck * np.clip((F(.62) - g.y) * 8, 0, 1) * np.exp(-(d / F(.03)) ** 2)).astype(F)
    # 乳头：七对
    for i, x in enumerate(np.linspace(-.285, .185, 7)):
        yb = float(np.interp(x, [s[0] for s in TORSO], [s[2] for s in TORSO]))
        zc = .046 + .006 * np.sin(i * 2.1)
        d = smin(d, ellipsoid(g, (x, yb + .013, zc), (.013, .011, .013)), .016)
        d = smin(d, cone(g, (x, yb + .006, zc), (x, yb - .007, zc + .003), .0062, .0044), .006)
    d = smin(d, tail(g), .016)
    return d

def tail(g):
    pts = [(-.585, .628, 0, .0190), (-.612, .618, 0, .0150), (-.632, .590, 0, .0125), (-.641, .552, 0, .0108), (-.636, .515, 0, .0095), (-.627, .485, 0, .0085), (-.625, .455, 0, .0090), (-.630, .43, 0, .0052)]
    return chain(g, pts, .008)

if __name__ == '__main__':
    import time, sys
    t = time.time(); g = Grid((-.70, -.012, -.012), (.86, .84, .22), .005)
    f = skin(g); print(f.shape, time.time() - t)
    preview(g, f, sys.argv[1])
    g = Grid((.36, .36, -.09), (.84, .80, .19), .0025); f = head(g); preview(g, f, sys.argv[1].replace('.png', '_h.png'))
