import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { N8AOPass } from 'n8ao';

export const ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(32, 1, .05, 30); camera.position.set(0, 1.9, 3);

  // ---- 环境反射：一间暗屋，一扇高窗，一盏灯；另有一间匀亮的画室
  const pm = new THREE.PMREMGenerator(renderer);
  const envOf = (panels, wall) => {
    const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.BoxGeometry(8, 5, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(...wall), side: THREE.BackSide })));
    for (const [x, y, z, w, h, c, k] of panels) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }
    return pm.fromScene(s, .035).texture;
  };
  const envShop = envOf([[-3, 1.9, -1.6, 1.9, 1.6, [.62, .78, 1], 15], [2.7, .9, 1.4, .7, .7, [1, .56, .22], 20], [0, 2.4, 1.2, 3, .6, [.8, .85, 1], 1.6], [0, .5, 3.8, 5, 1.2, [.5, .6, .8], .5]], [.050, .054, .064]);
  const envPaper = envOf([[-2.6, 2.1, 2.2, 2.6, 2.6, [1, .98, .94], 5.2], [3.2, 1.2, 1.0, 1.4, 2.4, [.86, .94, 1], 2.4], [0, 2.4, -1.5, 5, 1.6, [1, 1, 1], 2.0], [1.5, .3, -3.6, 1.2, 2.6, [1, .95, .9], 2.6]], [.46, .50, .49]);
  scene.environment = envShop;

  // ---- 灯
  const sun = new THREE.SpotLight(0xcfe0ff, 46, 12, .44, .55, 1.6); sun.position.set(-3.1, 3.9, -.9); sun.target.position.set(.05, .8, .15);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.near = 1.5; sun.shadow.camera.far = 8; sun.shadow.bias = -.00025; sun.shadow.normalBias = .006; sun.shadow.radius = 5;
  const lamp = new THREE.PointLight(0xffa35a, 4.6, 8, 1.6); lamp.position.set(1.62, 1.72, .55); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -.001; lamp.shadow.normalBias = .01; lamp.shadow.radius = 6; lamp.shadow.camera.near = .12;
  const fill = new THREE.DirectionalLight(0xb9c7dc, .55); fill.position.set(.6, 2.2, 4);
  const key = new THREE.DirectionalLight(0xfff4e4, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .006; key.shadow.radius = 4;
  Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 1.5, bottom: -1.5, near: .5, far: 8 }); key.position.set(-1.9, 3.4, 2.9);
  const rim = new THREE.DirectionalLight(0xdfeaff, 0); rim.position.set(2.4, 1.6, -3);
  for (const l of [sun, lamp, key]) l.shadow.autoUpdate = false;
  scene.add(sun, sun.target, lamp, fill, key, key.target, rim);

  // ---- 天青绢本背景（图谱用）
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, blending: THREE.CustomBlending, uniforms: { uA: { value: 0 }, uAsp: { value: 1 }, uC: { value: new THREE.Vector2(.5, .5) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }',
    fragmentShader: /* glsl */`varying vec2 vUv; uniform float uA,uAsp; uniform vec2 uC;
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec2 q=gl_FragCoord.xy; vec2 c=(vUv-uC)*vec2(uAsp,1.);
        float weave=.5*(sin(q.x*1.9)*.5+.5)*n(vec2(q.x*.08,q.y*.9))+.5*(sin(q.y*1.9)*.5+.5)*n(vec2(q.x*.9,q.y*.08));
        float cloud=n(vUv*vec2(3.*uAsp,3.))*.6+n(vUv*vec2(7.*uAsp,7.)+3.)*.3+n(vUv*vec2(19.*uAsp,19.))*.1;
        vec3 a=vec3(.545,.640,.600), b=vec3(.735,.800,.760); vec3 col=mix(b,a,smoothstep(.10,1.05,length(c*vec2(.8,1.05)))); 
        col*=.955+.07*cloud; col*=.975+.04*weave; gl_FragColor=vec4(col,uA); }`,
  }));
  bg.frustumCulled = false; bg.renderOrder = -100; bg.visible = false; scene.add(bg);
  scene.background = new THREE.Color(0x07080a); scene.fog = new THREE.FogExp2(0x0a0d12, .085);
  // 绢上的淡影
  const floorShadow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.ShadowMaterial({ opacity: .20, color: 0x1d3330 })); floorShadow.rotation.x = -Math.PI / 2; floorShadow.receiveShadow = true; floorShadow.visible = false; scene.add(floorShadow);

  // ---- 后期
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const composer = new EffectComposer(renderer, rt);
  const ao = new N8AOPass(scene, camera, 4, 4); Object.assign(ao.configuration, { aoRadius: .11, distanceFalloff: .6, intensity: 2.6, gammaCorrection: false, halfRes: false, color: new THREE.Color(.06, .012, .010), transparencyAware: false, accumulate: false });
  ao.setQualityMode('Medium'); composer.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .16, .6, .92); composer.addPass(bloom);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uT: { value: 0 }, uInk: { value: 0 }, uPaper: { value: 0 }, uNear: { value: .05 }, uFar: { value: 30 }, uSense: { value: 0 }, uFade: { value: 0 }, uHurt: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */`varying vec2 vUv; uniform sampler2D tDiffuse,tDepth; uniform vec2 uRes; uniform float uT,uInk,uPaper,uNear,uFar,uSense,uFade,uHurt;
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float ld(vec2 u){ float z=texture2D(tDepth,u).r*2.-1.; return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
      vec3 neutral(vec3 c){ float st=.8-.04, ds=.15; float x=min(c.r,min(c.g,c.b)); float o=x<.08?x-6.25*x*x:.04; c-=o; float p=max(c.r,max(c.g,c.b)); if(p<st) return c; float d=1.-st; float np=1.-d*d/(p+d-st); c*=np/p; float g=1.-1./(ds*(p-np)+1.); return mix(c,vec3(np),g); }
      float luma(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
      vec3 tap(vec2 u){ return texture2D(tDiffuse,u).rgb; }
      vec3 fxaa(vec2 u){ vec2 r=1./uRes; vec3 m=tap(u); float lM=luma(min(m,1.)),lA=luma(min(tap(u+r*vec2(-1,-1)),1.)),lB=luma(min(tap(u+r*vec2(1,-1)),1.)),lC=luma(min(tap(u+r*vec2(-1,1)),1.)),lD=luma(min(tap(u+r*vec2(1,1)),1.));
        float mn=min(lM,min(min(lA,lB),min(lC,lD))), mx=max(lM,max(max(lA,lB),max(lC,lD))); if(mx-mn<max(.02,mx*.07)) return m;
        vec2 d=vec2(-((lA+lB)-(lC+lD)),(lA+lC)-(lB+lD)); float k=max((lA+lB+lC+lD)*.03125,.0078); d=clamp(d/(min(abs(d.x),abs(d.y))+k),-8.,8.)*r;
        vec3 A=.5*(tap(u+d*(1./3.-.5))+tap(u+d*(2./3.-.5))), B=A*.5+.25*(tap(u-d*.5)+tap(u+d*.5)); float lb=luma(min(B,1.)); return (lb<mn||lb>mx)?A:B; }
      void main(){ vec3 c=fxaa(vUv); vec2 r=1./uRes;
        if(uInk>.01){ float s=0.; vec2 q=r*.8; for(int i=0;i<4;i++){ vec2 u=vUv+r*(vec2(float(i&1),float(i>>1))-.5)*1.02; float d=ld(u),a=ld(u+q*vec2(1,0)),b=ld(u-q*vec2(1,0)),e=ld(u+q*vec2(0,1)),f=ld(u-q*vec2(0,1)); s+=.25*smoothstep(.010,.055,(abs(a+b-2.*d)+abs(e+f-2.*d))/max(d*.35,.2)); } c=mix(c,vec3(.10,.085,.085),s*uInk*.62); }
        float l=luma(c); vec2 v=vUv-.5; float vg=dot(v*vec2(1.,1.1),v);
        vec3 shop=c*mix(1.,.36,smoothstep(.08,.62,vg)); shop=mix(shop,shop*vec3(.86,1.0,1.12),(1.-smoothstep(0.,.22,l))*.5);          // 暗部偏青
        c=mix(shop,c,uPaper); c=neutral(c*mix(1.12,1.,uPaper));
        c=mix(c,vec3(luma(c))*vec3(.62,.78,.84)+c*vec3(.30,.16,.12),uSense*.62); c*=1.-uSense*.45*smoothstep(.04,.42,vg);
        c=mix(c,c*vec3(1.1,.55,.5),uHurt*smoothstep(.05,.5,vg));
        c=pow(max(c,0.),vec3(1./2.2)); c+=(h(gl_FragCoord.xy+fract(uT)*61.)-.5)*mix(.030,.012,uPaper); c*=1.-uFade; gl_FragColor=vec4(c,1.); }`,
  }); composer.addPass(grade);

  const st = {
    renderer, scene, camera, composer, ao, bloom, grade, bg, sun, lamp, fill, key, rim, floorShadow, paper: 0, w: 1, h: 1, inset: { l: 0, r: 0, t: 0, b: 0 }, _in: { l: 0, r: 0, t: 0, b: 0 }, props: [], dirty: 3,
    resize() {
      const w = innerWidth, h = innerHeight; st.w = w; st.h = h; renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
      camera.aspect = w / h; grade.uniforms.uRes.value.set(w, h).multiplyScalar(renderer.getPixelRatio()); bg.material.uniforms.uAsp.value = w / h;
    },
    /** 0 = 宰坊，1 = 图谱 */
    setPaper(k) {
      st.paper = k; bg.visible = k > .001; bg.material.uniforms.uA.value = k; grade.uniforms.uPaper.value = k; grade.uniforms.uInk.value = k; floorShadow.visible = false;
      sun.intensity = 46 * (1 - k); lamp.userData.k = 1 - k; fill.intensity = .30 * (1 - k) + .15 * k; key.intensity = 2.3 * k; rim.intensity = 1.3 * k;
      scene.environment = k < .5 ? envShop : envPaper; scene.environmentIntensity = k < .5 ? (1 - k * .8) * .95 : .2 + (k - .5) * 1.16; scene.fog.density = .085 * (1 - k);
      for (const p of st.props) p.visible = k < .5; bloom.enabled = k < .999; ao.configuration.intensity = 2.6 - k * .4; st.dirty = 2;
    },
    shadow() { st.dirty = Math.max(st.dirty, 2); },
    render(t, dt) {
      const f = 1 - Math.exp(-dt * 5); for (const k in st.inset) st._in[k] += (st.inset[k] - st._in[k]) * f;
      const sx = (st._in.l - st._in.r) / 2, sy = (st._in.t - st._in.b) / 2; camera.setViewOffset(st.w, st.h, -sx, -sy, st.w, st.h); camera.updateProjectionMatrix();
      bg.material.uniforms.uC.value.set(.5 + sx / st.w, .5 - sy / st.h);
      { const k = lamp.userData.k ?? 1; lamp.intensity = 4.6 * k * (1 + .06 * Math.sin(t * 9.1) + .05 * Math.sin(t * 13.7 + 1) + .04 * Math.sin(t * 5.3)); }
      if (st.dirty > 0) { sun.shadow.needsUpdate = key.shadow.needsUpdate = true; st.dirty--; } if (st.lampDirty) { lamp.shadow.needsUpdate = true; st.lampDirty = false; }
      grade.uniforms.uT.value = t; grade.uniforms.tDepth.value = ao.beautyRenderTarget.depthTexture; composer.render(dt);
    },
  };
  st.resize(); addEventListener('resize', () => st.resize()); return st;
}

