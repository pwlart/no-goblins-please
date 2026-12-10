// A sky pass and one ordered triangle stream. Stroke widths are in scene units,
// so the silhouette is independent of the platform's native GL line widths.
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  // Use matching varying precision in both shaders, including on WebGL 1 chips without fragment highp.
  const skyUV = `#ifdef GL_FRAGMENT_PRECISION_HIGH
    varying highp vec2 uv;
    #else
    varying mediump vec2 uv;
    #endif`;
  const skyVS = `attribute vec2 pos;
    ${skyUV}
    void main(){ uv=pos*.5+.5; gl_Position=vec4(pos,0.,1.); }`;
  const skyFS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    ${skyUV}
    uniform vec2 orbitOffset;
    uniform vec3 skySettings; // star density, moon X and pixel height in sky units
    vec3 hash3(vec2 cell){
      vec3 p=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      p+=dot(p,p.yxz+19.19);
      return fract((p.xxy+p.yzz)*p.zyx);
      #else
      p+=fract(dot(p,p.yxz+vec3(3.1,2.7,1.3)));
      return fract((p.xxy+p.yzz)*p.zyx*5.);
      #endif
    }
    float cloud(vec2 p){
      vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      vec3 a=hash3(i), b=hash3(i+vec2(1.,0.));
      vec3 c=hash3(i+vec2(0.,1.)), d=hash3(i+1.);
      return mix(mix(a.x,b.x,f.x),mix(c.x,d.x,f.x),f.y);
    }
    // A small apparent roll and an elliptical displacement. Near stars travel further.
    vec2 projectSky(vec2 p,float depth){
      p-=vec2(1.13,.14);
      float roll=orbitOffset.y*.011*depth;
      return p+vec2(-p.y,p.x)*roll+vec2(1.13,.14)+orbitOffset*vec2(.052,.026)*depth;
    }
    vec3 stars(vec2 p,float freq,float band,float nearLayer){
      vec2 grid=p*freq, cell=floor(grid);
      vec3 h=hash3(cell+31.7*nearLayer);
      vec2 local=fract(grid)-(.18+.64*h.xy);
      float density=skySettings.x*mix(.24+.67*band,.50,nearLayer);
      float visible=skySettings.x>0.?smoothstep(h.z-.018,h.z+.018,density):0.;
      float light=fract(dot(h.xy,vec2(13.71,7.38)));
      float radius=mix(.036+.048*light,.024+.021*light,nearLayer);
      float aa=clamp(skySettings.z*freq*.68,.004,.19);
      float d=length(local);
      float core=(1.-smoothstep(max(.001,radius-aa),radius+aa,d))*min(1.,radius/aa);
      float bright=nearLayer*smoothstep(.72,.99,light);
      vec2 ds=abs(local);
      float spike=(1.-smoothstep(.0,.018+aa,min(ds.x,ds.y)))*(1.-smoothstep(.014,.142,max(ds.x,ds.y)));
      float wing=bright*(.33*spike+.17*(1.-smoothstep(.0,.15,d)));
      vec3 tint=mix(vec3(.50,.73,.92),vec3(.96,.77,.55),smoothstep(.60,.95,h.y));
      return tint*(core*(.41+.34*light+nearLayer*.22)+wing)*visible;
    }
    void main(){
      // Both axes are measured in stage heights, retaining circular pinpoints at all sizes.
      vec2 p=vec2(uv.x*(16./7.),1.-uv.y);
      vec3 col=mix(vec3(.034,.045,.089),vec3(.214,.245,.324),smoothstep(-.16,.83,p.y));
      vec2 moon=p-vec2(skySettings.y,105./560.);
      col+=vec3(.030,.064,.070)*(1.-smoothstep(.0,.35,length(moon)));
      if(p.y<.62){
        vec2 farSky=projectSky(p,.34);
        // An oblique galactic band split by a ragged dust lane. The broad core sits east of the moon.
        float y=.30-.123*farSky.x-.068*sin(farSky.x*2.-.1);
        vec2 g=vec2(farSky.x,farSky.y-y);
        float cloudA=cloud(g*vec2(4.,14.)+vec2(17.,8.));
        float cloudB=cloud(g*vec2(13.,40.)+vec2(4.,12.));
        float clumps=.63*cloudA+.37*cloudB;
        float offset=g.y+.041*(cloudA-.5);
        float band=1.-smoothstep(.008,.146,abs(offset));
        float core=(1.-smoothstep(.0,.082,abs(offset)))*(.40+.60*clumps);
        float lane=1.-smoothstep(.003,.022,abs(offset-.008-.030*(cloudB-.5)));
        float bulge=1.-smoothstep(.0,.80,abs(g.x-1.42));
        vec3 dust=(.32+.68*clumps)*(vec3(.064,.051,.097)*band+
          vec3(.105,.100,.125)*core+vec3(.058,.025,.002)*bulge*core)*(1.-lane*.65);
        vec3 lights=stars(farSky,40.,band,0.)+stars(projectSky(p,1.),13.,band,1.);
        float night=1.-smoothstep(.34,.62,p.y);
        float unocculted=smoothstep(27./560.,29./560.,length(moon));
        col+=(dust+lights)*night*unocculted;
      }
      gl_FragColor=vec4(col,1.);
    }`;
  const surfaceVaryings=`varying mediump vec4 tint;
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    varying highp vec2 stage;
    #else
    varying mediump vec2 stage;
    #endif`;
  const geomVS=`attribute vec2 pos; attribute vec4 colour; ${surfaceVaryings}
    void main(){gl_Position=vec4(pos*vec2(2./1280.,-2./560.)+vec2(-1.,1.),0.,1.);stage=pos;tint=colour;}`;
  // Intersect a finite ray with the same opaque caps the simulation uses. The near
  // face catches a little grazing light. A ray that exits the far face casts a shadow.
  const geomFS=`#ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    ${surfaceVaryings}
    uniform vec4 lamp; // stage x/y, radius and power
    uniform vec4 caps[9];
    uniform int capCount;
    bool slab(float d,float lo,float hi,inout float entry,inout float exitAt){
      // All slab units are normalised by the lamp radius for mediump hardware.
      if(abs(d)<.001)return lo<0. && hi>0.;
      float a=lo/d,b=hi/d;entry=max(entry,min(a,b));exitAt=min(exitAt,max(a,b));
      return entry<exitAt;
    }
    void main(){
      gl_FragColor=tint;
      if(lamp.w<=0.)return;
      vec2 ray=(stage-lamp.xy)/lamp.z;
      float r=length(ray);if(r>=1.)return;
      float light=(1.-r)*(1.-r)*lamp.w;
      for(int i=0;i<9;i++){
        if(i>=capCount)break;
        vec4 cap=caps[i];float enter=0.,leave=1.;
        if(slab(ray.x,cap.x,cap.z,enter,leave)&&slab(ray.y,cap.y,cap.w,enter,leave)){
          // A painted cap has a front face. Model a shallow bevel at the lit edge
          // then let the thick masonry go dark. Nothing behind the cap receives light.
          if(leave<.999){light=0.;break;}
          float depth=(1.-enter)*r*lamp.z;
          light*=1.-smoothstep(2.,21.,depth);
        }
      }
      vec3 reflected=(.24+.90*tint.rgb)*vec3(1.,.51,.19);
      gl_FragColor.rgb=tint.rgb+(1.-tint.rgb)*reflected*min(light*1.65,1.35);
    }`;
  function program(gl, vsSource, fsSource) {
    const p = gl.createProgram();
    function attach(type, text) {
      const s = gl.createShader(type);
      gl.shaderSource(s,text); gl.compileShader(s);
      if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p,s); gl.deleteShader(s);
    }
    attach(gl.VERTEX_SHADER,vsSource); attach(gl.FRAGMENT_SHADER,fsSource);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    return p;
  }
  const colours = new Map();
  function rgb(hex) {
    let c=colours.get(hex);
    if(!c) {
      const n=parseInt(hex.slice(1),16);
      c=[(n>>16)/255,((n>>8)&255)/255,(n&255)/255];
      colours.set(hex,c);
    }
    return c;
  }
  function cross(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);}
  function makeRenderer(gl) {
    const sky=program(gl,skyVS,skyFS), geom=program(gl,geomVS,geomFS);
    const quad=gl.createBuffer(), mesh=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,quad);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const skyPos=gl.getAttribLocation(sky,'pos'), orbitOffset=gl.getUniformLocation(sky,'orbitOffset');
    const skySettings=gl.getUniformLocation(sky,'skySettings');
    const pos=gl.getAttribLocation(geom,'pos'), tint=gl.getAttribLocation(geom,'colour');
    const lampLoc=gl.getUniformLocation(geom,'lamp'), capCount=gl.getUniformLocation(geom,'capCount');
    const capData=gl.getUniformLocation(geom,'caps[0]'), caps=new Float32Array(9*4);
    let firstReceiver=-1,endReceiver=-1;
    let vertices=new Float32Array(6*16384), used=0, glow=true, gpuBytes=0;
    function put(x,y,c,a) {
      if(used+6>vertices.length){const next=new Float32Array(vertices.length*2);next.set(vertices);vertices=next;}
      vertices[used++]=x;vertices[used++]=y;vertices[used++]=c[0];vertices[used++]=c[1];vertices[used++]=c[2];vertices[used++]=a;
    }
    function poly(points,hex,a=1,opacity) {
      const n=points.length;if(n<3||a<=0)return;const c=rgb(hex);
      function tri(i,j,k){for(const idx of [i,j,k])put(points[idx][0],points[idx][1],c,opacity?a*opacity[idx]:a);}
      let area=0; for(let i=0,j=n-1;i<n;j=i++)area+=points[j][0]*points[i][1]-points[i][0]*points[j][1];
      const side=Math.sign(area); if(!side)return;
      if(points.every((v,i)=>side*cross(points[(i+n-1)%n],v,points[(i+1)%n])>=-1e-5)){
        for(let i=1;i<n-1;i++)tri(0,i,i+1); return;
      }
      const ids=points.map((_,i)=>i);
      while(ids.length>2){
        let clipped=false;
        for(let k=0;k<ids.length;k++){
          const i=ids[(k+ids.length-1)%ids.length],j=ids[k],l=ids[(k+1)%ids.length];
          const v=side*cross(points[i],points[j],points[l]);
          if(Math.abs(v)<1e-5){ids.splice(k,1);clipped=true;break;}
          if(v<0)continue;
          if(ids.some(h=>h!==i&&h!==j&&h!==l&&
            side*cross(points[i],points[j],points[h])>=0&&side*cross(points[j],points[l],points[h])>=0&&
            side*cross(points[l],points[i],points[h])>=0))continue;
          tri(i,j,l);ids.splice(k,1);clipped=true;break;
        }
        if(!clipped)break;
      }
    }
    // Offset a polyline along the bisector at each joint. Cap the miter on sharp turns.
    function ribbon(points,c,w,a) {
      let prev=null,nx=0,ny=0;
      for(let i=0;i<points.length;i++){
        const [x,y]=points[i],q=points[i+1];let mx=nx,my=ny;
        if(q){
          const dx=q[0]-x,dy=q[1]-y,len=Math.hypot(dx,dy);
          if(len<.001)continue;
          const ax=-dy/len,ay=dx/len;
          if(prev){const d=Math.max(.56,1+nx*ax+ny*ay);mx=(nx+ax)/d;my=(ny+ay)/d;}
          else{mx=ax;my=ay;} nx=ax;ny=ay;
        }
        const ox=mx*w*.5,oy=my*w*.5;
        const l=[x+ox,y+oy],r=[x-ox,y-oy];
        if(prev){for(const v of [prev[0],prev[1],l,l,prev[1],r])put(v[0],v[1],c,a);}
        prev=[l,r];
      }
    }
    const draw={poly,
      receiveTorch(on){if(on)firstReceiver=used/6;else endReceiver=used/6;},
      line:(p,c,w=1,a=1)=>ribbon(p,rgb(c),w,a),
      beam(p,hex,w=1,a=1){
        const c=rgb(hex);
        if(glow){ribbon(p,c,w+13,a*.045);ribbon(p,c,w+6,a*.11);ribbon(p,c,w+2.3,a*.22);}
        ribbon(p,c,w,a);
      },
      disc(x,y,r,hex,a=1){
        const segments=Math.max(9,Math.min(96,Math.ceil(r*1.35))),c=rgb(hex);
        let lastX=x+r,lastY=y;
        for(let i=1;i<=segments;i++){
          const ang=TAU*i/segments,px=x+Math.cos(ang)*r,py=y+Math.sin(ang)*r;
          put(x,y,c,a);put(lastX,lastY,c,a);put(px,py,c,a);lastX=px;lastY=py;
        }
      }
    };
    return function frame(view) {
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.disable(gl.BLEND);gl.useProgram(sky);
      gl.bindBuffer(gl.ARRAY_BUFFER,quad);gl.enableVertexAttribArray(skyPos);
      gl.vertexAttribPointer(skyPos,2,gl.FLOAT,false,0,0);
      const {starDensity,orbit}=view.settings || globalThis.VesperScene.defaults;
      const a=TAU*view.phase;
      gl.uniform2f(orbitOffset,(Math.cos(a)-1)*orbit,Math.sin(a)*orbit);
      gl.uniform3f(skySettings,starDensity,(320-view.offset(.045))/560,1/gl.drawingBufferHeight);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.disableVertexAttribArray(skyPos);
      firstReceiver=endReceiver=-1;used=0;glow=view.glow;const decalCount=globalThis.VesperScene.render(draw,view);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(geom);gl.bindBuffer(gl.ARRAY_BUFFER,mesh);
      if(vertices.byteLength>gpuBytes){gpuBytes=vertices.byteLength;gl.bufferData(gl.ARRAY_BUFFER,gpuBytes,gl.DYNAMIC_DRAW);}
      gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices.subarray(0,used));
      gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,24,0);
      gl.enableVertexAttribArray(tint);gl.vertexAttribPointer(tint,4,gl.FLOAT,false,24,8);
      const count=used/6, light=view.mode==='play'&&VesperPlay.torchLight(view.playState);
      gl.uniform4f(lampLoc,0,0,1,0);
      if(light && firstReceiver>=0 && endReceiver>firstReceiver){
        const {x,y,radius,power}=light, lx=x-view.offset(1);
        gl.drawArrays(gl.TRIANGLES,0,firstReceiver);
        let n=0;
        for(const box of VesperPlay.opaqueStone){
          if(box.x2<x-radius || box.x1>x+radius || box.y2<y-radius || box.y1>y+radius)continue;
          // Clip to the light footprint so even mediump slabs stay close to the origin.
          caps[n++]=Math.max(-1,(box.x1-x)/radius);caps[n++]=Math.max(-1,(box.y1-y)/radius);
          caps[n++]=Math.min(1,(box.x2-x)/radius);caps[n++]=Math.min(1,(box.y2-y)/radius);
        }
        if(n)gl.uniform4fv(capData,caps.subarray(0,n));
        gl.uniform1i(capCount,n/4);
        gl.uniform4f(lampLoc,lx,y,radius,power);
        gl.drawArrays(gl.TRIANGLES,firstReceiver,endReceiver-firstReceiver);
        gl.uniform4f(lampLoc,0,0,1,0);
        if(endReceiver<count)gl.drawArrays(gl.TRIANGLES,endReceiver,count-endReceiver);
      }else gl.drawArrays(gl.TRIANGLES,0,count);
      gl.disableVertexAttribArray(pos);gl.disableVertexAttribArray(tint);
      return decalCount;
    };
  }
  globalThis.makeVesperRenderer=makeRenderer;
})();
