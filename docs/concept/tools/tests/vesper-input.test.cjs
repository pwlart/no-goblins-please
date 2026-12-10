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
  assert.ok(keys.sample().right);keys.clear();assert.deepEqual(Object.values(keys.sample()),Array(5).fill(false));
});
test('gamepad directions, jump and attack are independent; centred sticks do not drift',()=>{
  const keys=fresh(),pad={mapping:'standard',axes:[.23,0],buttons:Array.from({length:16},()=>({pressed:false}))};
  assert.ok(!keys.sample(pad).right);
  for(const n of [0,2,15])pad.buttons[n].pressed=true;
  const i=keys.sample(pad);assert.ok(i.right&&i.jump&&i.throw);
  assert.ok(!keys.sample({...pad,mapping:''}).right);
});
