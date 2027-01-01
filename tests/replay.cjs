// SPDX-License-Identifier: GPL-3.0-only
const fs=require('node:fs'),assert=require('node:assert/strict'),THREE=require('../vendor/three.min.js');
const code=fs.readFileSync('Red-River-Run-9.html','utf8').split('<script>').pop().split('const $=id=>')[0];
eval(code+`
 const world=makeWorld({mesh(){return {update(){},draw(){},free(){}}}});
 const sim=createSimulation(world),rec=rideRecorder(),hz=120;
 assert.equal(rec.play(world),null);
 let checks=0;
 for(const [origin,steps] of [[START,133],[705,1440],[4160,1751],[10800,3096]]){
  sim.spawn(origin);rec.clear();
  const start=max(0,steps-1440),states=[];
  for(let i=0;i<steps;i++){
   const v=sim.state;
   const p=river.at(v.s+15);
   const turn=clamp(angle(atan2(p.x-v.x,v.z-p.z)-v.yaw)*3.1+.15*sin(i/43),-1,1);
   const brake=i%723>665;
   const input={turn,gas:+!brake,brake:+brake};
   if(i>=start)states.push(sim.snapshot());
   rec.record(sim,input);sim.advance(1/hz,input)
  }
  states.push(sim.snapshot());
  const take=rec.play(world);
  assert.equal(take.duration,min(12,steps/hz));
  take.paused=true;take.advance(.1);assert.equal(take.progress,0);
  take.paused=false;take.speed=.5;
  for(let i=0;i<states.length;i++){
   assert.deepEqual(take.sim.snapshot(),states[i]);checks++;
   if(i%30===0)for(const ar of [.46,1,1.78,2.17])for(let k=0;k<4;k++){
    take.view=k;const cam=take.camera(ar);
    assert.ok([cam.x,cam.y,cam.z,cam.yaw,cam.fov,cam.pitch,cam.roll].every(Number.isFinite));
    if(k===0)assert.ok(cam.y>.35&&cam.y<5&&cam.fov>0&&cam.fov<1.8);
   }
   take.advance(2/hz)
  }
  assert.equal(take.progress,1);
  assert.deepEqual(sim.snapshot(),states.at(-1));
  assert.notEqual(take.sim,sim);
  assert.ok(take.sim.ribbon().length>0);
 }
 console.log(checks+' replay states matched. All four views passed at four aspect ratios.');
`);
