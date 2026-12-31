import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { propMaterial } from './materials.js';

export const TOP = .82;   // 案面高度
const V2 = (x, y) => new THREE.Vector2(x, y), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();

function warp(g, amp, f) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x + amp * Math.sin(y * f + z * f * 1.3 + 1), y + amp * Math.sin(x * f * .7 + z * f + 2) * .8, z + amp * Math.sin(x * f * 1.1 + y * f * .6)); } g.computeVertexNormals(); return g; }
export function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

export function sealTexture() {
  return canvasTex(256, 256, (g, w) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.translate(w / 2, w / 2); g.rotate(-.12); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 11; g.beginPath(); g.roundRect(-96, -96, 192, 192, 14); g.stroke(); g.font = '92px "Ma Shan Zheng"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('庖', 44, -42); g.fillText('丁', 44, 46); g.fillText('验', -44, -42); g.fillText('讫', -44, 46); }, false);
}

/** 剔骨尖刀 / 砍刀 */
export function makeKnife(kind) {
  const g = new THREE.Group(); const s = new THREE.Shape();
  if (kind === 'boning') { s.moveTo(0, 0); s.quadraticCurveTo(.055, -.030, .185, -.0225); s.lineTo(.195, .010); s.quadraticCurveTo(.09, .014, 0, 0); }
  else { s.moveTo(0, -.004); s.quadraticCurveTo(.11, -.014, .215, -.004); s.lineTo(.222, .098); s.quadraticCurveTo(.11, .108, .006, .100); s.quadraticCurveTo(-.004, .05, 0, -.004); }
  const th = kind === 'boning' ? .0026 : .0048; const bg = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelThickness: .0008, bevelSize: .0006, bevelSegments: 2, curveSegments: 24 }); bg.translate(0, 0, -th / 2);
  // 收出刃口
  const p = bg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const edge = kind === 'boning' ? -.030 * Math.sin(Math.min(1, Math.max(0, x / .19)) * Math.PI * .62) : -.012; const t = Math.min(1, Math.max(.20, (y - edge) / (kind === 'boning' ? .020 : .055))); p.setZ(i, p.getZ(i) * t); } bg.computeVertexNormals();
  const blade = new THREE.Mesh(bg, propMaterial('steel')); g.add(blade);
  const hx = kind === 'boning' ? .19 : .222, hy = kind === 'boning' ? -.006 : .062, L = kind === 'boning' ? .118 : .125, r = kind === 'boning' ? .0125 : .0155;
  const hg = new THREE.LatheGeometry([[0, 0], [r * .86, 0], [r, .012], [r * .84, L * .45], [r * 1.06, L * .86], [r * .8, L], [0, L + .002]].map((a) => V2(...a)), 20); hg.scale(1, 1, .8); const h = new THREE.Mesh(hg, propMaterial('handle')); h.rotation.z = -Math.PI / 2; h.position.set(hx, hy, 0); g.add(h);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 1.0, .010, 20), propMaterial('brass')); c.rotation.z = Math.PI / 2; c.position.set(hx + .004, hy, 0); c.scale.z = .82; g.add(c);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return g;
}

