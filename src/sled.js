// Snowmobile and rider. The meshes are modelled and baked offline (assets/bin/sled/sled.bin);
// this file places them on the moving frame: steering, arms, linkage, skis, track and dash.
// Flat colours for the ice reflection, in the order of the material ids in the mesh file.
const SLED_COLOURS=[0xa3a6a8,0x23252a,0x1b1c1f,0xb4b9bd,0x26282b,0x2a2725,0x242322,0x9c211a,0x212227,0x22242a,0x1c1e22,0x5a3010,0x242426,0xd0261c,0xc6ccd0,0xb3b7ba,0x20262c,0xc02418,0x2c2f33,0x59616b,0xe6e8ea,0xf0ab16,0xe2701a,0x2450b0,0xcdbf82,0xd5dade,0xb9bdc1];
function readSled(buffer){
 const v=new DataView(buffer),n=v.getUint32(0,true),head=JSON.parse(String.fromCharCode(...new Uint8Array(buffer,4,n))),base=4+n;
 return head.map(e=>{
  const lo=e.b.slice(0,3),size=e.b.slice(3),d={name:e.n,node:e.g,lod:e.l,mirror:e.m,count:e.v,position:new Float32Array(e.v*3),normal:new Float32Array(e.v*3),color:new Float32Array(e.v*3),uv:new Uint16Array(e.v*2),kind:new Uint8Array(e.v),ao:new Uint8Array(e.v)};
  for(let i=0;i<e.v;i++){
   const o=base+e.o+i*14;for(let k=0;k<3;k++)d.position[i*3+k]=lo[k]+v.getUint16(o+k*2,true)/65535*size[k];
   d.uv[i*2]=v.getUint16(o+6,true);d.uv[i*2+1]=v.getUint16(o+8,true);
   let nx=v.getInt8(o+10)/127,ny=v.getInt8(o+11)/127;const nz=1-Math.abs(nx)-Math.abs(ny);
   if(nz<0){const t=nx;nx=(1-Math.abs(ny))*(t<0?-1:1);ny=(1-Math.abs(t))*(ny<0?-1:1)}
   const l=Math.hypot(nx,ny,nz)||1;d.normal.set([nx/l,ny/l,nz/l],i*3);
   const kind=v.getUint8(o+12),ao=v.getUint8(o+13),c=SLED_COLOURS[kind],s=.35+.65*ao/255;d.kind[i]=kind;d.ao[i]=ao;
   d.color.set([(c>>16)/255*s,(c>>8&255)/255*s,(c&255)/255*s],i*3)
  }
  d.index=new Uint16Array(e.i);const at=base+e.o+e.v*14;for(let i=0;i<e.i;i++)d.index[i]=v.getUint16(at+i*2,true);
  return d
 })
}
function makeSled(){
 const T=THREE,{sin,cos,min,max,abs,hypot,sqrt,asin,atan2,floor}=Math;
 const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],scale=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],
  dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],unit=a=>scale(a,1/(hypot(...a)||1));
 const group=(parent,x=0,y=0,z=0)=>{const g=new T.Group();g.position.set(x,y,z);if(parent)parent.add(g);return g};
 const root=group(),chassis=group(root),steering=group(chassis,0,.986,-.107),torso=group(chassis,0,.905,.400),head=group(torso,0,.682,-.122),flap=group(chassis,0,.592,1.600);
 const runner=[-1,1].map(s=>group(root,s*.54,0,-.88)),pair=()=>[-1,1].map(()=>group(chassis));
 const near=pair(),nearUpper=pair(),far=pair(),upper=pair(),treadB=group(root),treadT=group(root),lamp=group(chassis);
 // Rider view shows the finely modelled controls, gloves and sleeves. Everything
 // else (chase views, shadow, reflection) shows the lighter set.
 const closeUp=[],outside=[],parts={},shared=new Map();
 function place(parent,d,flip){
  // Both sides of a mirrored part use one buffer.
  let g=shared.get(d);
  if(!g){
   g=new T.BufferGeometry();shared.set(d,g);
   for(const k of ['position','normal','color'])g.setAttribute(k,new T.BufferAttribute(d[k],3));
   g.setIndex(new T.BufferAttribute(d.index,1));sledUpload?.(g,d)
  }
  const glass=d.name.startsWith('glass'),m=new T.Mesh(g,new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,side:T.DoubleSide,metalness:.05,roughness:.6,transparent:glass,opacity:glass?.22:1,depthWrite:!glass}));
  m.name=d.name;m.userData.lod=d.lod;if(flip)m.scale.x=-1;parent.add(m);
  if(d.lod===1)closeUp.push(m);else if(d.lod===2)outside.push(m);
  return m
 }
 const nodes={root:[root],chassis:[chassis],steering:[steering],torso:[torso],head:[head],flap:[flap],lamp:[lamp],treadB:[treadB],treadT:[treadT],ski:runner,fore:near,forefar:far,upper};
 for(const d of readSled(binary('sled/sled'))){
  parts[d.name]=d;const to=nodes[d.node];if(!to)continue;
  if(to.length===2){place(to[0],d,true);place(to[1],d,false)}
  else{place(to[0],d,false);if(d.mirror)place(to[0],d,true)}
 }
 // Looking to the side in rider view, the sleeve must run on to the shoulder.
 nearUpper.forEach((g,k)=>{place(g,parts.upperFar,!k);g.scale.x=g.scale.z=.84;closeUp.push(outside.pop())});
 const lampMesh=lamp.children[0];
 function view(cockpit){for(const m of closeUp)m.visible=cockpit;for(const m of outside)m.visible=!cockpit}
 // Suspension linkage. Fixed ends ride on the chassis, the others stay with the rails and skis.
 const ties=[];
 function link(side,fixed,mobile,r,spring){
  const g=group(root);place(g,parts[spring?'u_shock':'u_rod'],false);g.scale.x=g.scale.z=r;ties.push({side,fixed,mobile,g})
 }
 for(const s of [-1,1]){
  link(0,[s*.108,.50,.52],[s*.108,.13,.27],.017);link(0,[s*.112,.50,.90],[s*.112,.14,1.02],.016);link(0,[s*.065,.50,.95],[s*.065,.15,.62],.017,true);
  link(s,[s*.185,.392,-.93],[s*.475,.325,-.880],.0125);link(s,[s*.185,.362,-.58],[s*.475,.322,-.872],.0125);
  link(s,[s*.150,.262,-.94],[s*.500,.205,-.875],.0145);link(s,[s*.150,.248,-.54],[s*.500,.205,-.855],.0145);
  link(s,[s*.200,.262,-.683],[s*.475,.205,-.775],.007);link(s,[s*.215,.575,-.705],[s*.435,.262,-.835],.0175,true);
 }
 function align(o,a,b,length){
  const d=sub(b,a),len=hypot(...d)||1;
  o.position.set(...a);o.scale.y=len/length;o.rotation.z=-asin(max(-1,min(1,d[0]/len)));o.rotation.x=atan2(d[2],d[1])
 }
 // Grip centre and rider-view elbow, as modelled.
 const arm=.294,grip=[.3228,1.14048,-.06212],elbowNear=[.485,1.225,.185],reachNear=0.30744,pivotZ=-.107;
 let lastTime=0,phase=0,setDisplay;
 function installExtras(){
  // Liquid crystal display in the gauge housing on the dash. x right, y up the panel.
  if(setDisplay)return;
  const dash=group(chassis,.022,1.047,-.318),panel=group(dash,-.022,.0142,-.010),face=group(panel);dash.rotation.x=.92;panel.scale.set(1.04,1,1.42);closeUp.push(face);
  function plate(parent,rects,colour,lift){
   const p=[],n=[],c=[],q=[(colour>>16)/255,(colour>>8&255)/255,(colour&255)/255];
   for(const [x,y,w,h,k=0] of rects){
    const lo=-k*h/2,hi=k*h/2,a=[x-w/2+lo,h/2-y],b=[x+w/2+lo,h/2-y],d=[x+w/2+hi,-h/2-y],e=[x-w/2+hi,-h/2-y];
    for(const t of [a,b,d,a,d,e]){p.push(t[0],lift,t[1]);n.push(0,1,0);c.push(...q)}
   }
   const g=new T.BufferGeometry();for(const [k,arr] of [['position',p],['normal',n],['color',c]])g.setAttribute(k,new T.Float32BufferAttribute(arr,3));
   const m=new T.Mesh(g,new T.MeshBasicMaterial({color:0xffffff,vertexColors:true}));parent.add(m);return m
  }
  const ink=0xb9d6da,marks=[];
  plate(face,[[0,0,.092,.040]],0x05080a,0);
  ['101101110101101','1000111011101011010110001','001001010010100','101101111101101'].forEach((str,j)=>{const w=str.length/5;[...str].forEach((b,k)=>{if(b==='1')marks.push([.0245+[0,4,10,14][j]*.00112+(k%w)*.00112,-.0072-floor(k/w)*.00135,.00105,.00125])})});
  for(let k=0;k<=8;k++)marks.push([-.0405+k*.0100,.0126,.0006,k%4?.0014:.0024]);
  plate(face,marks,0x7f969b,.0003);
  const digits=[0,1,2].map(j=>[63,6,91,79,102,109,125,7,127,111].map(code=>{
   const r=[],x=-.0325+.0195*j;
   [[0,1],[1,.5],[1,-.5],[0,-1],[-1,-.5],[-1,.5],[0,0]].forEach(([a,b],bit)=>{if(code&(1<<bit))r.push([x+a*.0062+b*.0013,-.0035+b*.0100,a?.0024:.0098,a?.0086:.0024,a?.12:0])});
   return plate(face,r,ink,.0004)
  }));
  const gauge=group(face,-.0405,0,-.0160);plate(gauge,[[.040,0,.080,.0028]],ink,.0003);
  const reverseLamp=plate(face,[...'110101110101101'].flatMap((b,k)=>b==='1'?[[.036+.0018*(k%3),.0062-.0018*floor(k/3),.0017,.0017]]:[]),0xff7a3a,.0004);
  setDisplay=(speed,rpm=1400)=>{
   reverseLamp.visible=speed<-.1;gauge.scale.x=max(.01,min(1,rpm/8250));
   const str=String(min(999,Math.round(abs(speed)*3.6))).padStart(3,' ');
   digits.forEach((row,k)=>row.forEach((m,c)=>m.visible=str[k]===String(c)))
  };
  setDisplay(0);view(false)
 }
 function update(steer=0,lean=0,speed=0,time=0,throttle=0,brake=0,state={}){
  const v=min(1,abs(speed)*.036),angle=-steer*(.414-.20*v),dt=max(0,min(.08,time-lastTime));
  lastTime=time;phase=state.belt??(phase+(state.spin??speed)*dt)%.064;treadB.position.z=phase;treadT.position.z=-phase;
  steering.rotation.y=angle;setDisplay?.(speed,state.rpm);
  const pitchBody=state.bodyPitch||0,rollBody=state.bodyRoll||0;
  const vibrate=(.71*sin(time*41)+.29*sin(time*53.3))*(.00057+.00048*throttle),bounce=(state.heave||0)+vibrate;
  chassis.position.y=bounce;chassis.rotation.x=pitchBody;chassis.rotation.z=rollBody;
  const cy=cos(pitchBody),sy=sin(pitchBody),cr=cos(rollBody),sr=sin(rollBody);
  for(let k=0;k<2;k++){
   const side=2*k-1,ski=runner[k];
   ski.rotation.y=angle*(1+side*steer*.076);ski.position.y=(k?state.rightSki:state.leftSki)||0;ski.rotation.x=(k?state.rightTip:state.leftTip)||0
  }
  for(const {g,fixed,mobile,side} of ties){
   const [x,y,z]=fixed,ry=x*sr+y*cr,hi=[x*cr-y*sr,bounce+ry*cy-z*sy,ry*sy+z*cy];
   align(g,side?add(mobile,[0,runner[side>0?1:0].position.y,0]):mobile,hi,1)
  }
  const rebound=state.rebound||0,brace=state.brace||0,flex=.023*sin(time*19)+.014*sin(time*32.73)+.016*sin(time*8.52);
  flap.rotation.x=-.60-v*.127+v*flex-(state.spinSlip||0)*.009+rebound*.107;
  lampMesh.material.level=brake>.08?3.2:.9;
  // The hips stay planted and the shoulders wind up against the bars.
  const twist=state.shoulder??lean,shift=state.counterweight??lean,look=state.gaze??steer,breath=.0065*sin(time*1.65)+.004*sin(time*2.04);
  const pitch=-.024-.102*v-.035*throttle-.062*brace-.48*pitchBody-breath+.035*rebound,roll=-.163*shift-.146*twist-.52*rollBody,yaw=-.155*twist;
  torso.position.set(.051*shift,.905-.29*bounce+.016*(state.rough||0)-.019*rebound,.400-.024*brace-.016*abs(shift));
  torso.rotation.x=pitch;torso.rotation.y=yaw;torso.rotation.z=roll;
  head.rotation.y=-.305*look+.026*sin(time*1.22)*(1-v);head.rotation.z=-roll*.58-.41*rollBody;head.rotation.x=-pitch*.69-.018*brace+.021*sin(time*2.8)-.024*rebound;
  const ca=cos(angle),sa=sin(angle);
  for(let k=0;k<2;k++){
   const s=2*k-1,x=s*.205,y=.479,z=-.081,rx=x*cos(roll)-y*sin(roll),ry=x*sin(roll)+y*cos(roll),hx=rx*cos(yaw)+z*sin(yaw),hz=z*cos(yaw)-rx*sin(yaw);
   const shoulder=[torso.position.x+hx,torso.position.y+ry*cos(pitch)-hz*sin(pitch),torso.position.z+ry*sin(pitch)+hz*cos(pitch)];
   const gx=s*grip[0],gz=grip[2]-pivotZ,hand=[gx*ca+gz*sa,grip[1],pivotZ-gx*sa+gz*ca];
   // Outside views: two-bone arm with the elbow out to the side.
   const delta=sub(hand,shoulder),reach=hypot(...delta),d=unit(delta),out=state.elbow||0,pole=[s*(.74+.2*out),-.62+.2*out-.13*s*twist,.30+.07*s*twist];
   const bend=unit(sub(pole,scale(d,dot(pole,d)))),elbow=add(scale(add(shoulder,hand),.5),scale(bend,sqrt(max(.003,arm*arm-reach*reach/4))));
   align(upper[k],shoulder,elbow,arm);align(far[k],elbow,hand,arm);
   // Rider view: the elbow trails the hand, so the sleeve swings with the bar.
   const cb=cos(angle*.75),sb=sin(angle*.75),ex=s*elbowNear[0],ez=elbowNear[2]-pivotZ,aim=[ex*cb+ez*sb,elbowNear[1]+.012*s*lean+.003*sin(time*2.3+k),pivotZ-ex*sb+ez*cb];
   const bent=add(hand,scale(unit(sub(aim,hand)),reachNear));
   align(near[k],bent,hand,reachNear);align(nearUpper[k],[shoulder[0]+s*.10,shoulder[1]-.05,shoulder[2]+.27],bent,arm)
  }
 }
 view(false);update();
 return {root,update,torso,installExtras,view}
}
