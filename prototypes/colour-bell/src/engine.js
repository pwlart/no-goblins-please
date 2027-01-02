'use strict';
const VW=1280,VH=560,TAU=Math.PI*2;
const {sin,cos,abs,min,max,hypot,atan2,exp,floor,random,sqrt,PI,sign}=Math;
const lerp=(a,b,t)=>a+(b-a)*t, clamp=(x,a,b)=>x<a?a:x>b?b:x, ss=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const rnd=(a,b)=>a+random()*(b-a);
function C(h,i=1){h=((h%360)+360)%360/60;const f=n=>{const k=(n+h)%6;return clamp(max(abs(k-3)-1,0),0,1)};return[(f(0)*.97+.03)*i,(f(4)*.93+.03)*i,(f(2)*.97+.03)*i]}
const cv=document.getElementById('c'),gl=cv.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:true});
if(!gl){document.getElementById('err').hidden=false;throw Error('no webgl2')}
const HF=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
function prog(v,f){const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const o=gl.createShader(t);gl.shaderSource(o,'#version 300 es\nprecision highp float;\n'+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));gl.attachShader(p,o)}
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const a=gl.getActiveUniform(p,i);u[a.name]=gl.getUniformLocation(p,a.name)}return{p,u}}
const pGlow=prog(`layout(location=0)in vec4 ab;layout(location=1)in vec4 wk;layout(location=2)in vec4 cg;
out vec2 q;out vec2 wp;flat out vec4 k;flat out vec3 col;flat out float L;
void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);vec2 d=ab.zw-ab.xy;L=length(d);vec2 t=L>1e-3?d/L:vec2(1,0),n=vec2(-t.y,t.x);
float pad=wk.z<.5?wk.x*wk.w:max(wk.x,wk.y)+2.;float al=wk.z<.5?mix(-pad,L+pad,c.x):L*c.x;float ac=(c.y*2.-1.)*pad;
q=vec2(al,ac);k=wk;col=cg.rgb;wp=ab.xy+t*al+n*ac;gl_Position=vec4(wp.x/640.-1.,1.-wp.y/280.,0,1);}`,
`in vec2 q;in vec2 wp;flat in vec4 k;flat in vec3 col;flat in float L;uniform float T;uniform sampler2D FG;out vec4 o;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){if(k.z<.5){float d=length(vec2(q.x-clamp(q.x,0.,L),q.y)),p=k.x*k.w;float core=1.-smoothstep(k.x*.45,k.x*1.1+.35,d);float g=pow(max(0.,1.-d/p),3.);
o=vec4(col*(core*1.5+g*.33),0);}
else{float u=q.x/L,hw=mix(k.x,k.y,u),x=abs(q.y)/hw;float body=pow(max(0.,1.-x*x),1.4);
float s=n2(wp*.011+vec2(T*.22,-T*.09))*.6+n2(wp*.027-vec2(T*.31,T*.05))*.4;s=(.3+1.5*s*s)*(.25+1.5*texture(FG,vec2(wp.x/1280.,1.-wp.y/560.)).r);
float e=exp(-pow((x-.95)*hw*.5,2.))*k.w;float f=(1.-u)*(1.-u)*.75+.25*(1.-smoothstep(.7,1.,u));
o=vec4(col*(body*s+e*.8)*f,0);}}`);
const pPoly=prog(`layout(location=0)in vec2 a;layout(location=1)in vec4 c;out vec4 v;void main(){v=c;gl_Position=vec4(a.x/640.-1.,1.-a.y/280.,0,1);}`,`in vec4 v;out vec4 o;void main(){o=v;}`);
const VQ=`out vec2 uv;void main(){vec2 c=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=c;gl_Position=vec4(c*2.-1.,0,1);}`;
const pTrail=prog(VQ,`in vec2 uv;uniform sampler2D A,B;uniform vec4 P;out vec4 o;void main(){vec2 p=(uv-.5)*P.y+.5+P.zw;vec3 b=texture(B,p).rgb*P.x;o=vec4(max(b-.0008,min(texture(A,uv).rgb,vec3(6.))),1);}`);
const pDown=prog(VQ,`in vec2 uv;uniform sampler2D A;uniform vec2 px;out vec4 o;void main(){vec3 c=texture(A,uv).rgb*4.;c+=texture(A,uv+px).rgb+texture(A,uv-px).rgb+texture(A,uv+vec2(px.x,-px.y)).rgb+texture(A,uv-vec2(px.x,-px.y)).rgb;o=vec4(min(c/8.,vec3(20.)),1);}`);
const pUp=prog(VQ,`in vec2 uv;uniform sampler2D A;uniform vec2 px;uniform float g;out vec4 o;void main(){vec3 c=vec3(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture(A,uv+px*vec2(x,y)).rgb*float((2-abs(x))*(2-abs(y)));o=vec4(c/16.*g,1);}`);
const pOut=prog(VQ,`in vec2 uv;uniform sampler2D A,B,D,BG,BU,FG;uniform vec4 P;uniform vec3 amb,fogc,bg0,bg1;uniform float T;uniform vec4 LP[8];uniform vec3 LC[8];uniform vec4 Q;out vec4 o;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float lum(vec2 u){return dot(texture(BG,u).rgb,vec3(.33));}
void main(){vec2 px=vec2(uv.x*1280.,(1.-uv.y)*560.);vec2 e=vec2(2.2/1280.,2.2/560.);vec4 s=texture(A,uv);vec3 bl=texture(B,uv).rgb;
vec3 al=pow(texture(BG,uv).rgb,vec3(2.1));float bump=Q.x;
vec2 g=vec2(lum(uv+vec2(e.x,0))-lum(uv-vec2(e.x,0)),lum(uv-vec2(0,e.y))-lum(uv+vec2(0,e.y)))*bump;
vec2 bu=vec2(fract((px.x+Q.y)/2560.),1.-(px.y+Q.z+280.)/840.),be=vec2(1.3/2560.,1.3/840.);vec4 b=texture(BU,bu)*step(0.,bu.y)*step(bu.y,1.);float ch=clamp(b.a,0.,1.);
g+=vec2(texture(BU,bu+vec2(be.x,0)).a-texture(BU,bu-vec2(be.x,0)).a,texture(BU,bu-vec2(0,be.y)).a-texture(BU,bu+vec2(0,be.y)).a)*-1.1*min(bump,1.);
vec3 Lt=amb,Lf=amb*1.5;for(int i=0;i<8;i++){vec2 d=LP[i].xy-px;float r=LP[i].z;if(r<1.)continue;float q=dot(d,d)/(r*r);float a=exp(-q*1.5);Lt+=LC[i]*a*max(0.,1.+dot(g,normalize(d+1e-3))*4.5);Lf+=LC[i]*a*.85;}
vec2 bg=vec2(dot(textureLod(B,uv+vec2(.012,0),0.).rgb-textureLod(B,uv-vec2(.012,0),0.).rgb,vec3(1)),dot(textureLod(B,uv-vec2(0,.026),0.).rgb-textureLod(B,uv+vec2(0,.026),0.).rgb,vec3(1)));
Lt+=bl*P.z*max(0.,1.+dot(g,bg/(length(bg)+.02))*4.5);
al*=1.-ch*.9;vec3 c=al*Lt*(1.-s.a);
float n=h(floor(px*1.3)+Q.y);vec3 em=b.rgb*(.55+.75*n);c+=em*(1.-s.a);
float f=texture(FG,uv).r;c*=1.-min(.6,f*.3);c+=f*(fogc*Lf+bl*P.w*1.7+em*.3)*(1.-s.a*.7);
c+=s.rgb+texture(D,uv).rgb*P.x*(1.-s.a*.9)+bl*P.y;
c+=mix(bg0,bg1,uv.y)*(1.-s.a);vec2 d=uv-.5;c*=1.-dot(d,d)*.9;c=1.-exp(-c*1.25);c=pow(c,vec3(.92));o=vec4(c+(h(gl_FragCoord.xy+T)-.5)*.014,1);}`);
// what the laser burns into the wall: rgb = heat, a = char. World-wide, wraps every 2560 px; from world height BY down, BH high, so that it stays put when the view rises
const BH=840,BY=-280;
const pBurn=prog(`layout(location=0)in vec4 ab;layout(location=1)in vec4 c;layout(location=2)in vec2 w;out vec2 q;flat out vec4 col;flat out vec2 k;flat out float L;
void main(){vec2 u=vec2(gl_VertexID&1,gl_VertexID>>1),d=ab.zw-ab.xy;L=length(d);vec2 t=L>1e-3?d/L:vec2(1,0),n=vec2(-t.y,t.x);float p=w.x*5.;float a=mix(-p,L+p,u.x),b=(u.y*2.-1.)*p;q=vec2(a,b);col=c;k=w;vec2 z=ab.xy+t*a+n*b;gl_Position=vec4(z.x/1280.-1.,1.-(z.y+280.)/420.,0,1);}`,
`in vec2 q;flat in vec4 col;flat in vec2 k;flat in float L;out vec4 o;void main(){float d=length(vec2(q.x-clamp(q.x,0.,L),q.y));float c=1.-smoothstep(k.x*.5,k.x*1.3,d),s=pow(max(0.,1.-d/(k.x*5.)),2.5);o=vec4(col.rgb*(c+s*.12),col.a*(c+s*.42));}`);
const pFade=prog(VQ,`uniform vec4 P;out vec4 o;void main(){o=P;}`);
const pImg=prog(`layout(location=0)in vec2 z;uniform vec4 R,S;out vec2 t;out vec2 p;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);p=R.xy+c*R.zw;t=mix(S.xy,S.zw,c);gl_Position=vec4(p.x/640.-1.,1.-p.y/280.,0,1);}`,
`in vec2 t;in vec2 p;uniform sampler2D A;uniform vec4 C,M;uniform float T;out vec4 o;void main(){vec4 a=texture(A,t);float k=1.;if(M.z>=0.){vec2 d=p-M.xy;float an=atan(d.y,d.x);float r=length(d)+sin(an*9.+T*3.)*9.+sin(an*23.-T*5.)*4.;k=smoothstep(0.,14.,M.z-r);}o=vec4(a.rgb*C.rgb,a.a*C.a*k);}`);
// fog: a small fluid; whatever moves drags it along
const pAdv=prog(VQ,`in vec2 uv;uniform sampler2D V,A;uniform vec4 P;uniform float T;uniform int m;uniform vec4 F[12];uniform float R[12];uniform vec4 G;out vec4 o;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){vec2 u=uv+vec2(P.y/1280.,0);vec2 v=texture(V,u).xy;vec2 q=u-v*P.x*vec2(1./1280.,-1./560.);vec4 a=texture(A,q);vec2 w=vec2(uv.x*1280.,(1.-uv.y)*560.);
if(m==0){vec2 z=a.xy*P.z;for(int i=0;i<12;i++){if(R[i]<1.)continue;vec2 d=w-F[i].xy;float k=exp(-dot(d,d)/(R[i]*R[i]));z=mix(z,F[i].zw,k*.55);}vec2 c=(w+vec2(G.w,0))*.008;float e=.08;z+=vec2(n2(c+vec2(0,e)+T*.12)-n2(c-vec2(0,e)+T*.12),-(n2(c+vec2(e,0)+T*.12)-n2(c-vec2(e,0)+T*.12)))*G.z*P.x*60.;o=vec4(z,0,1);}
else{vec2 c=w+vec2(G.w,0);float b=n2(c*.0065+vec2(T*.05,0))*.6+n2(c*.019-vec2(T*.09,0))*.4;b=smoothstep(.3,.85,b)*(G.x+G.y*smoothstep(260.,520.,w.y));float d=mix(a.r,b,P.w);for(int i=0;i<12;i++){if(R[i]<1.)continue;vec2 k=w-F[i].xy;d*=1.-exp(-dot(k,k)/(R[i]*R[i]*.35))*min(.10,length(F[i].zw)*.0003);}o=vec4(d,0,0,1);}}`);
const pDiv=prog(VQ,`in vec2 uv;uniform sampler2D V;uniform vec2 px;out vec4 o;void main(){o=vec4(.5*(texture(V,uv+vec2(px.x,0)).x-texture(V,uv-vec2(px.x,0)).x+texture(V,uv-vec2(0,px.y)).y-texture(V,uv+vec2(0,px.y)).y),0,0,1);}`);
const pJac=prog(VQ,`in vec2 uv;uniform sampler2D A,B;uniform vec2 px;out vec4 o;void main(){o=vec4((texture(A,uv+vec2(px.x,0)).r+texture(A,uv-vec2(px.x,0)).r+texture(A,uv+vec2(0,px.y)).r+texture(A,uv-vec2(0,px.y)).r-texture(B,uv).r)*.25,0,0,1);}`);
const pPrj=prog(VQ,`in vec2 uv;uniform sampler2D A,V;uniform vec2 px;out vec4 o;void main(){vec2 v=texture(V,uv).xy;o=vec4(v-.5*vec2(texture(A,uv+vec2(px.x,0)).r-texture(A,uv-vec2(px.x,0)).r,texture(A,uv-vec2(0,px.y)).r-texture(A,uv+vec2(0,px.y)).r),0,1);}`);
let W=0,H=0,FB={};
function tgt(w,h){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);if(HF)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,null);else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
 const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);return{t,f,w,h}}
