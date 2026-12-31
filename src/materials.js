import * as THREE from 'three';
import { NOISE, OPEN, MEAT } from './glsl.js';

export const shared = {
  uTime: { value: 0 }, uPeel: { value: 0 }, uInkLit: { value: 0 }, uSeal: { value: null },
  uCutN: { value: 0 }, uCutPts: { value: Array.from({ length: 64 }, () => new THREE.Vector4(9, 9, 9, 0)) }, uCutLive: { value: 0 }, uVoro: { value: null }, uClip: { value: new THREE.Vector4(0, 0, 0, 0) },
};

const WRAP = (w) => [
  /float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance = dotNL \* directLight\.color;/,
  `float dnl0 = dot( geometryNormal, directLight.direction ); float dotNL = saturate(dnl0);
   vec3 sw = ${w}; vec3 irradiance = saturate((vec3(dnl0)+sw)/(1.+sw)) * directLight.color;`];

function patch(mat, { key, vpars = '', vmain = '', fpars, fcolor, uniforms, wrap }) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n attribute vec4 a0; attribute vec4 a1; varying vec3 vP; varying vec3 vN0; varying vec4 vA0; varying vec4 vA1; varying vec3 vWp;\n uniform float uPeel;\n${OPEN}\n${vpars}`)
      .replace('#include <beginnormal_vertex>', `vec3 pp=position; vec3 objectNormal=normal; vP=position; vN0=normal; vA0=a0; vA1=a1;\n${vmain}\n openBelly(pp,objectNormal);`)
      .replace('#include <begin_vertex>', 'vec3 transformed=pp; vWp=(modelMatrix*vec4(pp,1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n varying vec3 vP; varying vec3 vN0; varying vec4 vA0; varying vec4 vA1; varying vec3 vWp; uniform vec4 uClip;\n uniform float uGhost, uHi, uTime, uPeel; uniform vec3 uGhostCol, uHiCol;\n${NOISE}\n${fpars}`)
      .replace('#include <map_fragment>', 'if(uClip.w!=0.&&dot(uClip.xyz,vWp)+uClip.w<0.) discard; float gRough=.5, gCoat=0., gAO=1., gH=0.; vec3 gCol=vec3(1.);\n' + fcolor + '\n diffuseColor.rgb=gCol;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
      .replace('#include <normal_fragment_maps>', `
        { vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition); float hx=dFdx(gH), hy=dFdy(gH);
          float md=max(length(dx),length(dy)); vec3 r1=cross(dy,normal), r2=cross(normal,dx); float det=dot(dx,r1);
          vec3 gr=sign(det)*(hx*r1+hy*r2); vec3 nb=normalize(abs(det)*normal-gr*clamp(.0016/max(md,1e-6),0.,1.)+1e-9*normal); float fc=dot(normal,normalize(vViewPosition)); normal=normalize(mix(normal,nb,smoothstep(.04,.30,fc))); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n #ifdef USE_CLEARCOAT\n material.clearcoat*=gCoat;\n #endif')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAO; reflectedLight.indirectSpecular*=gAO*gAO; reflectedLight.directDiffuse*=mix(1.,gAO,.45); reflectedLight.directSpecular*=mix(1.,gAO,.8);')
      .replace('#include <opaque_fragment>', `
        float fr=pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),2.2);
        outgoingLight+=uHiCol*uHi*(.10+.85*fr);
        if(uGhost>0.){ float a=mix(1., .022+.62*fr, smoothstep(0.,1.,uGhost)); vec3 gc=mix(uGhostCol, uHiCol, uHi*.8); outgoingLight=mix(outgoingLight, gc, uGhost*.86); diffuseColor.a=a*(1.-smoothstep(1.,2.,uGhost)); if(diffuseColor.a<.004) discard; }
        #include <opaque_fragment>`);
    if (wrap) {
      const [a, b] = WRAP(wrap); const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
      if (!a.test(chunk)) console.warn('wrap patch miss'); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', chunk.replace(a, b).replace('reflectedLight.directSpecular += irradiance * BRDF_GGX', 'reflectedLight.directSpecular += dotNL * directLight.color * BRDF_GGX'));
    }
  };
  mat.customProgramCacheKey = () => key; mat.blending = THREE.CustomBlending; // 固定混合方式，实体与幽影共用同一程序
  mat.userData.u = uniforms;
  return mat;
}
const baseU = () => ({ uOpen: { value: 0 }, uGhost: { value: 0 }, uHi: { value: 0 }, uHiCol: { value: new THREE.Color(1.0, .22, .10) }, uGhostCol: { value: new THREE.Color(.95, .62, .52) } });

