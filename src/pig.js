import * as THREE from 'three';
import { fleshMaterial, organMaterial, depthMat, shared } from './materials.js';
import { matKind, FLESH } from './data.js';
import { decode } from './codec.js';

export async function fetchBuf(url, on) {
  const gz = import.meta.env.PROD; if (gz) url += 'z?v=' + __ASSET_V__;   // 正式版的 .binz 是 gzip 压缩过的（见 vite.config.js）
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const total = +r.headers.get('content-length') || 0; const rd = r.body.getReader(); const ch = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; on?.(n, total); }
  const out = new Uint8Array(n); let o = 0; for (const c of ch) { out.set(c, o); o += c.length; } return gz ? new Response(new Blob([out]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : out.buffer;
}

/** 一个可独立运动的部件：左右各一个实例，共用几何体 */
export class Part {
  constructor(id, side, mesh, info) {
    this.id = id; this.side = side; this.mesh = mesh; this.info = info; this.key = id + (side < 0 ? '~' : '');
    this.node = new THREE.Group(); this.node.add(mesh); mesh.userData.part = this;
    this.ghost = 0; this.hi = 0; this.shown = true;
    this.off = new THREE.Vector3(); this.c = new THREE.Vector3(...info.c); if (side < 0) this.c.z *= -1;
    this.solidMat = mesh.material; this.ghostMat = null;
  }
  get u() { return this.solidMat.userData.u; }
  setGhost(g) {   // 0 实体, 1 透视幽影, 2 消失
    if (Math.abs(g - this.ghost) < 1e-4) return; this.ghost = g; this.u.uGhost.value = g;
    const t = g > .001;
    if (this.solidMat.transparent !== t) { this.solidMat.transparent = t; this.solidMat.depthWrite = !t; this.mesh.renderOrder = t ? 10 : 0; }
    this.apply();
  }
  setHi(h) { this.hi = h; this.u.uHi.value = h; }
  apply() { this.mesh.visible = this.shown && this.ghost < 1.995; this.mesh.castShadow = this.ghost < .5; }
}

export async function loadPig(on) {
  const man = await (await fetch(import.meta.env.BASE_URL + 'assets/pig.json?v=' + __ASSET_V__)).json();
  const buf = await fetchBuf(import.meta.env.BASE_URL + 'assets/pig.bin', on); if (import.meta.env.PROD) decode(buf, man);
  const root = new THREE.Group(); const parts = new Map();
  for (const [id, e] of Object.entries(man.parts)) {
    const q = new Uint16Array(buf, e.pos, e.nv * 4), pos = new Float32Array(e.nv * 3);
    for (let i = 0; i < e.nv; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = e.lo[k] + q[i * 4 + k] / 65535 * e.size[k];
    const g = new THREE.BufferGeometry(); const flesh = e.kind === 'cut';
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, e.nor, e.nv * 4), 4, true));
    g.setAttribute('a0', new THREE.BufferAttribute(new Uint8Array(buf, e.a0, e.nv * 4), 4, true));
    g.setAttribute('a1', new THREE.BufferAttribute(new Uint8Array(buf, e.a1, e.nv * 4), 4, true));
    if (flesh) {
      const raw = new Uint8Array(buf, e.a2, e.nv * 4), i8 = new Int8Array(buf, e.a2, e.nv * 4), f = new Float32Array(e.nv * 4);
      for (let i = 0; i < e.nv; i++) { f[i * 4] = i8[i * 4] / 127; f[i * 4 + 1] = i8[i * 4 + 1] / 127; f[i * 4 + 2] = i8[i * 4 + 2] / 127; f[i * 4 + 3] = raw[i * 4 + 3]; }
      g.setAttribute('a2', new THREE.BufferAttribute(f, 4));
    }
    g.setIndex(new THREE.BufferAttribute(e.i32 ? new Uint32Array(buf, e.idx, e.ni) : new Uint16Array(buf, e.idx, e.ni), 1));
    const c = [0, 1, 2].map((k) => e.lo[k] + e.size[k] / 2);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...e.lo), new THREE.Vector3(...e.lo).add(new THREE.Vector3(...e.size)));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...c), .5 * Math.hypot(...e.size) + .02);
    const info = { ...e, c: e.mode === 'W' ? c : [c[0], c[1], e.lo[2] + e.size[2] / 2], flesh };
    for (const side of e.mode === 'W' ? [0] : [1, -1]) {
      const m = new THREE.Mesh(g, flesh ? fleshMaterial() : organMaterial(matKind(id)));
      if (side < 0) m.scale.z = -1;
      m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depthMat(m.material.userData.u.uOpen);
      const p = new Part(id, side, m, info); parts.set(p.key, p); root.add(p.node);
    }
  }
  return { root, parts, man };
}
export { shared, FLESH };
