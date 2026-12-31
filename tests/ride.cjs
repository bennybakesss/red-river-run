const fs=require('fs'),THREE=require('../vendor/three.min.js'),assert=require('node:assert/strict');
let fullRide=false;let checks=0;
const ok=(test,msg)=>{checks++;if(!test)throw new Error(msg)};
let code=fs.readFileSync('Red-River-Run-9.html','utf8').split('<script>').pop().split('const $=id=>')[0];
eval(code+`
for(let lng of [true]){
 
 let world=makeWorld({mesh(){return {update(){},draw(){},free(){}}}});
 const spawn=()=>createSimulation(world);
 const test=spawn();
 for(let i=0;i<marks.length-1;i++){
   test.spawn(Math.max(START,marks[i][1]-Math.min(170,marks[i][1]*.14)));
   for(let j=0;j<450;j++)test.advance(1/120,{gas:1});
   ok(test.state.s>marks[i][1]-170&&!test.state.hold,'practice '+i)
 }
 let sim=spawn(),a=sim.state;
 for(let i=0;i<1600;i++)sim.advance(1/120,{reverse:1});
 ok(a.hint==='Lock boundary'&&a.s>=43, 'lock boundary');
 sim.spawn();for(let i=0;i<600;i++)sim.advance(1/120,{gas:1});
 const prior=sim.ribbon().length;ok(prior>0,'tracks');
 sim.spawn(a.s);ok(sim.ribbon().length===prior, 'recover tracks');
 sim.spawn();ok(sim.ribbon().length===0,'fresh tracks');
 for(let target of [72,83,101]){
  let game=spawn(),a=game.state,impacts=0,peak=0,maxdev=0,ice=0,pr=0;let last=0;
  const ts=1/120;
  for(let i=0;i<450000&&!a.finished;i++){
   let v=abs(a.velocity),look=clamp(v*.64+3,4,23),dest=river.at(a.s+look);
   let error=angle(atan2(dest.x-a.x,a.z-dest.z)-a.yaw);
   let input={gas:v*3.6<target?1:0,turn:clamp(3.1*error,-1,1)};
   game.advance(ts,input);
   if(a.hold&&last<=0)impacts++;
   last=a.hold;peak=Math.max(peak,v);maxdev=Math.max(maxdev,Math.abs(a.offset));
   if(a.ice>.5)ice++;
   if(i%2400===0){
     ok([a.s,a.roll,a.bodyRoll,a.heave,a.rpm,a.offset,a.velocity,a.leftSki,a.rightSki].every(Number.isFinite),'invalid data');
     ok(game.ribbon().length<350000,'unbounded tracks');
   }
   if(impacts)break;
  }
  console.log({fullRide,target,ended:a.finished,min:(a.time/60).toFixed(2),peak:(peak*3.6).toFixed(2),maxdev:maxdev.toFixed(1),impacts,x:a.s.toFixed(1),iceSeconds:Math.round(ice/120),buildup:a.buildup});
  ok(a.finished&&impacts===0,'course interrupted');
 }
 world.dispose();
}
console.log('Assertions',checks);`)
