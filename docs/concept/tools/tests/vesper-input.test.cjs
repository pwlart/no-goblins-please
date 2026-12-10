const test=require('node:test'), assert=require('node:assert/strict');
require('../../demos/vesper-lines/play-input.js');
const fresh=()=>globalThis.VesperInput.create();
test('a short jump and throw survive between ticks while a direction stays held',()=>{
  const keys=fresh();keys.press('KeyD');keys.press('KeyC');keys.release('KeyC');
  let i=keys.sample();assert.ok(i.right&&i.jump&&i.throw);
  i=keys.sample();assert.ok(i.right&&!i.jump&&!i.throw);
});
test('releasing one device or alias never releases another and reset clears pending edges',()=>{
  const keys=fresh();keys.press('KeyZ');keys.press('Space');keys.release('KeyZ');
  assert.ok(keys.sample().jump);assert.ok(keys.sample().jump);
  keys.press('touch:1','right');keys.press('touch:2','jump');keys.release('touch:2');
  assert.ok(keys.sample().right);keys.clear();assert.ok(Object.values(keys.sample()).every(v=>v===false));
});
test('gamepad directions, jump and attack are independent; centred sticks do not drift',()=>{
  const keys=fresh(),pad={mapping:'standard',axes:[.23,0],buttons:Array.from({length:16},()=>({pressed:false}))};
  assert.ok(!keys.sample(pad).right);
  for(const n of [0,2,15])pad.buttons[n].pressed=true;
  const i=keys.sample(pad);assert.ok(i.right&&i.jump&&i.throw);
  assert.ok(!keys.sample({...pad,mapping:''}).right);
});

test('weapon swap can be tapped between ticks on keyboard or touch and held on a standard pad',()=>{
  const keys=fresh();keys.press('KeyK');keys.release('KeyK');assert.equal(keys.sample().swap,true);
  assert.equal(keys.sample().swap,false);keys.press('touch:4','swap');keys.release('touch:4');assert.ok(keys.sample().swap);
  const buttons=Array.from({length:16},(_,i)=>({pressed:i===3}));
  assert.ok(keys.sample({mapping:'standard',axes:[0,0],buttons}).swap);
});

test('a quick W and J tap between ticks keeps the aim with its throw for one sample',()=>{
  const keys=fresh();
  for(const name of ['KeyW','KeyJ'])keys.press(name);
  for(const name of ['KeyJ','KeyW'])keys.release(name);
  const shot=keys.sample();assert.ok(shot.up&&shot.throw&&!shot.jump);
  const idle=keys.sample();assert.ok(!idle.up&&!idle.throw);
});

test('standard pad shoulder and aim combine with throwing on D-pad and stick',()=>{
  const keys=fresh(),pad={mapping:'standard',axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false}))};
  for(const n of [4,12,2])pad.buttons[n].pressed=true;
  const up=keys.sample(pad);assert.ok(up.up&&up.sneak&&up.throw&&!up.down&&!up.jump);
  pad.buttons[12].pressed=false;pad.axes[1]=-.95;
  assert.ok(keys.sample(pad).up);
  pad.axes[1]=.9;const low=keys.sample(pad);assert.ok(low.down&&!low.up&&low.throw);
  pad.axes[1]=0;pad.buttons[13].pressed=true;assert.ok(keys.sample(pad).down);
  keys.clear();assert.ok(!keys.sample().sneak,'disconnecting releases the shoulder');
});

test('a quick F, the spare shoulder button and a touch throw can release a torch independently of the weapon',()=>{
  const keys=fresh();keys.press('KeyF');keys.release('KeyF');
  let i=keys.sample();assert.ok(i.torch&&!i.throw&&!i.swap);assert.equal(keys.sample().torch,false);
  const buttons=Array.from({length:16},(_,n)=>({pressed:n===5||n===4}));
  i=keys.sample({mapping:'standard',axes:[0,0],buttons});
  assert.ok(i.torch&&i.sneak&&!i.throw&&!i.swap);
  keys.press('touch:7','torch');keys.release('touch:7');assert.ok(keys.sample().torch);
  keys.clear();assert.equal(keys.sample().torch,false);
});
