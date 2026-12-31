import * as THREE from 'three';
import { boneOwner, layerOf } from './data.js';
import { shared } from './materials.js';
import { makeKnife, TOP } from './workshop.js';
import { ease } from './stage.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z); const HW = .177;
const basis = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(...x), V(...y), V(...z)));
const POSE = {
  side: { q: basis([1, 0, 0], [0, 0, -1], [0, 1, 0]), p: V(-.08, TOP + HW, .42) },                 // 侧卧，左侧朝上，腹向人
  supine: { q: basis([1, 0, 0], [0, -1, 0], [0, 0, -1]), p: V(-.08, TOP + .758, 0) },               // 仰卧，腔口朝上
  half: { q: basis([-1, 0, 0], [0, 0, -1], [0, -1, 0]), p: V(.06, TOP + HW, .42) },                 // 左扇，皮朝下
};
const sp = (t, k) => Math.log1p(Math.exp(t / k)) * k;
const line = (a, b, n, f) => Array.from({ length: n + 1 }, (_, i) => f(a + (b - a) * i / n));
const hang = (x, up, face, z = -.80, y = 2.150) => ({ kind: 'hook', x, z, y, up, face }); const put = (x, y, z, up, face) => ({ kind: 'put', x, y, z, up, face });
const Y = [0, 1, 0], NY = [0, -1, 0], X = [1, 0, 0], NX = [-1, 0, 0], Z = [0, 0, 1], NZ = [0, 0, -1];

