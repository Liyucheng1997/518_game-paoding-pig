import * as THREE from 'three';
import { STRUCT, GROUPS, structOf, layerOf } from './data.js';
import { shared } from './materials.js';
import { NOISE, MEAT } from './glsl.js';
import { ORGCOL } from './materials.js';
import { fetchBuf } from './pig.js';
import { matKind } from './data.js';
import { easeOut } from './stage.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C0 = V(-.02, .50, 0);

/** 爆炸图各部件的位移（按解剖位置手调，以保证前后不互相遮挡） */
function explodeOffset(p) {
  const id = p.id.split('@')[0], s = p.side || 1, c = p.c, L = layerOf(p.id), o = V(0, 0, 0);
  const F = { head: [.62, .02, .20], neck: [.46, -.05, .62], mei: [.34, .34, .58], arm: [.30, .03, 1.02], brisket: [.36, -.26, .62], fshank: [.30, -.10, 1.02], ffoot: [.30, -.17, 1.02], loin: [.0, .46, .56], ribs: [.04, .02, .72], belly: [-.12, -.06, .98], nai: [-.12, -.24, .90], rump: [-.38, .30, .60], ham: [-.42, .02, 1.05], hshank: [-.46, -.12, 1.05], hfoot: [-.50, -.21, 1.05], tail: [-.56, .12, 0], tenderloin: [-.20, .17, .44], leaflard: [-.24, .13, .34] };
  if (F[id]) { o.set(...F[id]); o.z *= s; return o; }
  if (L === 2) {
    if (/^C\d/.test(id)) return V(.24 + (4 - +id.slice(1)) * .020, .13, .030 * s);
    if (/^T\d/.test(id)) return V((7.5 - +id.slice(1)) * .0165 + .06, .19, .030 * s);
    if (/^L\d/.test(id)) return V(-.10 - (+id.slice(1) - 1) * .020, .19, .030 * s);
    const i = /^rib(\d+)/.exec(id); if (i) return V((7.5 - i[1]) * .0165 + .06, .05, .19 * s);
    const B = { sacrum: [-.24, .19, .03], caudal: [-.30, .16, 0], cartilage: [.08, -.05, .19], sternum: [.10, -.12, .03], scapula: [.34, .10, .80], humerus: [.34, .02, .80], radius: [.33, -.10, .80], carpus: [.33, -.16, .80], manus: [.33, -.205, .80], pelvis: [-.40, .10, .24], femur: [-.44, .02, .60], patella: [-.38, .02, .60], tibia: [-.49, -.10, .60], tarsus: [-.53, -.16, .60], pes: [-.53, -.205, .60], skull: [.66, .10, 0], mandible: [.70, -.10, 0] };
    o.set(...(B[id] || [0, 0, 0])); o.z *= s; return o;
  }
  const O = { heart: [.26, -.14, .10], lungL: [.24, .03, .20], lungR: [.24, .06, -.20], trachea: [.36, .09, 0], diaphragm: [.10, .02, 0], liver: [.0, .0, 0], gall: [.03, -.18, .04], stomach: [-.07, -.10, .10], spleen: [-.10, .0, .30], pancreas: [-.10, .16, -.04], kidneyL: [-.20, .13, .14], kidneyR: [-.20, .15, -.14], intestine: [-.22, -.18, -.04], colon: [-.33, .0, .12], bladder: [-.40, -.10, 0], tongue: [.86, -.02, 0], brain: [.56, .30, 0], eyes: [.84, .22, .12 * s], artery: [0, .0, 0], vein: [0, .0, 0], cord: [.03, .40, 0], esophagus: [.16, .13, 0], omentum: [-.12, -.32, 0] };
  return o.set(...(O[id] || [0, 0, 0]));
}

