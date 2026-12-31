// Oblique inspection using the same terrain, structures, materials and camera matrix as the ride.
function locationCamera(p,aspect,orbit=0,zoom=1,tilt=0){
 const q=river.at(p.s),dx=p.x-q.x,dz=p.z-q.z;
 const left=dx*q.cx+dz*q.cz<0;
 const crossing=p.category==='Crossing';
 const fromRiver=p.category==='Boat launch'||p.category==='Waterfront'||p.category==='Museum'||p.name==='Lower Fort Garry'||p.name==='Selkirk Dry Dock'||p.name==='Red River Cats';
 const baseAngle=fromRiver?q.yaw+(left?-PI/2:PI/2)-.39:crossing?(p.s<100?q.yaw-.42:q.yaw-.38):q.yaw+(left?PI/2:-PI/2)-.43;
 const yaw=(p.building==='lidar-bank'?-.025:p.building==='m859'?-1.94:p.name==='Big House'?-.57:p.name==='Little Britain United Church'?baseAngle+.019:baseAngle)+orbit;
 const profile=p.name==='Lower Fort Garry'?204:crossing?205:p.category==='Museum'?92:p.category==='Waterfront'?143:p.category==='Boat launch'?74:p.category==='Historic site'?73:p.category==='Recreation'?122:77;
 const dense=p.category==='Heritage'||p.category==='Business';
 const pitch=clamp((crossing?-.29:fromRiver?-.38:p.name==='Big House'?-.242:dense?-.357:p.category==='Historic site'?-.52:-.48)+tilt,-1.34,-.18);
 const distance=clamp(profile*(crossing?1.21:dense?.77:p.category==='Historic site'?.79:1.0)/zoom*max(1,min(1.47,1/aspect)),32,355);
 const len=cos(pitch)*distance;
 const elevation=crossing?8:surveyGround(p.s,p.x,p.z)+(p.building?4:2);
 return {focus:{x:p.x,z:p.z},x:p.x-len*sin(yaw),z:p.z+len*cos(yaw),y:elevation-sin(pitch)*distance,yaw,pitch,roll:0,aspect,fov:.87,shiftX:0,shiftY:0}
}
function iceCamera(p,aspect,orbit=0,zoom=1,tilt=0){
 const crossing=p.category==='Crossing';
 if(p.category==='Winter scene'){
  const s=clamp(p.s-86+orbit*69,620,1068),q=river.at(s),pt=river.at(s+28),[x,,z]=from(q,-6),[tx,,tz]=from(pt,-27);
  return {focus:{x:tx,z:tz},x,z,y:1.72,yaw:atan2(tx-x,z-tz),pitch:clamp(-.052+tilt*.49,-.53,.39),roll:0,aspect,fov:clamp(.72/zoom,.29,1.16),shiftX:0,shiftY:0,station:s}
 }
 const sign=p.s<210?1:-1,span=crossing?152:48;
 const s=clamp(p.s+sign*span+clamp(orbit*75,-250,250),START,END);
 const q=river.at(s),b=river.at(p.s),side=(p.x-b.x)*b.cx+(p.z-b.z)*b.cz<0?-1:1;
 const off=crossing?(q.r-q.l)*.5:side*max(0,(side<0?q.l:q.r)-52);
 const [x,,z]=from(q,off),y=1.84;
 const aim=crossing?6:surveyGround(p.s,p.x,p.z)+(p.building?3.35:1.52);
 const yaw=atan2(p.x-x,z-p.z),pitch=clamp(-atan2(aim-y,Math.hypot(p.x-x,p.z-z))+tilt*.49,-.69,.38);
 return {focus:{x:p.x,z:p.z},x,z,y,yaw,pitch,roll:0,aspect,fov:clamp(.67/zoom,.25,1.16),shiftX:0,shiftY:0,station:s}
}

function vehicleCamera(car,aspect,orbit,zoom,tilt){
 const neighbours=world.solids.filter(p=>p.winter&&p!==car&&abs(p.s-car.s)<23);
 const radius=7.38;
 function clearance(theta){
   const ax=sin(theta)*car.c+cos(theta)*car.t,az=sin(theta)*car.t-cos(theta)*car.c;
   let gap=20;
   for(const p of neighbours){
    const x=p.x-car.x,z=p.z-car.z,t=clamp(x*ax+z*az,0,radius);
    gap=min(gap,hypot(x-ax*t,z-az*t)-hypot(p.rx,p.rz));
   }
   return gap
 }
 const theta=(clearance(.702)>2?.702:-.798)+orbit;
 const dy=max(clamp(.101+tilt,.032,.816),.93*(1.-smooth(-.86,1.44,clearance(theta))));
 const x=sin(theta)*radius*cos(dy),z=-cos(theta)*radius*cos(dy);
 const dx=x*car.c-z*car.t,dz=x*car.t+z*car.c;
 return {focus:{x:car.x,z:car.z},station:car.s,aspect,
   x:car.x+dx,y:.97+radius*sin(dy),z:car.z+dz,
   yaw:atan2(-dx,dz),pitch:-dy,roll:0,shiftX:0,shiftY:0,
   fov:2*Math.atan(.349*Math.max(1,1.48/aspect)/zoom)}
}
function sitePicture(ctx,p,w,h,orbit,zoom,tilt,onIce=false,car=null){
 const cam=car?vehicleCamera(car,w/h,orbit,zoom,tilt):(onIce?iceCamera:locationCamera)(p,w/h,orbit,zoom,tilt);
 // A detached snapshot of the simulation keeps the player's sled and times unchanged.
 const r=river.at(clamp(cam.station??p.s,START,END)),sim={...a,s:r.s,x:r.x,z:r.z,yaw:r.yaw};
 gpu.draw(cam,sim,world,ride,canvas.width,canvas.height,1,onIce?game.particles(cam,touch):[],[]);
 ctx.drawImage(canvas,0,0,w,h);
 const x=w/2,y=h/2-8;
 if(car)return;
 if(!onIce){ctx.strokeStyle='#06303bb3';ctx.lineWidth=4;
 ctx.beginPath();ctx.arc(x,y-14,6,0,TAU);ctx.moveTo(x,y-8);ctx.lineTo(x,y+6);ctx.stroke();
 ctx.strokeStyle='#9fffff';ctx.lineWidth=2;ctx.stroke();}
 ctx.fillStyle='#083344d4';const tipY=h-(w<480?54:35);ctx.fillRect(10,tipY,onIce?168:129,25);
 ctx.font='600 12px system-ui';ctx.textAlign='left';ctx.fillStyle='#e6faff';ctx.fillText(onIce?'Drag along the river':'Drag to look around',15,tipY+17);
}