function resize(){const st=document.getElementById('stage').getBoundingClientRect();let cw=min(st.width,st.height*VW/VH);if(cw<50)cw=1280;cv.style.width=cw+'px';cv.style.height=cw*VH/VW+'px';
 const w=floor(clamp(cw*min(devicePixelRatio||1,2),640,1680)),h=floor(w*VH/VW);if(w===W)return;W=w;H=h;cv.width=W;cv.height=H;
 for(const k in FB)for(const f of[].concat(FB[k])){gl.deleteTexture(f.t);gl.deleteFramebuffer(f.f)}
 FB={bg:tgt(W,H),fv:[tgt(320,140),tgt(320,140)],fd:[tgt(320,140),tgt(320,140)],fp:[tgt(320,140),tgt(320,140)],dv:tgt(320,140),s:tgt(W,H),tr:[tgt(W>>1,H>>1),tgt(W>>1,H>>1)],b:[1,2,3,4,5,6].map(i=>tgt(max(2,W>>i),max(2,H>>i)))}}
let BURN=null;const MB=8000,BD=new Float32Array(MB*10);let nb=0,lights=[],pushes=[],layers=[],lastCam=0,acF=0,camDx=0;
const vaoB=gl.createVertexArray(),bB=gl.createBuffer();gl.bindVertexArray(vaoB);gl.bindBuffer(gl.ARRAY_BUFFER,bB);gl.bufferData(gl.ARRAY_BUFFER,BD.byteLength,gl.DYNAMIC_DRAW);[[0,4,0],[1,4,16],[2,2,32]].forEach(([i,n,o])=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,40,o);gl.vertexAttribDivisor(i,1)});
function burn(ax,ay,bx,by,w,c,i,ch){const m=floor(ax/2560)*2560;for(const o of[0,-2560]){if(o&&max(ax,bx)-m<2540&&min(ax,bx)-m>20)continue;if(nb>=MB)return;const k=nb++*10;BD[k]=ax-m+o;BD[k+1]=ay;BD[k+2]=bx-m+o;BD[k+3]=by;BD[k+4]=c[0]*i+.55*i;BD[k+5]=c[1]*i+.22*i;BD[k+6]=c[2]*i+.06*i;BD[k+7]=ch;BD[k+8]=w;BD[k+9]=0}}
const light=(x,y,r,c,i=1)=>{if(lights.length<8)lights.push([X(x),Y(y),r,c[0]*i,c[1]*i,c[2]*i])};
const push=(x,y,vx,vy,r)=>{if(pushes.length<12)pushes.push([X(x),Y(y),vx,vy,r])};
const TX={};function loadImg(n,src,rep){const t=gl.createTexture(),im=new Image();TX[n]={t,w:1,h:1,ok:false};im.onload=()=>{gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);gl.generateMipmap(gl.TEXTURE_2D);for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,rep||gl.MIRRORED_REPEAT],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);TX[n].w=im.width;TX[n].h=im.height;TX[n].ok=true};im.src=src}
// picture strip across the whole view: par 1 = moves with the world, 0 = fixed
// f = upside down, to go on above; m = [x,y,r]: only inside this ragged circle of the world
const strip=(n,y,h,par,c=[1,1,1],a=1,m=null,f=false)=>layers.push({n,y,h,par,c,a,m,f});
// --- drawing lists
const MG=60000,MP=60000,GD=new Float32Array(MG*12),PD=new Float32Array(MP*6);let ng=0,np=0,bt=[];
const vaoG=gl.createVertexArray(),bG=gl.createBuffer(),vaoP=gl.createVertexArray(),bP=gl.createBuffer(),vaoE=gl.createVertexArray();
gl.bindVertexArray(vaoG);gl.bindBuffer(gl.ARRAY_BUFFER,bG);gl.bufferData(gl.ARRAY_BUFFER,GD.byteLength,gl.DYNAMIC_DRAW);for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribDivisor(i,1)}
gl.bindVertexArray(vaoP);gl.bindBuffer(gl.ARRAY_BUFFER,bP);gl.bufferData(gl.ARRAY_BUFFER,PD.byteLength,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(0,2,gl.FLOAT,false,24,0);gl.vertexAttribPointer(1,4,gl.FLOAT,false,24,8);
const cam={x:0,y:0,z:1};
const X=x=>(x-cam.x-640)*cam.z+640,Y=y=>(y-cam.y-280)*cam.z+280;
function bat(t){const l=bt[bt.length-1];if(l&&l.t===t)return l;const b={t,s:t?np:ng,n:0};bt.push(b);return b}
function inst(ax,ay,bx,by,w0,w1,kind,k,c,i){if(ng>=MG)return;const Ax=X(ax),Ay=Y(ay),Bx=X(bx),By=Y(by);if(max(Ax,Bx)<-120||min(Ax,Bx)>VW+120||max(Ay,By)<-120||min(Ay,By)>VH+120)return;const o=ng++*12;GD[o]=Ax;GD[o+1]=Ay;GD[o+2]=Bx;GD[o+3]=By;GD[o+4]=w0*cam.z;GD[o+5]=w1*cam.z;GD[o+6]=kind;GD[o+7]=k;GD[o+8]=c[0]*i;GD[o+9]=c[1]*i;GD[o+10]=c[2]*i;bat(0).n++}
const line=(ax,ay,bx,by,w,c,i=1,g=9)=>inst(ax,ay,bx,by,w,w,0,g,c,i);
const dot=(x,y,w,c,i=1,g=7)=>inst(x,y,x,y,w,w,0,g,c,i);
const cone=(x,y,a,len,w0,w1,c,i=.5,edge=0)=>inst(x,y,x+cos(a)*len,y+sin(a)*len,w0,w1,1,edge,c,i);
function pl(p,w,c,i=1,g=9,close){for(let j=1;j<p.length;j++)line(p[j-1][0],p[j-1][1],p[j][0],p[j][1],w,c,i,g);if(close){const a=p[p.length-1];line(a[0],a[1],p[0][0],p[0][1],w,c,i,g)}}
function vtx(x,y,c,a){const o=np++*6;PD[o]=X(x);PD[o+1]=Y(y);PD[o+2]=c[0];PD[o+3]=c[1];PD[o+4]=c[2];PD[o+5]=a}
const INK=[.004,.005,.014];
function poly(p,c=INK,a=1){if(np+p.length*3>MP)return;const b=bat(1);for(let j=1;j<p.length-1;j++){vtx(p[0][0],p[0][1],c,a);vtx(p[j][0],p[j][1],c,a);vtx(p[j+1][0],p[j+1][1],c,a);b.n+=3}}
const rect=(x,y,w,h,c,a)=>poly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],c,a);
function circ(x,y,r,w,c,i=1,n=40,a0=0,a1=TAU){let px=x+cos(a0)*r,py=y+sin(a0)*r;for(let j=1;j<=n;j++){const a=a0+(a1-a0)*j/n,qx=x+cos(a)*r,qy=y+sin(a)*r;line(px,py,qx,qy,w,c,i);px=qx;py=qy}}
function pass(P,to,set,texs){gl.bindFramebuffer(gl.FRAMEBUFFER,to?to.f:null);gl.viewport(0,0,to?to.w:W,to?to.h:H);gl.useProgram(P.p);texs.forEach(([n,t],i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t.t);gl.uniform1i(P.u[n],i)});set(P.u);gl.drawArrays(gl.TRIANGLES,0,3)}
let look={decay:.86,zoom:1,dx:0,dy:0,trail:.35,bloom:.5,bg0:[.004,.004,.012],bg1:[.006,.004,.018]},T=0,fdt=1;
function begin(){ng=np=nb=0;bt=[];lights=[];pushes=[];layers=[]}
const uN=(P,n)=>P.u[n]??P.u[n+'[0]'];
function world(dt){ // background, burn marks and fog; before the light is drawn
 if(!BURN){BURN=tgt(2560,BH);for(const w of[gl.TEXTURE_WRAP_S])gl.bindTexture(gl.TEXTURE_2D,BURN.t),gl.texParameteri(gl.TEXTURE_2D,w,gl.REPEAT)}
 gl.bindVertexArray(vaoE);gl.bindFramebuffer(gl.FRAMEBUFFER,FB.bg.f);gl.viewport(0,0,W,H);gl.clearColor(...(look.sky||[0,0,0]),1);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(pImg.p);gl.activeTexture(gl.TEXTURE0);
 for(const l of layers){const t=TX[l.n];if(!t||!t.ok)continue;gl.bindTexture(gl.TEXTURE_2D,t.t);const w=l.h*t.w/t.h,x0=(cam.x*l.par)/w;gl.uniform1i(pImg.u.A,0);gl.uniform4f(pImg.u.R,0,l.y-cam.y*l.par,VW,l.h);gl.uniform4f(pImg.u.S,x0,l.f?1:0,x0+VW/w,l.f?0:1);gl.uniform4f(pImg.u.C,...l.c,l.a);const m=l.m;gl.uniform4f(pImg.u.M,m?X(m[0]):0,m?Y(m[1]):0,m?m[2]:-1,0);gl.uniform1f(pImg.u.T,T);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
 gl.bindFramebuffer(gl.FRAMEBUFFER,BURN.f);gl.viewport(0,0,2560,BH);gl.useProgram(pFade.p);acF+=dt;const cf=acF>1?(acF=0,look.char??.985):1,hf=look.heat||1;gl.uniform4f(pFade.u.P,exp(-dt*.75*hf),exp(-dt*1.5*hf),exp(-dt*2.6*hf),cf);gl.blendFunc(gl.ZERO,gl.SRC_COLOR);gl.blendFuncSeparate(gl.ZERO,gl.SRC_COLOR,gl.ZERO,gl.SRC_ALPHA);gl.drawArrays(gl.TRIANGLES,0,3);
 gl.enable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);{const z=((floor(cam.x+1560)%2560)+2560)%2560;gl.scissor(z,0,360,BH);gl.clear(gl.COLOR_BUFFER_BIT);if(z>2200){gl.scissor(0,0,z-2200,BH);gl.clear(gl.COLOR_BUFFER_BIT)}}gl.disable(gl.SCISSOR_TEST);
 if(nb){gl.bindBuffer(gl.ARRAY_BUFFER,bB);gl.bufferSubData(gl.ARRAY_BUFFER,0,BD,0,nb*10);gl.bindVertexArray(vaoB);gl.useProgram(pBurn.p);gl.blendFunc(gl.ONE,gl.ONE);gl.blendEquation(gl.MAX);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,nb);gl.blendEquation(gl.FUNC_ADD);gl.bindVertexArray(vaoE)}
 gl.disable(gl.BLEND);let dx=cam.x-lastCam;lastCam=cam.x;if(abs(dx)>300)clearBurn();if(abs(dx)>200)dx=0;camDx=dx;const Fv=new Float32Array(48),Rv=new Float32Array(12);pushes.forEach((p,i)=>{Fv.set(p.slice(0,4),i*4);Rv[i]=p[4]});const fg=look.fog||[.5,.8,1];
 const adv=(m,to,src)=>pass(pAdv,to,u=>{gl.uniform4f(u.P,dt,dx,exp(-dt*1.1),1-exp(-dt*.35));gl.uniform1f(u.T,T);gl.uniform1i(u.m,m);gl.uniform4fv(uN(pAdv,'F'),Fv);gl.uniform1fv(uN(pAdv,'R'),Rv);gl.uniform4f(u.G,fg[0],fg[1],fg[2],cam.x%100000)},[['V',FB.fv[0]],['A',src]]);
 adv(0,FB.fv[1],FB.fv[0]);FB.fv.reverse();const px=u=>gl.uniform2f(u.px,1/320,1/140);pass(pDiv,FB.dv,px,[['V',FB.fv[0]]]);for(let i=0;i<14;i++){pass(pJac,FB.fp[1],px,[['A',FB.fp[0]],['B',FB.dv]]);FB.fp.reverse()}pass(pPrj,FB.fv[1],px,[['A',FB.fp[0]],['V',FB.fv[0]]]);FB.fv.reverse();adv(1,FB.fd[1],FB.fd[0]);FB.fd.reverse()}
