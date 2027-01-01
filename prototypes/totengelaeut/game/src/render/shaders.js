// All GLSL of the game. Each shader is a readable string; shared parts are glued in front.
//
// Conventions: world units, y up, the camera looks along -z. Colours are linear and may exceed 1; the last pass tonemaps.
// Material numbers (instance float 3): 0 plain, 1 stone block (stone tile, own coordinates per block), 2 earth, 3 bone,
// 4 metal, 5 emissive, 6 wood, 7 grass, 8 wax/skin/cloth, 9 leaf, 10 textured model, 11 paving (slab tile, runs through
// in world coordinates), 12 masonry (stone tile, runs through in world coordinates), 13 torn cloth (uv.x along, uv.y across),
// 14 textured model of wax with a burning wick: the flame shines through it from inside; its emission says how brightly.
// 15 a small candle, a plain cylinder standing upright: the same, and its light flickers with the flame view.js puts on it.
// Textured models with a negative emission let only their warm texels glow (lit windows, lanterns).

export const LIGHTS = 10;   // point lights per picture
export const RANGE = 15;    // reach of the skull light and far plane of its cube shadow map
export const POOLS = 3;     // waters per picture
export const WAVES = 120;   // steps of a water's edge
// The look of the finished picture (fsFinal); the test mode has sliders for these numbers (look.js).
export const LOOK = { exposure: .7, saturation: 1.28, bloom: .26, vignette: .62, shadows: -.5, lights: .2 };
export const ROOFS = 4;     // roofed places considered per picture

const HEAD = `#version 300 es
precision highp float;precision highp int;
precision highp sampler3D;precision highp sampler2DArray;precision highp sampler2DShadow;precision highp samplerCubeShadow;
`;

// Noise comes from a small tiling 3D texture; that is several times cheaper than hashing in every lookup.
const NOISE = `
uniform sampler3D uN;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.-2.*f);return textureLod(uN,(i+f+.5)/32.,0.).r;}
#ifdef LEAN
float fbm(vec3 p){return vn(p)*.64+vn(p*2.7+3.)*.36;}
#else
float fbm(vec3 p){return vn(p)*.55+vn(p*2.1+3.)*.28+vn(p*4.3+7.)*.17;}
#endif
uniform sampler2D uBN;uniform float uFr; // blue noise: no direction, no clumps; shifted from picture to picture
float blue(vec2 p){return fract(texelFetch(uBN,ivec2(p)&63,0).r+uFr);}
`;

// 1 inside a roofed place, 0 in the open; the soft border hides the switch.
const ROOF = `
uniform vec4 uRoof[${ROOFS}];uniform int uRoofN;
float roof(vec2 p){float r=0.;for(int i=0;i<${ROOFS};i++){if(i>=uRoofN)break;vec4 b=uRoof[i];vec2 e=min(p-b.xy,b.zw-p);r=max(r,smoothstep(-.6,.9,min(e.x,e.y)));}return r;}
`;

const LIGHT = `
uniform sampler2DShadow uSM;uniform samplerCubeShadow uCM;uniform mat4 uSVP;
uniform vec3 uSk,uSkC,uSkD,uMoonD,uMoonC;uniform vec4 uLP[${LIGHTS}];uniform vec3 uLC[${LIGHTS}];uniform int uLN;
uniform float uFlash,uDawn,uT;
uniform float uSkR,uSkS,uNight; // the eyes' reach and side light; the dark of a stretch below, 0 to 1
float cubeRef(vec3 d,float bias){vec3 a=abs(d);float m=max(a.x,max(a.y,a.z))-bias;return .5+.5*((${RANGE}.+.06)/(${RANGE}.-.06)-2.*${RANGE}.*.06/(${RANGE}.-.06)/m);}
float moonSh(vec3 p){vec4 q=uSVP*vec4(p,1);vec3 s=q.xyz*.5+.5;if(any(greaterThan(abs(s-.5),vec3(.499))))return 1.;return textureLod(uSM,s,0.);}
float skullSh(vec3 v,float r){return texture(uCM,vec4(v,r));}
float cone(vec3 d){return uSkS+1.9*smoothstep(.72,.97,dot(d,uSkD));} // the eyes throw more light forwards
float reach(float D){return 1.-smoothstep(uSkR-1.,uSkR,D);} // and below no further than the rules see
`;

// Depth haze and the golden wave of the bell are shared by models, painted planes, mist and sky, so all planes agree.
const AIR = `
uniform vec3 uEye,uMoonV;uniform vec4 uRing;uniform vec4 uBolt;
vec3 boltDir(){return normalize(vec3(uBolt.x,uBolt.y,-120.)-uEye);}
vec3 hazeCol(vec3 d,float flash,float dawn){
 float m=max(dot(d,uMoonV),0.),b=max(dot(d,boltDir()),0.);
 vec3 c=mix(vec3(.025,.037,.060),vec3(.014,.021,.037),clamp(d.y*3.,0.,1.));
 c+=vec3(.080,.110,.155)*(pow(m,40.)*.55+pow(m,7.)*.28);
 c=mix(c,mix(vec3(.42,.24,.20),vec3(.75,.42,.22),pow(m,8.)),dawn);
 return c+flash*vec3(.08,.11,.18)+uBolt.z*vec3(.55,.68,1.05)*(pow(b,30.)*.8+pow(b,5.)*.08);}
float hazeAmt(vec3 p){float z=max(0.,-p.z-5.);return 1.-exp(-z*.0105*(.55+1.5*exp(-max(p.y+1.,0.)*.11)));}
float wave(vec3 p){float d=length((p-vec3(uRing.xy,0.))*vec3(1.,1.,.35))-uRing.z,w=.7+uRing.z*.07;return uRing.w*exp(-d*d/(w*w));}
`;

// ---------------------------------------------------------------- instanced geometry

// The last picture, looked up along a reflected ray; and the nets of light under and over water.
const REFLECT = `
uniform sampler2D uPC,uPD;uniform mat4 uPVP;uniform float uSSR; // last picture, for reflections
float ld(float z){return 2.*420./(421.-(2.*z-1.)*419.);} // depth buffer value to distance, near 1, far 420

// Reflection from the last picture: walk along the mirrored ray and take the first surface behind it.
// A ray that hits nothing shows what stands at its vanishing point: hills, sky and moon.
// Light nets: where two drifting folds of the surface gather the light.
vec3 pale(vec3 c){return mix(vec3(dot(c,vec3(.3,.5,.2))),c,.22);} // the head's warm light, cooled by the water: else it turns green
float net(vec2 p,float t){float a=abs(vn(vec3(p*1.9+vec2(t*.21,0),t*.55))-.5),b=abs(vn(vec3(p*2.7-vec2(t*.17,3.),t*.7+9.))-.5);float v=(1.-min(a*3.4,1.))*(1.-min(b*3.,1.));return v*v*3.2;}
vec3 mirror(vec3 P,vec3 R,float j){
 vec3 fb=hazeCol(R,uFlash,uDawn);if(uSSR<.5)return fb;
 float t=.12+.1*j;vec2 hit=vec2(-1);
 for(int i=0;i<13;i++){vec3 q=P+R*t;vec4 c=uPVP*vec4(q,1);vec2 u=c.xy/c.w*.5+.5;if(u.y>1.||u.x<0.||u.x>1.)break;
  float ze=ld(textureLod(uPD,u,0.).r);if(c.w>ze+.03&&c.w-ze<.5+t*.35){ // halve the last step a few times, otherwise the steps show as a dot pattern
   float a=(t-.05)/1.38,b=t;for(int k=0;k<4;k++){float h=(a+b)*.5;c=uPVP*vec4(P+R*h,1);u=c.xy/c.w*.5+.5;if(c.w>ld(textureLod(uPD,u,0.).r)+.02)b=h;else a=h;}
   hit=u;break;}t=t*1.38+.05;}
 bool far=hit.x<0.;if(far){vec4 c=uPVP*vec4(R,0);hit=c.xy/c.w*.5+.5;}
 vec2 e=smoothstep(vec2(0),vec2(.06),hit)*smoothstep(vec2(0),vec2(.06),1.-hit);
 vec2 p=(far?4.:2.)/vec2(textureSize(uPC,0));hit=clamp(hit,0.,1.);vec3 s=vec3(0); // four taps, or flames turn into single bright dots
 float sw=0.;for(int i=0;i<4;i++){vec3 k=min(textureLod(uPC,hit+p*vec2(i&1,i>>1)*2.-p,0.).rgb,vec3(far?.8:1.7));float g=1./(.12+max(k.r,k.g));s+=k*g;sw+=g;}
 return mix(fb,s/sw,e.x*e.y);}
`;