export const STEPS = [
  { name: '开膛', kind: 'slice', pose: 'side', ray: 'bot', pts: line(.270, -.455, 40, (x) => [x, 0]), hint: '沿腹中线自胸口划到胯下。刀尖向上挑，只开皮肉，不伤肠肚。', lore: '腹中线两侧肌肉在此汇成一道白线，几乎无血，是天生的缝。', open: 1, cam: [.02, .98, 1.75] },
  { name: '揭网油', kind: 'pull', pose: 'side', take: [{ ids: ['omentum'], to: put(-1.50, .640, -.19, NY, X) }], hint: '按住腹中那层花边似的油膜，往外提。', lore: '网油薄如蝉翼，裹上肉馅一蒸即化。', cam: [.0, .92, 1.45] },
  { name: '理肠', kind: 'pull', pose: 'side', take: [{ ids: ['intestine', 'colon'], to: put(-1.60, .648, .26, NY, X) }], hint: '托住盘绕的肠子，整副提出，不可扯断。', lore: '猪的大肠盘成圆锥，小肠长近二十米。', cam: [-.12, .92, 1.40] },
  { name: '取肚', kind: 'pull', pose: 'side', take: [{ ids: ['stomach', 'spleen', 'pancreas'], to: put(-1.95, .646, -.20, NY, X) }, { ids: ['bladder'], to: put(-1.29, .640, -.28, Z, X) }], hint: '猪肚连着沙肝，一并摘下。', lore: '脾贴在胃大弯上，所以俗称“连贴”。', cam: [.0, .92, 1.40] },
  { name: '摘肝胆', kind: 'pull', pose: 'side', take: [{ ids: ['liver', 'gall'], to: put(-1.27, .660, .02, X, NY) }], hint: '托肝时先护住胆。胆破，则满盘皆苦。', lore: '肝在膈后，四叶分明，胆嵌在右内叶底下。', cam: [.10, .92, 1.40] },
  { name: '掏腰板油', kind: 'pull', pose: 'side', take: [{ ids: ['leaflard'], side: 1, to: put(-1.58, .800, .16, Z, X) }, { ids: ['leaflard'], side: -1, to: put(-1.62, .800, .36, Z, X) }, { ids: ['kidneyL', 'kidneyR'], to: put(-1.29, .650, .36, NY, X) }], hint: '板油连着腰子，顺着腰脊剥下来。', lore: '板油最白最细，一斤能炼八两油。', cam: [-.10, .90, 1.40] },
  { name: '起心肺', kind: 'pull', pose: 'side', take: [{ ids: ['diaphragm', 'heart', 'lungL', 'lungR', 'trachea', 'esophagus'], to: hang(-1.46, X, NY) }], hint: '割开膈，心、肺、气管一挂提出。', lore: '膈是隔开胸腹的穹顶，割开才见心肺。', cam: [.20, .92, 1.45] },
  { name: '卸头', kind: 'slice', pose: 'side', ray: 'top', pts: line(.705, .352, 26, (y) => [.443 + .10 * (y - .60) + .006 * Math.sin(y * 14), y]), take: [{ ids: ['head'], side: 0, to: put(1.62, .658, .20, Y, [.55, 0, .83]) }], hint: '从耳后落刀，绕颈一圈，刀走寰枕关节。', lore: '头骨与第一颈椎之间有一道活缝，刀入其中，头自己就离了。', cam: [.30, .85, 1.35] },
  { name: '劈半', kind: 'chop', pose: 'supine', n: 6, from: [.40, .62], to_: [-.55, .60], hint: '换砍刀，沿脊骨正中一路劈下。看准时机，落在红处。', lore: '一头猪从此成了两扇。偏一分，里脊就伤了。', cam: [.02, .50, 1.80] },
  { name: '抽里脊', kind: 'slice', pose: 'half', ray: 'med', pts: line(-.078, -.405, 18, (x) => [x, .586 + .010 * Math.cos((x + .24) * 12) - .012]), take: [{ ids: ['tenderloin'], side: 1, to: hang(.955, X, NZ) }], hint: '贴着腰椎横突，把那条最嫩的肉剥出来。', lore: '里脊终生不负重，所以最嫩。', cam: [.10, .55, 1.0] },
  { name: '卸后蹄', kind: 'slice', pose: 'half', ray: 'med', pts: line(-.532, -.428, 10, (x) => [x, .213 - .28 * (x + .48)]), take: [{ ids: ['hfoot'], side: 1, to: put(2.00, .645, -.06, [.3, 0, 1], Y) }], hint: '跗关节里有缝，横刀一转即开。', lore: '膝踝之处，骨节相接而不相连。', cam: [.34, .60, 1.0] },
  { name: '卸前蹄', kind: 'slice', pose: 'half', ray: 'med', pts: line(.222, .316, 10, (x) => [x, .192 + .05 * (x - .26)]), take: [{ ids: ['ffoot'], side: 1, to: put(2.08, .645, -.12, [-.2, 0, 1], Y) }], hint: '前蹄的刀口在腕骨两列之间。', lore: '猪手几乎无肉，全是筋与胶。', cam: [-.20, .60, 1.0] },
  { name: '下后肘', kind: 'slice', pose: 'half', ray: 'med', pts: line(-.520, -.272, 16, (x) => [x, .332 - .37 * (x + .352) - .010 * Math.sin(x * 30)]), take: [{ ids: ['hshank'], side: 1, to: put(1.80, .640, .46, [.5, 0, .86], Y) }], hint: '膝下斜走一刀，避开膝盖骨。', lore: '东坡肘子用的便是这一段。', cam: [.28, .60, 1.05] },
  { name: '下前肘', kind: 'slice', pose: 'half', ray: 'med', pts: line(.172, .336, 14, (x) => [x, .326 + .12 * (x - .25)]), take: [{ ids: ['fshank'], side: 1, to: put(1.42, .640, .44, [-.3, 0, .95], Y) }], hint: '肘突后面下刀，绕过肱骨下端。', lore: '前肘筋多，后肘肉多。', cam: [-.16, .60, 1.05] },
  { name: '去尾', kind: 'slice', pose: 'half', ray: 'med', pts: line(1.15, -1.0, 12, (a) => [-.608 + .0235 * Math.cos(a), .620 + .0235 * Math.sin(a)]), take: [{ ids: ['tail'], side: 0, to: put(1.98, .650, .28, X, Y) }], hint: '尾根处摸到关节，轻轻一割。', lore: '又叫“节节香”。', cam: [.62, .60, .9] },
  { name: '卸后腿', kind: 'slice', pose: 'half', ray: 'med', pts: [...line(-.594, -.375, 16, (x) => [x, .545 + .22 * (x + .425) + .05 * Math.sin((x + .5) * 9)]), ...line(.545, .335, 14, (y) => [-.352 + .42 * sp(.60 - y, .03), y])], take: [{ ids: ['ham'], side: 1, to: hang(-1.12, NY, NZ) }], hint: '刀尖探进髋臼，剜开股骨头，再顺胯下划出。', lore: '髋臼如碗，股骨头如珠。割断圆韧带，珠便出碗。', cam: [.32, .56, 1.25] },
  { name: '取臀尖', kind: 'slice', pose: 'half', ray: 'med', pts: line(.735, .580, 12, (y) => [-.352 + .42 * sp(.60 - y, .03), y]), take: [{ ids: ['rump'], side: 1, to: hang(-.83, NX, NZ) }], hint: '在荐骨与末节腰椎之间切断。', lore: '臀尖纯瘦，可代里脊。', cam: [.36, .56, 1.05] },
  { name: '割颈肉', kind: 'slice', pose: 'half', ray: 'med', pts: line(.700, .345, 16, (y) => [.362 + .16 * (y - .5), y]), take: [{ ids: ['neck'], side: 1, to: hang(-.625, Y, X) }], hint: '竖着一刀，把槽头修下来。', lore: '放血的刀口在此，须细细修净。', cam: [-.34, .56, 1.1] },
  { name: '起前排', kind: 'slice', pose: 'half', ray: 'med', pts: [...line(.296, .556, 14, (y) => [.160 + .06 * (y - .5), y]), ...line(.170, .366, 12, (x) => [x, .562])], take: [{ ids: ['brisket'], side: 1, to: hang(-.41, X, NZ) }], hint: '第五、六肋之间落刀，折向颈端，揭起前胸。', lore: '肋与肋之间全是缝，刀在缝里走，听不见一点骨声。', cam: [-.24, .56, 1.1] },
  { name: '起梅花', kind: 'slice', pose: 'half', ray: 'med', pts: line(.738, .575, 12, (y) => [.160 + .06 * (y - .5), y]), take: [{ ids: ['mei'], side: 1, to: hang(-.165, X, NZ) }], hint: '沿胸椎断开，把肩背上的梅花肉起出来。', lore: '底下露出的薄板，正是肩胛骨。', cam: [-.24, .56, 1.05] },
  { name: '分前腿', kind: 'slice', pose: 'half', ray: 'med', pts: line(.700, .340, 16, (y) => [.160 + .06 * (y - .5), y]), take: [{ ids: ['arm'], side: 1, to: hang(.055, Y, Z) }], hint: '前腿与身子没有骨头相连，顺着肉缝推过去。', lore: '前肢全靠肌肉挂在胸壁上。这是整头猪最大的一道缝。', cam: [-.16, .56, 1.15] },
  { name: '起肋排', kind: 'slice', pose: 'half', ray: 'med', pts: [...line(.152, -.085, 16, (x) => [x, .362]), ...line(.372, .592, 14, (y) => [-.112 - .12 * (y - .5), y])], take: [{ ids: ['ribs'], side: 1, to: hang(.29, X, NZ) }], hint: '沿软骨一线划开，再折向脊骨，整扇揭起。', lore: '肋排揭开，底下就是五花。', cam: [-.02, .55, 1.2] },
  { name: '分大排', kind: 'slice', pose: 'half', ray: 'med', pts: line(.150, -.335, 22, (x) => [x, .598]), take: [{ ids: ['loin'], side: 1, to: hang(.505, X, NZ) }], hint: '贴着脊骨下沿，自前向后一刀到底。', lore: '断面上那枚圆眼，就是通脊。', cam: [.06, .55, 1.25] },
  { name: '修奶脯', kind: 'slice', pose: 'half', ray: 'med', pts: line(.150, -.235, 18, (x) => [x, .352 + .03 * Math.sin((x + .1) * 7)]), take: [{ ids: ['nai'], side: 1, to: hang(.875, X, NZ) }, { ids: ['belly'], side: 1, to: hang(.715, X, NZ) }], hint: '最后一刀，修去软膘，余下一方五花。', lore: '一皮、两肥、三瘦。提刀而立，为之四顾。', cam: [.04, .55, 1.2] },
];
const GOOD = ['游刃有余', '砉然响然', '莫不中音', '批大郤 导大窾', '因其固然', '以神遇之', '动刀甚微', '如土委地'];

