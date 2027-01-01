// Fixed-step vehicle dynamics. No course tangent enters the steering model.
function createSimulation(world){
 const state={time:0},a=state,dust=[];
 let spraySeed=627776;
 function rand(){spraySeed=(Math.imul(spraySeed,1664525)+1013904223)>>>0;return spraySeed/4294967296}
 let turnLag=0,dropped=0;
 let sent=new Float32Array(11*256);
 // Heights and slip are deterministic at a given place. The renderer uses
 // this same low-frequency ice field. Packed grooves follow the three sets of
 // track impressions instanced in the snow shader.
 function coverage(u,v){
   const i=floor(u),j=floor(v),fx=smooth(0,1,u-i),fy=smooth(0,1,v-j);
   const k=(x,y)=>snowData[((x&511)+(y&511)*512)*4]/255;
   return lerp(lerp(k(i,j),k(i+1,j),fx),lerp(k(i,j+1),k(i+1,j+1),fx),fy)
 }
 function onIce(s,x){
   const u=s+3.2*sin(.19*x-.048*s)+.69*sin(.55*x+.327*s),l=x+.65*sin(.234*s+.17*x)+.26*sin(1.64*s-.43*x);
   const px=l*.117+u*.034,pz=u*.063-l*.036;
   const trail=ICE_TRAIL*(1-smooth(2.6,6.5,abs(x)));
   return smooth(ICE_FIELD[0]+trail,ICE_FIELD[1]+trail,.57*coverage(px,pz)+.30*coverage(px*2.34+15,pz*2.34+36)+.13*coverage(px*5.71+4.72,pz*5.71+4.72));
 }
 function contactHeight(s,x,powder,ice){
   let groove=0;
   if(abs(x)<3.3)for(let j=0;j<3;j++){
     const c=(j-1)*1.67+.23*sin(.053*s+j*33)+.16*cos(.093*s+j*5);
     const e=abs(x-c);
     groove+=.011*exp(-((e-.54)**2)*370)+.004*(1-smooth(.155,.22,e));
   }
   const ridges=.46*sin(.97*s+.66*x)+.3*cos(s*2.07-x*1.38)+.24*sin(3.4*x+.41*s);
   const wash=.007*sin(4.98*s+1.3*x)*(.5+.5*cos(.47*s));
   return ((.016+.062*powder)*ridges+wash-groove)*(1-.86*ice);
 }
 // Three distinct impression strips per segment. A turned ski cuts its own
 // path instead of following the edges of the rear track through a corner.
 // Only neighbouring sections are uploaded to the GPU. A trip to the lake
 // keeps all sections available, including after a recovery on the trail.
 const blocks=new Map(), M=48, pitch=10, laneSize=M*pitch, MAX=6144;
 let seq=[],last=null,batch=null,run=0,dirtyMarks=true,nearKey=Infinity;
 let lines=new Float32Array(8192),cached=lines.subarray(0,0);
 function newBlock(s){
   let id=floor(s/32),bins=blocks.get(id);
   if(!bins)blocks.set(id,bins=[]);
   const item={id,data:new Float32Array(3*laneSize),count:0};
   bins.push(item);seq.push(item);
   if(seq.length>MAX){
     const old=seq.shift(),group=blocks.get(old.id);
     group.shift();if(!group.length)blocks.delete(old.id);
   }
   return item;
 }
 function storeMark(b,pt){
   const {x,z,dx,dz,sx,sz,run}=pt,buf=b.data;
   for(let lane=0;lane<3;lane++){
     const k=lane===0?0:lane===1?-1:1, axisX=k?sx:dx, axisZ=k?sz:dz;
     const side=k*.54, reach=k?.88:-1.07,half=k?.095:.32;
     const u=x+dx*side+dz*reach,w=z+dz*side-dx*reach;
     let i=lane*laneSize+b.count*pitch;
     const lift=.014+(pt.y?.[lane]||0);
     buf[i]=u-axisX*half;buf[i+1]=lift;buf[i+2]=w-axisZ*half;buf[i+3]=side-half;buf[i+4]=run;
     buf[i+5]=u+axisX*half;buf[i+6]=lift;buf[i+7]=w+axisZ*half;buf[i+8]=side+half;buf[i+9]=run;
   }
   b.count++;dirtyMarks=true;
 }
 function mark(){
   if(abs(a.velocity)<.1)return;
   const x=a.x,z=a.z,d=last?hypot(x-last.x,z-last.z):0;
   if(last&&d<.32&&abs(angle(a.yaw-last.yaw))<.048)return;
   run+=d;
   const skiYaw=a.yaw+a.steer*(.414-.20*clamp(abs(a.velocity)*.036));
   const now={x,z,yaw:a.yaw,dx:cos(a.yaw),dz:sin(a.yaw),sx:cos(skiYaw),sz:sin(skiYaw),run,y:typeof reliefAt==='function'?[[0,-1.07],[-.54,.88],[.54,.88]].map(([u,f])=>reliefAt(a.s+f*a.relativeCos-u*a.relativeSin,a.offset+u*a.relativeCos+f*a.relativeSin)):null};
   if(!batch||batch.count===M||batch.id!==floor(a.s/32)){
     batch=newBlock(a.s);
     if(last)storeMark(batch,last);
   }
   storeMark(batch,now);
   last=now;
 }
 function ribbon(){
   const key=floor(a.s/32);
   if(!dirtyMarks&&key===nearKey)return cached;
   nearKey=key;dirtyMarks=false;
   let at=0;
   for(let id=key-3;id<=key+3;id++){
     const bins=blocks.get(id);if(!bins)continue;
     for(let b of bins){
       if(b.count<2)continue;
       for(let j=0;j<3;j++){
         const first=j*laneSize,n=b.count*pitch;
         if(at+n+10>lines.length){
           let buf=new Float32Array(lines.length*2);buf.set(lines);lines=buf;
         }
         if(at){
           // Degenerate join in a triangle strip, preventing jumps across
           // different grooves, recovery points and disconnected passes.
           lines.copyWithin(at,at-5,at);at+=5;
           lines.set(b.data.subarray(first,first+5),at);at+=5;
         }
         lines.set(b.data.subarray(first,first+n),at);at+=n;
       }
     }
   }
   return cached=lines.subarray(0,at);
 }
 // Vertical travel (m) relative to the sagged ride height at three corners.
 // Nominal limits match 18 cm front and 35.8 cm rear suspension travel.
 const shocks=[[-.54,.88,-.117,.063],[.54,.88,-.117,.063],[0,-.67,-.236,.122]];
 function suspension(t,accel,sideForce,v){
   const moving=clamp(v/3),transfer=clamp(accel/7,-1,1),corner=clamp(sideForce/11,-1,1);
   let travel=0;
   for(const shock of shocks){
     const [x,f,lo,hi]=shock,front=x!==0;
     // Sample individual contact positions in trail coordinates.
     const offset=a.offset+x*a.relativeCos+f*a.relativeSin;
     const station=a.s+f*a.relativeCos-x*a.relativeSin;
     const h=contactHeight(station,offset,a.powder,a.ice)*moving;
     const roll=x*corner*.119,load=transfer*(front?.042:-.073);
     let target=h+load+roll, lift=0;
     if(front){
       lift=smooth(.77,1.12,Math.sign(x)*sideForce/11)*.068*(1-.65*a.ice);
       const ski=max(-.003,h*.16)+lift;
       const tip=clamp((contactHeight(station+.35,offset,a.powder,a.ice)-h)*moving*.83,-.038,.068)+lift*.48;
       if(x<0){a.leftSki=ski;a.leftTip=tip}else{a.rightSki=ski;a.rightTip=tip}
       target+=lift*.38;
     }
     // Semi-implicit damped spring integration at the fixed 120 Hz tick.
     const omega=front?19.5:15.9;
     shock[5]+=((target-shock[4])*omega*omega-1.47*omega*shock[5])*t;
     shock[4]+=shock[5]*t;
     if(shock[4]<lo||shock[4]>hi){shock[4]=clamp(shock[4],lo,hi);shock[5]*=-.12}
     travel+=abs(shock[5]);
   }
   const front=(shocks[0][4]+shocks[1][4])*.5,rear=shocks[2][4];
   a.rough=lerp(a.rough,clamp(travel*.87),damping(14,t));
   a.bodyPitch=clamp((front-rear)/1.55,-.109,.095)+a.impact*.033*sin(a.time*28);
   a.bodyRoll=clamp((shocks[1][4]-shocks[0][4])/1.08,-.124,.124);
   a.heave=clamp(front*.432+rear*.568,-.057,.078);
   a.cameraBob=lerp(a.cameraBob,a.heave,damping(7,t));
   // Torso, gaze and elbows respond at different rates. Lead the bars with
   // the head, then let the shoulders, and finally the seat, follow the turn.
   // Inputs come from rider command and loads only. No automatic steering.
   const strain=clamp(sideForce/13,-1,1);
   const command=a.steer*(.17+.83*clamp(v/12));
   const offTrail=clamp(a.powder*.46+a.rough*.88);
   const jolt=clamp((shocks[0][5]+shocks[1][5])*.21+shocks[2][5]*.56,-.75,.75);
   a.gaze=lerp(a.gaze,.81*command+.19*strain,damping(10.5,t));
   a.shoulder=lerp(a.shoulder,.63*command+.37*strain,damping(7.65,t));
   a.counterweight=lerp(a.counterweight,.19*command+.81*strain,damping(4.9,t));
   a.elbow=lerp(a.elbow,clamp(.71*offTrail+.24*abs(transfer)+.28*abs(strain)+a.impact),damping(9.6,t));
   a.brace=lerp(a.brace,clamp(.69*max(0,transfer)+.65*max(0,-transfer)+.37*offTrail+.7*a.impact),damping(6.3,t));
   a.rebound=lerp(a.rebound,jolt,damping(15,t));
   a.chaseLoad=lerp(a.chaseLoad,transfer,damping(3.9,t));
 }
 function spawn(s=START){
   let pos=river.at(clamp(s,START,END)),yaw=pos.yaw;
   const reset=arguments.length===0;
   Object.assign(a,{belt:0,s:pos.s,x:pos.x,z:pos.z,yaw,cameraYaw:yaw,velocity:0,steer:0,slip:0,lean:0,pitch:0,roll:0,throttle:0,brake:0,offset:0,rpm:1400,bounce:.003,impact:0,hint:'',hold:0,powder:0,finished:false,ice:onIce(pos.s,0),surface:onIce(pos.s,0)>.49?'Bare ice':'Packed snow',relativeSin:0,relativeCos:1,spin:0,spinSlip:0,clutch:0,transfer:0,bodyPitch:0,bodyRoll:0,leftSki:0,rightSki:0,leftTip:0,rightTip:0,rough:0,heave:0,cameraBob:0,gaze:0,shoulder:0,counterweight:0,elbow:0,brace:0,rebound:0,chaseLoad:0,clutchGrab:0,overrun:0,buildup:reset?0:a.buildup||0});
   if(reset){blocks.clear();seq.length=0;run=0}
   for(let q of shocks)q[4]=q[5]=0;
   batch=last=null;dirtyMarks=true;
   dust.length=0;turnLag=dropped=0;
 }
 spawn();
 function advance(t,input){
  if(a.finished)return;
  a.time+=t;a.hold=max(0,a.hold-t);a.impact*=exp(-6*t);
  let drive=input.gas||0,stop=input.brake||0,reverse=input.reverse||0;
  if(stop)drive=reverse=0;
  if(drive&&reverse)drive=reverse=0;
  let current=a.velocity,v=abs(current),dir=Math.sign(current),len=clamp(v/28);
  a.steer=lerp(a.steer,clamp(input.turn||0,-1,1),damping(abs(input.turn)>.02?9.8:14.7,t));
  a.throttle=lerp(a.throttle,max(drive,reverse),damping(drive||reverse?10:16,t));
  // Each runner reaches an ice seam separately. Sample the belt fore and aft
  // about its support centre (-.67 m), so the skis can wash out while the
  // track still bites, and regain steering before drive on the way off.
  const c=a.relativeCos,h=a.relativeSin;
  const nose=a.s+.88*c,cross=a.offset+.88*h;
  const left=cross-.54*c,right=cross+.54*c;
  const li=onIce(nose+.54*h,left),ri=onIce(nose-.54*h,right);
  const fore=a.offset-.25*h,aft=a.offset-1.09*h;
  const fi=onIce(a.s-.25*c,fore),bi=onIce(a.s-1.09*c,aft);
  const skiIce=.5*(li+ri),beltIce=.5*(fi+bi);
  const skiSnow=.5*((1-li)*smooth(2.55,4.12,abs(left))+(1-ri)*smooth(2.55,4.12,abs(right)));
  const beltSnow=.5*((1-fi)*smooth(2.55,4.12,abs(fore))+(1-bi)*smooth(2.55,4.12,abs(aft)));
  a.ice=.4*skiIce+.6*beltIce;
  a.powder=.4*skiSnow+.6*beltSnow;
  a.surface=a.ice>.49?'Bare ice':a.powder>.47?'Powder':'Packed snow';
  a.brake=max(stop,(drive&&current<0||reverse&&current>0)?1:0);
  // Centrifugal clutch take-up, CVT upshift and backshift. RPM, drag and
  // grip curves are gameplay estimates, not measured dyno or test data.
  const rpmFree=1375+max(0,len-.14)*2950;
  const rpmPull=reverse?4850:6650+810*len+305*a.powder+355*a.ice;
  const target=lerp(rpmFree,rpmPull,a.throttle*(1-a.brake));
  a.rpm=lerp(a.rpm,target+sin(a.time*56)*37,damping(target>a.rpm?12:6.2,t));
  const priorClutch=a.clutch;
  a.clutch=smooth(2900,3970,a.rpm);
  a.clutchGrab=max(a.clutchGrab*exp(-14*t),priorClutch<.55&&a.clutch>=.55&&v<7?1:0);
  a.overrun=lerp(a.overrun,len*(1-a.throttle)*(1-a.brake),damping(7,t));
  const driveForce=(drive*(8.2-1.71*len)-reverse*4.39)*a.clutch*a.throttle*(1-a.brake);
  // A carving track has less bite available for acceleration or braking.
  // Share the grip budget with the lateral load from the last fixed step.
  const sideLoad=clamp(abs(turnLag)*v/(9.8-5.7*beltIce));
  const reserve=sqrt(1-.52*sideLoad*sideLoad);
  const traction=(6.58+1.89*len)*(1-.57*beltIce-.21*beltSnow)*reserve;
  const force=clamp(driveForce,-traction,traction);
  const drag=(.85+.03*v+.00592*v*v)*(1+.57*a.powder-.27*a.ice)+abs(turnLag)*.034*v;
  const brakeForce=7.45*a.brake*(1-.72*beltIce+.12*beltSnow)*reserve;
  let speed=current+force*t,loss=(drag+brakeForce)*t;
  speed=Math.sign(speed)*max(0,abs(speed)-loss);
  a.velocity=clamp(speed,-4.3,29.1);
  if(abs(a.velocity)<.015&&!drive&&!reverse)a.velocity=0;
  const slipDrive=(driveForce-force)*1.46+(beltSnow*.27+beltIce*.2+.034)*force;
  a.spinSlip=lerp(a.spinSlip,slipDrive,damping(a.brake?34:14,t));
  if(!a.velocity&&a.brake)a.spinSlip=0;
  a.spin=(a.velocity+a.spinSlip)*(1-a.brake*(.58+.37*beltIce));
  a.transfer=lerp(a.transfer,(a.velocity-current)/t,damping(9.2,t));
  // Preserve light steering inputs. At speed the outside runner carries
  // more weight, and available side force limits yaw even at full lock.
  const outerIce=skiIce+.22*(li-ri)*a.steer*len;
  const grip=(1-skiSnow*.125-outerIce*.46)*(1-.21*a.brake);
  const request=a.steer*dir*min(1,v/5.4)*(1.27-.61*len)*grip;
  const maxRate=(9.8-5.7*outerIce-1.1*skiSnow)*(1-.24*a.brake)/max(1,v);
  const rate=clamp(request,-maxRate,maxRate);
  turnLag=lerp(turnLag,rate,damping((11.7-len*2.3)*(1-.38*outerIce),t));
  if(v<.05)turnLag=0;
  a.yaw=angle(a.yaw+turnLag*t);
  const breakaway=.17+.17*a.brake+.045*beltSnow+.45*beltIce+.18*max(0,beltIce-skiIce);
  a.slip=lerp(a.slip,turnLag*len*breakaway,damping(7.8-3.1*beltIce,t));
  a.lean=lerp(a.lean,a.steer*(.14+.86*len),damping(6.8,t));
  let heading=a.yaw-a.slip,dx=sin(heading)*a.velocity*t,dz=-cos(heading)*a.velocity*t;
  let x=a.x+dx,z=a.z+dz,q=river.nearest(x,z,a.s),d=q.offset;
  let contact='';
  if(q.s<43)contact='Lock boundary';
  let island=islandAt(q.s);
  if(d< -q.l+1.96||d>q.r-1.96||island&&abs(island.offset-d)<island.size+1.58)contact='Snowbank';
  for(let pier of world.solids){
   if(abs(q.s-pier.s)>48)continue;
   let vx=x-pier.x,vz=z-pier.z;
   if(abs(vx*pier.c+vz*pier.t)<pier.rx+1.33&&abs(-vx*pier.t+vz*pier.c)<pier.rz+1.6)contact=pier.label||'Bridge pier';
  }
  if(contact){
   if(v>1.8){a.impact=len*.8+.19}
   if(contact==='Snowbank' && (d< -q.l+1.96||d>q.r-1.96)){
     const r=river.at(a.s),k=.45*Math.sign(a.offset),xx=a.x-k*r.cx,zz=a.z-k*r.cz,b=islandAt(a.s);
     if((!b||abs(a.offset-k-b.offset)>b.size+1.58)&&!world.solids.some(p=>abs(a.s-p.s)<48&&abs((xx-p.x)*p.c+(zz-p.z)*p.t)<p.rx+1.33&&abs(-(xx-p.x)*p.t+(zz-p.z)*p.c)<p.rz+1.6)){
       a.x=xx;a.z=zz;a.offset-=k;
     }
   }
   a.hint=contact;a.hold=2.1;
   a.velocity=0;a.slip=turnLag=0;
  }else{
   a.x=x;a.z=z;a.s=q.s;a.offset=d;
  }
  a.cameraYaw=angle(a.cameraYaw+angle(a.yaw-a.cameraYaw)*damping(6.1+.9*len,t));
  a.relativeSin=sin(a.yaw-q.yaw);a.relativeCos=cos(a.yaw-q.yaw);
  if(contact){a.spin=0;a.spinSlip=0;a.transfer=-8*a.impact;}
  suspension(t,a.transfer,turnLag*current,v);
  if(typeof rideRelief==='function')rideRelief(a,t);
  if(q.s>=END&&!contact){a.finished=true;a.s=END;a.velocity=a.spin=0;a.brake=1;a.throttle=0}
  a.belt=(a.belt+a.spin*t)%.064;
  mark();
  const fling=clamp(abs(a.spin)/28),wheelspin=clamp(abs(a.spinSlip)/5),reverseDir=a.spin<0?-1:1;
  const dens=(fling*1.38+a.powder*fling*1.93+abs(a.lean)*len*.73+wheelspin*.95)*(1-.81*a.ice)*t*286;
  a.buildup=clamp(a.buildup+dens*.000064-t*len*.003);
  dropped+=dens;
  const m=sin(a.yaw),n=cos(a.yaw);
  // Each grain: x,y,z, velocity, radius, opacity, age, life, seed, clod. Puffs lose
  // their speed to the air and hang. Clods fly on until they land.
  // Heavy going throws more clods, not an ever thicker cloud.
  const puffs=1.05/(1+dens/t/240);
  while(dropped>=1){
   dropped--;
   const r=rand()-.5,u=rand(),w=rand(),power=1+1.19*a.powder+.34*abs(a.lean),clod=rand()<puffs?0:1;
   const carve=min(1,abs(a.lean)*len*1.5),ski=v>2.1&&rand()<.22+.26*carve;
   const side=ski?(rand()<.5+.38*a.lean?-1:1):0;
   const lateral=ski?side*.54+r*.12:r*.41,reach=ski?.75+rand()*.75:reverseDir<0?.10:-1.22-rand()*.25;
   const bw=(1.2+rand()*abs(a.spin)*.22)*reverseDir,carry=clod?.45:ski?.82:.74;
   const sw=(ski?side*(1.1+2.9*carve+1.5*u)*min(1,v/9):r*4.6)*power+a.slip*v*.45;
   const up=((ski?.7+1.5*u:clod?1.3+3.1*u:1.1+2.9*u)+carve*.7*u)*min(1,fling*2+wheelspin)*power;
   const forward=a.velocity*carry-bw*(ski?.3:1);
   dust.push([a.x+m*reach+n*lateral,.05+rand()*.08,a.z-n*reach+m*lateral,sw*n+m*forward,up,sw*m-n*forward,
    clod?.006+.022*w*w*w:(ski?.12:.17)+.17*w,clod?.55+.4*rand():(ski?.30:(.34+.12*len)*(1-.55*a.powder))+.28*rand(),0,clod?.75:.9+rand()*(1.1-.15*a.powder),rand(),clod]);
  }
  if(dust.length>900)dust.splice(0,dust.length-900);
  const calm=exp(-2.7*t);let kept=0;
  for(const p of dust){
   p[8]+=t;
   if(p[11])p[4]-=8.6*t;else{p[3]=.9+(p[3]-.9)*calm;p[4]=-.16+(p[4]+.16)*calm;p[5]=.36+(p[5]-.36)*calm}
   p[0]+=p[3]*t;p[1]+=p[4]*t;p[2]+=p[5]*t;
   if(p[8]>=p[9]||p[11]&&p[1]<0)continue;
   if(p[1]<.04)p[1]=.04;
   dust[kept++]=p;
  }
  dust.length=kept;
 }
 // Snow thrown by the sled, for spray.js: x,y,z,radius | opacity, age 0-1, seed, clod | velocity.
 // 'snow' asks for the falling flakes, 'light' for the phone version of both.
 const fract=x=>x-floor(x);
 function particles(cam,light){
  const need=dust.length*11;if(sent.length<need)sent=new Float32Array(need*2);
  let k=0;const sx=sin(cam.yaw),sz=-cos(cam.yaw);
  if(!cam.focus)for(let i=0;i<dust.length;i++){
   const p=dust[i];
   if(light&&p[10]<.45)continue;
   if((p[0]-cam.x)*sx+(p[2]-cam.z)*sz<-.4)continue;
   const q=p[8]/p[9],fade=p[11]?1-q*q:min(1,p[8]*22)*(1-q)**1.35;
   sent[k]=p[0];sent[k+1]=p[1];sent[k+2]=p[2];sent[k+3]=p[11]?p[6]:p[6]+(.62+1.1*p[6])*sqrt(p[8])*1.2;
   sent[k+4]=p[7]*fade*(light&&!p[11]?1.5:1);sent[k+5]=q;sent[k+6]=p[10];sent[k+7]=p[11];
   sent[k+8]=p[3];sent[k+9]=p[4];sent[k+10]=p[5];k+=11
  }
  // Wisps lifted off the river by the wind. They repeat in a 64 m square that follows the camera.
  const wisps=cam.focus?0:light?14:26,span=64;
  if(sent.length<k+wisps*11){const grown=new Float32Array((k+wisps*11)*2);grown.set(sent);sent=grown}
  for(let i=0;i<wisps;i++){
   const g=fract(i*.618034),e=fract(i*.754878+.31),b=fract(i*.569840+.17),beat=a.time*(.11+.07*b)+g,q=fract(beat);
   const x=fract((e*span+a.time*(3.1+b*2)-cam.x)/span+floor(beat)*.37)*span-span/2,z=fract((g*span+a.time*(1.2+b)-cam.z)/span+floor(beat)*.61)*span-span/2,d=hypot(x,z);
   if(d>span/2||x*sx+z*sz<.3)continue;
   sent[k]=cam.x+x;sent[k+1]=.12+.5*b*q;sent[k+2]=cam.z+z;sent[k+3]=.55+1.5*b*(.4+q);
   sent[k+4]=(sunlit?.24:.34)*sin(q*PI)*smooth(span/2,span*.34,d);sent[k+5]=.35+.5*q;sent[k+6]=e;sent[k+7]=0;
   sent[k+8]=sent[k+9]=sent[k+10]=0;k+=11
  }
  const out=sent.subarray(0,k);out.snow=true;out.light=!!light;return out
 }
 function camera(aspect,t=1,pan=0,tilt=0,view){
  let thin=1-smooth(.65,1.46,aspect),low=clamp((aspect-2)*1.24);
  let f=smooth(0,1,t),sp=abs(a.velocity)/28;
  const mode=view??(typeof cameraMode==='number'?cameraMode:0);
  if(mode===2&&t>=.05){
   // Stabilised eye point. Steering stays independent of head rotation.
   // Helmet camera: a wide lens above and behind the bar, so the hoop, both gloves
   // and the sleeves stay in the picture. Tall screens step back to keep the grips.
   const narrow=smooth(1.24,.48,aspect),rear=.445+narrow*.20-.030*sp+.012*a.brace;
   const shift=clamp(.124*a.counterweight+.038*a.lean,-.14,.14);
   const buzz=(.6*sin(a.time*61)+.4*sin(a.time*83.7))*min(1,sp*1.4),step=min(1,sp*1.6)*sin(a.time*9.1);
   const y=1.540+a.bounce+.70*a.heave+.43*a.cameraBob+.003*sin(a.time*2.55)-.020*sp+.0011*step+.00035*buzz;
   const yaw=a.yaw+angle(a.cameraYaw-a.yaw)*.24+.026*a.gaze+clamp(pan,-1.58,1.58);
   const headUp=.205+.055*narrow-.060*abs(pan)+tilt;
   const swayX=shift-1.54*sin(a.roll),swayZ=rear+1.54*sin(a.pitch); // ride with the sled as it pitches and rolls on the snow
   return {cockpit:true,x:a.x+cos(a.yaw)*swayX-sin(a.yaw)*swayZ,z:a.z+sin(a.yaw)*swayX+cos(a.yaw)*swayZ,
     y,yaw,pitch:-headUp+.21*a.bodyPitch+.5*a.pitch+.0014*step+.0006*buzz,roll:.5*a.roll+.24*a.bodyRoll-.058*a.lean+.0012*sin(a.time*4.6)*min(1,sp),
     aspect,fov:1.315+.038*sp+.215*narrow-.05*smooth(1.87,2.53,aspect),shiftX:0,shiftY:0};
  }
  let yaw=a.cameraYaw+(1-f)*(2.385+.042*sin(a.time*.168)),dist=lerp(4.34+thin*.45,5.22+.35*sp,f);
  let fov=lerp(.84+thin*.29+.14*low,.97+.12*sp+.24*thin+.11*low,f);
  let narrow=clamp(.71/aspect,1,2.7);
  dist*=lerp(narrow,1+(narrow-1)*.16,f);
  let h=lerp(1.34+thin*.25,2.16+.2*sp,f)+a.cameraBob*.85+.05*a.impact*sin(a.time*41);
  if(mode===1){
   const sport=smooth(.54,1,t);
   // The trailing boom settles forward under braking and drops behind on
   // take-off. Apply these offsets before the bank and pier collision pass.
   const pull=a.chaseLoad,settle=a.rebound*.018;
   dist=lerp(dist,(3.65+.11*sp+.21*max(0,pull)+.091*min(0,pull))*(1+.36*thin),sport);
   h=lerp(h,1.758+.066*sp-.049*pull+a.cameraBob+settle+.035*a.impact*sin(a.time*41),sport);
   fov=lerp(fov,1.065+.15*sp+.038*pull+.29*thin+.09*low,sport);
   yaw+=(angle(a.yaw-a.cameraYaw)*.48-.046*a.slip)*sport;
  }
  const orbit=smooth(.52,1,t)*pan;
  yaw+=orbit;
  dist*=1.+abs(orbit)*.068;
  fov-=.154*smooth(.07,1.47,abs(orbit));
  let x=a.x-sin(yaw)*dist,z=a.z+cos(yaw)*dist;
  let near=river.nearest(x,z,a.s);
  if(near.offset< -near.l+.68||near.offset>near.r-.68){
   let diff=clamp(near.offset,-near.l+.68,near.r-.68)-near.offset;x+=near.cx*diff;z+=near.cz*diff;
  }
  for(let p of world.solids){
   if(abs(p.s-a.s)>25)continue;
   let x0=(a.x-p.x)*p.c+(a.z-p.z)*p.t,z0=-(a.x-p.x)*p.t+(a.z-p.z)*p.c;
   let vx=(x-a.x)*p.c+(z-a.z)*p.t,vz=-(x-a.x)*p.t+(z-a.z)*p.c;
   for(let j=1;j<=16;j++){
    if(abs(x0+vx*j/16)<p.rx+.4&&abs(z0+vz*j/16)<p.rz+.45){let k=(j-1)/16;x=a.x+(x-a.x)*k;z=a.z+(z-a.z)*k;h+=1.4*(1-k);break}
   }
  }
  let pitch=lerp(-.125,-.13-.007*sp,f)+a.bodyPitch*.142;
  if(mode===1)pitch-=(.049-.017*a.chaseLoad-.005*a.rebound)*f;
  pitch=lerp(pitch,-.084,smooth(.08,1.3,abs(orbit)))+tilt;
  if(h>2.6)pitch-=min(.65,(h-2.6)*.78);
  return {x,y:h,z,yaw,pitch,roll:(-a.lean*.024+a.bodyRoll*.065)*(mode===1?1+f:1),aspect,fov,shiftX:(1-f)*(.37*(1-thin)),shiftY:lerp(-.092*thin,.055*thin+.052*low,f)}
 }
 // Only scalar physics state is copied. Dust and tracks are regenerated.
 function snapshot(){
  return {state:{...a},turnLag,dropped,spraySeed,shocks:shocks.map(q=>q.slice(4))}
 }
 function restore(p){
  spawn();Object.assign(a,p.state);
  turnLag=p.turnLag;dropped=p.dropped;spraySeed=p.spraySeed;
  shocks.forEach((q,i)=>{[q[4],q[5]]=p.shocks[i]})
 }
 return {state:a,advance,spawn,camera,ribbon,particles,snapshot,restore}
}