// The same picture with fewer lookups, for the lowest tier.
export const lean = s => s.replace('es\n', 'es\n#define LEAN\n');
export const vsInst = HEAD + `
layout(location=0)in vec3 aP;layout(location=1)in vec3 aN;layout(location=2)in vec3 aO; // aO: bevel offset, or uv for models
layout(location=3)in vec4 i0;layout(location=4)in vec4 i1;layout(location=5)in vec4 i2;layout(location=6)in vec4 i3;
uniform int uMesh;uniform mat4 uVP;uniform float uT;invariant gl_Position;
out vec3 vP,vN,vL,vC,vLN;out vec2 vUV;flat out vec2 vM;flat out vec4 vQ;flat out vec3 vS;
vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){vec3 s=i2.xyz,p,n;vUV=vec2(0);
 if(uMesh==0){vec3 h=s*.5;float b=min(i2.w,min(h.x,min(h.y,h.z))*.95);p=aP*(h-b)+aO*b;n=aN;}      // box with a bevel of constant width
 else if(uMesh==2){float r=mix(1.,i2.w,aP.y+.5);p=vec3(aP.x*r,aP.y,aP.z*r)*s;n=aN.y==0.?normalize(vec3(aN.x/s.x,(1.-i2.w)*.5/s.y,aN.z/s.z)):aN;}
 else if(uMesh==4){p=(aP+aO*i2.w)*s;n=normalize(aO/s);}
 else{p=aP*s;n=normalize(aN/s);if(uMesh>4)vUV=aO.xy;}
 vL=p;vLN=n;vS=s;p=rot(i1,p)+i0.xyz;
 if(i0.w==7.||i0.w==9.){float k=uMesh==2?aP.y+.5:i0.w==9.?.35:aP.y;p.x+=k*k*min(s.y,1.4)*(.22*sin(uT*1.7+p.x*.8)+.10*sin(uT*4.1+p.x*2.3+p.z));}
 vP=p;vN=rot(i1,n);vC=i3.rgb;vM=vec2(i0.w,i3.w);vQ=i1;gl_Position=uVP*vec4(p,1);}`;

export const fsDepth = `#version 300 es
precision mediump float;void main(){}`;

