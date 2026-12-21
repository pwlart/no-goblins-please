// WebGL2 renderer: instanced primitives, moon shadow map, a cube shadow map around the skull's eyes,
// ray-marched fog, rain, particles, bloom. No textures and no models are loaded.
const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], len: a => Math.hypot(a[0], a[1], a[2]),
  norm(a) { const l = V.len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
};
const Q = {
  axis(x, y, z, a) { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; },
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  rot(q, v) { const c = V.cross(q, v), t = V.mul(c, 2), d = V.cross(q, t); return [v[0] + q[3] * t[0] + d[0], v[1] + q[3] * t[1] + d[1], v[2] + q[3] * t[2] + d[2]]; },
  fromY(d) { const c = [d[2], 0, -d[0]], w = 1 + d[1]; if (w < 1e-4) return [1, 0, 0, 0]; const l = Math.hypot(c[0], c[2], w); return [c[0] / l, 0, c[2] / l, w / l]; },
};
const M = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  persp(fy, as, n, f) { const t = 1 / Math.tan(fy / 2); return [t / as, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; },
  ortho(w, h, n, f) { return [1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]; },
  look(e, t, u) { const z = V.norm(V.sub(e, t)), x = V.norm(V.cross(u, z)), y = V.cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]; },
};
const BOX = 0, SPH = 1, CYL = 2, BELL = 3, TOR = 4;
const NL = 10, FAR = 160, RNG = 15;