// Original engine and surface sounds. The audio graph is built on a user gesture.
function makeAudio(){
  let ctx,master,engine,air,snow,drive,rumble,windFilter,engineFilter,trackFilter,carbide,intake,fan,fanFilter,intakeFilter,clutchBody;
  let live=false,sleepTimer=0,unavailable=false;
  const limit=(x,m=1)=>Math.max(0,Math.min(x,m));
  function build(){
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)throw new Error('Web Audio unavailable');
    ctx=new AC();
    const gain=(output,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(output);return g;};
    const filter=(output,type,f,q=.63)=>{
      const b=ctx.createBiquadFilter(); b.type=type;b.frequency.value=f;b.Q.value=q;b.connect(output);return b;
    };
    master=gain(ctx.destination);
    const bus=filter(master,'highpass',36,.58);
    function loop(buffer,destination,rate=1){
      const source=ctx.createBufferSource(),amp=gain(destination);
      source.buffer=buffer;source.loop=true;source.playbackRate.value=rate;
      source.connect(amp);source.start();
      return {level:amp.gain,rate:source.playbackRate};
    }
    let seed=4174;
    const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/2147483648-1);
    // Alternating cylinder exhaust pulses at 2,700 rpm. Crank timing and
    // scavenging vary from one ignition to the next, including partial burns.
    const hz=24000,n=hz*4,exhaust=ctx.createBuffer(1,n,hz),wave=exhaust.getChannelData(0);
    for(let i=0;i<360;i++){
      const start=Math.round(i*n/360+13*rand()+24*Math.sin(i*.186)+39*Math.sin(i*.067)),
        power=(i%2?.73:1)*(.9+.19*rand())*(rand()<-.86?.55:1),
        tuning=.98+.093*rand(),phase=rand()*.32;
      let rough=0;
      for(let j=0;j<530;j++){
        const t=j*tuning/hz;
        rough=rough*.69+rand()*.31;
        const pulse=.83*Math.sin(901*t)*Math.exp(-311*t)
          +.5*Math.sin(1970*t+phase)*Math.exp(-467*t)
          +.26*Math.sin(3990*t)*Math.exp(-841*t)
          +.92*rough*Math.exp(-257*t);
        wave[(start+j+n)%n]+=power*Math.min(j*.095,1)*pulse;
      }
    }
    engineFilter=filter(bus,'lowpass',930,.65);
    engine=loop(exhaust,engineFilter,1400/2700);
    // Stereo buffeting and irregular granular snow hiss. Different playback
    // rates keep the surface noise independent of the wind and motor pitch.
    const noise=ctx.createBuffer(2,n,hz),belt=ctx.createBuffer(1,hz*2,hz),beltWave=belt.getChannelData(0);
    for(let ch=0;ch<2;ch++){
      const white=noise.getChannelData(ch);
      for(let i=0;i<n;i++)white[i]=rand()*(.8+.12*Math.sin(i*.00085)+.08*Math.sin(i*.00245));
    }
    for(let i=0;i<beltWave.length;i++){
      const cycle=i%200;
      beltWave[i]=(.7*rand()+.28*Math.sin(cycle*.031416))*(.27+.73*Math.exp(-cycle*.015));
    }
    windFilter=filter(bus,'lowpass',670);
    air=loop(noise,filter(windFilter,'highpass',90),.816);
    snow=loop(noise,filter(filter(bus,'lowpass',4950),'highpass',1370),1.113);
    carbide=loop(noise,filter(filter(bus,'bandpass',3270,1.37),'highpass',960),.72);
    intakeFilter=filter(bus,'bandpass',520,.87);
    intake=loop(noise,intakeFilter,.61);
    // Broad noise bands: forced-air fan follows crank speed while the
    // primary clutch housing gives a short hollow thump on engagement.
    fanFilter=filter(bus,'bandpass',920,2.6);
    fan=loop(noise,fanFilter,.37);
    clutchBody=loop(noise,filter(bus,'bandpass',158,1.48),.18);
    trackFilter=filter(bus,'lowpass',640);
    drive=loop(belt,trackFilter,.19);
    rumble=loop(noise,filter(bus,'lowpass',274,.85),.42);
  }
  function unlock(){
    if(unavailable)return;
    clearTimeout(sleepTimer);sleepTimer=0;
    try {
      if(!ctx)build();
      if(ctx.state!=='running')ctx.resume().catch(()=>{});
    }catch(e){unavailable=true;try{ctx?.close()}catch(_){}}
  }
  function stop(){
    if(!ctx||unavailable||sleepTimer)return;
    live=false;
    master.gain.setTargetAtTime(0,ctx.currentTime,.024);
    sleepTimer=setTimeout(()=>{
      if(!live&&ctx.state==='running')ctx.suspend().catch(()=>{});
    },185);
  }
  function update(a,enabled){
    if(!ctx||unavailable)return;
    if(!enabled){if(live)stop();return;}
    const now=ctx.currentTime;
    if(!live){
      if(sleepTimer||ctx.state==='suspended')unlock();
      master.gain.setTargetAtTime(.6,now,.052);live=true;
    }
    const x=limit(Math.abs(a.velocity)/29.1),moving=limit(x*7.4),load=limit(a.throttle),
      powder=limit(a.powder),scrub=limit(a.brake+.58*Math.abs(a.steer)),
      rpm=limit(a.rpm||1380,8600),spin=rpm/8200,impact=limit(a.impact);
    const set=(param,value,t=.052)=>param.setTargetAtTime(value,now,t);
    const drift=(Math.sin(13*now)*.018+Math.sin(29.8*now)*.012+Math.sin(8.34*now)*.009)*(1-.86*load);
    const grab=a.clutchGrab||0,coast=a.overrun||0;
    const torque=limit(load*(1-a.brake)*(.58+.24*a.clutch+.11*powder+.13*limit(a.transfer/6)));
    const close=typeof cameraMode==='number'&&cameraMode===1;
    const pitchPull=.026*grab+.013*coast;
    set(engine.rate,rpm/2700*(1+drift-pitchPull),.032);
    set(engine.level,(close?.29:.263)+.09*spin+.18*torque+.045*coast+.012*Math.sin(now*12.9));
    set(engineFilter.frequency,755+1150*torque+590*spin-195*coast+(close?172:0));
    set(clutchBody.level,.32*grab+.056*coast+.081*impact,.018);
    set(fan.rate,.39+.78*spin);
    set(fan.level,.017+.079*spin+.031*torque);
    set(fanFilter.frequency,570+1630*spin);
    set(intakeFilter.frequency,300+280*spin+230*torque,.058);
    const ice=limit(a.ice),belt=limit(Math.abs(a.spin)/29.1,1.24);
    const slip=limit(Math.abs(a.spinSlip)/6);
    set(air.level,.008+(.42+.027*Math.sin(.53*a.time))*x*x+.025*x,.12);
    set(intake.level,.023+.183*torque+.064*spin,.055);
    set(intake.rate,.47+.84*spin,.031);
    set(carbide.level,moving*ice*(.104+.121*scrub+.045*x),.023);
    set(carbide.rate,.51+1.22*x,.025);
    set(windFilter.frequency,540+850*x,.1);
    set(snow.level,moving*(.026+.135*x+.069*powder+.143*scrub)*(1-.76*ice)+.12*slip+impact*.29,.032);
    // At unity playback the belt produces 120 impulses per second.
    // Match passage of the modelled lugs at .064 m pitch.
    set(drive.rate,.08+3.71*belt,.031);
    set(drive.level,moving*(.087+.185*belt+.093*scrub)*(1-.47*powder));
    set(trackFilter.frequency,420+1130*belt);
    set(rumble.level,impact*.82+moving*(.025+.085*powder*x+.121*a.rough),.015);
  }
  return {unlock,update,stop};
}

const $=id=>document.getElementById(id);