// ---------------------------------------------------------------- 肉块
export function fleshMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ roughness: .5, clearcoat: 1, clearcoatRoughness: .28, envMapIntensity: 1 });
  return patch(m, {
    key: 'flesh', uniforms: baseU(), wrap: 'vec3(.42,.13,.08)',
    vpars: 'attribute vec4 a2; varying vec3 vFib; varying float vMid;',
    vmain: `vFib=a2.xyz; vMid=a2.w; if(uPeel>0. && a0.w<.2) pp-=normal*(a1.y*.0159375+(1.-a1.z)*.0022*step(.001,a1.y))*uPeel;`,
    fpars: MEAT + /* glsl */`
      varying vec3 vFib; varying float vMid; uniform sampler2D uSeal; uniform vec4 uCutPts[64]; uniform float uCutN, uCutLive;
      vec3 skinTex(vec3 p, out float h, out float r){
        float a=fbm(p*9.), b=fbm(p*46.), c=vn(p*900.), e=vn(p*380.);
        vec3 col=mix(vec3(.78,.51,.42),vec3(.89,.715,.60),smoothstep(.25,.70,a)); col=mix(col,vec3(.90,.78,.64),smoothstep(.55,.8,vn(p*5.+3.))*.45);
        col=mix(col,vec3(.70,.33,.29),smoothstep(.52,.80,b)*.36);                       // 烫毛后的泛红
        float ext=max(max(smoothstep(.66,.79,p.x),smoothstep(.10,.17,p.z)*smoothstep(.62,.70,p.y)*smoothstep(.46,.52,p.x)),smoothstep(.20,.05,p.y));
        ext=max(ext,smoothstep(.35,.29,p.y)*smoothstep(-.35,-.25,p.x)*smoothstep(.25,.12,p.x)*.55);
        col=mix(col,vec3(.79,.40,.35),ext*.55);
        float vein=smoothstep(.030,.0,abs(fbm(p*vec3(15.,20.,20.)+2.)-.5))*smoothstep(.45,.65,a); col=mix(col,vec3(.62,.36,.42),vein*.16);
        col*=.94+.10*c; col=mix(col,vec3(.33,.22,.19),step(.955,h31(floor(p*560.)))*.30*smoothstep(.45,.7,e+.2)); // 残留毛根
        float horn=smoothstep(.0305,.0235,p.y+.004*(b-.5)); 
        col=mix(col,mix(vec3(.17,.115,.085),vec3(.42,.30,.21),fbm(p*vec3(60.,260.,60.))),horn);
        col=mix(col,vec3(.20,.09,.08),smoothstep(.6,.2,vA1.x)*.75);
        h=(b*.0022+e*.00040+c*.00018)*(1.-horn)+horn*.0008*vn(p*vec3(40.,700.,40.));
        r=mix(.50,.36,smoothstep(.4,.7,b)); r=mix(r,.34,horn); return col; }
      vec3 muscleTex(vec3 p, vec3 fb, float grv, float ap, out float h, out float r){
        vec3 f=normalize(fb+1e-4); vec3 s=normalize(cross(f,normalize(vN0)));
        float al=dot(p,f), ac=dot(p,s); float w=fbm2(p*30.);
        float fi=vn(vec3(ac*620.+w*5.,al*26.,3.)), fo=vn(vec3(ac*190.+w*3.,al*10.,7.)), fx=vn(vec3(ac*1500.,al*60.,1.));
        vec3 c=mix(vec3(.40,.055,.05),vec3(.67,.19,.155),fi*.55+fo*.45); c*=.88+.24*fx; c*=.86+.3*fract(vMid*.381966);
        c=mix(c,vec3(.86,.72,.63),smoothstep(.70,.92,fo)*.34);
        vec3 t=mix(vec3(.80,.72,.68),vec3(.95,.90,.85),fi); c=mix(c,t,smoothstep(.25,.95,ap+.35*(fo-.5))*.88);
        float gw=smoothstep(.30,.72,fbm2(p*13.+4.)); float gv=(1.-smoothstep(.02,.10+.34*gw,grv+.22*(w-.5)))*(.40+.6*gw); c=mix(c,vec3(.86,.71,.61),gv*.80); c*=1.-.35*(1.-smoothstep(.0,.06,grv));
        h=(fi*.0009+fo*.0013)*(1.-gv*.7); r=mix(.36,.44,gv); return c; }`,
    fcolor: /* glsl */`
      vec3 p=vP; float K=vA0.w*2.55, d=vA0.x*.06375; if(uPeel>0.&&K>1.5&&d<vA1.y*.0159375*uPeel) discard; float  cd=vA0.y*.06375, bd=vA0.z*.06375-.0125; gAO=vA1.x;
      if(K<.5){
        float h,r; vec3 c=skinTex(p,h,r); gCoat=.16;
        #ifdef SEAL
        #endif
        vec2 su=(p.xy-vec2(-.455,.560))/.085+.5; if(su.x>0.&&su.x<1.&&su.y>0.&&su.y<1.){ float s=texture2D(uSeal,su).r; c=mix(c,vec3(.50,.045,.06),s*.80*smoothstep(.25,.55,fbm(p*120.)+.12)); }
        if(uPeel>0.){ float h2,r2; vec3 m=muscleTex(p,vFib,vA1.z,vA1.w,h2,r2); float e=smoothstep(.15,.6,uPeel+.25*(fbm(p*12.)-.5)); e*=step(.0005,vA1.y)*.0+1.; c=mix(c,m,e*(1.-smoothstep(.0305,.0235,p.y))); h=mix(h,h2,e); r=mix(r,r2,e); gCoat=mix(gCoat,.42,e); }
        gCol=c; gH=h; gRough=r;
      } else if(K<1.5){
        float n=fbm(p*30.), rb=1.-smoothstep(-.001,.0052,bd);                            // 腔壁：胸膜/腹膜，肋骨透白
        vec3 mus=mix(vec3(.50,.12,.10),vec3(.70,.27,.22),n); float th=smoothstep(-.10,.0,p.x);
        vec3 per=mix(vec3(.86,.64,.55),vec3(.68,.26,.22),smoothstep(.35,.7,n+.18*(fbm2(p*vec3(80.,12.,12.))-.5)));
        vec3 c=mix(per,mus,th*.8); c=mix(c,vec3(.90,.76,.68),rb*.85); 
        float fatp=smoothstep(.5,.62,fbm2(p*17.+3.)+.5*smoothstep(.585,.63,p.y)-.12); c=mix(c,vec3(.93,.82,.72),fatp*.75);
        float ve=smoothstep(.022,.0,abs(fbm(p*vec3(26.,34.,34.)+8.)-.5)); c=mix(c,vec3(.42,.06,.08),ve*.30);
        gCol=c; gH=n*.0018; gRough=.30; gCoat=.75;
      } else {
        vec4 m=meatTex(p,d,cd,bd,vN0); gCol=m.rgb; gRough=m.a; gCoat=.55; gH=fbm(p*180.)*.0011+vn(p*620.)*.00035;
      }
      if(uCutLive>0.&&K<2.5){                                                           // 正在下刀的切口
        float dm=9., kk=0.; int n=int(uCutN);
        for(int i=0;i<63;i++){ if(i>=n-1) break; vec4 A=uCutPts[i],B=uCutPts[i+1]; vec3 ab=B.xyz-A.xyz, ap=p-A.xyz; float t=clamp(dot(ap,ab)/max(dot(ab,ab),1e-8),0.,1.); float q=length(ap-ab*t); if(q<dm){dm=q; kk=mix(A.w,B.w,t);} }
        float w=(.0034*kk)*(.75+.5*fbm2(p*110.)); float lip=smoothstep(w+.0045,w,dm), in_=smoothstep(w,w*.5,dm);
        gCol=mix(gCol,vec3(.62,.16,.13),lip*.55); gCol=mix(gCol,vec3(.20,.018,.016),in_); gRough=mix(gRough,.16,lip); gCoat=max(gCoat,lip); gH-=in_*.0030; gH+=lip*(1.-in_)*.0012;
      }`,
  });
}