function flush(){
 world(min(.05,fdt/60));
 gl.bindBuffer(gl.ARRAY_BUFFER,bG);gl.bufferSubData(gl.ARRAY_BUFFER,0,GD,0,ng*12);gl.bindBuffer(gl.ARRAY_BUFFER,bP);gl.bufferSubData(gl.ARRAY_BUFFER,0,PD,0,np*6);
 gl.bindFramebuffer(gl.FRAMEBUFFER,FB.s.f);gl.viewport(0,0,W,H);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);
 for(const b of bt){if(b.t){gl.useProgram(pPoly.p);gl.bindVertexArray(vaoP);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.TRIANGLES,b.s,b.n)}
  else{gl.useProgram(pGlow.p);gl.uniform1f(pGlow.u.T,T);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,FB.fd[0].t);gl.uniform1i(pGlow.u.FG,0);gl.bindVertexArray(vaoG);gl.bindBuffer(gl.ARRAY_BUFFER,bG);for(let i=0;i<3;i++)gl.vertexAttribPointer(i,4,gl.FLOAT,false,48,b.s*48+i*16);gl.blendFunc(gl.ONE,gl.ONE);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,b.n)}}
 gl.disable(gl.BLEND);gl.bindVertexArray(vaoE);const L=look;
 pass(pTrail,FB.tr[1],u=>gl.uniform4f(u.P,L.decay**fdt,L.zoom**-fdt,L.dx*fdt+camDx/1280,L.dy*fdt),[['A',FB.s],['B',FB.tr[0]]]);FB.tr.reverse();
 let src=FB.s;for(const b of FB.b){pass(pDown,b,u=>gl.uniform2f(u.px,1/src.w,1/src.h),[['A',src]]);src=b}
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);for(let i=5;i>0;i--){const a=FB.b[i];pass(pUp,FB.b[i-1],u=>{gl.uniform2f(u.px,1/a.w,1/a.h);gl.uniform1f(u.g,.8)},[['A',a]])}gl.disable(gl.BLEND);
 const Lp=new Float32Array(32),Lc=new Float32Array(24);lights.forEach((l,i)=>{Lp.set([l[0],l[1],l[2],0],i*4);Lc.set(l.slice(3),i*3)});
 pass(pOut,null,u=>{gl.uniform4f(u.P,L.trail,L.bloom*.3,L.wall??.9,L.fogl??.5);gl.uniform3fv(u.bg0,L.bg0||[0,0,0]);gl.uniform3fv(u.bg1,L.bg1||[0,0,0]);gl.uniform3fv(u.amb,L.amb||[.05,.06,.1]);gl.uniform3fv(u.fogc,L.fogc||[.16,.2,.3]);gl.uniform1f(u.T,T%10);gl.uniform4f(u.Q,L.bump??1.6,((cam.x%2560)+2560)%2560,cam.y,0);gl.uniform4fv(uN(pOut,'LP'),Lp);gl.uniform3fv(uN(pOut,'LC'),Lc)},[['A',FB.s],['B',FB.b[0]],['D',FB.tr[0]],['BG',FB.bg],['BU',BURN],['FG',FB.fd[0]]])}