export const fsMain = HEAD + NOISE + ROOF + LIGHT + AIR + REFLECT + `
in vec3 vP,vN,vL,vC,vLN;in vec2 vUV;flat in vec2 vM;flat in vec4 vQ;flat in vec3 vS;out vec4 o;
uniform sampler2DArray uTA,uTN;       // tiles: colour and height; normal
uniform vec3 uTM[4];uniform vec4 uTS; // tiles: 1/mean colour; repeats per unit
uniform sampler2D uMA,uMN,uMR;uniform vec3 uMH; // model textures; x: has normal map, y: has metal-roughness, z: one texel
uniform float uWet,uRain;uniform vec4 uPool[${POOLS}];uniform int uPoolN;
vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}

// Projects one tile along the main axis of the surface. Gradients are taken from the position, which is continuous,
// so there is no line of wrong mip levels where the projection axis changes.
void tile(int l,vec3 P,vec3 Pn,vec3 dx,vec3 dy,vec4 q,float bump,inout vec3 al,inout vec3 N,out float h){
 vec3 a=abs(Pn),U,W;vec2 u,gx,gy;float s=uTS[l];
 if(a.y>a.x&&a.y>a.z){u=P.xz;gx=dx.xz;gy=dy.xz;U=vec3(1,0,0);W=vec3(0,0,1);}
 else if(a.x>a.z){u=vec2(P.z,-P.y);gx=vec2(dx.z,-dx.y);gy=vec2(dy.z,-dy.y);U=vec3(0,0,1);W=vec3(0,-1,0);}
 else{u=vec2(P.x,-P.y);gx=vec2(dx.x,-dx.y);gy=vec2(dy.x,-dy.y);U=vec3(1,0,0);W=vec3(0,-1,0);}
 u*=s;gx*=s;gy*=s;
 vec4 c=textureGrad(uTA,vec3(u,l),gx,gy),n=textureGrad(uTN,vec3(u,l),gx,gy);h=c.a;
 al*=c.rgb*uTM[l];vec2 g=(n.xy*2.-1.)*bump;N=normalize(N+rot(q,U*g.x+W*g.y));}

// Slope of expanding rain rings on standing water.
vec2 rings(vec2 p){vec2 s=vec2(0);for(int k=0;k<2;k++){vec2 c=floor(p),f=p-c-.5;float r1=h3(vec3(c,float(k)+1.)),t=fract(uT*(.8+.5*r1)+r1*7.);
 float e=floor(uT*(.8+.5*r1)+r1*7.);vec2 o=vec2(h3(vec3(c,e*.37+2.)),h3(vec3(c,e*.61+5.)))*.5-.25;vec2 d=f-o;float r=length(d)+1e-4;
 s+=d/r*sin((r-t*.42)*46.)*smoothstep(.09,.0,abs(r-t*.42))*(1.-t)*(1.-t);p=p*1.37+17.3;}return s;}


vec3 al,N,E,c;float a2,me,thin;
void lit(vec3 L,vec3 C){
 vec3 H=normalize(L+E);float w=dot(N,L),nl=max(w,0.),nh=max(dot(N,H),0.),d=nh*nh*(a2*a2-1.)+1.;
 float sp=a2*a2/(d*d)*.09*(1.+3.*me+8.*pow(1.-max(dot(H,E),0.),5.));
 float di=mix(nl,abs(w)*.55+.35,thin); // leaves, grass and wax let light through
 c+=((al*(1.-me*.4))*di+mix(vec3(1),al*3.,me)*min(sp,2.5)*nl)*C;}

void main(){
 // An own light below -4: the piece is fading away, grain by grain (the front of the big tomb, view/deep.js).
 float em=vM.y;if(em<-4.){if(texelFetch(uBN,ivec2(gl_FragCoord.xy)&63,0).r< -5.-em)discard;em=0.;}
 int m=int(vM.x+.5);bool wax=m==14,taper=m==15;float burn=0.;if(wax){m=10;burn=em;em=0.;}if(taper){m=8;burn=em;em=0.;}vec3 dx=dFdx(vP),dy=dFdy(vP),lx=dFdx(vL),ly=dFdy(vL);vec2 tx=dFdx(vUV),ty=dFdy(vUV);
 N=normalize(vN);E=normalize(uEye-vP);al=vC;me=0.;thin=0.;float ro=.75,hh=0.,H=.5,pud=0.,cav=1.;vec3 G=N;
 float in_=roof(vP.xy),wet=uWet*(1.-in_),deep_=in_*step(vP.y,0.)*(1.-uNight);
 vec3 off=floor(fract((vP-rot(vQ,vL))*vec3(.731,.913,.577)+vS*.37)*97.)*.173; // each block shows another part of the tile
 float n=0.,n2=0.;
 if(m!=5){vec3 q=(m==3||m==4||m==8)?vL*3.:vP;n=fbm(q*2.3);n2=vn(q*9.);}
 if(m==1||m==2||m==11||m==12){
  int l=m==2?2:m==11?1:0;
  if(m==1)tile(l,vL+off,vLN,lx,ly,vQ,.34,al,N,H);else tile(l,vP,G,dx,dy,vec4(0,0,0,1),m==11?.5:.42,al,N,H);
  if(m==12&&abs(G.y)<.7){ // courses of cut stone with sunken joints
   vec2 q=vec2(abs(G.x)>abs(G.z)?vP.z:vP.x,vP.y)/vec2(1.05,.52);float rw=floor(q.y);q.x+=.5*mod(rw,2.)+h3(vec3(rw,2.,5.))*.35;vec2 id=vec2(floor(q.x),rw),f=q-floor(q);
   vec2 d2=min(f,1.-f)*vec2(1.05,.52);float jd=min(d2.x,d2.y)+(n-.5)*.03,jo=smoothstep(.008,.045,jd),fade=smoothstep(60.,18.,length(uEye-vP));
   al*=mix(1.,(.30+.70*jo)*(.80+.42*h3(vec3(id,7.))),fade);vec2 sl=(d2.x<d2.y?vec2(f.x<.5?-1.:1.,0):vec2(0,f.y<.5?-1.:1.))*smoothstep(.06,.02,jd)*fade*.55;
   N=normalize(N+(abs(G.x)>abs(G.z)?vec3(0,sl.y,sl.x):vec3(sl,0)));}
  al*=.62+.68*n;al=mix(al,al*vec3(.86,.94,1.0),vn(vP*.5));cav=.45+.55*smoothstep(.1,.55,H);
  float moss=smoothstep(.35,.85,G.y)*smoothstep(.45,.66,vn(vP*1.4+5.)+.25*(.5-H))+smoothstep(.62,.8,vn(vP*.9+9.))*.4*smoothstep(.75,.3,H);
  if(m==11)moss*=.55*smoothstep(.6,.25,H);moss+=deep_*smoothstep(.50,.72,vn(vP*.8+2.)+.22*(.6-H)+.10*smoothstep(-4.,-6.,vP.y))*.9;moss=clamp(moss,0.,1.);
  al=mix(al,vec3(.050,.082,.026)*(.35+1.1*n2+.5*H),moss*.8);
  float run=smoothstep(.5,.72,vn(vec3(vP.x*2.3,vP.y*.35,vP.z*2.3)))*(1.-smoothstep(.2,.7,abs(G.y))); // rain running down walls
  ro=mix(.88,m==2?.74:m==11?.36:mix(.78,.60,max(run,smoothstep(.5,1.,G.y))),wet*(1.-moss*.6));if(m==2){al=mix(al,vec3(.040,.058,.026)*(.4+n2),.55*smoothstep(.3,.8,G.y)*smoothstep(.35,.6,n));}al*=1.-wet*(m==11?.5:.22+.22*run);
  // Water fills the low parts of the floor first, so joints shine and stones stick out.
  float lvl=smoothstep(.40,.68,vn(vP*vec3(.42,1.,.75)+2.)*.75+.25*vn(vP*vec3(1.3,1.,1.9)));
  pud=wet*smoothstep(.93,.99,G.y)*smoothstep(-.05,.10,lvl*1.12-H*.55-.18);
  ro=mix(ro,.075,pud);al*=1.-.55*pud;N=normalize(mix(N,G,pud*.97));
  if(pud>.05&&uRain>0.){vec2 g=rings(vP.xz*vec2(1.5,2.2))*uRain*pud;N=normalize(N+vec3(g.x,0,g.y)*.16);}
  N=normalize(N+vec3(vn(vP*vec3(5.,1.,9.)+uT*.9)-.5,0,vn(vP*vec3(6.,1.,8.)-uT*.8)-.5)*.045*pud);}
 else if(m==3){hh=n*.02;al*=.62+.6*n;ro=.45;}
 else if(m==4){hh=n2*.012;al*=.55+.7*n;al=mix(al,vec3(.22,.08,.03),smoothstep(.52,.75,n)*.6);ro=.32;me=.6;}
 else if(m==6){
  // The grain of the wood tile runs along u; turn it along the longest side of the piece.
  bool up=vS.y>vS.x&&vS.y>vS.z,deep=!up&&vS.z>vS.x;vec3 P=vL+off,Pn=vLN,Lx=lx,Ly=ly;
  if(up){P=vec3(P.y,-P.x,P.z);Pn=vec3(Pn.y,-Pn.x,Pn.z);Lx=vec3(lx.y,-lx.x,lx.z);Ly=vec3(ly.y,-ly.x,ly.z);}
  else if(deep){P=P.zyx;Pn=Pn.zyx;Lx=lx.zyx;Ly=ly.zyx;}
  tile(3,P,Pn,Lx,Ly,vec4(0,0,0,1),0.,al,N,H);hh=H*.010;al*=.6+.7*n;cav=.5+.5*smoothstep(.1,.5,H);
  al=mix(al,vec3(.045,.07,.025),smoothstep(.5,.75,vn(vP*1.7+3.))*smoothstep(.1,.8,G.y)*.7);ro=mix(.8,.42,wet);al*=1.-.25*wet;}
 else if(m==7){float k=vUV.x>0.?vUV.y:clamp(vL.y*2.+.5,0.,1.);al*=.25+1.1*k;thin=.8;ro=.45;}
 else if(m==8){al*=.8+.3*n;ro=.5;thin=.35;}
 else if(m==13){vec2 u=vUV;float k=smoothstep(.12,.6,u.x),e=min(u.y,1.-u.y);
  if(u.x>.80+.24*vn(vec3(u.y*6.,4.,vC.g*90.))||e<.20*k*vn(vec3(u.x*17.,floor(u.y*2.)*3.,vC.g*90.))-.03||vn(vec3(u.x*13.,u.y*5.,2.+vC.g*90.))>1.06-.24*k)discard;
  al*=.62+.55*n+.12*sin(u.y*150.)*sin(u.x*420.);ro=.6;thin=.4;}
 else if(m==9){al*=.45+.9*n;al=mix(al,al*vec3(1.6,.8,.5),smoothstep(.6,.8,n2)*.4);thin=.3;ro=.72;}
 else if(m==10){
  vec4 t=texture(uMA,vUV);al*=pow(t.rgb,vec3(2.2));
  if(uMH.y>.5){vec3 r=texture(uMR,vUV).rgb;ro=clamp(r.g,.66,1.);me=r.b*r.b*.3;} // generated models claim far too much metal
  // Tangent frame from screen derivatives, so models need no tangents.
  vec3 p1=cross(dy,N),p2=cross(N,dx),T=p1*tx.x+p2*ty.x,B=p1*tx.y+p2*ty.y;float s=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));
  if(uMH.x>.5){vec3 k=texture(uMN,vUV).xyz*2.-1.;N=normalize(T*s*k.x-B*s*k.y+N*max(k.z,.2));}
  else{ // no normal map: painted cracks and pores become relief, dark is deep
   const vec3 lw=vec3(.3,.6,.1);float h0=dot(t.rgb,lw),e=uMH.z*1.5;vec2 g=vec2(dot(texture(uMA,vUV+vec2(e,0)).rgb,lw),dot(texture(uMA,vUV+vec2(0,e)).rgb,lw))-h0;
   N=normalize(N-(T*g.x+B*g.y)*s*1.25);}
  float run=wet*(.5+.5*smoothstep(.45,.7,vn(vec3(vP.x*3.,vP.y*.6,vP.z*3.))));ro=mix(ro,mix(.60,.36,smoothstep(.3,.9,N.y)),run*.8);al*=1.-.28*run;}
 if(wax){thin=.30*smoothstep(.93,.86,vL.y/vS.y);ro=.42;}
 if(hh!=0.){float hx=dFdx(hh),hy=dFdy(hh);vec3 r1=cross(dy,N),r2=cross(N,dx);float det=dot(dx,r1);N=normalize(abs(det)*N-sign(det)*(hx*r1+hy*r2)*.8);}
 if(dot(G,E)<0.&&thin<.5){N=-N;G=-G;}
 float sky=N.y*.5+.5;
 vec3 amb=mix(vec3(.016,.018,.024),vec3(.046,.066,.104),sky)*mix(1.,.16,in_)*cav;
 amb+=deep_*mix(vec3(.010,.027,.032),vec3(.024,.062,.070),sky)*cav+uNight*in_*mix(vec3(.0070,.0076,.0088),vec3(.0160,.0172,.0194),sky)*cav;amb+=uDawn*vec3(.42,.28,.26)*(1.-in_)+uFlash*vec3(.5,.6,.9)*(1.-in_)*(.4+.6*max(0.,dot(N,normalize(vec3(.4,.6,.5)))));
 c=al*amb;a2=ro*ro;
 {float s=0.;vec3 b=vP+G*.06;vec3 u=vec3(.05,0,0),w=vec3(0,.03,.04);
#ifdef LEAN
  s=4.*moonSh(b);
#else
  s=moonSh(b+u)+moonSh(b-u)+moonSh(b+w)+moonSh(b-w);
#endif
  s*=.25*(1.-in_*step(vP.z,-5.2));lit(uMoonD,uMoonC*s*cav*mix(vec3(1),vec3(2.4,4.,3.3),deep_));}
 {vec3 d=uSk-vP;float D=length(d);vec3 L=d/D;if(D<${RANGE}.){
  // Four taps on a disc that grows with distance: contact shadows stay crisp, long ones get soft.
  float rr=.02+.012*D;vec3 t=normalize(cross(L,vec3(.3,1.,.2)))*rr,b=cross(L,t);float an=blue(gl_FragCoord.xy)*1.57;vec3 t2=t*cos(an)+b*sin(an),b2=b*cos(an)-t*sin(an);
  vec3 p=-d+G*.05;float R=cubeRef(p,.05);
#ifdef LEAN
  float s=(skullSh(p+t2,R)+skullSh(p-t2,R))*.5;
#else
  float s=(skullSh(p+t2,R)+skullSh(p-t2,R)+skullSh(p+b2,R)+skullSh(p-b2,R))*.25;
#endif
  float f=(1.-D/${RANGE}.)*mix(.34,1.,smoothstep(.7,2.2,D)); // the bearer stands almost inside the light: keep bone from burning out
  lit(L,uSkC*cone(-L)*reach(D)*f*f/(D*D*mix(.2,.42,deep_)+.95)*s*mix(1.,cav,.6));}}
 for(int i=0;i<${LIGHTS};i++){if(i>=uLN)break;vec3 d=uLP[i].xyz-vP;float D=length(d),f=1.-D/uLP[i].w;if(f>0.)lit(d/D,uLC[i]*f*f/(D*D*.5+.5));}
 float fr=1.-max(dot(N,E),0.),rim=fr*fr*fr,play=smoothstep(2.6,1.2,abs(vP.z)); // things you can touch get a stronger outline
 if(m==8&&vS.y<.05)rim*=.12; // a flat drop on the ground is seen edge on everywhere: no rim there
 if(m==3||m==8||m==4||m==10)c+=al*rim*vec3(.25,.35,.6)*mix(mix(1.,.45,in_),1.,uNight)*(1.+uNight)*(1.+1.6*play);
 c+=vec3(.035,.055,.10)*play*rim*(.3+.7*sky)*(m==5?0.:1.)*(m==3||m==8||m==10?1.+7.*uNight:m==0||m==2||m==11||m==12?1.-.85*uNight:1.); // below: the rim stays on things and leaves floor and wall
 if(wax){ // Light from the wick on its way through the wax: blue is lost first, then green, so it goes from yellow by the flame to deep red at the feet.
  vec3 q=vL/vS.y-vec3(0,.84,0);float d=length(q*vec3(.9,1.,.9)),bend=(dot(dFdx(G),dx)+dot(dFdy(G),dy))/max(dot(dx,dx)+dot(dy,dy),1e-9);
  float fold=smoothstep(-9.,5.,bend),form=.45+.55*max(0.,dot(N,vec3(-.42,.62,.66))); // folds, eyes and mouth stay dark, or the face would drown in its own light
  vec3 through=exp(-d*vec3(1.9,4.3,9.))*vec3(1.55,1.05,.60);
  c=c*.50+burn*through*(.32+.68*fold)*form*(.85+.75*fr)*smoothstep(.93,.86,vL.y/vS.y);} // thin at the outline, so brighter there; the wick itself stays dark
 if(m!=5)for(int i=0;i<${POOLS};i++){if(i>=uPoolN)break;vec4 w=uPool[i]; // the head's light, broken by the water: nets on its bed and, thrown back, on the wall above it
  if(vP.x<w.x-.4||vP.x>w.y+.4||vP.y<w.w-.12||vP.y>w.z+3.4||vP.z>.93)continue;
  float up=vP.y-w.z,k=up<0.?exp(up*.5):.42*(1.-up/3.4)*(1.-up/3.4);k*=smoothstep(w.x-.4,w.x+.3,vP.x)*smoothstep(w.y+.4,w.y-.3,vP.x);
  vec3 q=uSk-vec3(vP.x,w.z,min(vP.z,.6));float D=length(q);k*=(cone(-q/D)*1.3+.10)*reach(D)/(D*D*.10+1.);
  c+=(al*.8+.010)*pale(uSkC)*vec3(.50,.86,1.12)*k*net(vP.xz+vec2(0,vP.y*.8),uT);}
 if(taper){ // the height of the flame's light in it is the same for a stump and a tall one
  float x=(vP-rot(vQ,vL)).x,f=.85+.15*sin(uT*11.+x*9.)*sin(uT*17.+x*5.),d=(vS.y*.5-vL.y)/.12+.25;
  c=c*.6+burn*f*exp(-d*vec3(.55,1.05,2.1))*vec3(1.75,1.05,.50)*(.62+.38*max(0.,dot(N,vec3(-.42,.62,.66)))+.35*fr)*(G.y>.9?.8:1.);}
 if(wet>.05&&G.y>.93&&(pud>.02||m==11)&&vP.z>-9.){
  vec3 V=reflect(-E,N);V.y=abs(V.y)+.01;float F=.03+.97*pow(1.-max(dot(N,E),0.),5.);
  vec3 r=mirror(vP+G*.02,normalize(V+vec3(vn(vP*13.)-.5,0,vn(vP*11.+3.)-.5)*.06*(1.-pud)),.5);
  c=mix(c,r,clamp(F*mix(.35,1.55,pud),0.,.8)*wet);}
 if(m==5)c=vC*em;else if(em<0.)c-=al*vec3(1.25,1.,.7)*em*smoothstep(.02,.16,al.r-al.b*1.5);else c+=(m==10||m==3||m==8||m==4?al*(.22+1.05*max(0.,dot(N,vec3(-.42,.62,.66))))*vec3(.94,.98,1.06):vC)*em; // own light comes from the upper left, so forms stay round
 // In front of the lens: dark shapes with a cold edge from the moon behind them.
 float fg=smoothstep(2.9,4.2,vP.z);if(fg>0.&&m!=5){c*=1.-.45*fg;c+=(m==7||m==2||m==9?.22:1.)*fg*vec3(.055,.085,.15)*fr*fr*(.25+.75*max(N.y*.6+N.x*sign(uMoonV.x)*.5+.2,0.))*(.6+2.*uFlash+1.2*uBolt.z);}
 c+=wave(vP)*(al*.8+.015)*vec3(1.6,.9,.3);
 vec3 dv=-E;c=mix(c,hazeCol(dv,uFlash,uDawn),hazeAmt(vP)*(m==5?.35:1.)*(1.-in_)*(1.-.7*min(uBolt.z,1.)));
 o=vec4(max(c,0.),1);}`;

