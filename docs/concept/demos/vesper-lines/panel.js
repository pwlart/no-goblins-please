// The WebGL study never waits for the optional Dear ImGui context or its font atlas.
(() => {
  'use strict';
  const keys=['starDensity','orbit','decalLimit'];
  const nav=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'];
  globalThis.mountVesperPanel=async function(canvas,settings,onChange) {
    if(canvas.hasAttribute('data-vesper-imgui')) throw new Error('The panel is already mounted.');
    const api=await createVesperImGui();
    canvas.setAttribute('data-vesper-imgui','');
    if(!api._panel_init()) {
      api._panel_shutdown();canvas.removeAttribute('data-vesper-imgui');
      throw new Error('Dear ImGui could not open its WebGL context.');
    }
    const listeners=new AbortController(), options={signal:listeners.signal};
    let closed=false,lost=false,pressed=null,rects=[],paintedSize='';
    function values() {
      return {starDensity:Math.round(api._panel_value(0)*100)/100,
        orbit:Math.round(api._panel_value(1)*100)/100,decalLimit:api._panel_value(2)};
    }
    function render(changed=false) {
      if(closed||lost)return;
      const {width:w,height:h}=canvas.getBoundingClientRect();
      if(w<1||h<1)return;
      const dpi=Math.min(globalThis.devicePixelRatio || 1,2);
      const width=Math.round(w*dpi), height=Math.round(h*dpi);
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      const edited=api._panel_frame(w,h,width/w,height/h);
      // Actual Dear ImGui item rectangles, in local CSS pixels, for integration tests.
      const size=w+'x'+h;
      if(paintedSize!==size) {
        paintedSize=size;
        rects=keys.map((key,i)=>{
          const x=api._panel_bound(i,0), y=api._panel_bound(i,1);
          return {key,x,y,width:api._panel_bound(i,2)-x,height:api._panel_bound(i,3)-y};
        });
        canvas.dataset.sliderRects=JSON.stringify(rects);
      }
      if(changed||edited){settings=values();onChange({...settings});}
    }
    function set(v) {
      settings={...v};
      if(closed||lost)return;
      api._panel_set(v.starDensity,v.orbit,v.decalLimit);render();
    }
    function move(e){const r=canvas.getBoundingClientRect();api._panel_move(e.clientX-r.left,e.clientY-r.top);}
    function release(e){
      if(closed||lost||pressed!==e.pointerId)return;
      move(e);api._panel_press(0);pressed=null;render();
    }
    canvas.style.touchAction='none';
    canvas.addEventListener('pointerdown',e=>{
      if(closed||lost||pressed!==null||!e.isPrimary||e.button!==0)return;
      e.preventDefault();canvas.focus({preventScroll:true});pressed=e.pointerId;
      canvas.setPointerCapture(e.pointerId);move(e);api._panel_press(1);render();
    },options);
    canvas.addEventListener('pointermove',e=>{
      if(closed||lost||!e.isPrimary||(pressed!==null&&e.pointerId!==pressed))return;
      move(e);render();
    },options);
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,release,options);
    canvas.addEventListener('pointerleave',()=>{if(!lost&&pressed===null){api._panel_move(-10000,-10000);render();}},options);
    canvas.addEventListener('focus',()=>{if(!lost){api._panel_focus(1);render();}},options);
    canvas.addEventListener('blur',()=>{
      if(lost)return;
      pressed=null;api._panel_press(0);api._panel_focus(0);render();
    },options);
    canvas.addEventListener('keydown',e=>{
      const key=nav.indexOf(e.key);
      if(lost||key<0||e.altKey||e.ctrlKey||e.metaKey)return;
      e.preventDefault();e.stopPropagation();render(!!api._panel_key(key));
    },options);
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault();lost=true;pressed=null;
    },options);
    canvas.addEventListener('webglcontextrestored',()=>{
      // Re-create the ImGui backend and atlas after a driver reset.
      api._panel_shutdown();lost=!api._panel_init();paintedSize='';
      if(!lost){set(settings);render();}
    },options);
    const observer=new ResizeObserver(()=>render());
    observer.observe(canvas);
    set(settings);render();
    return {set,refresh:()=>render(),rects:()=>rects.map(r=>({...r})),destroy(){
      if(closed)return;
      closed=true;observer.disconnect();listeners.abort();api._panel_shutdown();
      canvas.removeAttribute('data-vesper-imgui');delete canvas.dataset.sliderRects;
    }};
  };
})();
