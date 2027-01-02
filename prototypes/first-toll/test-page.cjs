// Exercise the exact scripts shipped in the offline page. The fake DOM delivers
// normal key and button events. The GL recorder checks the submitted data,
// without compiling shaders, rendering pixels or playing audio.
'use strict';
const vm=require('node:vm'), fs=require('node:fs'), assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'first-toll.html'),'utf8');
const scripts=Array.from(html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),m=>m[1]);
const listeners={},nodes={},history={},frames=[];
let draws=0;
const gl=new Proxy({
 getProgramParameter:(p,n)=>n==='ACTIVE_UNIFORMS'?0:true,
 getShaderParameter:()=>true,
 getExtension:()=>true,
 bufferSubData(target,offset,data,start,length){for(let i=start||0;i<(start||0)+(length||data.length);i++){
   if(!Number.isFinite(data[i]))throw Error('Non-finite vertex data '+i);
  }},
 drawArraysInstanced(){draws++}
},{get:(target,k)=>k in target?target[k]:k===k.toUpperCase()?k:()=>({})});
function element(){
 return {
 style:{},dataset:{},children:[],classList:{add(){},remove(){}},
 textContent:'',open:false,hidden:false,
 set id(k){nodes[k]=this}, getBoundingClientRect:()=>({width:1280,height:560}),
 getContext:()=>gl,append(b){this.children.push(b)},querySelector(s){return this[s]??=element()},
 showModal(){this.open=true},close(){this.open=false},replaceChildren(){this.children=[]},
 setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},blur(){},focus(){},click(){this.onclick({currentTarget:this})}
 };
}
for(const [_,k] of html.matchAll(/ id="(\w+)"/g))nodes[k]=element();
nodes.shared.textContent=scripts[0];
nodes.channelTemplate.textContent=scripts[1];
const ctx=vm.createContext({
 console, devicePixelRatio:1, Image:class {constructor(){this.width=960;this.height=540} set src(v){this.onload()}},
 localStorage:{getItem:k=>history[k],setItem:(k,v)=>history[k]=v},
 document:{getElementById:k=>nodes[k],createElement:()=>element(),addEventListener(){}},
 addEventListener:(k,fn)=>listeners[k]=fn,requestAnimationFrame:cb=>frames.push(cb),
 matchMedia:()=>({matches:false})
});
const evaluate=s=>vm.runInContext(s,ctx,{filename:'first-toll.html'});
evaluate(scripts[0]); evaluate(scripts[2]);
let now=1;
function frame(count=1){while(count--){assert.equal(frames.length,1);frames.shift()(now);now+=94}}
function event(code,k='keydown'){listeners[k]({code,target:{tagName:'BODY'},preventDefault(){}})}
frame(2);
assert.equal(nodes.title.textContent,'Awakening');
event('KeyA');frame(56);event('KeyA','keyup');
assert.equal(nodes.title.textContent,'Broken stairs');
event('KeyP');assert.ok(nodes.menu.open);event('KeyP');assert.ok(!nodes.menu.open);
nodes.show.click();frame(9);assert.equal(nodes.watching.hidden,false);
event('KeyD');event('KeyD','keyup');frame();assert.equal(nodes.watching.hidden,true);
nodes.restart.click();frame(2);
const beforeDemos=JSON.parse(history['first-toll.progress.1']).cleared;
assert.deepEqual(beforeDemos,[1]);
for(let n=1;n<=9;n++){
 nodes.choose.click();
 assert.ok(nodes.menu.open);
 nodes.choices.children.filter(x=>x.onclick)[n-1].click();frame(2);
 assert.equal(nodes.title.textContent,evaluate('TOLL.lessons['+(n-1)+'][0]'));

 const x=evaluate('w.h.x');
 nodes.show.click();frame(2);
 for(let i=0;i<350&&!nodes.watching.hidden;i++){
  frame();
 }
 assert.ok(nodes.watching.hidden);
 assert.equal(evaluate('w.h.x'),x);
}
assert.deepEqual(JSON.parse(history['first-toll.progress.1']).cleared,beforeDemos);
nodes.choose.click();nodes.channel.click();frame();
assert.ok(nodes.play.srcdoc.includes('Plays itself.'));
const original=nodes.play.srcdoc.match(/<script>([\s\S]*)<\/script>/)[1];
new vm.Script(original);
nodes.return.click();frame();
assert.equal(nodes.original.hidden,true);
assert.ok(draws>0);
console.log('Menus, pause, demos, vertex data and channel hand-off passed');

// Play again without using the demo controller. Move to physical landmarks,
// tap the buttons and wait for the results in the live game world.
function tap(k){event(k);event(k,'keyup');frame()}
function waitFor(test,limit=110){
  for(let i=0;i<limit;i++) {
    if(test())return;
    frame();
  }
  assert.fail('Timed out in '+nodes.title.textContent+' at '+evaluate('w.h.x')+' prompt '+nodes.prompt.innerHTML)
}
function hold(k,until){
 event(k);
 waitFor(until);
 event(k,'keyup');frame();
}
const x=()=>evaluate('w.h.x'),leftAt=px=>hold('ArrowLeft',()=>x()<=px);
function finish(n){
 hold('KeyA',()=>evaluate('w.done')||nodes.menu.open);
 if(n<9)waitFor(()=>nodes.title.textContent===evaluate('TOLL.lessons['+n+'][0]'));
 else waitFor(()=>nodes.menu.open);
 frame(2);
}
nodes.choose.click();nodes.choices.children.filter(x=>x.onclick)[0].click();frame(3);
finish(1);
event('ArrowLeft');waitFor(()=>x()<982);tap('Space');
waitFor(()=>x()<651);tap('Space');
waitFor(()=>evaluate('w.done'));event('ArrowLeft','keyup');
waitFor(()=>nodes.title.textContent==='Losing your head');frame(4);
tap('KeyK');frame(7);tap('KeyK');frame(12);finish(3);
tap('KeyK');frame(9);finish(4);
leftAt(908);tap('KeyL');frame(4);tap('KeyK');frame(14);finish(5);
leftAt(908);tap('KeyL');frame(4);tap('KeyJ');frame(15);finish(6);
leftAt(898);tap('KeyL');frame(4);tap('KeyJ');frame(8);finish(7);
tap('KeyL');leftAt(826);tap('KeyL');frame(5);tap('KeyQ');tap('KeyJ');frame(18);
if(evaluate('w.col')!==3)tap('KeyE');
leftAt(738);tap('KeyJ');frame(10);finish(8);
for(let cp=0;cp<3;cp++){
 tap('KeyL');frame(3);tap('KeyJ');frame(18);
 assert.equal(evaluate('w.era'),cp+1);
 if(cp<2){
   hold('KeyA',()=>evaluate('w.lamps[0].c')===cp+2);
   tap('KeyR');
   assert.equal(evaluate('w.lamps[0].c'),cp+2);
 }
}
finish(9);assert.equal(nodes.menuTitle.textContent,'The bell has answered');
assert.equal(JSON.parse(history['first-toll.progress.1']).cleared.length,9);
nodes.channel.click();frame();
assert.ok(!nodes.original.hidden);
nodes.return.click();frame();
assert.equal(nodes.menuTitle.textContent,'The bell has answered');
nodes.resume.click();frame();assert.ok(!nodes.menu.open);assert.equal(evaluate('w.st.times'),0);
console.log('Keyboard cleared every room from start, all 9 saved, finish and replay OK');