export class Game {
  constructor(st, rig, pig, shop, audio, h) {
    this.st = st; this.rig = rig; this.pig = pig; this.root = pig.root; this.shop = shop; this.au = audio; this.h = h; this.on = false; this.tw = []; this.swing = []; this.bundles = []; this.mouse = V(0, 0, 0); this.ray = new THREE.Raycaster(); this.ray.firstHitOnly = true;
    this.boning = makeKnife('boning'); this.cleaver = makeKnife('cleaver'); for (const k of [this.boning, this.cleaver]) { k.visible = false; st.scene.add(k); }
    this.kp = V(1.36, .72, -.16); this.kq = new THREE.Quaternion();
    this.guide = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uT: { value: 0 }, uS: { value: 0 }, uA: { value: 0 }, uB: { value: 0 } }, vertexShader: 'attribute float aS; varying float s; void main(){ s=aS; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float s; uniform float uT,uS,uA,uB; void main(){ if(s<uS) discard; float d=smoothstep(.30,.42,abs(fract(s*46.-uT*.9)-.5)*1.0+.02); float near=exp(-(s-uS)*9.); gl_FragColor=vec4(mix(vec3(1.,.90,.66),vec3(.62,.95,1.),uB)*(1.2+uB*1.6), uA*(.18+.82*near+uB*.6)*(1.-d*.92)); }' }));
    this.guide.renderOrder = 30; this.guide.frustumCulled = false; this.guide.visible = false; st.scene.add(this.guide);
    this.dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dotTex(), depthTest: false, transparent: true, sizeAttenuation: false })); this.dot.renderOrder = 31; this.dot.visible = false; st.scene.add(this.dot);
    const hx = STEPS.flatMap((s) => s.take || []).filter((t) => t.to.kind === 'hook').map((t) => t.to.x).concat(1.31); shop.hooks.forEach((h, i) => { if (hx[i] === undefined) h.visible = false; else h.position.x = hx[i]; });
    this.dropsInit(); this.bind();
  }
  dotTex() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.strokeStyle = 'rgba(255,240,205,.95)'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 44, 0, 7); g.stroke(); const r = g.createRadialGradient(64, 64, 0, 64, 64, 26); r.addColorStop(0, 'rgba(255,244,215,1)'); r.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
  dropsInit() { const n = 90; this.dp = { n, i: 0, p: new Float32Array(n * 3).fill(-9), v: new Float32Array(n * 3) }; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.dp.p, 3)); this.drops = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x5a0a08, size: .0065 })); this.drops.frustumCulled = false; this.st.scene.add(this.drops); }
  splash(p, n = 10, k = 1) { const d = this.dp; for (let i = 0; i < n; i++) { const j = d.i = (d.i + 1) % d.n; d.p.set([p.x, p.y + .01, p.z], j * 3); d.v.set([(Math.random() - .5) * .9 * k, (.5 + Math.random()) * .9 * k, (Math.random() - .3) * .9 * k], j * 3); } }

  // ------------------------------------------------------------ 流程
  reset() {
    this.tw.length = 0; this.swing.length = 0; for (const b of this.bundles) this.st.scene.remove(b); this.bundles.length = 0;
    for (const p of this.pig.parts.values()) { this.root.add(p.node); p.node.position.set(0, 0, 0); p.node.quaternion.identity(); p.node.scale.setScalar(1); p.gone = false; p.shown = true; p.setGhost(0); p.setHi(0); p.u.uOpen.value = 0; p.apply(); }
    this.root.quaternion.copy(POSE.side.q); this.root.position.copy(POSE.side.p); this.pose = 'side'; this.root.updateMatrixWorld(true);
    shared.uCutLive.value = 0; shared.uCutN.value = 0; this.guide.visible = this.dot.visible = false; this.boning.visible = this.cleaver.visible = false; this.sense = 0; this.senseOn = false; this.st.grade.uniforms.uSense.value = 0; this.chopK = 0; this.chopLock = false; this.pullParts = null; this.active = false; this.h.chop(false); this.st.shadow(); this.st.lampDirty = true;
  }
  begin(i = 0) { this.reset(); this.on = true; this.sharp = 100; this.shen = 100; this.knives = 1; this.dev = []; this.slips = 0; this.t0 = performance.now(); this.good = 0; for (let k = 0; k < i; k++) this.finish(STEPS[k], true); this.goto(i); }
  leave() { this.on = false; this.act = null; this.reset(); this.rig.enabled = true; this.au.cutting(0); }
  goto(i) {
    this.i = i; this.act = null; if (i >= STEPS.length) return this.end(); const s = STEPS[i]; this.h.step(s, i, STEPS.length);
    const go = () => { this.setup(s); }; if (s.pose !== this.pose) this.toPose(s.pose, go); else go();
  }
  cam(s, dur = 1.5) { const [x, ph, r] = s.cam; const wx = this.pose === 'half' ? x : x; this.rig.go(V(wx * .85, TOP + (this.pose === 'supine' ? .40 : .16), this.pose === 'supine' ? 0 : .0), .0 + wx * .12, ph, r * 1.16 * Math.max(1, 1.45 / this.st.camera.aspect), dur); }
  setup(s) {
    this.cam(s); this.s = 0; this.active = false;
    if (s.kind === 'slice') { this.path = this.makePath(s); this.act = 'slice'; this.show(this.boning); this.buildGuide(); this.notes = 0; }
    else if (s.kind === 'pull') { this.act = 'pull'; this.show(null); this.pullParts = s.take.flatMap((t) => this.sel(t.ids, t.side)); this.pv = 0; this.pulled = V(0, 0, 0); }
    else { this.act = 'chop'; this.hit = 0; this.show(this.cleaver); this.zone = .5; this.mk = 0; this.chopK = 0; this.h.chop(true); }
  }
  show(k) { this.knife = k; this.boning.visible = k === this.boning; this.cleaver.visible = k === this.cleaver; }
  sel(ids, side) { return [...this.pig.parts.values()].filter((p) => !p.gone && (ids.includes(p.id) || ids.includes(boneOwner(p.id))) && (side === undefined || side === 0 || p.side === side || (p.side === 0 && side >= 0))); }

  // ------------------------------------------------------------ 刀路
  cast(o, d) {
    const w = this.root.localToWorld(o.clone()), w2 = this.root.localToWorld(o.clone().add(d)); this.ray.set(w, w2.sub(w).normalize()); this.ray.far = 5; const ms = []; for (const p of this.pig.parts.values()) if (!p.gone && p.node.parent === this.root && (p.info.flesh || p.id === 'tenderloin') && (this.pose !== 'half' || p.side >= 0)) ms.push(p.mesh); return this.ray.intersectObjects(ms, false)[0];
  }
  makePath(s) {
    this.root.updateMatrixWorld(true); const raw = []; const dir = { bot: V(0, 1, 0), top: V(0, 0, -1), med: V(0, 0, 1) }[s.ray]; let last = null;
    for (const [x, y] of s.pts) { const o = s.ray === 'bot' ? V(x, -.5, .0015) : V(x, y, s.ray === 'top' ? 1 : -1); const h = this.cast(o, dir); if (h) { last = this.root.worldToLocal(h.point.clone()); raw.push(last); } }
    if (raw.length < 2) { console.warn('path', s.name); raw.push(V(s.pts[0][0], s.pts[0][1], .05), V(s.pts.at(-1)[0], s.pts.at(-1)[1], .05)); }
    const cv = new THREE.CatmullRomCurve3(raw.filter((p, i) => !i || p.distanceTo(raw[i - 1]) > .004), false, 'centripetal'); const N = 60, loc = cv.getSpacedPoints(N); const wp = loc.map((p) => this.root.localToWorld(p.clone())); const len = cv.getLength(); const n = dir.clone().negate().transformDirection(this.root.matrixWorld);
    shared.uCutN.value = 0; shared.uCutLive.value = 1; return { loc, wp, len, n, N };
  }
  at(t, arr = this.path.wp) { const f = Math.min(this.path.N - 1e-4, Math.max(0, t * this.path.N)), i = Math.floor(f); return arr[i].clone().lerp(arr[i + 1], f - i); }
  buildGuide() { const c = new THREE.CatmullRomCurve3(this.path.wp.map((p) => p.clone().addScaledVector(this.path.n, .003))); const g = new THREE.TubeGeometry(c, 140, .0017, 6); const u = g.attributes.uv, a = new Float32Array(u.count); for (let i = 0; i < u.count; i++) a[i] = u.getX(i); g.setAttribute('aS', new THREE.BufferAttribute(a, 1)); this.guide.geometry.dispose(); this.guide.geometry = g; this.guide.visible = this.dot.visible = true; this.guide.material.uniforms.uA.value = 0; }
  mark() { const n = Math.min(64, Math.max(2, Math.ceil(this.s * 63) + 1)); shared.uCutN.value = this.s > .004 ? n : 0; for (let i = 0; i < n; i++) { const t = this.s * i / (n - 1), p = this.at(t, this.path.loc); const w = Math.min(1, t * 14 + .25) * Math.min(1, (this.s - t) * 10 + .25); shared.uCutPts.value[i].set(p.x, p.y, Math.abs(p.z), w); } }
  px(w) { const v = w.clone().project(this.st.camera); return [(v.x * .5 + .5) * this.st.w, (-v.y * .5 + .5) * this.st.h]; }
  tol() { return Math.max(26, this.st.h * .036); }

  // ------------------------------------------------------------ 输入
  bind() {
    const el = this.st.renderer.domElement;
    el.addEventListener('pointerdown', (e) => { if (!this.on || e.button || !this.act) return; this.mouse.set(e.clientX, e.clientY, 0); if (this.down(e.clientX, e.clientY)) { this.rig.enabled = false; el.setPointerCapture?.(e.pointerId); } }, true);
    addEventListener('pointermove', (e) => { if (!this.on) return; this.move(e.clientX, e.clientY); this.mouse.set(e.clientX, e.clientY, 0); });
    const up = () => { if (!this.on) return; this.up(); this.rig.enabled = true; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    addEventListener('keydown', (e) => { if (!this.on || e.repeat) return; if (e.code === 'Space') { e.preventDefault(); this.act === 'chop' ? this.chop() : (this.senseOn = true); } if (e.key === 'Shift') this.senseOn = true; }); addEventListener('keyup', (e) => { if (e.code === 'Space' || e.key === 'Shift') this.senseOn = false; });
  }
  down(x, y) {
    if (this.act === 'chop') { this.chop(); return true; }
    if (this.act === 'slice') { const [a, b] = this.px(this.at(this.s)); if (Math.hypot(a - x, b - y) < this.tol() * 1.9) { this.active = true; this.lx = x; this.ly = y; this.au.squish(); return true; } return false; }
    if (this.act === 'pull') { const p = this.hoverOrgan(x, y); if (p) { this.active = true; this.sx = x; this.sy = y; this.au.squish(); return true; } } return false;
  }
  hoverOrgan(x, y) { this.ray.setFromCamera(new THREE.Vector2(x / this.st.w * 2 - 1, 1 - y / this.st.h * 2), this.st.camera); this.ray.far = 9; const h = this.ray.intersectObjects(this.pullParts.map((p) => p.mesh), false)[0]; if (h) return h.object.userData.part; /* 给一点宽容 */ const c = this.pullParts.reduce((a, p) => a.add(this.root.localToWorld(p.c.clone())), V(0, 0, 0)).divideScalar(this.pullParts.length); const [a, b] = this.px(c); return Math.hypot(a - x, b - y) < 90 ? this.pullParts[0] : null; }
  move(x, y) {
    if (this.act === 'pull') { if (!this.active) { this.hov = this.hoverOrgan(x, y); this.st.renderer.domElement.style.cursor = this.hov ? 'grab' : ''; return; } const c = this.st.camera, k = this.rig.r * .00068 * (900 / this.st.h); const rt = V(0, 0, 0).setFromMatrixColumn(c.matrixWorld, 0), up = V(0, 0, 0).setFromMatrixColumn(c.matrixWorld, 1), fw = V(0, 0, 0).setFromMatrixColumn(c.matrixWorld, 2); const dx = x - this.sx, dy = this.sy - y, m = Math.hypot(dx, dy); this.pulled.set(0, 0, 0).addScaledVector(rt, dx * k * .7).addScaledVector(up, Math.max(-60, dy) * k * .7).addScaledVector(fw, m * k * .5); if (this.pulled.length() > .235) { this.active = false; this.rig.enabled = true; this.done(1); } return; }
    if (this.act !== 'slice' || !this.active) return;
    const T = this.tol(); let best = 1e9, bs = this.s; const M = 24, ahead = Math.min(1, this.s + .16); for (let i = 0; i <= M; i++) { const t = this.s + (ahead - this.s) * i / M, [a, b] = this.px(this.at(t)); const d = Math.hypot(a - x, b - y); if (d < best) { best = d; bs = t; } }
    if (best < T) { const ds = bs - this.s; if (ds > 0) { this.s = bs; this.dev.push(best / T); this.spd = Math.min(1, (this.spd || 0) + ds * 12); const nt = Math.floor(this.s * Math.max(5, this.path.len * 16)); if (nt > this.notes) { this.notes = nt; this.au.pluck([5, 7, 8, 10, 9, 7, 12, 10, 8, 11, 13, 12][nt % 12], .26); if (Math.random() < .5) this.splash(this.at(this.s), 2, .35); } this.mark(); } const [ex, ey] = this.px(this.at(1)); if (this.s > .985 || (this.s > .80 && Math.hypot(ex - x, ey - y) < T * .55)) { this.s = 1; this.mark(); this.active = false; this.rig.enabled = true; const a = this.dev.slice(-60).reduce((p, c) => p + c, 0) / Math.max(1, Math.min(60, this.dev.length)); this.done(1 - a); } }
    else if (best > T * 2.3) { this.active = false; this.rig.enabled = true; this.slips++; this.au.bone(); this.dull(9); this.shake = 1; this.h.say('刀碰了骨'); }
  }
  up() { this.active = false; }
  dull(k) { this.sharp -= k; if (this.sharp <= 0) { this.sharp = 100; this.knives++; this.h.say('刃已卷 换刀'); } this.h.sharp(this.sharp, this.knives); }
  chop() {
    if (this.act !== 'chop' || this.chopK > 0 || this.chopLock) return; const ok = Math.abs(this.mk - this.zone) < .085; this.chopK = 1; this.chopOk = ok;
  }
  chopLand() { const ok = this.chopOk; this.au.chop(ok); this.shake = ok ? .7 : 1.2; const p = this.chopPoint(this.hit); this.splash(p, ok ? 7 : 14); this.dev.push(ok ? .1 : .8); if (ok) { this.au.pluck(5 + this.hit * 2, .34); this.hit++; } else { this.slips++; this.dull(8); this.h.say('偏了'); } this.zone = .22 + Math.random() * .56; const n = STEPS[this.i].n; if (this.hit >= n) { this.chopLock = true; setTimeout(() => { this.chopLock = false; this.done(1); }, 260); } }
  chopPoint(k) { const s = STEPS[this.i]; const t = Math.min(1, k / (s.n - 1)); const x = s.from[0] + (s.to_[0] - s.from[0]) * t; return this.root.localToWorld(V(x, .640, 0)); }

  // ------------------------------------------------------------ 完成一刀
  done(q) {
    const s = STEPS[this.i]; this.act = null; this.guide.visible = this.dot.visible = false; this.au.cutting(0); this.h.chop(false); this.show(null); this.st.renderer.domElement.style.cursor = ''; this.shen = Math.min(100, this.shen + 12);
    if (q > .66) { this.good++; if (s.kind !== 'pull') this.h.say(GOOD[this.good % GOOD.length]); } this.au.phrase([[5, 8, 10], [7, 9, 12], [8, 10, 13], [5, 9, 12]][this.i % 4], .13, .34); if (s.kind !== 'pull') this.dull(.8); const i = this.i; this.finish(s, false, () => { if (this.on && this.i === i) this.goto(i + 1); });
  }
  finish(s, quick, cb) {
    shared.uCutLive.value = quick ? 0 : shared.uCutLive.value;
    if (s.open) { const set = (k) => { for (const p of this.pig.parts.values()) if (this.openable(p)) p.u.uOpen.value = k * (p.side < 0 ? .10 : 1); this.st.shadow(); }; if (quick) set(1); else this.tween(1.5, (k) => { set(ease(k)); shared.uCutLive.value = k < .25 ? 1 : 0; }, cb); return; }
    if (s.kind === 'chop') return this.split(quick, cb);
    let left = s.take.length; s.take.forEach((t, k) => { const ps = this.sel(t.ids, t.side); if (!quick) this.au.squish(); this.fly(ps, t.to, quick ? 0 : 1.35 + k * .18, () => { if (!quick) (t.to.kind === 'hook' ? this.au.tap() : this.au.thud()); if (--left === 0) cb?.(); }); }); if (!quick) this.tween(.35, () => {}, () => { shared.uCutLive.value = 0; });
    if (s.name === '起心肺') for (const p of this.pig.parts.values()) if (p.id === 'artery' || p.id === 'vein') { p.gone = true; p.shown = false; p.apply(); }
    if (s.name === '起心肺' && !quick) this.tween(1, (k) => { for (const p of this.pig.parts.values()) if (this.openable(p)) p.u.uOpen.value = (1 - ease(k) * .82) * (p.side < 0 ? .10 : 1); }); else if (s.name === '起心肺') for (const p of this.pig.parts.values()) if (this.openable(p)) p.u.uOpen.value = .18 * (p.side < 0 ? .1 : 1);
  }
  openable(p) { return p.info.flesh || p.id === 'leaflard' || (layerOf(p.id) === 2 && !/^([CTL]\d|sacrum|caudal|skull|mandible)/.test(p.id)); }
  split(quick, cb) {
    for (const p of this.pig.parts.values()) if (p.id === 'cord' || ['artery', 'vein', 'esophagus'].includes(p.id) && !p.gone) { p.gone = true; p.shown = false; p.apply(); }
    const R = [...this.pig.parts.values()].filter((p) => !p.gone && p.side < 0 && p.node.parent === this.root), op = R.concat([...this.pig.parts.values()].filter((p) => p.node.parent === this.root && !p.gone && this.openable(p)));
    if (!quick) this.tween(.8, (k) => { for (const p of op) if (this.openable(p)) p.u.uOpen.value *= 1 - k; }); else for (const p of op) p.u.uOpen.value = 0;
    this.fly(R, hang(1.31, NX, Z, -.82, 2.165), quick ? 0 : 2.1, () => { if (!quick) this.au.thud(); }); if (quick) { this.setPose('half'); cb?.(); } else this.tween(.7, () => {}, () => this.toPose('half', cb));
  }
  setPose(n) { this.pose = n; this.root.quaternion.copy(POSE[n].q); this.root.position.copy(POSE[n].p); this.root.updateMatrixWorld(true); this.st.shadow(); }
  toPose(n, cb) { const a = this.root.quaternion.clone(), p = this.root.position.clone(), b = POSE[n]; if (n === 'supine') this.rig.go(V(0, TOP + .3, 0), 0, .95, 2.5, 1.2); this.tween(1.5, (k) => { const e = ease(k); if (n === 'supine') for (const p of this.pig.parts.values()) if (!p.gone && this.openable(p)) p.u.uOpen.value = (p.side < 0 ? .02 : .18) * (1 - e) + .62 * e; this.root.quaternion.slerpQuaternions(a, b.q, e); this.root.position.lerpVectors(p, b.p, e); this.root.position.y += Math.sin(e * Math.PI) * .22; this.root.updateMatrixWorld(true); this.st.shadow(); }, () => { this.setPose(n); this.au.thud(); cb?.(); }); }
  tween(dur, f, cb) { this.tw.push({ t: 0, dur, f, cb }); }
  /** 把一组部件搬到挂钩或盘中 */
  fly(parts, to, dur, cb) {
    if (!parts.length) { cb?.(); return; } this.root.updateMatrixWorld(true); const pts = []; const v = V(0, 0, 0), base = parts.some((p) => p.info.flesh) ? parts.filter((p) => p.info.flesh) : parts;
    for (const p of base) { p.mesh.updateWorldMatrix(true, false); const a = p.mesh.geometry.attributes.position; const st = Math.max(1, Math.floor(a.count / 500)); for (let i = 0; i < a.count; i += st) pts.push(v.fromBufferAttribute(a, i).applyMatrix4(p.mesh.matrixWorld).clone()); }
    const c = new THREE.Box3().setFromPoints(pts).getCenter(V(0, 0, 0)); const g = new THREE.Group(); g.position.copy(c); this.st.scene.add(g); g.updateMatrixWorld(true); for (const p of parts) { g.attach(p.node); p.gone = true; } this.bundles.push(g); g.userData.parts = parts;
    const up = V(...to.up).normalize(), f0 = V(...to.face); const f = f0.addScaledVector(up, -f0.dot(up)).normalize(), xL = V(0, 0, 0).crossVectors(up, f); // 部件局部系：up→世界 y，face→世界 z
    const L = new THREE.Matrix4().makeBasis(xL, up, f).transpose(); const Rf = new THREE.Quaternion().setFromRotationMatrix(L); const Q = Rf.multiply(this.root.quaternion.clone().invert());
    if (to.kind === 'put' && to.up === Z) Q.premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), .5));
    const b = new THREE.Box3().setFromPoints(pts.map((p) => p.clone().sub(c).applyQuaternion(Q))); const T = V(to.x - (b.min.x + b.max.x) / 2, to.kind === 'hook' ? to.y - b.max.y + .012 : to.y - b.min.y, to.z - (b.min.z + b.max.z) / 2);
    if (to.kind === 'hook') { const top = V(0, 0, 0); let n = 0; for (const p of pts) { const q = p.clone().sub(c).applyQuaternion(Q); if (q.y > b.max.y - .025) { top.add(q); n++; } } top.divideScalar(n || 1); T.z = to.z - top.z; }
    const end = () => { g.position.copy(T); g.quaternion.copy(Q); if (to.kind === 'hook' && dur) this.swing.push({ g, T, Q, o: V(to.x, to.y, to.z), t: 0, a: .10 * (Math.random() < .5 ? -1 : 1) }); this.st.shadow(); this.st.lampDirty = true; cb?.(); };
    if (!dur) return end(); const p0 = c.clone(), m1 = c.clone().add(V((to.x - c.x) * .1, .42, .10)), m2 = T.clone().add(V(0, .22, .38)); const cv = new THREE.CubicBezierCurve3(p0, m1, m2, T.clone()), q0 = g.quaternion.clone();
    this.tween(dur, (k) => { const e = ease(k); g.position.copy(cv.getPoint(e)); g.quaternion.slerpQuaternions(q0, Q, ease(Math.min(1, Math.max(0, (k - .12) / .8)))); this.st.shadow(); }, end);
  }
  end() { this.act = null; this.boning.visible = true; this.boning.position.set(-.16, TOP + .006, .10); this.boning.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, .22)); this.st.shadow(); this.rig.go(V(0, 1.34, -.45), 0, 1.40, 3.95 * Math.max(1, 1.62 / this.st.camera.aspect), 3); this.au.phrase([5, 7, 8, 10, 12, 10, 13, 15], .24, .4); const a = this.dev.length ? this.dev.reduce((p, c) => p + c, 0) / this.dev.length : 0; const acc = Math.max(0, Math.round((1 - a * .8) * 100)); const time = Math.round((performance.now() - this.t0) / 1000); const rank = this.knives === 1 && this.slips <= 3 && acc >= 72 ? '庖丁' : this.knives <= 2 && acc >= 52 ? '良庖' : '族庖'; setTimeout(() => this.on && this.h.end({ rank, acc, time, slips: this.slips, knives: this.knives }), 2600); }
  auto() { if (!this.act) return; if (this.act === 'slice') { const run = () => { if (this.act !== 'slice') return; this.s = Math.min(1, this.s + .03); this.dev.push(.3); this.mark(); if (this.s >= 1) this.done(.7); else setTimeout(run, 16); }; run(); } else if (this.act === 'pull') this.done(1); else { const f = () => { if (this.act !== 'chop') return; if (!this.chopK) { this.mk = this.zone; this.chop(); } setTimeout(f, 120); }; f(); } }

  // ------------------------------------------------------------ 每帧
  update(dt, t) {
    if (!this.on) { if (this.tw.length) this.tw.length = 0; return; }
    for (let i = this.tw.length - 1; i >= 0; i--) { const w = this.tw[i]; w.t += dt; const k = Math.min(1, w.t / w.dur); w.f(k); if (k >= 1) { const j = this.tw.indexOf(w); if (j >= 0) this.tw.splice(j, 1); w.cb?.(); } }
    for (let i = this.swing.length - 1; i >= 0; i--) { const s = this.swing[i]; s.t += dt; const a = s.a * Math.exp(-s.t * 1.1) * Math.sin(s.t * 4.6); const q = new THREE.Quaternion().setFromAxisAngle(V(.35, 0, 1).normalize(), a); s.g.quaternion.copy(q).multiply(s.Q); s.g.position.copy(s.T).sub(s.o).applyQuaternion(q).add(s.o); this.st.shadow(); if (s.t > 4) { s.g.position.copy(s.T); s.g.quaternion.copy(s.Q); this.swing.splice(i, 1); this.st.lampDirty = true; } }
    // 神遇
    const can = this.senseOn && this.shen > 0 && this.act && this.act !== 'chop'; this.shen = Math.max(0, Math.min(100, this.shen + (can ? -17 : 3.2) * dt)); if (this.shen <= 0) this.senseOn = false; const sv = this.sense; this.sense += ((can ? 1 : 0) - this.sense) * (1 - Math.exp(-dt * 7)); if (this.sense < .002) this.sense = 0;
    if (this.sense !== sv) { this.st.grade.uniforms.uSense.value = this.sense; for (const p of this.pig.parts.values()) if (!p.gone && p.info.flesh) p.setGhost(this.sense * .93); if (Math.abs(this.sense - sv) > .01) this.st.shadow(); } this.h.shen(this.shen, can);
    const g = this.guide.material.uniforms; g.uT.value = t; g.uB.value = this.sense;
    if (this.act === 'slice') {
      g.uS.value = this.s; g.uA.value += (.95 - g.uA.value) * (1 - Math.exp(-dt * 3)); const p = this.at(this.s), d = this.at(Math.min(1, this.s + .04)).sub(this.at(Math.max(0, this.s - .02))).normalize(); this.dot.position.copy(p); const pl = this.active ? .6 : 1 + .16 * Math.sin(t * 5); this.dot.scale.setScalar(.040 * pl); this.dot.material.opacity = this.active ? .25 : .95;
      const n = this.path.n; const h = n.clone().multiplyScalar(.80).addScaledVector(d, -.42).add(V(.16, .05, .16)).normalize(); const y = d.clone().addScaledVector(h, -d.dot(h)).normalize().negate(); const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(h, y, V(0, 0, 0).crossVectors(h, y))); const tp = p.clone().addScaledVector(h, this.active ? -.013 : .035 + .008 * Math.sin(t * 2)); const k = 1 - Math.exp(-dt * (this.active ? 30 : 9)); this.kp.lerp(tp, k); this.kq.slerp(q, k); this.boning.position.copy(this.kp); this.boning.quaternion.copy(this.kq); this.spd = (this.spd || 0) * Math.exp(-dt * 7); this.au.cutting(this.active ? this.spd : 0); if (k > .01) this.st.shadow();
    } else if (this.act === 'pull') {
      if (!this.active) this.pulled.multiplyScalar(Math.exp(-dt * 9)); const iq = this.root.quaternion.clone().invert(), o = this.pulled.clone().applyQuaternion(iq); const hi = this.active ? .10 : .30 + .22 * Math.sin(t * 3.4); for (const p of this.pullParts) { p.node.position.copy(o); if (p.id !== 'leaflard' || true) p.setHi(this.hov ? .5 : hi * .8); } if (this.pulled.lengthSq() > 1e-6) this.st.shadow();
    } else if (this.act === 'chop') {
      if (!this.chopK) this.mk = .5 + .5 * Math.sin(t * 2.5 + this.hit * 1.3); this.h.chopAt(this.mk, this.zone); const p = this.chopPoint(this.hit); const was = this.chopK; if (this.chopK > 0) this.chopK = Math.max(0, this.chopK - dt * 3.1); if (was > .62 && this.chopK <= .62) this.chopLand(); const c = this.chopK, up = c > .62 ? Math.max(0, (c - .62) / .38) ** .5 * .30 : c > 0 ? (1 - c / .62) ** 2 * .30 : .30; const tp = p.clone().add(V(.115, up + .005 + (c ? 0 : Math.sin(t * 2) * .008), 0)); this.kp.lerp(tp, c > .4 ? 1 : 1 - Math.exp(-dt * 9)); this.cleaver.position.copy(this.kp); this.cleaver.quaternion.setFromEuler(new THREE.Euler(0, Math.PI, -.05 - up * .9)); this.cleaver.position.x += .0; this.st.shadow();
    }
    if (this.act !== 'pull' && this.pullParts) { for (const p of this.pullParts) p.setHi(p.hi * Math.exp(-dt * 6)); if (this.pullParts[0]?.hi < .01) { for (const p of this.pullParts) p.setHi(0); this.pullParts = null; } }
    if (this.shake > .01) { const c = this.st.camera, a = this.shake * .0065; c.position.x += (Math.random() - .5) * a; c.position.y += (Math.random() - .5) * a; this.shake *= Math.exp(-dt * 9); this.st.grade.uniforms.uHurt.value = Math.max(0, this.shake - .7); } else this.st.grade.uniforms.uHurt.value = 0;
    const d = this.dp; let any = false; for (let i = 0; i < d.n; i++) { const y = d.p[i * 3 + 1]; if (y < -5) continue; any = true; d.v[i * 3 + 1] -= 6 * dt; for (let k = 0; k < 3; k++) d.p[i * 3 + k] += d.v[i * 3 + k] * dt; if (d.p[i * 3 + 1] < TOP - .3) d.p[i * 3 + 1] = -9; } if (any) this.drops.geometry.attributes.position.needsUpdate = true;
  }
}