/** 轻量轨道相机：拖拽旋转、滚轮推拉、右键平移，带阻尼与飞行 */
export class Rig {
  constructor(cam, el) {
    this.cam = cam; this.el = el; this.t = new THREE.Vector3(0, .9, 0); this.th = 0; this.ph = 1.1; this.r = 3; this.g = { t: this.t.clone(), th: 0, ph: 1.1, r: 3 };
    this.enabled = true; this.auto = 0; this.idle = 0; this.lim = { ph: [.12, 1.75], r: [.4, 6] }; this.fly = null; this.moved = 0; this.sway = 1;
    const pt = new Map(); let pinch = 0;
    el.addEventListener('pointerdown', (e) => { if (!this.enabled) return; pt.set(e.pointerId, [e.clientX, e.clientY, e.button || (e.shiftKey ? 2 : 0)]); this.moved = 0; });
    addEventListener('pointerup', (e) => pt.delete(e.pointerId)); addEventListener('pointercancel', (e) => pt.delete(e.pointerId));
    addEventListener('pointermove', (e) => {
      const p = pt.get(e.pointerId); if (!p || !this.enabled) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; this.moved += Math.abs(dx) + Math.abs(dy); this.idle = 0; this.fly = null;
      if (pt.size === 2) { const a = [...pt.values()], d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); if (pinch) this.zoom(pinch / d); pinch = d; return; } pinch = 0;
      if (p[2] === 2 || p[2] === 1) { const k = this.r * .00105; const rt = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrix, 1); this.g.t.addScaledVector(rt, -dx * k).addScaledVector(up, dy * k); }
      else { this.g.th -= dx * .0052; this.g.ph = Math.min(this.lim.ph[1], Math.max(this.lim.ph[0], this.g.ph - dy * .0045)); }
    });
    el.addEventListener('wheel', (e) => { if (!this.enabled) return; e.preventDefault(); this.zoom(Math.exp(e.deltaY * .0011)); }, { passive: false }); el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  zoom(k) { this.g.r = Math.min(this.lim.r[1], Math.max(this.lim.r[0], this.g.r * k)); this.idle = 0; this.fly = null; }
  set(t, th, ph, r) { this.g.t.copy(t); this.t.copy(t); this.th = this.g.th = th; this.ph = this.g.ph = ph; this.r = this.g.r = r; this.fly = null; }
  go(t, th, ph, r, dur = 1.6) {
    let d = (th - this.th) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    this.fly = { k: 0, dur, a: { t: this.t.clone(), th: this.th, ph: this.ph, r: this.r }, b: { t: new THREE.Vector3().copy(t), th: this.th + d, ph, r } };
  }
  update(dt, time) {
    this.idle += dt;
    if (this.fly) { const f = this.fly; f.k = Math.min(1, f.k + dt / f.dur); const e = ease(f.k); this.t.lerpVectors(f.a.t, f.b.t, e); this.th = f.a.th + (f.b.th - f.a.th) * e; this.ph = f.a.ph + (f.b.ph - f.a.ph) * e; this.r = f.a.r + (f.b.r - f.a.r) * e; this.g.t.copy(this.t); this.g.th = this.th; this.g.ph = this.ph; this.g.r = this.r; if (f.k >= 1) this.fly = null; }
    else { if (this.auto && this.idle > 4) this.g.th += this.auto * dt * Math.min(1, (this.idle - 4) / 2); const k = 1 - Math.exp(-dt * 9); this.t.lerp(this.g.t, k); this.th += (this.g.th - this.th) * k; this.ph += (this.g.ph - this.ph) * k; this.r += (this.g.r - this.r) * k; }
    const s = this.sway * .006, th = this.th + Math.sin(time * .31) * s, ph = this.ph + Math.sin(time * .23 + 1) * s * .6;
    this.cam.position.set(this.t.x + this.r * Math.sin(ph) * Math.sin(th), this.t.y + this.r * Math.cos(ph), this.t.z + this.r * Math.sin(ph) * Math.cos(th)); this.cam.lookAt(this.t); this.cam.updateMatrixWorld();
  }
}