export function buildWorkshop(st) {
  const G = new THREE.Group(); const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, typeof mat === 'string' ? propMaterial(mat) : mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; G.add(m); return m; };
  // 地与墙
  const fl = add(new THREE.PlaneGeometry(14, 12), 'floor', 0, 0, 1, -Math.PI / 2); fl.castShadow = false;
  const wl = add(new THREE.PlaneGeometry(14, 5.4), 'wall', 0, 2.7, -1.72); wl.castShadow = false;
  const wl2 = add(new THREE.PlaneGeometry(8, 5.4), 'wall', -3.6, 2.7, 1.2, 0, Math.PI / 2); wl2.castShadow = false; const wl3 = add(new THREE.PlaneGeometry(8, 5.4), 'wall', 3.6, 2.7, 1.2, 0, -Math.PI / 2); wl3.castShadow = false;
  // 木构：柱、枋、檩
  const post = (x, z, r = .095, h = 4) => add(warp(new THREE.CylinderGeometry(r * .94, r, h, 20, 24), .006, 3), 'timberV', x, h / 2, z);
  post(-2.05, -1.58, .11); post(2.05, -1.58, .11);
  add(warp(new RoundedBoxGeometry(5.2, .19, .15, 4, .02), .004, 4), 'timber', 0, 2.92, -1.56);
  for (const x of [-1.62, 1.62]) { post(x, -.80, .056, 2.36); add(new RoundedBoxGeometry(.46, .09, .20, 3, .02), 'timber', x, .045, -.80); }
  add(warp(new THREE.CylinderGeometry(.042, .047, 3.72, 18, 40).rotateZ(Math.PI / 2), .006, 2.3), 'timber', 0, 2.24, -.80);   // 挂肉的横杆
  // 肉案
  const slab = warp(new RoundedBoxGeometry(2.24, .125, 1.06, 6, .018), .0035, 7); add(slab, 'bench', 0, TOP - .0635, 0);
  for (const x of [-.90, .90]) for (const z of [-.38, .38]) add(warp(new RoundedBoxGeometry(.115, .72, .115, 3, .016), .003, 9), 'timberV', x, .36, z, z > 0 ? -.045 : .045, 0, x > 0 ? .045 : -.045);
  for (const z of [-.40, .40]) add(new RoundedBoxGeometry(1.78, .075, .05, 3, .01), 'timber', 0, .20, z); for (const x of [-.92, .92]) add(new RoundedBoxGeometry(.05, .075, .80, 3, .01), 'timber', x, .26, 0);
  // 左右矮几
  for (const x of [-1.72, 1.72]) { add(warp(new RoundedBoxGeometry(.98, .055, .92, 4, .012), .003, 8), 'timber', x, .60, .12); for (const a of [-.40, .40]) for (const b of [-.36, .36]) add(new RoundedBoxGeometry(.065, .58, .065, 2, .008), 'timberV', x + a, .29, .12 + b); }
  // 盆、匾、碗
  const lathe = (pts, seg = 72) => new THREE.LatheGeometry(pts.map((a) => V2(...a)), seg);
  const bowl = (r, h, t = .008) => { const a = []; for (let i = 0; i <= 14; i++) { const k = i / 14; a.push([Math.max(.0001, r * (.42 + .58 * Math.sin(k * Math.PI / 2)) * (i ? 1 : 0)), h * (1 - Math.cos(k * Math.PI / 2)) * 1]); } const b = a.slice().reverse().map(([x, y]) => [Math.max(.0001, x - t), y + t * (y < h * .9 ? 1 : .2)]); return lathe([...a, [r + .002, h + .003], ...b]); };
  add(lathe([[0, 0], [.30, 0], [.335, .155], [.315, .155], [.285, .018], [0, .018]], 64), 'staves', -1.60, .628, .26); for (const y of [.045, .115]) add(new THREE.TorusGeometry(.306 + y * .21, .0055, 8, 80), 'bamboo', -1.60, .628 + y, .26, Math.PI / 2);
  const sieve = (x, y, z, r) => { add(lathe([[0, .004], [r * .9, .004], [r, .034], [r + .010, .036], [r + .010, .046], [r - .006, .044], [r * .88, .012], [0, .012]], 80), 'weave', x, y, z); };
  sieve(-1.94, .628, -.20, .215); sieve(-1.50, .628, -.19, .165);
  add(bowl(.105, .072), 'celadon', -1.27, .628, .02); add(bowl(.052, .040), 'celadon', -1.29, .628, -.28);
  add(lathe([[0, 0], [.20, 0], [.215, .012], [.355, .020], [.360, .030], [.21, .022], [0, .020]], 80), 'timber', 1.62, .628, .20);                    // 盛猪头的木盘
  add(lathe([[0, 0], [.115, 0], [.125, .008], [.185, .022], [.187, .028], [.12, .016], [0, .015]], 64), 'celadon', 2.04, .628, -.10);
  // 坛、桶、墩
  add(lathe([[0, 0], [.13, 0], [.20, .10], [.235, .26], [.215, .40], [.135, .48], [.13, .50], [.155, .52], [.150, .535], [.12, .53], [.115, .48], [0, .47]], 64), 'clay', -2.42, 0, -1.10); add(lathe([[0, 0], [.10, 0], [.155, .08], [.175, .20], [.155, .30], [.10, .35], [.115, .372], [.09, .37], [0, .34]], 64), 'clay', -2.02, 0, -1.24);
  add(new THREE.SphereGeometry(.125, 32, 16, 0, 6.3, 0, 1.5).scale(1, .62, 1), 'cloth', -2.42, .515, -1.10);
  const blk = warp(new THREE.CylinderGeometry(.235, .25, .56, 48, 10), .005, 11); add(blk, 'log', 2.34, .28, -.96);
  const cl = makeKnife('cleaver'); cl.position.set(2.24, .553, -.93); cl.rotation.set(.0, .5, .10); G.add(cl);
  add(new RoundedBoxGeometry(.22, .045, .075, 3, .008), 'whet', 1.36, .65, -.16, 0, .3); 
  // 绳、铁钩
  const hookG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(-.026, -.012, 0), V3(-.022, .022, 0), V3(0, .034, 0), V3(.021, .018, 0), V3(.012, -.018, 0), V3(-.004, -.056, 0), V3(-.022, -.092, 0), V3(-.006, -.118, 0), V3(.020, -.110, 0), V3(.030, -.082, 0)]), 48, .0042, 8);
  const hooks = []; for (let i = 0; i < 13; i++) { const x = -1.46 + i * .232; const h = add(hookG, 'iron', x, 2.258, -.80, 0, Math.PI / 2 + (rnd() - .5) * .5); hooks.push(h); }
  // 灯笼
  const lan = new THREE.Group(); lan.position.set(1.62, 1.80, .30); G.add(lan); const lm = new THREE.MeshStandardMaterial({ color: 0x2a1206, emissive: 0xff8a34, emissiveIntensity: .78, side: THREE.DoubleSide, roughness: .9, emissiveMap: canvasTex(512, 256, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#6a3412'); l.addColorStop(.35, '#ffb768'); l.addColorStop(.62, '#fff0c8'); l.addColorStop(1, '#8a4416'); g.fillStyle = l; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(60,20,0,.55)'; g.lineWidth = 3; for (let i = 0; i < 24; i++) { g.beginPath(); g.moveTo(i * w / 24, 0); g.lineTo(i * w / 24, h); g.stroke(); } g.fillStyle = 'rgba(80,12,4,.85)'; g.font = '130px "Ma Shan Zheng"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('肉', w * .25, h * .53); g.fillText('肉', w * .75, h * .53); }) });
  const lg = lathe([[.055, -.13], [.105, -.10], [.128, -.04], [.130, .03], [.108, .10], [.055, .13]], 48); const lmesh = new THREE.Mesh(lg, lm); lmesh.rotation.y = -.6; lan.add(lmesh); for (const y of [-.13, .13]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.058, .058, .014, 32), propMaterial('timberV')); r.position.y = y; lan.add(r); }
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(.0035, .0035, 1.2, 6), propMaterial('bamboo')); rope.position.y = .73; lan.add(rope); st.lamp.position.set(1.52, 1.78, .46);
  // 墙上条幅
  const sc = canvasTex(420, 1100, (g, w, h) => { g.fillStyle = '#b9ad92'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${90 + rnd() * 70},${70 + rnd() * 50},${40 + rnd() * 30},.05)`; g.fillRect(rnd() * w, rnd() * h, rnd() * 26, rnd() * 3); } g.fillStyle = '#17120d'; g.font = '232px "Zhi Mang Xing"'; g.textAlign = 'center'; g.textBaseline = 'middle';[...'游刃有余'].forEach((c, i) => g.fillText(c, w / 2, 150 + i * 235)); g.fillStyle = '#8d231a'; g.fillRect(w - 92, h - 118, 58, 58); g.fillStyle = '#b9ad92'; g.font = '40px "Ma Shan Zheng"'; g.fillText('丁', w - 63, h - 88); });
  const scroll = add(new THREE.PlaneGeometry(.40, 1.05, 1, 20), new THREE.MeshStandardMaterial({ map: sc, roughness: .95, color: 0xb8b0a0 }), -.98, 1.98, -1.66); { const p = scroll.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, .012 * Math.sin(p.getY(i) * 6)); scroll.geometry.computeVertexNormals(); }
  for (const y of [2.52, 1.45]) add(new THREE.CylinderGeometry(.014, .014, .46, 12).rotateZ(Math.PI / 2), 'handle', -.98, y, -1.65);
  // 蒜辫与干椒
  for (let i = 0; i < 13; i++) { const a = add(new THREE.SphereGeometry(.030, 20, 14), 'garlic', 1.30 + Math.sin(i * 2.4) * .032, 2.62 - i * .048, -1.62 + Math.cos(i * 2.4) * .026); a.scale.set(1, .88 + rnd() * .2, 1); }
  const chi = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(.004, -.03, .002), V3(.010, -.062, .008), V3(.020, -.088, .010)]), 10, .0072, 8); for (let i = 0; i < 34; i++) add(chi, 'chili', 1.60 + (rnd() - .5) * .05, 2.66 - i * .019, -1.62 + rnd() * .04, (rnd() - .5) * .9, rnd() * 6.3, (rnd() - .5) * 1.1);
  // 窗格光（投影片）与光束
  const gobo = canvasTex(512, 512, (g, w) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.filter = 'blur(5px)'; g.fillStyle = '#fff'; const n = 5, m = 40, s = (w - 2 * m) / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = m + i * s, y = m + j * s; if ((i + j) % 2) { g.fillRect(x + 7, y + 7, s - 14, s / 2 - 11); g.fillRect(x + 7, y + s / 2 + 4, s - 14, s / 2 - 11); } else g.fillRect(x + 7, y + 7, s - 14, s - 14); } }, true); st.sun.map = gobo;
  const beam = new THREE.Group(); const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 } }, vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vUv;uniform float uT; float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} void main(){float e=smoothstep(0.,.25,vUv.x)*smoothstep(1.,.75,vUv.x);float l=smoothstep(0.,.35,vUv.y)*smoothstep(1.,.8,vUv.y);float a=e*l*(.5+.7*n(vec2(vUv.x*3.+uT*.03,vUv.y*2.-uT*.05)));gl_FragColor=vec4(vec3(.50,.68,.95)*a*.030,1.);}' });
  const A = st.sun.position.clone(), B = st.sun.target.position.clone(), d = B.clone().sub(A), L = d.length(); for (let i = 0; i < 7; i++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(1, L), bm); const p = q.geometry.attributes.position; for (let k = 0; k < 4; k++) { const far = p.getY(k) < 0; p.setX(k, p.getX(k) * (far ? 2.0 : .5)); } const o = (i - 3) * .13; q.position.copy(A).add(B).multiplyScalar(.5).add(V3(o * .4, 0, o)); const y = d.clone().negate().normalize(), x = new THREE.Vector3().crossVectors(y, V3(.4 + i * .1, .2, 1)).normalize(); q.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y))); beam.add(q); } G.add(beam);
  // 浮尘
  const N = 420, dp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const k = rnd(), r = .15 + k * .75; const c = A.clone().lerp(B, .25 + k * .75); dp[i * 3] = c.x + (rnd() - .5) * r * 2; dp[i * 3 + 1] = c.y + (rnd() - .5) * r * 1.6; dp[i * 3 + 2] = c.z + (rnd() - .5) * r * 2; } const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: bm.uniforms, vertexShader: 'uniform float uT; varying float a; void main(){ vec3 p=position; float i=float(gl_VertexID); p+=.07*vec3(sin(uT*.13+i),sin(uT*.17+i*1.7),cos(uT*.11+i*.9)); vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(4.5,(1.2+2.2*fract(i*.618))*5.2/-m.z); a=.25+.5*sin(uT*.7+i*2.3)*sin(uT*.31+i); }', fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.7,.82,1.)*max(a,0.)*smoothstep(.5,.0,d)*.55,1.); }' })); dust.frustumCulled = false; G.add(dust);
  st.scene.add(G); st.props.push(G);
  return { group: G, hooks, update(t) { bm.uniforms.uT.value = t; lan.rotation.z = Math.sin(t * .8) * .018; lan.rotation.x = Math.sin(t * .63 + 1) * .014; } };
}