// ---------------------------------------------------------------- full-screen passes

export const vsFull = `#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,1.,1.);}`;

export const fsSky = HEAD + NOISE + AIR + `
out vec4 o;uniform mat4 uIVP;uniform vec2 uRes;uniform float uT,uFlash,uDawn,uPart;
float dens(vec2 p){vec3 q=vec3(p,uT*.012);float w=vn(q*1.1+4.);q.xy+=w*.55;return vn(q*1.3)*.48+vn(q*2.9+1.)*.27+vn(q*6.1+2.)*.15+vn(q*13.+5.)*.075+vn(q*27.+8.)*.035;}
void main(){vec4 q=uIVP*vec4(gl_FragCoord.xy/uRes*2.-1.,1.,1.);vec3 d=normalize(q.xyz/q.w-uEye);
 float h=clamp(d.y*2.2+.1,0.,1.);vec3 c=mix(vec3(.044,.064,.106),vec3(.009,.014,.028),sqrt(h));
 float r=acos(min(dot(d,uMoonV),1.)),R=.045;
 vec2 sp=d.xy/max(.1,-d.z)*120.;float st=h3(vec3(floor(sp),3.));c+=step(.985,st)*smoothstep(.3,.0,length(fract(sp)-.5))*.7*vec3(.6,.7,1.)*(.4+.6*sin(uT*2.+st*4000.))*h;
 // the moon: a lit ball with dark seas and bright young craters
 vec3 mx=normalize(cross(vec3(0,1,0),uMoonV)),my=cross(uMoonV,mx);vec2 mp=vec2(dot(d,mx),dot(d,my))/R;float rr=dot(mp,mp),disc=1.-smoothstep(.97,1.03,sqrt(rr));
 if(disc>0.){vec3 s=vec3(mp,sqrt(max(0.,1.-rr)));float sea=smoothstep(.42,.62,fbm(s*2.2+11.)),cr=vn(s*9.+2.),fine=vn(s*23.);
  float ray=smoothstep(.75,.95,vn(s*6.+30.));vec3 mc=vec3(1.45,1.52,1.6)*(.95-.48*sea)*(.80+.28*cr+.16*fine)+ray*.25;c=mix(c,mc*(.62+.38*s.z),disc);}
 c+=vec3(.25,.35,.55)*(exp(-r*8.)*.22+exp(-r*26.)*.5);
 // Clouds: brighter where the way to the moon is thinner. That gives silver edges without marching.
 vec2 cp=vec2(d.x*3.2+uEye.x*.0035+uT*.010,d.y*7.5+.3);float e=dens(cp),cl=smoothstep(.40,.66,e+.10*smoothstep(.25,-.05,d.y));
 // uPart: the sky gathers, then the clouds draw back from the moon and leave a clear hole with a bright torn edge (the fallen bell)
 float open=.56*smoothstep(.2,1.,uPart),rim=r+(e-.5)*.24;
 if(uPart>0.){cl=max(cl,smoothstep(0.,.22,uPart)*smoothstep(.20,.52,e)*.95);if(open>0.)cl*=smoothstep(open*.6,open+.05,rim);}
 vec2 to=normalize(vec2(uMoonV.x-d.x,uMoonV.y-d.y)+1e-4);float e2=dens(cp+to*vec2(.16,.30)),li=clamp((e-e2)*4.+.38,0.,1.6);
 vec3 bd=boltDir();float b=max(dot(d,bd),0.);
 vec3 cc=mix(vec3(.013,.019,.032),vec3(.064,.086,.130),li*(.35+.65*h))+vec3(.30,.39,.60)*exp(-r*5.5)*li*(1.-.55*cl)*.9;
 cc+=uFlash*vec3(.5,.6,.95)*(.15+li*.6)+uBolt.z*vec3(1.6,1.9,2.8)*(pow(b,60.)+pow(b,9.)*.35)*(.25+li);
 if(uPart>0.)cc+=vec3(.42,.53,.82)*exp(-abs(rim-open)*11.)*smoothstep(.22,.6,uPart)*.42;
 c=mix(c,cc,cl*.93);
 if(open>0.){vec2 way=(vec2(dot(d,mx),dot(d,my)))/max(r,1e-3);float ray=pow(vn(vec3(way*6.5,uT*.14)),3.);
  c+=(vec3(.15,.21,.38)*ray*exp(-r*2.6)*smoothstep(R*1.3,R*3.,r)+vec3(.2,.28,.46)*exp(-r*5.)*.3)*smoothstep(.45,1.,uPart);}
 c=mix(c,mix(vec3(.95,.4,.2),vec3(.16,.2,.4),smoothstep(-.05,.45,d.y))*(1.-.35*cl)+vec3(1.6,.8,.3)*exp(-r*7.),uDawn);
 c=mix(c,hazeCol(d,uFlash,uDawn),smoothstep(.10,-.06,d.y)*.85);
 float rp=(r*3.-uRing.z*.02+1.2)*2.;o=vec4(c+uRing.w*exp(-rp*rp)*vec3(.5,.3,.1),1);}`;

