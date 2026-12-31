// 共用 GLSL：噪声、开膛形变、肉的体纹理（皮 / 膘 / 瘦 / 筋膜 / 骨）
export const NOISE = /* glsl */`
float h31(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return vn(p)*.52+vn(p*2.03+7.1)*.27+vn(p*4.1+3.7)*.14+vn(p*8.2+1.3)*.07; }
float fbm2(vec3 p){ return vn(p)*.65+vn(p*2.1+5.)*.35; }
// F1,F2-F1,格子随机（预计算、可平铺）
uniform highp sampler3D uVoro;
vec3 voro(vec3 p){ vec3 t=textureLod(uVoro,p/16.,0.).rgb; return vec3(t.rg*1.275,t.b); }
`;

export const OPEN = /* glsl */`
uniform float uOpen;
// 开膛：腹壁绕侧壁铰链向外翻开（静止坐标系，z>=0 半身）
void openBelly(inout vec3 p, inout vec3 n){
  if(uOpen<=0.001) return;
  float wx = smoothstep(-.42,-.22,p.x)*(1.-smoothstep(-.02,.24,p.x));
  float hy=.475, hz=.150; float s=max(0., hy-p.y);
  float a = uOpen*wx*1.42*smoothstep(0.,.17,s);
  float c=cos(a), t=sin(a); vec2 q=vec2(p.y-hy,p.z-hz);
  if(p.y<hy){ p.y=hy+q.x*c+q.y*t; p.z=hz+q.y*c-q.x*t; n=vec3(n.x, n.y*c+n.z*t, n.z*c-n.y*t); }
}
`;

export const MEAT = /* glsl */`
// p 静止坐标(z>=0)；d 皮下深度；cd 到腔壁距离；bd 到骨距离（负=骨内）
float zoneBelly(vec3 p){ return smoothstep(-.36,-.27,p.x)*(1.-smoothstep(.13,.24,p.x))*(1.-smoothstep(.57,.63,p.y)); }
float zoneLoin(vec3 p){ return smoothstep(-.40,-.33,p.x)*(1.-smoothstep(.14,.24,p.x))*smoothstep(.59,.63,p.y); }
float fatDepth(vec3 p){
  float leg=smoothstep(.36,.24,p.y); float t=.0125;
  t=mix(t,.0195,zoneLoin(p)); t=mix(t,.018,smoothstep(.30,.40,p.x)*(1.-smoothstep(.5,.6,p.x)));
  t=mix(t,.0075,smoothstep(.54,.62,p.x)); t=mix(t,.0052,leg); t=mix(t,.0012,smoothstep(.19,.13,p.y));
  return t*(.80+.42*fbm2(p*19.)); }
vec3 cFat(vec3 p){ return mix(vec3(.90,.76,.66),vec3(.97,.89,.80),fbm2(p*60.)); }
vec4 meatTex(vec3 p, float d, float cd, float bd, vec3 nrm){   // rgb, 粗糙度
  float n1=fbm(p*34.), n2=vn(p*420.);
  if(bd<0.){                                                  // 骨：骨密质 + 松质骨红髓
    float rim=smoothstep(-.0034,-.0018,bd+.0010*(vn(p*260.)-.5));
    vec3 v=voro(p*520.); vec3 sp=mix(vec3(.42,.085,.06),vec3(.80,.52,.42),smoothstep(.02,.34,v.y));
    sp=mix(sp,vec3(.55,.16,.12),.35*n1); return vec4(mix(sp,vec3(.93,.84,.74),rim),.42);
  } else {
  float ft=fatDepth(p), zb=zoneBelly(p), zl=zoneLoin(p);
  float skinT=.0028-.0012*smoothstep(.25,.15,p.y);
  vec3 fat=cFat(p);
  // 瘦肉：肌束 + 肌间脂肪缝 + 大理石纹
  vec3 q=p*vec3(9.5,13.,14.5)+.95*vec3(fbm2(p*14.),fbm2(p*14.+4.),fbm2(p*14.+9.));
  vec3 v=voro(q); float sw=smoothstep(.36,.70,fbm2(p*23.+2.)); float seam=(1.-smoothstep(.010*sw,.012+.085*sw,v.y+.05*(n1-.5)))*(.25+.75*sw);
  vec3 v2=voro(p*vec3(40.,52.,52.)+n1); seam=max(seam,(1.-smoothstep(.0,.05,v2.y))*.38*smoothstep(.45,.65,fbm2(p*31.+8.)));
  float mb=smoothstep(.60,.78,fbm(p*vec3(95.,120.,120.)+n1*3.))*.62;
  float fas=voro(p*vec3(210.,240.,240.)).y;                    // 横断面上的肌束颗粒
  vec3 lean=mix(vec3(.37,.050,.045),vec3(.57,.125,.105),n1*.75+.35*v.z);
  lean*=.86+.20*smoothstep(0.,.35,fas)+.10*(n2-.5);
  // 通脊眼肉：一整块干净的圆眼
  vec2 e=(p.yz-vec2(.694,.054))/vec2(.0300,.0385); float eye=length(e)+.08*(n1-.5);
  float inEye=(1.-smoothstep(.93,1.,eye))*zl, ring=zl*smoothstep(.90,1.0,eye)*(1.-smoothstep(1.08,1.2,eye));
  seam=mix(seam,0.,inEye); seam=max(seam,ring); lean=mix(lean,lean*vec3(1.16,1.35,1.30)+vec3(.05,.03,.03),inEye);
  float fatty=max(seam,mb*(1.-.6*inEye));
  // 五花：皮—膘—瘦—膘—瘦—膘
  if(zb>.01){
    float T=max(d+cd,.012), t=clamp(d/T,0.,1.); t+=.085*(fbm(p*vec3(16.,22.,22.))-.5)+.03*(n1-.5);
    float k=0.; k=max(k,smoothstep(.27,.31,t)-smoothstep(.41,.45,t)); k=max(k,smoothstep(.565,.60,t)-smoothstep(.77,.81,t)); k=max(k,smoothstep(.885,.915,t));
    float thin=smoothstep(.40,.33,p.y); k*=1.-.55*thin*smoothstep(.45,.62,n1);
    fatty=mix(fatty,1.-k*(1.-.45*mb),zb); ft=mix(ft,.0042,zb);
  }
  float inFat=1.-smoothstep(ft-.0012,ft+.0012,d+.0016*(n1-.5));
  fatty=max(fatty,inFat);
  float memb=smoothstep(.0014,.0002,abs(d-ft*.55))*.25*inFat*(1.-zb);   // 膘里的一道筋膜
  vec3 c=mix(lean,fat,fatty); c=mix(c,vec3(.80,.58,.50),memb);
  c=mix(c,vec3(.90,.72,.64),smoothstep(.0022,.0004,bd)*.75);          // 骨膜
  c=mix(c,vec3(.86,.66,.50)*(.9+.2*n2),1.-smoothstep(skinT-.0004,skinT+.0004,d)); // 皮
  return vec4(c, mix(.34,.46,fatty)); }
}
`;