export class Atlas {
  constructor(st, rig, pig, root, h) {
    this.st = st; this.rig = rig; this.pig = pig; this.root = root; this.h = h; this.on = false;
    this.depth = 0; this.depthT = 0; this.ex = 0; this.exT = 0; this.sec = 0; this.secT = 0; this.secPos = .5; this.secAxis = 'z'; this.group = 'all'; this.sel = null; this.hover = null; this.labels = true; this.labY = new Map();
    for (const p of pig.parts.values()) p.off.copy(explodeOffset(p));
    this.members = new Map(STRUCT.map((s) => [s.id, [...pig.parts.values()].filter((p) => structOf(p.id) === s)]));
    this.plane = new THREE.Plane(V(0, 0, -1), 0); this.lines = document.getElementById('lines'); this.tags = document.getElementById('tags'); this.tagEl = new Map();
  }
  async loadVolume() {
    if (this.quad) return; const m = this.pig.man.vol, [nx, ny, nz] = m.n, N = nx * ny * nz; const b = await fetchBuf(import.meta.env.BASE_URL + 'assets/vol.bin'); if (this.quad) return;
    const t = new THREE.Data3DTexture(new Uint8Array(b, 0, N * 4), nx, ny, nz); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const i = new THREE.Data3DTexture(new Uint8Array(b, N * 4, N), nx, ny, nz); i.format = THREE.RedFormat; i.minFilter = i.magFilter = THREE.NearestFilter; i.unpackAlignment = 1; i.needsUpdate = true;
    const cols = [0, 0, 0]; const arr = [new THREE.Vector3(...cols), ...m.ids.map((k) => new THREE.Vector3(...ORGCOL[matKind(k)]))]; while (arr.length < 24) arr.push(new THREE.Vector3());
    const mat = new THREE.MeshPhysicalMaterial({ clearcoat: .6, clearcoatRoughness: .25, side: THREE.DoubleSide }); mat.toneMapped = false;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { tV: { value: t }, tI: { value: i }, uLo: { value: new THREE.Vector3(...m.lo) }, uSz: { value: new THREE.Vector3(nx, ny, nz).multiplyScalar(m.h) }, uOC: { value: arr }, uVoro: shared.uVoro });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; uniform mat4 uRest;').replace('#include <begin_vertex>', 'vec3 transformed=position; vR=(modelMatrix*vec4(position,1.)).xyz;');
      s.vertexShader = s.vertexShader.replace('uniform mat4 uRest;', '');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler3D; varying vec3 vR; uniform sampler3D tV,tI; uniform vec3 uLo,uSz,uOC[24];\n${NOISE}${MEAT}`)
        .replace('#include <map_fragment>', /* glsl */`
          vec3 uvw=(vR-uLo)/uSz+.5/vec3(${nx}.,${ny}.,${nz}.); if(any(lessThan(uvw,vec3(0.)))||any(greaterThan(uvw,vec3(1.)))) discard;
          vec4 v=(texture(tV,uvw)*255.-128.)/2500.; float rr=.4; vec3 q=vec3(vR.xy,abs(vR.z)); if(v.r>0.) discard;
          vec3 col; if(v.a<.0008){ int id=int(texture(tI,uvw).r*255.+.5); float n=fbm(vR*70.); col=uOC[id]*(.72+.5*n); 
              float wall=smoothstep(-.0035,-.0020,v.a); if(id==19||id==20||id==8){ col=mix(vec3(.52,.42,.24)*(.6+.6*n),col,wall);} else if(id==2||id==3){ vec3 w=voro(vR*300.); col*=.78+.4*smoothstep(0.,.3,w.y);} else col=mix(col,col*1.25+.05,wall); rr=.3; }
          else if(v.b<0.&&v.g>0.) discard; else { vec4 mt=meatTex(q,-v.r,max(v.b,0.),v.g,vec3(0.)); col=mt.rgb; rr=mt.a; }
          diffuseColor.rgb=col;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rr;');
    };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.2), mat); this.st.scene.add(this.quad);
    // 提前编译剖面着色器，首次剖切不卡
    const R = this.st.renderer, old = R.getRenderTarget(); R.setRenderTarget(this.st.ao.beautyRenderTarget); R.compileAsync(this.st.scene, this.st.camera); R.setRenderTarget(old); this.quad.visible = false;
  }
  enter() { this.on = true; this.depth = this.depthT = 0; this.ex = this.exT = 0; this.sec = this.secT = 0; this.sel = null; this.root.position.set(0, 0, 0); this.root.quaternion.identity(); this.rig.lim = { ph: [.15, 2.3], r: [.25, 6] }; this.home(0); this.rig.auto = .05; this.loadVolume(); this.dirty = true; }
  leave() { this.on = false; this.select(null); shared.uClip.value.w = 0; if (this.quad) this.quad.visible = false; shared.uPeel.value = 0; for (const p of this.pig.parts.values()) { p.setGhost(0); p.setHi(0); p.node.position.set(0, 0, 0); } this.drawTags(true); this.rig.auto = 0; }
  home(d = 1.4) {
    const e = this.exT, asp = this.st.camera.aspect, fit = Math.max(1, (asp < 1 ? 1.12 : 1.62) / asp); const r = (2.28 + e * 2.45) * fit; const t = V(.06 + .05 * e, .40 + .04 * e, 0), th = this.secT && this.secAxis === 'x' ? 1.15 : .36 + .20 * e, ph = 1.38 - .10 * e;
    d ? this.rig.go(t, th, ph, r, d) : this.rig.set(t, th + .5, ph, r * 1.25), d || this.rig.go(t, th, ph, r, 2.4);
  }
  setDepth(v) { this.depthT = v; } setEx(v, cam = true) { const was = this.exT; this.exT = v; if (cam && !this.sel && Math.abs(v - was) > .001) { this.home(1.1); } if (v > .02 && this.secT) { this.setSec(0); } }
  setSec(v, axis) { if (axis) this.secAxis = axis; this.secT = v; if (v) { this.exT = 0; this.select(null); this.home(1.2); this.rig.auto = 0; } else this.rig.auto = .05; this.h.sync(); }
  select(id) {
    this.sel = id; const s = id && STRUCT.find((x) => x.id === id); if (s && this.group !== 'all') this.group = s.group; this.h.card(s); this.h.sync(); if (!this.on) return;
    if (s) {
      if (this.secT) { this.secT = 0; } const b = new THREE.Box3(); const ms = this.members.get(id);
      for (const p of ms) { if (p.side < 0 && ms.length < 4) continue; const e = this.offAt(p, this.exT); const bb = p.mesh.geometry.boundingBox.clone(); if (p.side < 0) { const z = bb.min.z; bb.min.z = -bb.max.z; bb.max.z = -z; } b.union(bb.translate(e)); }
      const c = b.getCenter(V()), sz = b.getSize(V()); this.selBig = sz.length() > .42; this.rig.go(c, .55, 1.25, Math.max(.42, sz.length() * 2.05 * Math.max(1, 1.05 / this.st.camera.aspect)), 1.5);
    } else this.home();
  }
  offAt(p, e) { const L = p.info.flesh ? 0 : 1; const k = L ? ss(.12, 1, e) : ss(0, .78, e); return V(p.off.x * k, p.off.y * k, p.off.z * k); }
  pick(ray) {
    const ms = []; for (const p of this.pig.parts.values()) if (p.mesh.visible && p.ghost < .6) ms.push(p.mesh); const h = ray.intersectObjects(ms, false).find((q) => !this.sec || this.plane.distanceToPoint(q.point) >= 0); return h ? h.object.userData.part : null;
  }
  update(dt) {
    const k = 1 - Math.exp(-dt * 6); this.depth += (this.depthT - this.depth) * k; this.ex += (this.exT - this.ex) * (1 - Math.exp(-dt * 4)); this.sec += (this.secT - this.sec) * k;
    const D = this.depth, e = this.ex; const peel = ss(0, 1, D); shared.uPeel.value = peel;
    const g0 = ss(1.05, 1.9, D), organIn = 1 - ss(2.1, 2.9, D), boneG = ss(1.05, 1.6, D) * (1 - ss(2.05, 2.8, D)); let moving = Math.abs(this.exT - this.ex) > .002 || Math.abs(this.depthT - this.depth) > .003 || this.dirty; this.dirty = false;
    const secOn = this.sec > .02; const hs = this.hover && structOf(this.hover.id);
    for (const p of this.pig.parts.values()) {
      const s = structOf(p.id), L = layerOf(p.id); let g = L === 0 ? (p.id === 'tenderloin' ? g0 * .9 : g0) : L === 1 ? 1 - organIn + (organIn < .02 ? .0 : 0) : L === 2 ? boneG * .92 : 2 * ss(2.1, 2.9, D);
      if (L === 1) g = (1 - organIn) * 1.25; if (L === 0 && D > 2) g = 1 + .35 * ss(2.1, 2.9, D);
      if (this.group !== 'all' && !this.sel && (e > .05 || D > .5)) { if (s.group !== this.group) g = Math.max(g, L === 0 ? 1.35 : 1.75); else if (L !== 0) g = 0; else g = D > 1.05 ? g0 * .55 : 0; }
      if (this.sel) g = s.id === this.sel ? 0 : this.selBig ? Math.max(g, L === 0 ? 1.62 : 2) : 2;
      const ng = Math.abs(g - p.ghost) < .004 ? g : p.ghost + (g - p.ghost) * k; if (Math.abs(ng - p.ghost) > 1e-4) moving = true; p.setGhost(ng < .002 ? 0 : ng);
      const hi = this.sel ? 0 : hs === s ? .55 : 0; if (Math.abs(p.hi - hi) > .003) p.setHi(p.hi + (hi - p.hi) * (1 - Math.exp(-dt * 12)));
      const o = this.offAt(p, e); p.node.position.copy(o);
      // 闭合且不透明时，体内部件不必画
      p.shown = p.info.flesh || e > .004 || g0 > .001 || secOn || !!this.sel; p.apply();
    }
    if (this.quad) {
      const q = this.quad; q.visible = secOn; if (secOn) { const t = this.secPos, z = this.secAxis === 'z'; const a = z ? .172 - .344 * t : .76 - 1.38 * t, s = z ? a + (1 - this.sec) * .3 : a + (1 - this.sec) * .4;
        this.plane.normal.set(z ? 0 : -1, 0, z ? -1 : 0); this.plane.constant = s; q.position.set(z ? .07 : s - .0004, .40, z ? s - .0004 : 0); q.rotation.set(0, z ? 0 : Math.PI / 2, 0); shared.uClip.value.set(...this.plane.normal.toArray(), s || 1e-5); if (this._sp !== s) { this._sp = s; moving = true; } } else if (shared.uClip.value.w) { shared.uClip.value.w = 0; moving = true; }
    }
    if (moving) this.st.shadow(); this.drawTags();
  }
  drawTags(clear) {
    const show = !clear && this.labels && this.st.w >= 820 && !this.sel && this.sec < .02 && (this.ex > .25 || this.depth > .0) && (this.ex > .25 || this.depth > .6);
    const W = this.st.w, H = this.st.h, out = []; const v = V(); const G = this.group === 'all' ? (this.depth > 2.5 ? 'bone' : this.depth > 1.5 ? 'organ' : 'flesh') : this.group; const list = show ? STRUCT.filter((s) => s.group === G) : [];
    const cx = (W + this.st._in.l - this.st._in.r) / 2;
    for (const s of list) { const ms = this.members.get(s.id); const p = ms[ms.length > 6 ? (ms.length >> 2) * 2 : 0]; if (!p.mesh.visible || p.ghost > 1.05) continue; v.copy(p.c).add(p.node.position); if (p.info.flesh && p.side) v.z = Math.max(v.z, p.info.lo[2] + p.info.size[2] * .85 + p.node.position.z); v.project(this.st.camera); if (v.z > 1) continue; out.push({ s, x: (v.x * .5 + .5) * W, y: (-v.y * .5 + .5) * H }); }
    out.sort((a, b) => a.x - b.x); const half = out.length >> 1; const L = out.slice(0, half), R = out.slice(half); const gap = 29, top = 60, bot = H - 175, seen = new Set(); let path = '';
    for (const [col, side] of [[L, -1], [R, 1]]) {
      if (!col.length) continue; col.sort((a, b) => a.y - b.y); const xs = side < 0 ? Math.max(this.st._in.l + 108, Math.min(...col.map((o) => o.x)) - 210) : Math.min(W - 128, Math.max(...col.map((o) => o.x)) + 230);
      let y = -1e9; for (const o of col) { y = o.ty = Math.max(o.y, y + gap); } let over = Math.max(0, col.at(-1).ty - bot); for (let i = col.length - 1, lim = bot; i >= 0; i--) { col[i].ty = Math.max(top + i * gap, Math.min(col[i].ty, lim)); lim = col[i].ty - gap; }
      for (const o of col) {
        const id = o.s.id; seen.add(id); let el = this.tagEl.get(id); if (!el) { el = document.createElement('button'); el.className = 'tag'; el.textContent = o.s.name; el.onclick = () => this.select(id); el.onmouseenter = () => { this.hover = this.members.get(id)[0]; }; el.onmouseleave = () => { this.hover = null; }; this.tags.append(el); this.tagEl.set(id, el); }
        const prev = this.labY.get(id); const ny = prev === undefined ? o.ty : prev + (o.ty - prev) * .16; this.labY.set(id, ny); el.style.display = ''; const on = this.hover && structOf(this.hover.id).id === id; el.classList.toggle('on', !!on);
        el.style.transform = `translate(${xs + side * 8}px,${ny}px) translate(${side < 0 ? '-100%' : '0'},-50%)`; const mx = xs - side * Math.min(34, Math.abs(xs - o.x) * .4);
        path += `<path class="${on ? 'on' : ''}" d="M${o.x.toFixed(1)} ${o.y.toFixed(1)}L${mx.toFixed(1)} ${ny.toFixed(1)}H${xs.toFixed(1)}"/><circle cx="${o.x.toFixed(1)}" cy="${o.y.toFixed(1)}" r="2.1"/>`;
      }
    }
    for (const [id, el] of this.tagEl) if (!seen.has(id)) { el.style.display = 'none'; this.labY.delete(id); } if (this._path !== path) this.lines.innerHTML = this._path = path;
  }
}
export { GROUPS, easeOut };