function clearFog(){for(const t of[...(FB.fd||[]),...(FB.fv||[])]){gl.bindFramebuffer(gl.FRAMEBUFFER,t.f);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)}}
function clearBurn(){if(BURN){gl.bindFramebuffer(gl.FRAMEBUFFER,BURN.f);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)}}
// --- sound (off until switched on)
let ac=null,mix,son=false;
function sound(on){son=on;if(on&&!ac){ac=new AudioContext();mix=ac.createGain();mix.gain.value=.22;const d=ac.createDelay(1),f=ac.createGain();d.delayTime.value=.31;f.gain.value=.38;mix.connect(ac.destination);mix.connect(d);{const n=ac.sampleRate*3.6|0,b=ac.createBuffer(2,n,ac.sampleRate);for(let c=0;c<2;c++){const q=b.getChannelData(c);for(let i=0;i<n;i++)q[i]=(random()*2-1)*(1-i/n)**3.2}const v=ac.createConvolver(),z=ac.createGain();v.buffer=b;z.gain.value=.55;mix.connect(v);v.connect(z);z.connect(ac.destination)}d.connect(f);f.connect(d);f.connect(ac.destination)}if(ac)on?ac.resume():ac.suspend()}
function note(f,d=.5,type='triangle',v=.5){if(!son||!ac||fast)return;const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.008);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(mix);o.start(t);o.stop(t+d+.05)}
const SC=[0,3,5,7,10],deg=n=>146.8*2**((SC[((n%5)+5)%5]+12*floor(n/5))/12);const bell=(f,v=.4)=>{note(f,2.4,'sine',v);note(f*2.76,1.3,'sine',v*.4);note(f*5.4,.6,'sine',v*.2)};
let fast=false;const STAT={fall:0,win:0};
function clearTrail(){for(const t of FB.tr||[]){gl.bindFramebuffer(gl.FRAMEBUFFER,t.f);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)}}
// --- input
const K={},M={x:900,y:300,down:false,hit:false};let press={},manual=0;const auto=()=>manual<=0;
// --- particles
let PA=[];function burst(x,y,c,n=26,v=240,g=200){for(let i=0;i<n;i++){const a=random()*TAU,s=v*(.25+random());PA.push({x,y,vx:cos(a)*s,vy:sin(a)*s,l:1,d:rnd(.9,2),c,g})}}
function stepPA(dt){for(const p of PA){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=p.g*dt;p.vx*=.985;p.l-=dt*p.d}PA=PA.filter(p=>p.l>0)}
function drawPA(){for(const p of PA)line(p.x,p.y,p.x-p.vx*.03,p.y-p.vy*.03,1.1,p.c,p.l*1.4,7)}
// --- the courier: teal outline, black inside, red scarf
const TEAL=[.1,1,.72],RED=[1,.22,.12],GOLD=[1,.68,.2];
function hero(){return{x:0,y:0,vx:0,vy:0,dir:1,ph:0,rot:0,air:false,scarf:null,dead:0}}
function stepScarf(h,nx,ny,dt){if(!h.scarf||hypot(h.scarf[0][0]-nx,h.scarf[0][1]-ny)>160)h.scarf=[...Array(11)].map((_,i)=>[nx-i*5*h.dir,ny,nx-i*5*h.dir,ny]);const s=h.scarf;s[0][0]=nx;s[0][1]=ny;
 for(let i=1;i<s.length;i++){const p=s[i],vx=(p[0]-p[2])*.93,vy=(p[1]-p[3])*.93;p[2]=p[0];p[3]=p[1];p[0]+=vx-h.dir*.22;p[1]+=vy+.07+sin(T*9+i*.8)*.13}
 for(let k=0;k<3;k++)for(let i=1;i<s.length;i++){const a=s[i-1],b=s[i],dx=b[0]-a[0],dy=b[1]-a[1],d=hypot(dx,dy)||1,e=(d-5)/d;if(i===1){b[0]-=dx*e;b[1]-=dy*e}else{a[0]+=dx*e*.5;a[1]+=dy*e*.5;b[0]-=dx*e*.5;b[1]-=dy*e*.5}}}