function Renderer(canvas, tier) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float'); gl.getExtension('OES_texture_float_linear');

  const LIB = `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.55+vn(p*2.1+3.)*.28+vn(p*4.3+7.)*.17;}
float roof(vec2 p){return smoothstep(60.,64.,p.x)*(1.-smoothstep(151.,153.,p.x))*(1.-smoothstep(1.2,2.2,p.y));}`;
  const LIGHT = `
uniform highp sampler2DShadow uSM;uniform highp samplerCubeShadow uCM;uniform mat4 uSVP;
uniform vec3 uSk,uSkC,uSkD,uMoonD,uMoonC;uniform vec4 uLP[${NL}];uniform vec3 uLC[${NL}];uniform float uFlash,uDawn,uT;
float cubeRef(vec3 d,float bias){vec3 a=abs(d);float m=max(a.x,max(a.y,a.z))-bias;return .5+.5*((${RNG}.+.06)/(${RNG}.-.06)-2.*${RNG}.*.06/(${RNG}.-.06)/m);}
float moonSh(vec3 p){vec4 q=uSVP*vec4(p,1);vec3 s=q.xyz*.5+.5;if(any(greaterThan(abs(s-.5),vec3(.499))))return 1.;return texture(uSM,vec3(s.xy,s.z));}
float cone(vec3 d){return .3+1.9*smoothstep(.72,.97,dot(d,uSkD));}`;

  const vsInst = `#version 300 es
precision highp float;
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec3 aO;
layout(location=3)in vec4 i0;layout(location=4)in vec4 i1;layout(location=5)in vec4 i2;layout(location=6)in vec4 i3;
uniform int uMesh;uniform mat4 uVP;uniform float uT;
out vec3 vP,vN,vL,vC;flat out vec2 vM;
vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){vec3 s=i2.xyz,p,n;
if(uMesh==0){vec3 h=s*.5;float b=min(i2.w,min(h.x,min(h.y,h.z))*.95);p=aP*(h-b)+aO*b;n=aN;}
else if(uMesh==2){float r=mix(1.,i2.w,aP.y+.5);p=vec3(aP.x*r,aP.y,aP.z*r)*s;n=aN.y==0.?normalize(vec3(aN.x/s.x,(1.-i2.w)*.5/s.y,aN.z/s.z)):aN;}
else if(uMesh==4){p=(aP+aO*i2.w)*s;n=normalize(aO/s);}
else{p=aP*s;n=normalize(aN/s);}
vL=p;p=rot(i1,p)+i0.xyz;
if(i0.w==7.){float k=aP.y+.5;p.x+=k*k*s.y*(.25*sin(uT*1.7+p.x*.8)+.12*sin(uT*4.1+p.x*2.3+p.z));}
vP=p;vN=rot(i1,n);vC=i3.rgb;vM=vec2(i0.w,i3.w);gl_Position=uVP*vec4(p,1);}`;

  const fsMain = `#version 300 es
precision highp float;precision highp int;
in vec3 vP,vN,vL,vC;flat in vec2 vM;out vec4 o;
uniform vec3 uEye;uniform float uWet;
${LIB}${LIGHT}
void main(){int m=int(vM.x+.5);vec3 N=normalize(vN),E=normalize(uEye-vP),al=vC;float ro=.75,me=0.,hh=0.;
vec3 q=(m==3||m==4)?vL*3.:vP;float n=fbm(q*2.3),n2=vn(q*9.);
float wet=uWet*(1.-roof(vP.xy));
if(m==1||m==2){hh=n*.05+n2*.02;al*=.55+.75*n;al=mix(al,al*vec3(.75,.85,1.15),vn(vP*.5));
 float moss=smoothstep(.35,.8,N.y)*smoothstep(.42,.62,vn(vP*1.4+5.))+smoothstep(.62,.8,vn(vP*.9+9.))*.35;
 al=mix(al,vec3(.06,.11,.045)*(.6+n2),moss*.75);ro=mix(.8,.28,wet*(1.-moss*.6));
 float pud=wet*smoothstep(.9,.99,N.y)*smoothstep(.5,.62,vn(vP*vec3(.7,1.,1.1)));ro=mix(ro,.07,pud);al*=1.-.45*pud;hh*=1.-pud;
 hh+=pud*.006*sin(vn(vP*vec3(7.,1.,7.)+uT*3.)*20.);}
else if(m==3){hh=n*.02;al*=.7+.45*n;ro=.45;}
else if(m==4){hh=n2*.012;al*=.55+.7*n;al=mix(al,vec3(.22,.08,.03),smoothstep(.52,.75,n)*.6);ro=.32;me=.6;}
else if(m==6){float g=vn(vec3(vL.x*14.,vL.y*2.,vL.z*14.));hh=g*.02;al*=.5+.8*g;ro=mix(.8,.4,wet);}
else if(m==7){al*=.5+.9*clamp(vL.y*2.+.5,0.,1.);}
else if(m==8){al*=.8+.3*n;ro=.5;}
if(hh!=0.){vec3 dx=dFdx(vP),dy=dFdy(vP);float hx=dFdx(hh),hy=dFdy(hh);vec3 r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);N=normalize(abs(det)*N-sign(det)*(hx*r1+hy*r2)*.8);}
if(dot(N,E)<0.&&m!=7)N=-N;
float in_=roof(vP.xy);
vec3 amb=mix(vec3(.04,.045,.07),vec3(.07,.105,.19),N.y*.5+.5)*mix(1.,.16,in_);
amb+=mix(vec3(0),vec3(.42,.28,.26),uDawn)*(1.-in_)+uFlash*vec3(.5,.6,.9)*(1.-in_)*(.4+.6*max(0.,dot(N,normalize(vec3(.4,.6,.5)))));
vec3 c=al*amb;float a2=ro*ro;
#define LIT(L,C) {vec3 H=normalize(L+E);float nl=max(dot(N,L),0.),nh=max(dot(N,H),0.),d=nh*nh*(a2*a2-1.)+1.;float sp=a2*a2/(d*d)*.09*(1.+3.*me+8.*pow(1.-max(dot(H,E),0.),5.));c+=(al*(1.-me*.4)+mix(vec3(1),al*3.,me)*min(sp,2.5))*nl*(C);}
{float s=0.;vec3 b=vP+N*.06;vec3 u=vec3(.05,0,0),w=vec3(0,.03,.04);s=moonSh(b+u)+moonSh(b-u)+moonSh(b+w)+moonSh(b-w);s*=.25*(1.-in_*step(vP.z,-5.2));LIT(uMoonD,uMoonC*s)}
{vec3 d=uSk-vP;float D=length(d);vec3 L=d/D;if(D<${RNG}.){vec3 t=normalize(cross(L,vec3(.3,1.,.2)))*.045,b=cross(L,t);vec3 p=-d+N*.05;float R=cubeRef(p,.05);
 float s=(texture(uCM,vec4(p+t,R))+texture(uCM,vec4(p-t,R))+texture(uCM,vec4(p+b,R))+texture(uCM,vec4(p-b,R)))*.25;
 float f=1.-D/${RNG}.;vec3 C=uSkC*cone(-L)*f*f/(D*D*.2+.95);LIT(L,C*s)}}
for(int i=0;i<${NL};i++){if(uLP[i].w<=0.)continue;vec3 d=uLP[i].xyz-vP;float D=length(d),f=1.-D/uLP[i].w;if(f>0.){vec3 L=d/D;vec3 C=uLC[i]*f*f/(D*D*.5+.25);LIT(L,C)}}
float rim=pow(1.-max(dot(N,E),0.),3.);if(m==3||m==8||m==4)c+=al*rim*vec3(.25,.35,.6)*mix(1.,.3,in_);
if(m==5)c=vC*vM.y;else c+=vC*vM.y;
float z=max(0.,-vP.z-7.);float fg=1.-exp(-z*.03);
c=mix(c,mix(vec3(.022,.036,.075),vec3(.4,.22,.2),uDawn)+uFlash*vec3(.1,.13,.2),fg*(m==5?.3:1.));
o=vec4(c,1);}`;

  const FS = `#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,1.,1.);}`;
  const fsSky = `#version 300 es
precision highp float;out vec4 o;uniform mat4 uIVP;uniform vec2 uRes;uniform vec3 uEye;uniform float uT,uFlash,uDawn;${LIB}
void main(){vec4 q=uIVP*vec4(gl_FragCoord.xy/uRes*2.-1.,1.,1.);vec3 d=normalize(q.xyz/q.w-uEye);
float h=clamp(d.y*1.6+.12,0.,1.);vec3 c=mix(vec3(.04,.065,.125),vec3(.006,.01,.03),sqrt(h));
vec3 md=normalize(vec3(-.26,.17,-1.));float mm=dot(d,md);
vec3 g=floor(d*170.);float st=h3(g);c+=step(.99,st)*smoothstep(.22,.0,length(fract(d*170.)-.5))*2.5*vec3(.6,.7,1.)*(.4+.6*sin(uT*2.+st*4000.))*h*1.6;
float r=acos(min(mm,1.));float cr=1.-smoothstep(.052,.0545,r);float mt=fbm(d*42.);
c=mix(c,vec3(1.5,1.55,1.45)*(.55+.7*mt),cr);c+=vec3(.25,.33,.5)*(exp(-r*9.)*.55+exp(-r*30.)*.5);
vec3 cp=vec3(d.x*4.+uEye.x*.004+uT*.012,d.y*9.,uT*.01);float cl=smoothstep(.42,.75,fbm(cp*1.3)+.12*fbm(cp*5.));
vec3 cc=mix(vec3(.018,.026,.05),vec3(.2,.26,.4),exp(-r*5.)*(1.-cl*.6))+uFlash*vec3(.7,.8,1.2)*(.3+cl);
c=mix(c,cc,cl*.88);
c=mix(c,mix(vec3(.95,.4,.2),vec3(.16,.2,.4),smoothstep(-.05,.45,d.y))*(1.-.35*cl)+vec3(1.6,.8,.3)*exp(-r*7.),uDawn);
o=vec4(c,1);}`;

  const vsPart = `#version 300 es
precision highp float;layout(location=0)in vec4 a;layout(location=1)in vec4 b;uniform mat4 uVP;uniform vec3 uR,uU;out vec2 u;out vec4 c;
void main(){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;u=k;c=b;gl_Position=uVP*vec4(a.xyz+(uR*k.x+uU*k.y)*a.w,1);}`;
  const fsPart = `#version 300 es
precision highp float;in vec2 u;in vec4 c;out vec4 o;void main(){float r=dot(u,u);if(r>1.)discard;float a=(1.-r)*(1.-r);o=vec4(c.rgb*a,max(c.a,0.)*a);}`;
  const vsRain = `#version 300 es
precision highp float;uniform mat4 uVP;uniform vec3 uC,uSk,uSkC;uniform vec4 uLP[${NL}];uniform vec3 uLC[${NL}];uniform float uT,uFlash,uRain;uniform vec4 uRing;out vec4 c;${LIB}
void main(){float i=float(gl_InstanceID);vec3 r=vec3(h3(vec3(i,1.,3.)),h3(vec3(i,7.,2.)),h3(vec3(i,4.,9.)));vec3 B=vec3(34.,20.,13.);
vec3 p=r*B;p.y-=uT*(17.+6.*r.z);p.x-=uT*3.;p=mod(p-uC,B)-B*.5+uC;p.z=r.z*13.-8.5;
vec2 rd=p.xy-uRing.xy;float rl=length(rd);p.xy+=rd/max(rl,.1)*exp(-pow((rl-uRing.z)*1.2,2.))*uRing.w*1.4;
vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1);vec3 q=p+vec3(.13,.8,0)*k.y*(.5+.5*r.x)+vec3(.013*(k.x-.5),0,0);
vec3 l=vec3(.07,.09,.13)+uFlash*.6;vec3 d=uSk-p;l+=uSkC*.09/(dot(d,d)*.3+.4);
for(int j=0;j<${NL};j++){if(uLP[j].w<=0.)continue;d=uLP[j].xyz-p;l+=uLC[j]*.06/(dot(d,d)+.5);}
c=vec4(l*(1.-k.y*.7)*uRain,0.);gl_Position=uVP*vec4(q,1);if(roof(p.xy)>.01||(p.x>62.&&p.x<152.&&p.y<4.))gl_Position=vec4(2,2,2,1);}`;
  const fsRain = `#version 300 es
precision mediump float;in vec4 c;out vec4 o;void main(){o=c;}`;

  const fsVol = `#version 300 es
precision highp float;out vec4 o;uniform sampler2D uD;uniform mat4 uIVP;uniform vec2 uRes;uniform vec3 uEye;uniform vec4 uRing;uniform float uSt;${LIB}${LIGHT}
void main(){vec2 u=gl_FragCoord.xy/uRes;float dz=texture(uD,u).r;vec4 q=uIVP*vec4(u*2.-1.,dz*2.-1.,1.);vec3 w=q.xyz/q.w,d=w-uEye;float L=length(d);d/=L;
float a=(4.5-uEye.z)/d.z,b=min(L,(-9.-uEye.z)/d.z);vec3 S=vec3(0);float T=1.;
if(b>a){float n=uSt,st=(b-a)/n;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
for(float i=0.;i<n;i++){vec3 p=uEye+d*(a+(i+j)*st);float ro=roof(p.xy);
float hg=mix(.5+1.3*exp(-max(p.y-(p.x>155.?16.:0.),0.)*.8),1.2+1.2*exp(-(p.y+5.)*.7),ro);
float de=.021*hg*(.35+1.3*vn(p*vec3(.55,.9,.55)+vec3(-uT*.35,0,uT*.1)));
float rr=length(p.xy-uRing.xy)-uRing.z;float rg=exp(-rr*rr*3.)*uRing.w;de+=rg*.16;
vec3 l=mix(vec3(.022,.032,.062),vec3(.01,.012,.02),ro)+uDawn*vec3(.2,.1,.07)*(1.-ro)+uFlash*vec3(.35,.4,.6)*(1.-ro);
l+=uMoonC*moonSh(p)*mix(.1,.42,ro);
vec3 v=p-uSk;float D=length(v);if(D<${RNG}.){float f=1.-D/${RNG}.;l+=uSkC*cone(v/D)*f*f/(D*D*.35+.9)*texture(uCM,vec4(v,cubeRef(v,.04)))*1.1;}
for(int k=0;k<${NL};k++){if(uLP[k].w<=0.)continue;v=uLP[k].xyz-p;float f=max(0.,1.-length(v)/uLP[k].w);l+=uLC[k]*f*f/(dot(v,v)*.8+.5)*.8;}
l+=rg*vec3(.9,.62,.3)*1.2;
float e=exp(-de*st);S+=T*(1.-e)*l;T*=e;}}
o=vec4(S,T);}`;
  const fsBlur = `#version 300 es
precision highp float;out vec4 o;uniform sampler2D uA;uniform vec2 uRes;void main(){vec2 u=gl_FragCoord.xy/uRes,p=1./uRes;vec4 c=vec4(0);for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++)c+=texture(uA,u+(vec2(x,y)-.5)*p);o=c/16.;}`;
  const fsDown = `#version 300 es
precision highp float;out vec4 o;uniform sampler2D uA;uniform vec2 uRes;uniform float uK;void main(){vec2 u=gl_FragCoord.xy/uRes,p=.5/uRes;vec3 c=texture(uA,u).rgb*4.;c+=texture(uA,u+p).rgb+texture(uA,u-p).rgb+texture(uA,u+vec2(p.x,-p.y)).rgb+texture(uA,u+vec2(-p.x,p.y)).rgb;c/=8.;if(uK>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(uK,uK*2.5,l);c=min(c,vec3(12.));}o=vec4(c,1);}`;
  const fsUp = `#version 300 es
precision highp float;out vec4 o;uniform sampler2D uA;uniform vec2 uRes;void main(){vec2 u=gl_FragCoord.xy/uRes,p=1./uRes;vec3 c=vec3(0);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture(uA,u+vec2(x,y)*p).rgb*float((2-abs(x))*(2-abs(y)));o=vec4(c/16.,1);}`;
  const fsFin = `#version 300 es
precision highp float;out vec4 o;uniform sampler2D uA,uB,uV;uniform vec2 uRes;uniform float uT,uDark;uniform vec4 uRingS;
vec3 tm(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 u=gl_FragCoord.xy/uRes,as=vec2(uRes.x/uRes.y,1.);vec2 d=(u-uRingS.xy)*as;float r=length(d),k=exp(-pow((r-uRingS.z)*16.,2.))*uRingS.w;u-=d/max(r,.01)*k*.028/as;
vec2 e=(u-.5)*(.0016+k*.006);vec4 v=texture(uV,u);vec3 c=vec3(texture(uA,u+e).r,texture(uA,u).g,texture(uA,u-e).b)*v.a+v.rgb;
c+=texture(uB,u).rgb*.16;c*=1.05*(1.-.62*dot((u-.5)*vec2(1.1,1.),(u-.5)*vec2(1.1,1.))*2.);
c=tm(c);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.12);c+=(fract(sin(dot(gl_FragCoord.xy+uT*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.028;
o=vec4(c*(1.-uDark),1);}`;

  function prog(v, f) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h) + s.slice(0, 200)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = [gl.getUniformLocation(p, a.name), a.type]; }
    return { p, u };
  }
  const UNIT = { uSM: 0, uCM: 1, uA: 2, uB: 3, uV: 4, uD: 5 };
  function use(P, U) {
    gl.useProgram(P.p);
    for (const k in P.u) {
      const [l, t] = P.u[k], v = U[k];
      if (k in UNIT) gl.uniform1i(l, UNIT[k]); else if (v === undefined) continue;
      else if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(l, false, v); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, v); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v); else if (t === gl.INT) gl.uniform1i(l, v); else gl.uniform1f(l, v);
    }
  }
  const P = { main: prog(vsInst, fsMain), dep: prog(vsInst, '#version 300 es\nprecision mediump float;void main(){}'), sky: prog(FS, fsSky), part: prog(vsPart, fsPart), rain: prog(vsRain, fsRain), vol: prog(FS, fsVol), blur: prog(FS, fsBlur), down: prog(FS, fsDown), up: prog(FS, fsUp), fin: prog(FS, fsFin) };

  // Meshes: position, normal, offset
  const meshes = [];
  function mesh(v, idx) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v.flat()), gl.STATIC_DRAW); const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); meshes.push({ b, e, n: idx.length }); }
  const grid = (nu, nv, f) => { const v = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) v.push(f(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, c = a + nu + 1; ix.push(a, a + 1, c, c, a + 1, c + 1); } return [v, ix]; };
  { // bevelled box: 8 corners x 3 face normals
    const v = [], ix = [], id = (c, a) => c * 3 + a; for (let c = 0; c < 8; c++) { const s = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1]; for (let a = 0; a < 3; a++) { const o = [0, 0, 0]; o[a] = s[a]; v.push([...s, ...o, ...o]); } ix.push(id(c, 0), id(c, 1), id(c, 2)); }
    for (let a = 0; a < 3; a++) { const u = 1 << (a + 1) % 3, w = 1 << (a + 2) % 3, A = 1 << a; for (const s of [0, A]) ix.push(id(s, a), id(s + u, a), id(s + w, a), id(s + w, a), id(s + u, a), id(s + u + w, a)); for (const i of [0, u]) for (const j of [0, w]) { const c = i + j, x = (a + 1) % 3, y = (a + 2) % 3; ix.push(id(c, x), id(c, y), id(c + A, x), id(c + A, x), id(c, y), id(c + A, y)); } }
    mesh(v, ix);
  }
  const TAU = Math.PI * 2;
  mesh(...grid(16, 10, (u, t) => { const a = u * TAU, b = (t - .5) * Math.PI, n = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; return [...n.map(x => x / 2), ...n, 0, 0, 0]; }));
  { const n = 12, [v, ix] = grid(n, 1, (u, t) => { const a = u * TAU; return [Math.cos(a) / 2, t - .5, Math.sin(a) / 2, Math.cos(a), 0, Math.sin(a), 0, 0, 0]; }); for (const s of [-1, 1]) { const c = v.length; v.push([0, s / 2, 0, 0, s, 0, 0, 0, 0]); for (let i = 0; i <= n; i++) { const a = i / n * TAU; v.push([Math.cos(a) / 2, s / 2, Math.sin(a) / 2, 0, s, 0, 0, 0, 0]); if (i) ix.push(c, c + i, c + i + 1); } } mesh(v, ix); }
  { const pr = [[.02, .5], [.14, .49], [.21, .43], [.24, .3], [.27, .08], [.32, -.15], [.4, -.34], [.5, -.46], [.5, -.5], [.44, -.5], [.36, -.34], [.26, -.1], [.18, .36], [.01, .42]]; mesh(...grid(24, pr.length - 1, (u, t) => { const i = Math.round(t * (pr.length - 1)), A = pr[Math.max(0, i - 1)], B = pr[Math.min(pr.length - 1, i + 1)], a = u * TAU, dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1; return [pr[i][0] * Math.cos(a), pr[i][1], pr[i][0] * Math.sin(a), -dy / l * Math.cos(a), dx / l, -dy / l * Math.sin(a), 0, 0, 0]; })); }
  mesh(...grid(20, 8, (u, t) => { const a = u * TAU, b = t * TAU, d = [Math.cos(a), 0, Math.sin(a)], n = [d[0] * Math.cos(b), Math.sin(b), d[2] * Math.cos(b)]; return [d[0] / 2, 0, d[2] / 2, ...n, ...n]; }));

  function vao(mi, buf) {
    const a = gl.createVertexArray(), m = meshes[mi]; gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(3 + i, 1); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.e); gl.bindVertexArray(null); return a;
  }
  const chunks = new Map(); let far = null;
  function setStatic(list) { // list of {m, d:[16 floats]}; near geometry goes into 8-unit chunks, the rest is one backdrop
    const g = new Map(); for (const o of list) { const k = o.d[2] < -12 ? 'far' : Math.floor(o.d[0] / 8); if (!g.has(k)) g.set(k, meshes.map(() => [])); g.get(k)[o.m].push(...o.d); }
    for (const [k, ms] of g) { const c = ms.map((a, i) => { if (!a.length) return null; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); return { v: vao(i, b), n: a.length / 16 }; }); if (k === 'far') far = c; else chunks.set(k, c); }
  }
  const dyn = meshes.map((_, i) => { const b = gl.createBuffer(); return { b, v: vao(i, b), n: 0 }; });
  const pb = gl.createBuffer(), pv = gl.createVertexArray(), ev = gl.createVertexArray();
  gl.bindVertexArray(pv); gl.bindBuffer(gl.ARRAY_BUFFER, pb); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
  function drawSet(Pg, set) { set.forEach((c, i) => { if (!c || !c.n) return; gl.uniform1i(Pg.u.uMesh[0], i); gl.bindVertexArray(c.v); gl.drawElementsInstanced(gl.TRIANGLES, meshes[i].n, gl.UNSIGNED_SHORT, 0, c.n); }); }
  function scene(Pg, x0, x1) { for (let k = Math.floor(x0 / 8); k <= Math.floor(x1 / 8); k++) if (chunks.has(k)) drawSet(Pg, chunks.get(k)); }

  const tex = (t, u) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); };
  function target(w, h, fmt = gl.RGBA16F) { const t = gl.createTexture(); tex(t, 7); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); const z = fmt === gl.DEPTH_COMPONENT24, fl = z ? gl.NEAREST : gl.LINEAR; for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, fl], [gl.TEXTURE_MAG_FILTER, fl], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, z ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; }
  const SMN = tier.shadow, sm = target(SMN, SMN, gl.DEPTH_COMPONENT24); tex(sm.t, 0);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const CMN = tier.cube, cm = gl.createTexture(), cf = []; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_CUBE_MAP, cm); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, gl.DEPTH_COMPONENT24, CMN, CMN);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (let i = 0; i < 6; i++) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, cm, 0); cf.push(f); }
  const FACE = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];

  let W = 0, H = 0, T = null;
  function resize(w, h) {
    if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h;
    if (T) { for (const t of [T.c, T.z, T.v, T.v2, ...T.b, ...T.u]) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); } gl.deleteRenderbuffer(T.rc); gl.deleteRenderbuffer(T.rz); gl.deleteFramebuffer(T.ms); }
    T = { c: target(w, h), z: target(w, h, gl.DEPTH_COMPONENT24), b: [], u: [] };
    const n = Math.min(tier.msaa, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)[0] || 0);
    T.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms);
    for (const [k, f, a] of [['rc', gl.RGBA16F, gl.COLOR_ATTACHMENT0], ['rz', gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { T[k] = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T[k]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, T[k]); }
    const q = tier.vol, vw = Math.ceil(w / q), vh = Math.ceil(h / q); T.v = target(vw, vh); T.v2 = target(vw, vh);
    for (let i = 1; i <= 6; i++) { const a = Math.max(2, w >> i), b = Math.max(2, h >> i); T.b.push(target(a, b)); T.u.push(target(a, b)); }
  }
  const pass = (Pg, t, U) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); const w = t ? t.w : W, h = t ? t.h : H; gl.viewport(0, 0, w, h); use(Pg, { ...U, uRes: [w, h] }); gl.bindVertexArray(ev); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  function inv(m) { const o = new Float32Array(16), a = m, s = []; const g = (i, j, k, l) => a[i] * a[j] - a[k] * a[l];
    s[0] = g(0, 5, 1, 4); s[1] = g(0, 6, 2, 4); s[2] = g(0, 7, 3, 4); s[3] = g(1, 6, 2, 5); s[4] = g(1, 7, 3, 5); s[5] = g(2, 7, 3, 6); s[6] = g(8, 13, 9, 12); s[7] = g(8, 14, 10, 12); s[8] = g(8, 15, 11, 12); s[9] = g(9, 14, 10, 13); s[10] = g(9, 15, 11, 13); s[11] = g(10, 15, 11, 14);
    const d = 1 / (s[0] * s[11] - s[1] * s[10] + s[2] * s[9] + s[3] * s[8] - s[4] * s[7] + s[5] * s[6]);
    o[0] = (a[5] * s[11] - a[6] * s[10] + a[7] * s[9]) * d; o[1] = (a[2] * s[10] - a[1] * s[11] - a[3] * s[9]) * d; o[2] = (a[13] * s[5] - a[14] * s[4] + a[15] * s[3]) * d; o[3] = (a[10] * s[4] - a[9] * s[5] - a[11] * s[3]) * d;
    o[4] = (a[6] * s[8] - a[4] * s[11] - a[7] * s[7]) * d; o[5] = (a[0] * s[11] - a[2] * s[8] + a[3] * s[7]) * d; o[6] = (a[14] * s[2] - a[12] * s[5] - a[15] * s[1]) * d; o[7] = (a[8] * s[5] - a[10] * s[2] + a[11] * s[1]) * d;
    o[8] = (a[4] * s[10] - a[5] * s[8] + a[7] * s[6]) * d; o[9] = (a[1] * s[8] - a[0] * s[10] - a[3] * s[6]) * d; o[10] = (a[12] * s[4] - a[13] * s[2] + a[15] * s[0]) * d; o[11] = (a[9] * s[2] - a[8] * s[4] - a[11] * s[0]) * d;
    o[12] = (a[5] * s[7] - a[4] * s[9] - a[6] * s[6]) * d; o[13] = (a[0] * s[9] - a[1] * s[7] + a[2] * s[6]) * d; o[14] = (a[13] * s[1] - a[12] * s[3] - a[14] * s[0]) * d; o[15] = (a[8] * s[3] - a[9] * s[1] + a[10] * s[0]) * d; return o; }

  // f: eye, at, lists (dynamic instances per mesh, `glow` = the part the skull light must not hit), parts, light data
  function frame(f) {
    const as = W / H, fov = f.fov, VP = M.mul(M.persp(fov, as, .5, FAR), M.look(f.eye, f.at, [0, 1, 0])), IVP = inv(VP);
    const hw = Math.tan(fov / 2) * f.eye[2] * as;
    const md = V.norm([-.35, .8, -.55]), sc = [f.at[0], f.at[1], -2];
    const SVP = M.mul(M.ortho(hw + 7, 15, 1, 70), M.look(V.add(sc, V.mul(md, 34)), sc, [0, 0, 1])), bias = 0.0005;
    const SB = new Float32Array(SVP); SB[14] -= bias * 2;
    const U = { uVP: VP, uIVP: IVP, uSVP: SB, uEye: f.eye, uT: f.t, uSk: f.sk, uSkC: f.skC, uSkD: f.skD, uMoonD: md, uMoonC: f.moon, uLP: f.lp, uLC: f.lc, uFlash: f.flash, uDawn: f.dawn, uWet: f.rain > 0 ? 1 : .4, uRing: f.ring, uRain: f.rain, uC: f.at, uSt: tier.steps, uDark: f.dark };
    dyn.forEach((d, i) => { d.n = f.lists[i].length / 16; if (!d.n) return; gl.bindBuffer(gl.ARRAY_BUFFER, d.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(f.lists[i]), gl.DYNAMIC_DRAW); });
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    // never sample the shadow maps while drawing into them
    gl.useProgram(P.dep.p); gl.viewport(0, 0, SMN, SMN); gl.bindFramebuffer(gl.FRAMEBUFFER, sm.f); gl.clear(gl.DEPTH_BUFFER_BIT); use(P.dep, { uVP: SVP, uT: f.t }); scene(P.dep, f.at[0] - hw - 9, f.at[0] + hw + 9); drawSet(P.dep, dyn);
    gl.viewport(0, 0, CMN, CMN); const pr = M.persp(Math.PI / 2, 1, .06, RNG);
    FACE.forEach(([d, u], i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, cf[i]); gl.clear(gl.DEPTH_BUFFER_BIT); use(P.dep, { uVP: M.mul(pr, M.look(f.sk, V.add(f.sk, d), u)), uT: f.t }); const L = f.sk[0]; scene(P.dep, d[0] > 0 ? L : L - 11, d[0] < 0 ? L : L + 11); drawSet(P.dep, dyn.map((x, j) => x.n ? { v: x.v, n: Math.min(x.n, f.cast[j]) } : null)); });

    tex(sm.t, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_CUBE_MAP, cm);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, 0, W, H); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    use(P.main, U); scene(P.main, f.at[0] - hw * 1.6 - 4, f.at[0] + hw * 1.6 + 4); drawSet(P.main, dyn); if (far) drawSet(P.main, far);
    use(P.sky, { ...U, uRes: [W, H] }); gl.depthMask(false); gl.bindVertexArray(ev); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (f.rain > 0) { use(P.rain, U); gl.bindVertexArray(ev); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, tier.rain); }
    const np = f.parts.length / 8; if (np) { const z = V.norm(V.sub(f.eye, f.at)), r = V.norm(V.cross([0, 1, 0], z)); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(f.parts), gl.DYNAMIC_DRAW); use(P.part, { uVP: VP, uR: r, uU: V.cross(z, r) }); gl.bindVertexArray(pv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, np); }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.c.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.z.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    tex(T.z.t, 5); pass(P.vol, T.v, U); tex(T.v.t, 2); pass(P.blur, T.v2, U);
    T.b.forEach((b, i) => { tex(i ? T.b[i - 1].t : T.c.t, 2); pass(P.down, b, { uK: i ? 0 : .9 }); });
    gl.blendFunc(gl.ONE, gl.ONE); for (let i = 5; i > 0; i--) { gl.enable(gl.BLEND); tex(T.b[i].t, 2); pass(P.up, T.b[i - 1], {}); } gl.disable(gl.BLEND);
    const s = v => { const a = VP, w = a[3] * v[0] + a[7] * v[1] + a[15]; return [(a[0] * v[0] + a[4] * v[1] + a[12]) / w * .5 + .5, (a[1] * v[0] + a[5] * v[1] + a[13]) / w * .5 + .5]; }, c = s(f.ring), e = s([f.ring[0], f.ring[1] + f.ring[2]]);
    tex(T.c.t, 2); tex(T.b[0].t, 3); tex(T.v2.t, 4); pass(P.fin, null, { ...U, uRingS: [c[0], c[1], Math.abs(e[1] - c[1]), f.ring[3]] });
  }
  return { gl, resize, frame, setStatic, size: () => [W, H] };
}