// ---------------------------------------------------------------- 骨与脏器
const KIND = { bone: 0, cart: 1, heart: 2, lung: 3, liver: 4, gall: 5, stomach: 6, spleen: 7, pancreas: 8, kidney: 9, bladder: 10, gut: 11, colon: 12, tender: 13, lard: 14, tongue: 15, brain: 16, eye: 17, dia: 18, artery: 19, vein: 20, cord: 21, trachea: 22, omentum: 23, eso: 24 };
export const ORGCOL = { bone: [.90, .84, .72], cart: [.80, .86, .84], heart: [.62, .10, .09], lung: [.90, .58, .54], liver: [.40, .09, .06], gall: [.22, .34, .08], stomach: [.88, .66, .55], spleen: [.38, .07, .11], pancreas: [.88, .68, .50], kidney: [.48, .14, .09], bladder: [.90, .78, .58], gut: [.88, .60, .52], colon: [.70, .58, .44], tender: [.66, .17, .14], lard: [.96, .90, .80], tongue: [.80, .42, .40], brain: [.88, .68, .62], eye: [.92, .90, .86], dia: [.70, .22, .18], artery: [.78, .06, .05], vein: [.20, .20, .52], cord: [.95, .88, .70], trachea: [.86, .82, .76], omentum: [.97, .92, .84], eso: [.80, .46, .40] };
export function organMaterial(kind) {
  const m = new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: kind === 'bone' ? .5 : .16, side: kind === 'omentum' || kind === 'dia' ? THREE.DoubleSide : THREE.FrontSide });
  const u = baseU(); const c = ORGCOL[kind]; u.uGhostCol.value.setRGB(...c).lerp(new THREE.Color(1, 1, 1), .15); u.uK = { value: KIND[kind] };
  return patch(m, {
    key: 'organ' + kind, uniforms: u, wrap: kind === 'bone' || kind === 'cart' ? 'vec3(.16,.12,.08)' : 'vec3(.40,.12,.08)',
    fpars: `const int uK=${KIND[kind]};`,
    fcolor: /* glsl */`
      vec3 p=vP; float n=fbm(p*40.), f=vn(p*420.), cap=vA0.y; gAO=vA1.x; float occ=1.-vA1.x;
      float ves=smoothstep(.026,.0,abs(fbm(p*vec3(30.,34.,34.)+3.)-.5)); float ves2=smoothstep(.020,.0,abs(fbm(p*76.+9.)-.5));
      if(uK==0){ float d=vA0.x*.06375;
        if(cap>.5){ float rim=1.-smoothstep(.0014,.0026,d+.0008*(f-.5)); vec3 v=voro(p*560.); gCol=mix(mix(vec3(.46,.10,.07),vec3(.84,.58,.47),smoothstep(.02,.34,v.y)),vec3(.93,.85,.75),rim); gRough=.45; gCoat=.4; }
        else { vec3 c=mix(vec3(.80,.68,.52),vec3(.93,.87,.76),smoothstep(.25,.75,n)); c=mix(c,vec3(.70,.36,.28),smoothstep(.56,.8,fbm(p*17.+5.))*.28); c=mix(c,vec3(.40,.24,.15),smoothstep(.12,.8,occ)*.85); c*=.93+.12*f; gCol=c; gRough=.50; gCoat=.16; gH=n*.0012+f*.00022-smoothstep(.72,.9,vn(p*330.))*.0004; } }
      else if(uK==1||uK==22){ gCol=mix(vec3(.72,.76,.73),vec3(.90,.90,.86),n); gCol=mix(gCol,vec3(.74,.40,.36),uK==22?smoothstep(.1,.5,occ)*.8+ves2*.2:occ*.6); gRough=.26; gCoat=.6; gH=n*.0008; }
      else if(uK==2){ float fa=smoothstep(.47,.60,fbm(p*24.)+.42*smoothstep(.10,.55,occ)+.30*smoothstep(.425,.465,p.y)-.10); vec3 v=voro(p*260.);
        vec3 mu=mix(vec3(.30,.035,.035),vec3(.52,.09,.075),n+.2*vn(p*vec3(90.,30.,240.))); gCol=mix(mu,mix(vec3(.88,.70,.48),vec3(.95,.84,.66),v.x),fa); gCol=mix(gCol,vec3(.42,.03,.04),ves*(.35+.4*fa)); gCol=mix(gCol,vec3(.84,.58,.50),smoothstep(.478,.492,p.y)*.7); gRough=.26; gCoat=.9; gH=n*.002+fa*.0018-v.x*.0007*fa; }
      else if(uK==3){ vec3 v=voro(p*92.); vec3 v2=voro(p*300.); gCol=mix(vec3(.82,.46,.42),vec3(.93,.68,.62),v.z*.6+n*.5); gCol=mix(gCol,vec3(.58,.20,.20),smoothstep(.56,.76,fbm(p*15.+2.))*.62); gCol=mix(gCol,vec3(.70,.34,.32),(1.-smoothstep(.0,.09,v.y))*.55); gRough=.36; gCoat=.55; gH=smoothstep(0.,.2,v.y)*.0009+v2.x*.0004; }
      else if(uK==4){ vec3 v=voro(p*420.); gCol=mix(vec3(.20,.032,.022),vec3(.34,.075,.048),n); gCol=mix(gCol,vec3(.50,.20,.14),(1.-smoothstep(0.,.13,v.y))*.38); gRough=.20; gCoat=1.; gH=n*.0012+smoothstep(0.,.2,v.y)*.00022; }
      else if(uK==5){ gCol=mix(vec3(.10,.17,.03),vec3(.27,.36,.08),n); gCol=mix(gCol,vec3(.55,.40,.22),ves2*.3); gRough=.18; gCoat=1.; gH=n*.001; }
      else if(uK==6){ gCol=mix(vec3(.78,.50,.41),vec3(.92,.74,.63),n); gCol=mix(gCol,vec3(.66,.30,.26),smoothstep(.5,.75,fbm(p*13.))*.4); gCol=mix(gCol,vec3(.55,.09,.10),ves*.55+ves2*.22); gRough=.27; gCoat=.9; gH=n*.0022+vn(p*vec3(90.,30.,90.))*.0012; }
      else if(uK==7){ gCol=mix(vec3(.20,.028,.05),vec3(.35,.065,.085),n); gCol*=.9+.2*f; gRough=.27; gCoat=.85; gH=n*.0016; }
      else if(uK==8){ vec3 v=voro(p*230.); gCol=mix(vec3(.76,.48,.34),vec3(.90,.71,.54),v.x*.6+n*.5); gCol=mix(gCol,vec3(.58,.24,.18),(1.-smoothstep(0.,.14,v.y))*.45); gRough=.34; gCoat=.7; gH=(1.-v.x)*.0022; }
      else if(uK==9){ gCol=mix(vec3(.27,.060,.036),vec3(.43,.125,.075),n); gCol=mix(gCol,vec3(.90,.76,.60),smoothstep(.022,.036,abs(p.z)*.0+ (abs(p.z)<.040? .040-abs(p.z)+.012*n:0.))*.85); gRough=.22; gCoat=1.; gH=n*.0009; }
      else if(uK==10){ gCol=mix(vec3(.84,.62,.44),vec3(.93,.82,.66),n); gCol=mix(gCol,vec3(.60,.16,.15),ves*.4+ves2*.2); gRough=.22; gCoat=1.; gH=n*.0012; }
      else if(uK==11){ gCol=mix(vec3(.76,.42,.35),vec3(.91,.67,.57),n); gCol=mix(gCol,vec3(.66,.44,.34),smoothstep(.5,.7,fbm(p*11.+6.))*.45); gCol=mix(gCol,vec3(.56,.08,.09),ves2*.42+ves*.35); gCol*=1.-.35*occ; gRough=.22; gCoat=1.; gH=n*.0010+f*.0002; }
      else if(uK==12){ gCol=mix(vec3(.55,.40,.29),vec3(.80,.63,.49),n); gCol=mix(gCol,vec3(.42,.40,.27),smoothstep(.5,.72,fbm(p*10.))*.5); gCol=mix(gCol,vec3(.50,.10,.10),ves2*.32+ves*.25); gCol*=1.-.45*occ; gRough=.27; gCoat=.9; gH=n*.0014; }
      else if(uK==13){ float a=atan(p.z*sign(p.z)-.036,p.y-.612); float fi=vn(vec3(a*26.,p.x*18.,1.)), fo=vn(vec3(a*9.,p.x*7.,4.)); gCol=mix(vec3(.42,.06,.055),vec3(.68,.20,.165),fi*.5+fo*.5); gCol=mix(gCol,vec3(.90,.78,.70),smoothstep(.62,.85,fo)*.5+smoothstep(.72,.8,n)*.4); gRough=.30; gCoat=.75; gH=fi*.0012+fo*.001; }
      else if(uK==14){ vec3 v=voro(p*46.+n*1.3); gCol=mix(vec3(.88,.77,.66),vec3(.96,.91,.83),.4*v.x+.7*n); gCol=mix(gCol,vec3(.80,.54,.45),(1.-smoothstep(0.,.10,v.y))*.30+ves2*.22); gRough=.42; gCoat=.4; gH=smoothstep(0.,.5,v.y)*.0011+n*.0014; }
      else if(uK==15){ vec3 v=voro(p*620.); gCol=mix(vec3(.66,.28,.27),vec3(.85,.53,.49),n); gCol=mix(gCol,vec3(.92,.72,.66),smoothstep(.5,.1,v.x)*.4); gRough=.34; gCoat=.7; gH=(1.-v.x)*.0008; }
      else if(uK==16){ gCol=mix(vec3(.76,.52,.47),vec3(.93,.78,.71),n); gCol=mix(gCol,vec3(.55,.12,.13),smoothstep(.15,.6,occ)*.65+ves2*.35); gRough=.22; gCoat=1.; gH=n*.0004; }
      else if(uK==17){ float r=length(p.xy-vec2(.5995,.5575)); float fz=smoothstep(.0610,.0625,p.z); gCol=mix(vec3(.90,.86,.82),vec3(.16,.09,.05),fz*(1.-smoothstep(.0058,.0064,r))); gCol=mix(gCol,vec3(.01),fz*(1.-smoothstep(.0028,.0034,r))); gCol=mix(gCol,vec3(.7,.15,.12),ves2*.3*(1.-fz)); gRough=.08; gCoat=1.; }
      else if(uK==18){ vec2 q=(vec2(p.y,p.z)-vec2(.475,0.))/vec2(.155,.130); float r=length(q), a=atan(q.y,q.x); float fi=vn(vec3(a*34.,r*3.,2.)); float ten=1.-smoothstep(.40,.60,r+.12*sin(a*3.)+.10*(fi-.5)); gCol=mix(mix(vec3(.44,.075,.065),vec3(.66,.20,.17),fi),mix(vec3(.80,.72,.68),vec3(.95,.90,.86),fi),ten); gRough=.28; gCoat=.9; gH=fi*.0014; }
      else if(uK==19){ gCol=mix(vec3(.62,.045,.035),vec3(.80,.13,.09),n); gRough=.30; gCoat=.8; }
      else if(uK==20){ gCol=mix(vec3(.085,.10,.30),vec3(.20,.22,.48),n); gRough=.30; gCoat=.8; }
      else if(uK==21){ gCol=vec3(.93,.84,.64)*(.9+.15*f); gRough=.35; gCoat=.6; }
      else if(uK==24){ gCol=mix(vec3(.62,.25,.22),vec3(.80,.48,.41),vn(vec3(p.x*30.,p.y*400.,p.z*400.))); gRough=.32; gCoat=.7; gH=n*.001; }
      else { vec3 v=voro(p*44.+.8*n); vec3 v2=voro(p*120.+n); float web=max(1.-smoothstep(.05,.24,v.y+.12*(n-.5)),(1.-smoothstep(.03,.20,v2.y))*.80); float e=smoothstep(-.03,-.055,p.x)*smoothstep(-.268,-.235,p.x); if(web*e<.26+.16*n) discard; gCol=mix(vec3(.90,.78,.66),vec3(.98,.93,.86),n); gCol=mix(gCol,vec3(.62,.12,.12),ves*.4); gRough=.36; gCoat=.5; gH=web*.0012; }
      `,
  });
}