const frame=(h,lx,ly,s)=>{const x=lx*h.dir*s,y=ly*s,c=cos(h.rot),n=sin(h.rot);return[h.x+x*c-y*n,h.y+x*n+y*c]};
function stepHero(h,dt,s=1){const n=frame(h,-3,-46,s);stepScarf(h,n[0],n[1],dt)}
function courier(h,o={}){const s=o.s||1,I=o.i??1,c=o.c||TEAL,P=(x,y)=>frame(h,x,y,s),w=1.25*s;
 if(h.scarf&&!o.noScarf)for(let i=1;i<h.scarf.length;i++){const a=h.scarf[i-1],b=h.scarf[i];line(a[0],a[1],b[0],b[1],(2.3-i*.13)*s,RED,I*1.1,7)}
 const hip=[0,-25],leg=k=>{let fx,fy;if(h.air){fx=k?11:-9;fy=k?-12:-3}else if(h.still){fx=k?6:-6;fy=0}else{const p=h.ph+k*PI;fx=cos(p)*15;fy=-max(0,sin(p))*12}
  const dx=fx-hip[0],dy=fy-hip[1],d=min(hypot(dx,dy),27.5),a=atan2(dy,dx),b=Math.acos(clamp(d/28,-1,1)),kx=hip[0]+cos(a-b)*14,ky=hip[1]+sin(a-b)*14;
  const j=(k?1:.55)*I;pl([P(...hip),P(kx,ky),P(fx,fy),P(fx+6,fy)],w,c,j,8)};
 leg(0);const f=h.air?-6:sin(h.ph*2)*2;
 const coat=[[-6,-46],[6,-46],[9,-34],[8,-22],[1,-17],[-9,-16+f],[-13,-22+f],[-9,-34]].map(p=>P(...p)),hood=[[-7,-45],[-10,-55],[-3,-64],[6,-61],[11,-54],[6,-46]].map(p=>P(...p));
 poly(coat);poly(hood);leg(1);pl(coat,w,c,I,8,true);pl(hood,w,c,I,8,true);line(...P(-1,-44),...P(-4,-22+f*.5),w*.8,c,I*.5,7);line(...P(3,-55),...P(7,-54.5),1.5*s,GOLD,I*1.5,7);
 const ta=h.air?.5:.1,sx=11,sy=-34,g=(a,b)=>P(sx+a*cos(ta)-b*sin(ta),sy+a*sin(ta)+b*cos(ta));
 pl([P(2,-42),P(7,-34),P(sx,sy)],w,c,I,8);line(...g(0,31),...g(0,-32),w,c,I*.9,8);pl([g(-5,-42),g(-4,-35),g(0,-32),g(4,-35),g(5,-42)],w,[.7,1,.95],I,8)}