// Painted planes and mist sheets: one quad each, sorted from far to near.
export const vsPlane = HEAD + `
uniform vec4 uPl;uniform vec3 uPz;uniform mat4 uVP;out vec2 u;out vec3 vP; // uPl: x centre, y bottom, w, h; uPz: z, repeats
void main(){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1);float i=float(gl_InstanceID);vP=vec3(uPl.x+(k.x-.5+i-(uPz.y-1.)*.5)*uPl.z,uPl.y+k.y*uPl.w,uPz.x);
 u=vec2(mod(i,2.)>.5?1.-k.x:k.x,1.-k.y);gl_Position=uVP*vec4(vP,1);}`;

export const fsPlane = HEAD + NOISE + AIR + `
in vec2 u;in vec3 vP;out vec4 o;uniform sampler2D uA;uniform vec4 uPk;uniform float uT,uFlash,uDawn;uniform vec3 uMoonC,uPz; // uPk glow, haze, gain, rim
void main(){vec2 px=vec2(abs(dFdx(u.x)),-abs(dFdy(u.y)));vec4 t=texture(uA,u);if(uPz.y<1.5&&uPk.y>=0.)t*=smoothstep(0.,.10,u.x)*smoothstep(1.,.90,u.x);if(t.a<.004)discard;
 if(uPk.y<0.){o=vec4(pow(t.rgb/t.a,vec3(2.2))*uPk.z*t.a,t.a);return;} // haze < 0: a picture with a light of its own (morning sky, a room)
 vec3 a=pow(t.rgb/t.a,vec3(2.2));a=mix(vec3(dot(a,vec3(.3,.59,.11))),a,.72)*vec3(1.,1.,.94);vec3 d=normalize(vP-uEye);
 float warm=smoothstep(.02,.25,a.r-a.b*1.25);
 vec3 c=a*uPk.z*(1.+1.2*uFlash)+a*warm*uPk.x*(.88+.12*sin(uT*7.+floor(vP.x*.7)*2.1));
 // Bright edge where the painting ends towards the light: moon always, lightning behind the hills strongly.
 vec3 m=uEye+uMoonV*((uEye.z-vP.z)/-uMoonV.z),bp=vec3(uBolt.xy,-120.);bp=uEye+(bp-uEye)*(uEye.z-vP.z)/(uEye.z+120.);
 vec2 dm=normalize(m.xy-vP.xy+1e-3),db=normalize(bp.xy-vP.xy+1e-3);
 float em=t.a*(1.-textureLod(uA,u+dm*px*5.,2.).a),eb=t.a*(1.-textureLod(uA,u+db*px*7.,2.5).a);
 float nm=exp(-length(m.xy-vP.xy)/(abs(vP.z)*.5+8.)),nb=exp(-length(bp.xy-vP.xy)/(abs(vP.z)*.45+8.));
 c+=uMoonC*em*uPk.w*(.10+.55*nm);
 c=mix(c,a*vec3(.10,.13,.2),clamp(uBolt.z*.8,0.,.8)*(1.-eb));c+=uBolt.z*vec3(1.3,1.6,2.4)*eb*(.10+1.35*nb); // black silhouette, white edge
 c*=mix(vec3(1),vec3(1.35,.82,.70),min(1.,uDawn*3.));
 float lo=smoothstep(.55,.0,1.-u.y),w=vn(vec3(vP.x*.09+uT*.05,vP.y*.22,vP.z));
 float hz=clamp(uPk.y+(1.-uPk.y)*lo*(.25+.75*w)*.8,0.,1.);
 c=mix(c,hazeCol(d,uFlash,uDawn)*(1.+.25*lo),hz*(1.-warm*.55)*(1.-.55*min(uBolt.z,1.)));c+=wave(vP)*(a*1.+.025)*vec3(1.6,.9,.3);
 o=vec4(c*t.a,t.a);}`;

