// A sky pass and one ordered triangle stream. Stroke widths are in scene units,
// so the silhouette is independent of the platform's native GL line widths.
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const skyVS = 'attribute vec2 pos; varying vec2 uv; void main(){ uv=pos*.5+.5; gl_Position=vec4(pos,0.,1.); }';
  const skyFS = `precision mediump float;
    varying vec2 uv;
    uniform vec2 drift;
    float hash(vec2 p){return fract(sin(dot(mod(p, 79.),vec2(12.27,43.19)))*407.3);}
    void main(){
      vec2 s=vec2(uv.x,1.-uv.y);
      vec3 zenith=vec3(.033,.048,.095), horizon=vec3(.216,.255,.339);
      vec3 col=mix(zenith,horizon,smoothstep(-.16,.83,s.y));
      float veil=exp(-abs(s.y-.48-.052*sin(s.x*5.+drift.y)) * 10.);
      col+=veil*vec3(.024,.012,.034);
      float halo=clamp(1.-length((s-vec2(.24-drift.x*.07,.20))*vec2(1.9,1.)),0.,1.);
      col+=pow(halo,5.)*vec3(.04,.087,.089);
      vec2 g=(s+vec2(drift.x*.033,0.))*vec2(95.,42.);
      vec2 cell=floor(g);
      vec2 p=fract(g)-vec2(.13+.74*hash(cell+3.),.14+.72*hash(cell+7.));
      float star=(1.-smoothstep(.025,.11,length(p)))*step(.82,hash(cell))*(1.-smoothstep(.17,.61,s.y));
      col+=star*vec3(.28,.42,.46);
      gl_FragColor=vec4(col,1.);
    }`;
  const geomVS = `attribute vec2 pos; attribute vec4 colour; varying vec4 tint;
    void main(){gl_Position=vec4(pos*vec2(2./1280.,-2./560.)+vec2(-1.,1.),0.,1.);tint=colour;}`;
  const geomFS = 'precision mediump float; varying vec4 tint; void main(){gl_FragColor=tint;}';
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
    const skyPos=gl.getAttribLocation(sky,'pos'), drift=gl.getUniformLocation(sky,'drift');
    const pos=gl.getAttribLocation(geom,'pos'), tint=gl.getAttribLocation(geom,'colour');
    let vertices=new Float32Array(6*16384), used=0, glow=true, gpuBytes=0;
    function put(x,y,c,a) {
      if(used+6>vertices.length){const next=new Float32Array(vertices.length*2);next.set(vertices);vertices=next;}
      vertices[used++]=x;vertices[used++]=y;vertices[used++]=c[0];vertices[used++]=c[1];vertices[used++]=c[2];vertices[used++]=a;
    }
    function poly(points,hex,a=1) {
      const n=points.length;if(n<3||a<=0)return;const c=rgb(hex);
      function tri(i,j,k){for(const v of [points[i],points[j],points[k]])put(v[0],v[1],c,a);}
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
      gl.uniform2f(drift,view.offset(1)/1280,.15*Math.sin(TAU*view.phase));gl.drawArrays(gl.TRIANGLES,0,3);
      gl.disableVertexAttribArray(skyPos);
      used=0;glow=view.glow;globalThis.VesperScene.render(draw,view);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(geom);gl.bindBuffer(gl.ARRAY_BUFFER,mesh);
      if(vertices.byteLength>gpuBytes){gpuBytes=vertices.byteLength;gl.bufferData(gl.ARRAY_BUFFER,gpuBytes,gl.DYNAMIC_DRAW);}
      gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices.subarray(0,used));
      gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,24,0);
      gl.enableVertexAttribArray(tint);gl.vertexAttribPointer(tint,4,gl.FLOAT,false,24,8);
      gl.drawArrays(gl.TRIANGLES,0,used/6);gl.disableVertexAttribArray(pos);gl.disableVertexAttribArray(tint);
    };
  }
  globalThis.makeVesperRenderer=makeRenderer;
})();