function arches(par,y,h,w,c,i){const ox=cam.x*(1-par),i0=floor((cam.x-ox-60)/w)-1;for(let k=i0;k<i0+VW/w+3;k++){const x=k*w+ox,p=[];for(let j=0;j<=10;j++){const t=j/10;p.push([x+w*.06+t*w*.44,y-h*.45-h*.5*sin(t*PI/2)**.8])}
 pl([[x+w*.06,y],...p],1,c,i,6);pl([[x+w*.94,y],...p.map(q=>[2*x+w-q[0],q[1]])],1,c,i,6);line(x,y,x,y-h*1.1,1.4,c,i*.8,6);circ(x+w/2,y-h*.6,w*.13,.8,c,i*.7,14)}}

// a church bell: hum, prime, minor third, fifth, nominal
const toll=(f,v=.35)=>{for(const[r,a,d]of[[.5,.5,5],[1,.7,3.2],[1.19,.5,2.6],[1.5,.25,1.8],[2,.55,1.6],[2.74,.2,.9],[4.1,.1,.4]])note(f*r,d,'sine',v*a)};
const MIN=[0,2,3,5,7,8,11],dm=n=>73.42*2**((MIN[((n%7)+7)%7]+12*floor(n/7))/12);
const hsh=(k,n)=>{const v=sin(k*127.1+n*311.7)*43758.5453;return v-floor(v)};
