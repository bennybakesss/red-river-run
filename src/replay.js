// SPDX-License-Identifier: GPL-3.0-only
// One second per block. Keep two seconds of lead-in to rebuild drifting snow
// and track marks. A new simulation runs the original inputs at the same 120 Hz.
function rideRecorder(){
 const hz=120,limit=12*hz,blocks=[];
 let count=0;
 function clear(){blocks.length=0;count=0}
 function record(sim,input){
  const i=count%hz;
  if(!i){
   blocks.push({from:count,pose:sim.snapshot(),commands:new Float64Array(hz*4)});
   if(blocks.length>15)blocks.shift()
  }
  const data=blocks[blocks.length-1].commands,j=4*i;
  data[j]=input.turn||0;data[j+1]=input.gas||0;data[j+2]=input.brake||0;data[j+3]=input.reverse||0;
  count++
 }
 function play(world){
  if(!count)return null;
  const sim=createSimulation(world),start=max(0,count-limit),end=count,first=blocks[0],input={};
  let cursor=first.from,fraction=0;
  sim.restore(first.pose);
  function tick(){
   const data=blocks[floor((cursor-first.from)/hz)].commands,i=4*(cursor%hz);
   input.turn=data[i];input.gas=data[i+1];input.brake=data[i+2];input.reverse=data[i+3];
   sim.advance(1/hz,input);cursor++
  }
  while(cursor<start)tick();
  return {sim,view:0,speed:1,paused:false,
   get progress(){return (cursor-start)/(end-start)},
   get duration(){return (end-start)/hz},
   advance(dt){
    if(this.paused)return;
    fraction+=dt*hz*this.speed;
    while(cursor<end&&fraction>=1-1e-9){tick();fraction--}
   },
   camera(aspect){
    if(this.view!==0)return sim.camera(aspect,1,0,0,[1,2,0,1][this.view]);
    // Follow from the rear quarter into a broadside view. Use the riding
    // camera's collision boom, then look back at the actual sled position.
    const state=sim.state,u=smooth(0,1,this.progress);
    const cam=sim.camera(aspect,1,.46+1.54*u,0,1);
    const dx=state.x-cam.x,dz=cam.z-state.z,d=hypot(dx,dz);
    if(d<2.35)return sim.camera(aspect,1,0,0,2);
    cam.y=lerp(cam.y,1.09+.38*cos(u*PI),smooth(2.35,3.7,d));
    cam.yaw=atan2(dx,dz);
    cam.pitch=atan2(.88+state.bounce-cam.y,d)-.025;
    cam.fov=clamp(2*Math.atan(max(1.74+.22*(1.-u),2.18/aspect)/d),.79,1.78);
    // Leave the player controls clear of the rear track on wide displays.
    cam.shiftY=.155*smooth(.92,1.55,aspect);
    cam.roll*=.25;
    return cam
   }
  }
 }
 return {clear,record,play,get seconds(){return min(count,limit)/hz}}
}