export const fsMist = HEAD + NOISE + AIR + `
in vec2 u;in vec3 vP;out vec4 o;uniform vec4 uPk;uniform float uT,uFlash,uDawn; // uPk y density, z drift
void main(){vec3 d=normalize(vP-uEye);float y=1.-u.y,s=1./(6.+abs(vP.z)*.16);vec3 q=vec3(vP.x*s*.6+uT*uPk.z*s,vP.y*s*1.7,vP.z*.37+uT*.02);
 float n=fbm(q*1.6+fbm(q)*.8);float a=smoothstep(0.,.22,y)*smoothstep(1.,.25,y)*smoothstep(.22,.78,n+.12*(1.-y))*uPk.y;if(a<.004)discard;
 vec3 c=hazeCol(d,uFlash,uDawn)*(1.05+.7*n)+wave(vP)*vec3(.22,.13,.04);o=vec4(c*a,a);}`;

// ---------------------------------------------------------------- particles and rain

export const vsPart = HEAD + `
layout(location=0)in vec4 a;layout(location=1)in vec4 b;uniform mat4 uVP;uniform vec3 uR,uU;out vec2 u;out vec4 c;
void main(){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;u=k;c=b;gl_Position=uVP*vec4(a.xyz+(uR*k.x+uU*k.y)*a.w,1);}`;
export const fsPart = HEAD + `
in vec2 u;in vec4 c;out vec4 o;void main(){float r=dot(u,u);if(r>1.)discard;float a=(1.-r)*(1.-r);o=vec4(c.rgb*a,max(c.a,0.)*a);}`;

// Streaks: from a to b, soft across, one colour at each end. Trail of the skull and sparks (view/blow.js).
export const vsStreak = HEAD + `
layout(location=0)in vec4 a;layout(location=1)in vec4 b;layout(location=2)in vec4 e;layout(location=3)in vec4 f;uniform mat4 uVP;uniform vec3 uEye;out vec2 u;out vec4 c;
void main(){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1);u=vec2(k.x*2.-1.,k.y);vec3 p=mix(a.xyz,e.xyz,k.y),d=e.xyz-a.xyz,n=cross(d,uEye-p);
 n/=max(length(n),1e-5);c=mix(b,f,k.y);gl_Position=uVP*vec4(p+n*u.x*mix(a.w,e.w,k.y),1);}`;
export const fsStreak = HEAD + `
in vec2 u;in vec4 c;out vec4 o;void main(){float s=1.-u.x*u.x;o=vec4(c.rgb*s*s,0.);}`;

export const vsRain = HEAD + NOISE + ROOF + `
uniform mat4 uVP;uniform vec3 uC,uSk,uSkC;uniform vec4 uLP[${LIGHTS}];uniform vec3 uLC[${LIGHTS}];uniform int uLN;uniform float uT,uFlash,uRain;uniform vec4 uRing;out vec4 c;
void main(){float i=float(gl_InstanceID);vec3 r=vec3(h3(vec3(i,1.,3.)),h3(vec3(i,7.,2.)),h3(vec3(i,4.,9.)));vec3 B=vec3(34.,20.,1.);
 vec3 p=r*B;p.y-=uT*(17.+6.*r.z);p.x-=uT*3.;p.xy=mod(p.xy-uC.xy,B.xy)-B.xy*.5+uC.xy;p.z=r.z*14.-9.;
 vec2 rd=p.xy-uRing.xy;float rl=length(rd),rq=(rl-uRing.z)*1.2;p.xy+=rd/max(rl,.1)*exp(-rq*rq)*uRing.w*1.4; // the toll pushes drops aside
 vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1);float nr=smoothstep(2.,7.,p.z);vec3 q=p+vec3(.13,.8,0)*k.y*(.5+.5*r.x)+vec3((.010-.004*nr)*(k.x-.5),0,0);
 vec3 l=vec3(.045,.062,.095)*(1.-.5*nr)+uFlash*.6;vec3 d=uSk-p;l+=uSkC*.030/(dot(d,d)*.5+.6);
 for(int j=0;j<${LIGHTS};j++){if(j>=uLN)break;d=uLP[j].xyz-p;l+=uLC[j]*.03/(dot(d,d)+.6);}
 c=vec4(l*(1.-k.y*.7)*uRain,0.);gl_Position=uVP*vec4(q,1);if(roof(p.xy)>.3)gl_Position=vec4(2,2,2,1);}`;
export const fsRain = `#version 300 es
precision mediump float;in vec4 c;out vec4 o;void main(){o=c;}`;

// ---------------------------------------------------------------- water
// A pool of the dark below in two sheets: its surface, going back to the wall, and the pane one looks through from the
// front. uW: x0, x1, height, bed; uWk: deep (it takes him: black) or clear, flow, which sheet.
const RIPPLE = `
uniform vec4 uW,uWk;uniform float uT;
float swell(float x){return sin(x*2.6+uT*1.9)*.022+sin(x*5.3-uT*2.9)*.012-.012;}
`;
export const vsWater = HEAD + RIPPLE + `
uniform mat4 uVP;out vec3 vP;out float vTop;
void main(){float x=mix(uW.x,uW.y,float(gl_VertexID>>1)/${WAVES}.);bool far=(gl_VertexID&1)==1;float top=uW.z+swell(x);vTop=top;
 vP=uWk.z<.5?vec3(x,far?uW.z-.012+.3*(top-uW.z):top,far?-2.15:.98):vec3(x,far?uW.w:top,.98);gl_Position=uVP*vec4(vP,1);}`;