// 阴影用：只带开膛形变
export function depthMat(uOpen) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => { s.uniforms.uOpen = uOpen; s.uniforms.uClip = shared.uClip; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;\n' + OPEN).replace('#include <begin_vertex>', 'vec3 pp=position,nn=normal; openBelly(pp,nn); vec3 transformed=pp; vWp=(modelMatrix*vec4(pp,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform vec4 uClip;').replace('#include <map_fragment>', 'if(uClip.w!=0.&&dot(uClip.xyz,vWp)+uClip.w<0.) discard;'); };
  m.customProgramCacheKey = () => 'openDepth'; return m;
}

// ---------------------------------------------------------------- 宰坊器物
const PK = { bench: 0, timber: 1, timberV: 2, floor: 3, wall: 4, iron: 5, steel: 6, handle: 7, brass: 8, bamboo: 9, weave: 10, celadon: 11, clay: 12, cloth: 13, log: 14, whet: 15, staves: 16, garlic: 17, chili: 18 };
const cache = new Map();
export function propMaterial(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const metal = { iron: .85, steel: 1, brass: 1 }[kind] || 0; const u = baseU(); u.uK = { value: PK[kind] };
  const m = new THREE.MeshPhysicalMaterial({ metalness: metal, clearcoat: 1, clearcoatRoughness: .3, envMapIntensity: metal ? 1.6 : 1 }); 
  patch(m, { key: 'prop' + kind, uniforms: u, fpars: /* glsl */`const int uK=${PK[kind]};
      vec3 wood(vec3 p, out float h, out float r, float dark){  // p.x 顺纹
        vec3 q=p*vec3(1.1,9.,9.); q.yz+=.55*vec2(fbm2(p*vec3(2.2,5.,5.)),fbm2(p*vec3(2.6,6.,6.)+7.)); float ring=length(q.yz-vec2(.4,-3.1)); float g=fract(ring*1.9+.5*fbm2(p*vec3(1.6,7.,7.)));
        g=smoothstep(0.,.75,g)*smoothstep(1.,.86,g); float fw=max(length(fwidth(p.yz)),1e-6); float k1=clamp(1.3-fw*420.,0.,1.), k2=clamp(1.3-fw*130.,0.,1.); float fi=mix(.5,vn(p*vec3(34.,420.,420.)+vec3(vn(p*60.)*2.,0.,0.)),k1), fo=mix(.5,vn(p*vec3(13.,130.,130.)+vec3(vn(p*22.)*1.6,0.,0.)),k2); float crack=smoothstep(.78,.90,vn(p*vec3(3.2,62.,62.)+3.))*smoothstep(.45,.7,fbm2(p*4.));
        vec3 c=mix(vec3(.080,.054,.037),vec3(.205,.146,.098),g*.45+fo*.55); c*=.70+.55*fi; c*=.80+.36*fbm(p*vec3(3.,6.,6.)+9.); c*=1.-.45*smoothstep(.70,.86,vn(p*vec3(70.,520.,520.)))*k1; c=mix(c,vec3(.018,.011,.008),crack*.9); c*=dark; h=(fi*.0010+fo*.0014+g*.0010-crack*.0045); r=.62-.10*g; return c; }`,
    fcolor: /* glsl */`
      vec3 p=vP; gAO=1.; float n=fbm(p*9.), f=vn(p*300.);
      if(uK==0){ float h,r; vec3 c=wood(p,h,r,1.12); if(vN0.y>.5){ // 案面：刀痕、油渍、血水
            float k=0.; for(int i=0;i<4;i++){ float a=float(i)*1.27+.35; vec2 u=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz; u.y+=.012*sin(u.x*3.+float(i)); float id=floor(u.y*42.); float w=h31(vec3(id,float(i),2.)); float seg=smoothstep(.60,.80,vn(vec3(u.x*5.+w*40.,id,float(i)))); float ln=abs(fract(u.y*42.)-.2-.6*w); float fwu=fwidth(u.y*42.); k=max(k,seg*step(.55,w)*(1.-smoothstep(.02,.045+fwu,ln))*min(1.,.05/max(fwu,.05))); }
            float mid=1.-smoothstep(.25,1.05,length(p.xz*vec2(1.,1.9))); c*=1.-.55*k*(.2+.8*mid);
            float st=smoothstep(.40,.74,fbm(p*vec3(3.6,1.,4.4)+3.)+.20*mid); c=mix(c,vec3(.070,.013,.010),st*.55*mid); float oil=smoothstep(.35,.7,fbm(p*vec3(2.4,1.,3.)+11.)); r=mix(r,.24,max(oil*.6,st*mid)); gCoat=.35*max(oil*mid,st*mid); }
          else { c*=.8; } gCol=c; gH=h; gRough=r; }
      else if(uK==1||uK==2||uK==14||uK==16||uK==7){ float h,r; vec3 q=uK==1?p:(uK==7?p.yxz*vec3(1.,2.,2.):p.yxz); vec3 c;
          if(uK==14&&abs(vN0.y)>.6){ float rr=length(p.xz+.02*vec2(n,-n)); float g=fract(rr*70.+n*1.4); c=mix(vec3(.12,.07,.04),vec3(.30,.19,.11),g); float ck=smoothstep(.86,.95,vn(vec3(atan(p.x,p.z)*7.,rr*3.,1.))); c=mix(c,vec3(.02),ck); h=g*.001-ck*.004; r=.7; }
          else if(uK==16){ float a=atan(p.x,p.z)*22./6.2832; float e=abs(fract(a)-.5); c=wood(q+vec3(floor(a)*1.7),h,r,1.25); c*=1.-.75*smoothstep(.45,.49,e); h-=smoothstep(.45,.5,e)*.004; }
          else c=wood(q,h,r,uK==7?.72:.92); if(uK==7){ r=.34; gCoat=.5; } gCol=c; gH=h; gRough=r; gCoat=max(gCoat,.0); }
      else if(uK==3){ vec2 g=vec2(p.x,p.y); g.x+=.5*floor(g.y/.62); g/=vec2(.92,.62); vec2 id=floor(g), e=abs(fract(g)-.5); float ed=max(e.x*1.0,e.y*1.)+.010*(n-.5); float j=smoothstep(.478,.494,ed); float w=h31(vec3(id,1.)); float st=fbm(p*vec3(5.,5.,5.)+w*9.); vec3 c=mix(vec3(.050,.055,.058),vec3(.125,.128,.124),st*.8+w*.3); c*=.8+.4*fbm(p*60.); c=mix(c,vec3(.018,.017,.015),j);
          float wet=smoothstep(.46,.62,fbm(p*1.7+4.)); gCol=c*(1.-.35*wet); gRough=mix(.82,.18,wet*(1.-j)); gH=st*.004-j*.010+fbm(p*60.)*.0016*(1.-wet); gCoat=wet*.5*(1.-j); }
      else if(uK==4){ float hy=p.y+2.7; float lo=1.-smoothstep(.98,1.0,hy+.02*n); vec3 c; float h;
          vec3 pl=mix(vec3(.135,.128,.112),vec3(.235,.222,.190),fbm(p*2.6)); pl=mix(pl,vec3(.075,.066,.055),smoothstep(.52,.78,fbm(p*1.3+6.))*.8); pl*=.86+.25*fbm(p*36.); float ck=smoothstep(.012,.0,abs(fbm(p*3.1+2.)-.5))*smoothstep(.5,.6,fbm(p*1.9)); pl=mix(pl,vec3(.03),ck*.7);
          vec2 b=vec2(p.x,hy)/vec2(.30,.078); b.x+=.5*mod(floor(b.y),2.); vec2 e=abs(fract(b)-.5); float w=h31(vec3(floor(b),3.)); float j=max(smoothstep(.470,.488,e.x),smoothstep(.41,.46,e.y)); vec3 br=mix(vec3(.060,.064,.068),vec3(.125,.128,.128),w*.6+n*.5)*(.75+.5*fbm(p*50.)); br=mix(br,vec3(.13,.12,.10)*.8,j);
          c=mix(pl,br,lo); h=mix(fbm(p*14.)*.006-ck*.004,-j*.008+n*.003,lo); gCol=c; gH=h; gRough=.92; }
      else if(uK==5){ gCol=mix(vec3(.10,.095,.09),vec3(.22,.13,.08),smoothstep(.45,.7,fbm(p*90.))); gRough=.55; gH=n*.0004; }
      else if(uK==6){ float s=vn(vec3(p.x*30.,p.y*30.,3.)+vec3(0.,vn(vec3(p.x*8.,1.,1.))*4.,0.)); float br=vn(vec3(p.x*26.,p.y*2600.,1.)); float bk=smoothstep(.0,.05,p.y+.004*(n-.5)); gCol=mix(vec3(.72,.73,.74),vec3(.17,.17,.175),bk*.42*step(-.008,p.y)); gCol*=.86+.22*br; gRough=mix(.16,.46,bk)+.10*s; gCoat=0.; gH=br*.00002; }
      else if(uK==8){ gCol=vec3(.62,.42,.17)*(.7+.4*n); gRough=.36; }
      else if(uK==9){ gCol=mix(vec3(.23,.15,.065),vec3(.40,.29,.14),vn(p*vec3(200.,200.,200.))); gRough=.6; }
      else if(uK==10){ vec2 w=p.xz*62.; float a=sin(w.x+3.1416*floor(w.y/3.1416)), b=sin(w.y); float o=step(0.,sin(w.x*.5)*sin(w.y*.5)); float s=o>.5?abs(sin(w.x)):abs(sin(w.y)); gCol=mix(vec3(.10,.065,.028),vec3(.42,.31,.16),smoothstep(.0,.6,s))*(.75+.4*f); gRough=.62; gH=s*.0022; }
      else if(uK==11){ gCol=mix(vec3(.30,.42,.37),vec3(.46,.57,.50),n); float ck=smoothstep(.06,.0,voro(p*62.).y); gCol=mix(gCol,vec3(.16,.19,.15),ck*.5); gRough=.16; gCoat=1.; }
      else if(uK==12){ gCol=mix(vec3(.055,.032,.022),vec3(.13,.075,.042),n)*(.8+.3*vn(vec3(1.,p.y*160.,1.))); gRough=.34; gCoat=.5; gH=vn(vec3(1.,p.y*160.,1.))*.0012; }
      else if(uK==13){ gCol=vec3(.24,.055,.045)*(.7+.5*vn(p*vec3(700.,700.,700.))); gRough=.95; }
      else if(uK==15){ gCol=vec3(.17,.18,.185)*(.8+.4*n); gRough=.75; }
      else if(uK==17){ float a=abs(sin(atan(p.x,p.z)*4.)); gCol=mix(vec3(.50,.42,.36),vec3(.62,.56,.48),a)*(.8+.3*n); gRough=.6; gH=a*.002; }
      else { gCol=mix(vec3(.20,.015,.012),vec3(.38,.040,.022),n); gRough=.24; gCoat=1.; }` });
  cache.set(kind, m); return m;
}
