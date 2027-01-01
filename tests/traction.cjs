// Controlled patches of river ice isolate runner and drive-track response.
// The normal route tests use the unmodified coverage map.
const fs=require('node:fs'),assert=require('node:assert/strict'),THREE=require('../vendor/three.min.js');
const html=fs.readFileSync('Red-River-Run-9.html','utf8');
const code=html.split('<script>').pop().split('const $=id=>')[0];
const hook='function onIce(s,x){';
assert.ok(code.includes(hook));
let patch;
eval(code.replace(hook,hook+'return patch(s,x);')+`
 const w={solids:[]},dt=1/120,origin=5300;
 function run(field,speed){
   patch=field;
   const sim=createSimulation(w);
   sim.spawn(origin);sim.state.velocity=speed;
   return sim
 }
 const hard=()=>0,ice=()=>1,entry=s=>+(s>origin),exit=s=>+(s<origin);
 function brake(field,initial){
   const sim=run(field,initial),a=sim.state;
   let dist=0;
   for(let i=0;i<2000&&a.velocity;i++){
     const old=a.velocity;
     sim.advance(dt,{brake:1,gas:1});
     assert.ok(!a.hold&&Math.abs(a.velocity)<Math.abs(old)&&old*a.velocity>=0);
     dist+=Math.abs(a.velocity)*dt
   }
   assert.equal(a.velocity,0);assert.equal(a.spin,0);
   return dist
 }
 for(const v of [20,-4]){
   const packed=brake(hard,v),bare=brake(ice,v);
   assert.ok(bare>1.8*packed);
   console.log({v,packed,bare})
 }
 function one(field){
   const sim=run(field,20),a=sim.state,yaw=a.yaw;
   sim.advance(dt,{brake:1,turn:1});
   return {speed:a.velocity,turn:angle(a.yaw-yaw),coverage:a.ice}
 }
 const snow=one(hard),frozen=one(ice),front=one(entry),back=one(exit);
 assert.equal(front.coverage,.4);assert.equal(back.coverage,.6);
 assert.ok(back.speed>front.speed&&frozen.speed>snow.speed);
 assert.equal(front.turn,frozen.turn);assert.equal(back.turn,snow.turn);
 assert.ok(front.turn<back.turn);
 function corner(field,steer){
   const sim=run(field,26),a=sim.state;
   let peak=0;
   for(let i=0;i<120;i++){
     const yaw=a.yaw;
     sim.advance(dt,{gas:1,turn:steer});
     peak=max(peak,abs(angle(a.yaw-yaw))*a.velocity/dt)
   }
   return peak
 }
 const packAccel=corner(hard,1),iceAccel=corner(ice,1);
 assert.ok(packAccel>8&&packAccel<10.2&&iceAccel>3&&iceAccel<4.4);
 assert.ok(Math.abs(corner(hard,-1)-packAccel)<.1);
 console.log({packAccel,iceAccel,snow,frozen,front,back});
 function launch(field,offset){
   const sim=run(field,0),a=sim.state,r=river.at(origin);
   a.offset=offset;a.x+=offset*r.cx;a.z+=offset*r.cz;
   for(let i=0;i<120;i++)sim.advance(dt,{gas:1});
   assert.ok(!a.hold&&a.velocity>0&&a.spin>a.velocity);
   return {speed:a.velocity,slip:a.spinSlip,surface:a.surface}
 }
 const packed=launch(hard,0),powder=launch(hard,8),bare=launch(ice,0);
 assert.equal(powder.surface,'Powder');assert.equal(bare.surface,'Bare ice');
 assert.ok(packed.speed>powder.speed&&powder.speed>bare.speed);
 assert.ok(packed.slip<powder.slip&&powder.slip<bare.slip);
 console.log({packed,powder,bare});
`);