export const fsWater = HEAD + NOISE + ROOF + LIGHT + AIR + REFLECT + RIPPLE.replace('uniform float uT;', '') + `
in vec3 vP;in float vTop;out vec4 o;
void main(){vec3 E=normalize(uEye-vP),lamp=vec3(0);float deep=uWk.x,x=vP.x-uT*uWk.y*.6;
 vec3 q=uSk-vP;float D=length(q);vec3 L=q/D;float sk=(cone(-L)+.06)*reach(D)/(D*D*.16+1.);lamp=pale(uSkC)*sk;
 for(int i=0;i<${LIGHTS};i++){if(i>=uLN)break;vec3 d=uLP[i].xyz-vP;float r=length(d),f=1.-r/uLP[i].w;if(f>0.)lamp+=uLC[i]*f*f/(r*r*.5+.6);}
 float band=.5+.5*sin(x*1.45-uT*1.25)*sin(x*.62+uT*.8);vec3 cold=vec3(.10,.22,.31);
 if(uWk.z<.5){ // the surface
  vec2 p=vec2(x,vP.z*1.7);vec2 g=vec2(vn(vec3(p*3.1+vec2(uT*.5,0),uT*.8)),vn(vec3(p*3.1+vec2(7.,uT*.4),uT*.8+5.)))-.5;g+=.6*(vec2(vn(vec3(p*7.3-vec2(uT*.7,0),uT)),vn(vec3(p*7.3+vec2(3.,uT*.6),uT+2.)))-.5);
  vec3 N=normalize(vec3(g.x*.34,1.,g.y*.30));float F=.05+.95*pow(1.-max(dot(N,E),0.),4.);
  vec3 r=mix(cold*.10,mirror(vP+vec3(0,.03,0),reflect(-E,N),.4),step(.5,uSSR)); // not as a choice with ?: the Direct3D compiler crashes on the loop inside
  vec3 H=normalize(L+E);float s=pow(max(dot(N,H),0.),90.)*2.6+pow(max(dot(N,H),0.),14.)*.16;
  float crest=smoothstep(.16,.42,g.x+g.y);
  vec3 c=r*F*1.25+lamp*(s+mix(.030,.012,deep))+(cold*.10+lamp*.05)*crest*(.4+band)+cold*mix(.035,.012,deep);
  c+=lamp*vec3(.45,.85,1.1)*net(vec2(x,vP.z),uT)*mix(.05,.008,deep);
  o=vec4(c,mix(clamp(.34+F*.6,0.,.9),.97,deep));return;}
 float d=max(vTop-vP.y,0.),h=max(uW.z-uW.w,.1);
 float rim=smoothstep(.050,.012,d),under=smoothstep(.26,.03,d);
 float ray=net(vec2(x*.8+vP.y*.45,vP.y*.12),uT*.8)*exp(-d*mix(1.1,1.8,deep));
 vec3 body=mix(vec3(.010,.026,.034),vec3(.0015,.0028,.0045),deep)+lamp*vec3(.022,.050,.068)*exp(-d*1.3)*mix(1.,.16,deep);
 vec3 c=body+lamp*vec3(.14,.28,.38)*ray*mix(.42,.07,deep)+cold*under*(.12+.16*band)+(cold*(.9+2.6*band*band)+lamp*.35)*rim;
 float a=mix(.30+.22*min(d/h,1.),mix(.72,.985,smoothstep(0.,.45,d)),deep);
 o=vec4(c,max(a,rim*.85));}`;

// ---------------------------------------------------------------- fog, depth of field, bloom, final picture

// Half-size ray march through the fog around the play plane. Alpha is what remains of the picture behind it,
// multiplied with a small ambient occlusion so that things sit on the ground.
export const fsVol = HEAD + NOISE + ROOF + LIGHT + `
out vec4 o;uniform sampler2D uD;uniform mat4 uIVP;uniform vec2 uRes;uniform vec3 uEye;uniform vec4 uRing;uniform float uSt,uFogY,uAO;
vec3 at(vec2 u){vec4 q=uIVP*vec4(u*2.-1.,textureLod(uD,u,0.).r*2.-1.,1.);return q.xyz/q.w;}
void main(){vec2 u=gl_FragCoord.xy/uRes;vec3 w=at(u),wx=dFdx(w),wy=dFdy(w),d=w-uEye;float L=length(d);d/=L;float j=blue(gl_FragCoord.xy);
 float a=(4.5-uEye.z)/d.z,b=min(L,(-13.-uEye.z)/d.z);vec3 S=vec3(0);float T=1.;
 if(b>a){float n=uSt,st=(b-a)/n;
 for(float i=0.;i<n;i++){vec3 p=uEye+d*(a+(i+j)*st);float ro=roof(p.xy);
  float hg=mix(.42+1.5*exp(-max(p.y-uFogY,0.)*.85),.95+1.1*exp(-max(p.y-uFogY,0.)*.7),ro);
  float de=.020*hg*(.25+1.5*vn(p*vec3(.55,.9,.55)+vec3(-uT*.35,0,uT*.1)));
  float rr=length(p.xy-uRing.xy)-uRing.z,rg=exp(-rr*rr*3.)*uRing.w;de+=rg*.06;
  vec3 l=mix(mix(vec3(.026,.040,.078),vec3(.007,.014,.017),ro),vec3(.0045,.0050,.0062),uNight*ro)+uDawn*vec3(.2,.1,.07)*(1.-ro)+uFlash*vec3(.35,.4,.6)*(1.-ro);
  l+=uMoonC*moonSh(p)*mix(vec3(.12),vec3(1.5,2.3,1.8),ro);
  vec3 v=p-uSk;float D=length(v);if(D<${RANGE}.){float f=1.-D/${RANGE}.;l+=uSkC*cone(v/D)*reach(D)*f*f/(D*D*mix(.35,1.1,ro)+.9)*skullSh(v,cubeRef(v,.04))*.55;}
  for(int k=0;k<${LIGHTS};k++){if(k>=uLN)break;v=uLP[k].xyz-p;float f=max(0.,1.-length(v)/uLP[k].w);l+=uLC[k]*f*f/(dot(v,v)*.8+.6)*.4;}
  l+=rg*vec3(.9,.55,.22)*.9;float e=exp(-de*st);S+=T*(1.-e)*l;T*=e;}}
 float ao=1.;
 if(uAO>0.&&L<45.){vec3 nn=normalize(cross(wx,wy));float occ=0.,rp=.55*uRes.y/L;
  for(int i=0;i<8;i++){float an=(float(i)+j)*2.39996,r=(float(i)+.5)/8.;vec3 v=at(u+vec2(cos(an),sin(an))*r*rp/uRes)-w;float q=dot(v,v);occ+=max(0.,dot(v,nn)*inversesqrt(q+1e-4)-.12)*smoothstep(1.2,.2,q);}
  ao=mix(1.,clamp(1.-occ/8.*1.7,0.,1.),uAO);}
 o=vec4(S,T*ao);}`;

// Smooths fog and occlusion among neighbours of the same distance only; near and far never bleed into each other.
export const fsBlur = HEAD + `
out vec4 o;uniform sampler2D uA,uD;uniform vec2 uRes;
float ld(float z){return 2.*420./(421.-(2.*z-1.)*419.);}
void main(){vec2 u=gl_FragCoord.xy/uRes,p=1./uRes;float d=ld(textureLod(uD,u,0.).r),n=0.;vec4 c=vec4(0);
 for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){vec2 q=u+vec2(x,y)*p;float w=exp(-abs(ld(textureLod(uD,q,0.).r)-d)*(24./d))*(x*x+y*y>7?.5:1.)+1e-4;c+=textureLod(uA,q,0.)*w;n+=w;}o=c/n;}`;

const COC = `
uniform sampler2D uD;uniform vec3 uFoc; // distances of the sharp range: nearest, farthest; blur strength
float ld(float z){return 2.*420./(421.-(2.*z-1.)*419.);}
float coc(vec2 u){float d=ld(textureLod(uD,u,0.).r);return clamp((uFoc.x-d)/d*1.25,0.,1.)*uFoc.z-(d>400.?0.:clamp((d-uFoc.y)/d*.3,0.,.25)*uFoc.z);}
`;
// Half-size picture with fog, signed blur in alpha: positive in front of the sharp range, negative behind it.
export const fsDofPre = HEAD + COC + `
out vec4 o;uniform sampler2D uA,uV;uniform vec2 uRes;
void main(){vec2 u=gl_FragCoord.xy/uRes,p=.5/uRes;float a=coc(u+p),b=coc(u-p),c=coc(u+vec2(p.x,-p.y)),d=coc(u+vec2(-p.x,p.y)),hi=max(max(a,b),max(c,d));
 vec4 v=texture(uV,u);o=vec4(min(texture(uA,u).rgb*v.a+v.rgb,vec3(9)),hi>0.?hi:min(min(a,b),min(c,d)));}`;
// Foreground blur: every sample spreads over its own disc, so soft edges reach over sharp things behind.
export const fsDofNear = HEAD + `
out vec4 o;uniform sampler2D uA,uBN;uniform vec2 uRes;uniform float uRad,uFr;
void main(){vec2 u=gl_FragCoord.xy/uRes;vec4 s=vec4(0);float j=fract(texelFetch(uBN,ivec2(gl_FragCoord.xy)&63,0).r+uFr)*6.283;
 for(int i=0;i<30;i++){float r=sqrt((float(i)+.5)/30.),a=float(i)*2.39996+j;vec4 t=textureLod(uA,u+vec2(cos(a),sin(a))*r*uRad/uRes,0.);
  float q=max(t.a,0.),w=smoothstep(r-.12,r+.06,q)*step(.02,q)/max(q*q,.02);s+=vec4(t.rgb,1.)*w;}
 o=vec4(s.rgb/max(s.a,1e-4),clamp(s.a/30.*1.25,0.,1.));}`;

export const fsDown = HEAD + `
out vec4 o;uniform sampler2D uA;uniform vec2 uRes;uniform float uK;
void main(){vec2 u=gl_FragCoord.xy/uRes,p=.5/uRes;vec3 c=texture(uA,u).rgb*4.;c+=texture(uA,u+p).rgb+texture(uA,u-p).rgb+texture(uA,u+vec2(p.x,-p.y)).rgb+texture(uA,u+vec2(-p.x,p.y)).rgb;c/=8.;
 if(uK>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(uK,uK*2.5,l);c=min(c,vec3(12.));}o=vec4(c,1);}`;
export const fsUp = HEAD + `
out vec4 o;uniform sampler2D uA;uniform vec2 uRes;
void main(){vec2 u=gl_FragCoord.xy/uRes,p=1./uRes;vec3 c=vec3(0);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture(uA,u+vec2(x,y)*p).rgb*float((2-abs(x))*(2-abs(y)));o=vec4(c/16.,1);}`;

export const fsFinal = HEAD + COC + `
out vec4 o;uniform sampler2D uA,uB,uV,uF,uP;uniform vec2 uRes;uniform float uT,uDark,uToll,uDof,uEx,uVi,uBl,uSa;uniform vec3 uCo,uWm;uniform vec4 uRingS;
// Fog is smaller than the picture: of the four nearest values take those that lie as deep as this pixel.
vec4 fog(vec2 u){vec2 s=vec2(textureSize(uV,0)),q=u*s-.5,i=floor(q),f=q-i;float d=ld(textureLod(uD,u,0.).r),n=0.;vec4 c=vec4(0);
 for(int k=0;k<4;k++){vec2 g=vec2(k&1,k>>1),t=(i+g+.5)/s,b=mix(1.-f,f,g);float w=(b.x*b.y+.004)*exp(-abs(ld(textureLod(uD,t,0.).r)-d)*(20./d))+1e-5;c+=textureLod(uV,t,0.)*w;n+=w;}return c/n;}
vec3 tm(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 u=gl_FragCoord.xy/uRes,as=vec2(uRes.x/uRes.y,1.);
 vec2 d=(u-uRingS.xy)*as;float r=length(d),kq=(r-uRingS.z)*16.,k=exp(-kq*kq)*uRingS.w;u-=d/max(r,.01)*k*.028/as; // the wave bends the picture
 vec2 e=(u-.5)*(.0014+k*.006);vec4 v=fog(u);vec3 c=vec3(texture(uA,u+e).r,texture(uA,u).g,texture(uA,u-e).b)*v.a+v.rgb;
 if(uDof>0.){float q=max(-coc(u),0.);
  if(q>.01){vec2 p=q*uRes.y*.013/uRes;vec3 f=vec3(0);for(int i=0;i<9;i++){float a=float(i)*2.39996;f+=textureLod(uP,u+p*vec2(cos(a),sin(a))*sqrt((float(i)+.3)/9.)*1.1,0.).rgb;}f/=9.;c=mix(c,f,smoothstep(0.,.12,q));}
  vec2 p=.75/vec2(textureSize(uF,0));vec4 n=(textureLod(uF,u+p,0.)+textureLod(uF,u-p,0.)+textureLod(uF,u+vec2(p.x,-p.y),0.)+textureLod(uF,u+vec2(-p.x,p.y),0.))*.25;c=mix(c,n.rgb,n.a);}
 c+=texture(uB,u).rgb*uBl;
 float g=dot(c,vec3(.3,.59,.11));c=mix(c,(g*1.15+.02)*vec3(1.75,1.12,.45),uToll*.75);c*=1.+uToll*.5;
 c*=uEx*(1.-uVi*dot((u-.5)*vec2(1.1,1.),(u-.5)*vec2(1.1,1.))*2.);
 c=tm(c);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,uSa);
 c+=mix(uCo,uWm,smoothstep(.1,.7,l)); // cold shadows, warm lights
 c=clamp(c,0.,1.)*(1.-uDark);o=vec4(c,dot(c,vec3(.3,.59,.11)));}`;

// Smooth edges on the finished picture (after FXAA 3.11, T. Lottes): follow each edge to both ends and shift the pixel
// by its share of the step. Multisampling alone fails where bright bone meets black, because it averages before tonemapping.
export const fsEdge = HEAD + `
out vec4 o;uniform sampler2D uA;uniform vec2 uRes;uniform float uT,uDark;
float L(vec2 u){return textureLod(uA,u,0.).a;}
void main(){vec2 p=1./uRes,u=gl_FragCoord.xy*p;vec4 m=textureLod(uA,u,0.);float M=m.a,n=L(u+vec2(0,p.y)),s=L(u-vec2(0,p.y)),e=L(u+vec2(p.x,0)),w=L(u-vec2(p.x,0));
 float hi=max(M,max(max(n,s),max(e,w))),lo=min(M,min(min(n,s),min(e,w))),rg=hi-lo;vec3 c=m.rgb;
 if(rg>max(.028,hi*.11)){
  float ne=L(u+p),sw=L(u-p),nw=L(u+vec2(-p.x,p.y)),se=L(u+vec2(p.x,-p.y));
  bool hz=abs(nw+sw-2.*w)+2.*abs(n+s-2.*M)+abs(ne+se-2.*e)>=abs(nw+ne-2.*n)+2.*abs(w+e-2.*M)+abs(sw+se-2.*s);
  float l1=hz?s:w,l2=hz?n:e,g1=abs(l1-M),g2=abs(l2-M),st=hz?p.y:p.x,gr=max(g1,g2)*.25,av;
  if(g1>=g2){st=-st;av=(l1+M)*.5;}else av=(l2+M)*.5;
  vec2 q=u+(hz?vec2(0,st*.5):vec2(st*.5,0)),d=hz?vec2(p.x,0):vec2(0,p.y),a=q-d,b=q+d;float da=0.,db=0.;bool ea=false,eb=false;
  for(int i=0;i<9;i++){float k=i<1?1.:i<5?1.5:i<7?2.5:5.;if(!ea){da=L(a)-av;ea=abs(da)>=gr;if(!ea)a-=d*k;}if(!eb){db=L(b)-av;eb=abs(db)>=gr;if(!eb)b+=d*k;}if(ea&&eb)break;}
  float x=hz?u.x-a.x:u.y-a.y,y=hz?b.x-u.x:b.y-u.y;bool ne1=x<y;float of=((ne1?da:db)<0.)!=(M<av)?.5-min(x,y)/(x+y):0.;
  float sb=clamp(abs((2.*(n+s+e+w)+ne+sw+nw+se)/12.-M)/rg,0.,1.);sb=(3.-2.*sb)*sb*sb;of=max(of,sb*sb*.6);
  c=textureLod(uA,u+(hz?vec2(0,of*st):vec2(of*st,0)),0.).rgb;}
 c+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.022*(1.-uDark); // grain last, so that it stays grain
 o=vec4(c,1);}`;
