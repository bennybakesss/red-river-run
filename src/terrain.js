// Survey coordinates stay in world metres throughout. Only winter surface details,
// tree species, crown shapes and building finishes are interpreted.
function makeWorld(gpu){
 const places=[],solids=[],chSize=128,cache=new Map();
 makeLandmarks((name,lat,lon,factory,opts={})=>{
  const bank=opts.bank||'C',side=bank==='L'?-1:bank==='R'?1:0;
  const s=opts.s??(/Lock and Dam/i.test(name)?0:river.toS(lat,lon));
  if(s< -chSize||s>END+chSize)return;
  const p=river.at(s),width=opts.w??opts.width??(p.l+p.r);
  const off=opts.offset??(side?side*((side<0?p.l:p.r)+(opts.inset??10)):(p.r-p.l)*.5);
  const origin=from(p,off),x=opts.x??origin[0],z=opts.z??origin[2];
  const y=opts.y??(side?surveyGround(s,x,z):0),yaw=opts.yaw??p.yaw,c=cos(yaw),t=sin(yaw);
  const obj=factory(width),matrix=move(x,y,z,yaw);
  places.push({name:opts.name??name,s,bank,obj,matrix,radius:opts.radius||27});
  if(opts.winterSolids)solids.push(...opts.winterSolids);
  if(opts.piers)for(const pier of opts.piers(width)){
   const {rx,rz,label}=pier;
   solids.push({s,x:x+c*pier.x-t*pier.z,z:z+t*pier.x+c*pier.z,c,t,rx,rz,label})
  }
 });
 const base=gpu.mesh(null,[3,3],true);
 function shelf(cam,s){
  // Continue the frozen surface through the distant horizon beyond the surveyed reach.
  // Using the camera frustum corners avoids cracks at the edge of the viewport.
  const focus=river.at(s),b=move(0,0,0,cam.yaw,cam.pitch,cam.roll||0),t=tan(cam.fov/2);
  function corner(u,far){
   let x=(u-(cam.shiftX||0))*t*cam.aspect;
   let y=far?(b[9]-b[1]*x-cam.y/840)/b[5]:(-1.005-(cam.shiftY||0))*t;
   let k=cam.y/(b[9]-x*b[1]-y*b[5]);
   const xx=cam.x+(x*b[0]+y*b[4]-b[8])*k,zz=cam.z+(x*b[2]+y*b[6]-b[10])*k;
   let dx=xx-focus.x,dz=zz-focus.z;
   return [xx,0,zz,dx*focus.cx+dz*focus.cz,s+dx*focus.cz-dz*focus.cx,50]
  }
  let a=corner(-1.005,0),c=corner(1.005,1);
  base.update([...a,...corner(1.005,0),...c,...a,...c,...corner(-1.005,1)]);base.draw();
 }
 // Assign road ribbons and crown maxima in plan view. Each chunk projects them
 // directly onto its own ground triangles, including on the inside of meanders.
 const plan=new Map(),lots=new Map(),cell=24;
 const key=(i,j)=>i*65536+j;
 function bucket(x,z){
  const k=key(floor(x/cell),floor(z/cell));
  if(!plan.has(k))plan.set(k,{trees:[],roads:[],houses:[]});
  return plan.get(k)
 }
 function cover(points,kind,obj){
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  obj.x0=min(...xs);obj.x1=max(...xs);obj.z0=min(...zs);obj.z1=max(...zs);
  for(let i=floor(obj.x0/cell);i<=floor(obj.x1/cell);i++)
   for(let j=floor(obj.z0/cell);j<=floor(obj.z1/cell);j++)bucket(i*cell,j*cell)[kind].push(obj)
 }
 for(const b of SURVEY.buildings){
  if(!b.ring||b.ring.length<3||!(b.height>0))continue;
  let x=0,z=0;for(const pt of b.ring){x+=pt[0];z+=pt[1]}
  x/=b.ring.length;z/=b.ring.length;
  if(skipFeature('building',b.s,x,z))continue;
  const id=floor(b.s/chSize);
  if(!lots.has(id))lots.set(id,[]);
  lots.get(id).push(b);cover(b.ring,'houses',{ring:b.ring});
 }
 for(const [s,width,points] of SURVEY.roads){
  const axis=[];
  for(const a of points){
   const b=axis[axis.length-1];
   if(!b||hypot(b[0]-a[0],b[1]-a[1])>.04)axis.push(a)
  }
  if(axis.length<2||!(width>0))continue;
  const normals=[];
  for(let i=1;i<axis.length;i++){
   const [x,z]=axis[i],dx=x-axis[i-1][0],dz=z-axis[i-1][1],k=1/hypot(dx,dz);
   normals.push([-dz*k,dx*k])
  }
  let prev;
  for(let i=0;i<axis.length;i++){
   const [x,z]=axis[i],a=normals[max(0,i-1)],b=normals[min(i,normals.length-1)];
   const scale=width*.5/max(.62,1+a[0]*b[0]+a[1]*b[1]),dx=(a[0]+b[0])*scale,dz=(a[1]+b[1])*scale;
   const next=[[x+dx,z+dz],[x-dx,z-dz]];
   if(i){
    const ring=[prev[0],prev[1],next[1],next[0]];
    const [nx,nz]=normals[i-1];cover(ring,'roads',{ring,color:width>=7?0x798994:0x94a0aa,nx,nz,width,x,z})
   }
   prev=next
  }
 }
 function inside(x,z,o){
  if(x<o.x0||x>o.x1||z<o.z0||z>o.z1)return false;
  const ring=o.ring;
  let hit=false,a=ring[ring.length-1];
  for(const b of ring){
   if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit;
   a=b
  }
  return hit
 }
 for(const [osm,kind,ring] of FIELDS){
  const color=kind==='pitch'?0xbfcbd4:0x919eaa;
  const idx=THREE.ShapeUtils.triangulateShape(ring.map(([x,z])=>new THREE.Vector2(x,z)),[]);
  for(const face of idx){
    const t=face.map(j=>ring[j]);
    const [u,v,w]=t;
    if((v[0]-u[0])*(w[1]-u[1])<(v[1]-u[1])*(w[0]-u[0]))t.reverse();
    cover(t,'roads',{ring:t,color,lift:.026})
  }
 }
 for(const t of SURVEY.trees){
  const [s,x,z,h]=t;if(!(h>0)||skipFeature('tree',s,x,z))continue;
  const tile=bucket(x,z);
  if(tile.houses.some(o=>inside(x,z,o))||tile.roads.some(o=>inside(x,z,o)))continue;
  tile.trees.push(t)
 }
 // RG records canopy and foundation occlusion at 1.35 by 3.25 m spacing.
 // BA records bank habitat and stone exposure. Keep the two banks separate.
 if(gpu.texture){
  const data=new Uint8Array(512*4096*4);
  function stamp(x,z,s,r,channel){
   const p=river.nearest(x,z,s),u=256+p.offset/1.35,v=32+p.s/3.25;
   const rx=r/1.35+.65,ry=r/3.25+.55;
   for(let j=max(0,floor(v-ry));j<min(4096,v+ry);j++)
   for(let i=max(0,floor(u-rx));i<min(512,u+rx);i++){
    const a=1-((i+.5-u)/rx)**2-((j+.5-v)/ry)**2;
    if(a<=0)continue;
    const k=4*(j*512+i)+channel;
    if(channel===0)data[k]=min(255,data[k]+a*a*185);
    else data[k]=max(data[k],a*a*245)
   }
  }
  for(const tile of plan.values())for(const [s,x,z,H] of tile.trees)stamp(x,z,s,clamp(H*.5,2.6,12),0);
  for(const b of SURVEY.buildings){
    let a=b.ring[b.ring.length-1];
    for(const d of b.ring){
     const N=Math.ceil(hypot(a[0]-d[0],a[1]-d[1])/1.6);
     for(let j=0;j<N;j++)stamp(lerp(a[0],d[0],j/N),lerp(a[1],d[1],j/N),b.s,4.7,1);
     a=d
    }
  }
  for(let j=0;j<4096;j++)for(const side of [-1,1]){
   const s=clamp((j+.5-32)*3.25,0,END),p=river.at(s),v=shoreProfile(s,side);
   const [x,,z]=from(p,side*(side<0?p.l:p.r)),gap=skipFeature('tree',s,x,z);
   for(let i=(side<0?0:256);i<(side<0?256:512);i++){
    const k=(512*j+i)*4;
    data[k+2]=gap?0:round(255*clamp((v?.scrub||0)+.5*(v?.reeds||0)));
    data[k+3]=gap?0:round(255*(v?.rock||0))
   }
  }
  gpu.texture(6,512,4096,data)
 }

 // Limit the outside of a cross-section at the bisector of nearby reaches.
 // Intersections of adjacent normals impose a second limit on concave banks.
 // Extend the last measured contour under the few distant footprints that
 // straddle the 305 m sampling boundary. Its height is held constant there.
 const upland=420,step=2,lastSample=floor((END+chSize)/step),margin=chSize/step;
 const axes=Array.from({length:lastSample+margin+1},(_,i)=>river.at((i-margin)*step));
 for(let i=0;i<axes.length;i++){
  const a=axes[i];
  let left=a.l+upland+.05,right=a.r+upland+.05;
  for(let j=max(0,i-600);j<=min(i+600,axes.length-1);j+=4){
   if(abs(i-j)<14)continue;
   const b=axes[j],x=b.x-a.x,z=b.z-a.z,d=x*a.cx+z*a.cz;
   if(abs(d)<.001)continue;
   const radius=(x*x+z*z)/(2*d);
   if(d<0)left=min(left,-radius);else right=min(right,radius)
  }
  for(const b of [axes[i-1],axes[i+1]])if(b){
   const det=a.cx*b.cz-a.cz*b.cx;if(abs(det)<1e-8)continue;
   const radius=((b.x-a.x)*b.cz-(b.z-a.z)*b.cx)/det;
   if(radius<0)left=min(left,-radius);else right=min(right,radius)
  }
  a.landLeft=max(.01,left-a.l-.04);a.landRight=max(.01,right-a.r-.04)
 }
 function create(id){
  const start=id*chSize,end=start+chSize,rand=seed(21991+id*17627),R=(a,b)=>lerp(a,b,rand()),pick=a=>a[floor(a.length*rand())];
  const terrain=[],trees=[],props=[],splats=[];
  function quad(a,b,c,d){terrain.push(...a,...b,...c,...a,...c,...d)}
  function tri(c,a,b,d){
   const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],bx=d[0]-a[0],by=d[1]-a[1],bz=d[2]-a[2];
   const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,m=sqrt(x*x+y*y+z*z)||1;
   const r=((c>>16)&255)/255+2*(c>>>24),g=((c>>8)&255)/255,k=(c&255)/255,nx=x/m,ny=y/m,nz=z/m;
   props.push(a[0],a[1],a[2],nx,ny,nz,r,g,k,b[0],b[1],b[2],nx,ny,nz,r,g,k,d[0],d[1],d[2],nx,ny,nz,r,g,k)
  }
  function poly(c,a,b,d,e){tri(c,a,b,d);tri(c,a,d,e)}
  const b_={tri,poly,stick,trees,props,splats};
  function stick(a,b,r,R,c){
   const dx=b[0]-a[0],dz=b[2]-a[2],v=1/(hypot(dx,dz)||1),ax=dz*v,az=-dx*v;
   const u=hypot(ax,az)<.001?1:ax;
   const x=(p,k)=>[p[0]+u*k,p[1],p[2]+az*k];
   const y=(p,k)=>[p[0]-az*k,p[1],p[2]+u*k];
   poly(c,x(a,-r),x(a,r),x(b,R),x(b,-R));
   if(r>.038)poly(c,y(a,-r),y(a,r),y(b,R),y(b,-R))
  }
  // Clip the packed snow roads to each receiving face, so no part of a
  // road can float above a dip, cut through a crest, or run onto the ice.
  function roadPatch(o,a,b,c){
   let ring=[a,b,c],p=o.ring[o.ring.length-1];
   for(const q of o.ring){
    if(ring.length<3)return;
    const dx=q[0]-p[0],dz=q[1]-p[1],out=[];
    let A=ring[ring.length-1],u=dx*(A[2]-p[1])-dz*(A[0]-p[0]);
    for(const B of ring){
     const v=dx*(B[2]-p[1])-dz*(B[0]-p[0]);
     if((u>0&&v<0)||(u<0&&v>0)){
      const t=u/(u-v);out.push([lerp(A[0],B[0],t),lerp(A[1],B[1],t),lerp(A[2],B[2],t)])
     }
     if(v>=0)out.push(B);
     A=B;u=v
    }
    ring=out;p=q
   }
   if(ring.length<3)return;
   const pt=a=>[a[0],a[1]+(o.lift??.054),a[2]];
   for(let j=2;j<ring.length;j++){
    const off=props.length;
    tri(o.color,pt(ring[0]),pt(ring[j-1]),pt(ring[j]));
    if(o.width>1.62)for(let k=off;k<off+27;k+=9){
      props[k+6]=14.5;
      props[k+7]=(props[k]-o.x)*o.nx+(props[k+2]-o.z)*o.nz;
      props[k+8]=o.width;
    }
   }
  }
  function ground(a,b,c,side){
   const dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2],cross=dx*ez-dz*ex;
   if(abs(cross)<.00001)return;
   terrain.push(...a,...b,...c);
   const x0=min(a[0],b[0],c[0]),z0=min(a[2],b[2],c[2]),x1=max(a[0],b[0],c[0]),z1=max(a[2],b[2],c[2]);
   for(let i=floor(x0/cell);i<=floor(x1/cell);i++)for(let j=floor(z0/cell);j<=floor(z1/cell);j++){
    const tile=plan.get(key(i,j));if(!tile)continue;
    for(const o of tile.roads){
     if(o.x1<x0||o.x0>x1||o.z1<z0||o.z0>z1)continue;
     if(i===floor(max(o.x0,x0)/cell)&&j===floor(max(o.z0,z0)/cell))roadPatch(o,a,b,c)
    }
    for(const t of tile.trees){
     if(t[1]<x0||t[1]>x1||t[2]<z0||t[2]>z1)continue;
     const x=t[1]-a[0],z=t[2]-a[2],u=(x*ez-z*ex)/cross,v=(z*dx-x*dz)/cross;
     if(u<0||v<0||u+v>1)continue;
     // Top-left rule assigns roots on shared edges to only one triangle.
     if((!u&&(ez<0||(!ez&&ex<0)))||(!v&&(dz>0||(!dz&&dx>0)))||
      (u+v===1&&(ez>dz||(ez===dz&&ex>dx))))continue;
     const w=1-u-v;
     winterTree(b_,t,a[1]*w+b[1]*u+c[1]*v,side,-(a[5]*w+b[5]*u+c[5]*v))
    }
   }
  }
  function section(s,side){
   const p=axes[s/step+margin],width=side<0?p.l:p.r,reach=side<0?p.landLeft:p.landRight;
   const point=(r,h)=>[...from(p,side*r,h),side*r,s,width-r];
   const row=[0,1.8,3.2,4,7,.36*width,.68*width,width].map(r=>point(r,0));
   const ss=clamp(s,0,(SURVEY.rows.length-1)*SURVEY.step),edge=from(p,side*(width+.75));
   const bare=skipFeature('tree',ss,edge[0],edge[2])||s<0||s>END;
   const drift=bare?0:.209+.092*sin(.24*s+side)+.112*cos(.51*s+side)+.056*sin(.103*s)+.033*sin(1.17*s-side);
   const shore=(r,lip=0)=>{
    const d=min(reach,r),h=surveyHeight(ss,side,d);
    row.push(point(width+d,h+lip*min(1,d/.75)))
   };
   const gullies=bare?0:.068*sin(.875*s)+.093*cos(s*.37+side)+.084*sin(.126*s+side);
   shore(.22,drift*.53);
   shore(.75,drift);
   shore(1.17,drift*.52+gullies);
   shore(1.51,drift*.14+gullies*.58);
   for(let j=1;j<SURVEY.offsets.length;j++){
    const d=SURVEY.offsets[j];
    if(d===5){shore(2.84,gullies*1.36);shore(3.57,drift*.47+gullies*.42);shore(4.06,drift*.18-gullies*.75)}
    if(d===10)shore(7.5,drift*.29);
    if(d===28)shore(26);
    shore(d)
   }
   shore(upland);
   if(!bare&&reach>2.1)edgeDetails(p,s,width,side,row[9][1]);
   return row
  }
  function edgeDetails(p,s,w,side,h){
   const style=shoreProfile(s,side);if(!style)return;
   const rand=seed((s+1)*25173+side*78487),R=(a,b)=>a+(b-a)*rand();
   const grove=clamp(.38+.28*sin(.082*s+side)+.21*cos(.221*s+side)+.1*sin(.73*s));
   const proximity=(d,along)=>{
    const q=river.at(s+along),b=side<0?q.l:q.r;
    if(d>min(p.landLeft*(side<0)+p.landRight*(side>0),36))return null;
    const [x,,z]=from(q,side*(b+d));
    if(skipFeature('tree',q.s,x,z))return null;
    const t=plan.get(key(floor(x/cell),floor(z/cell)));
    if(t&&(t.houses.some(o=>inside(x,z,o))||t.roads.some(o=>inside(x,z,o))))return null;
    return [x,surveyHeight(q.s,side,d),z]
   };
   const edgeLift=h-surveyHeight(s,side,.75);
   function plant(d,along,H,W,t){
    const P=proximity(d,along);if(!P)return;
    const [x,y,z]=P,Y=y-.08-H*.11+max(0,1-abs(d-.75)/1.25)*edgeLift;
    const HT=H/bounds[t][2],turn=p.yaw+R(-.65,.65)+1.57;
    flora(b_,x,Y,z,HT,W,t,turn,R(.77,1.12));
    if(H>1.35||rand()<.32)flora(b_,x,Y,z,HT*.92,W*.87,t,turn+1.49,.9)
   }
   // Embedded shelves of ruffled snow over a slumped toe and silty ice.
   const crest=clamp(.29+.36*sin(s*.15+side)+.31*sin(s*.44+side*2)+.17*cos(.96*s));
   const shuff=seed(1288+s*27849+side*72931);
   if(crest>.24&&shuff()<.63&&style.tree+style.rock+style.scrub>.32){
    const D=.08+crest*.64,L=.82+shuff()*3.37;
    let last;
    for(let j=0;j<=6;j++){
     const u=j/6,k=sin(u*PI)**.61,rise=(.036+.168*crest)*k*(.47+.83*shuff());
     const d=D*k*(.66+shuff()*.53),z=(u-.5)*L;
     const edge=(x,H)=>from(p,side*(w+x),H,z);
     let pt=[edge(-d-.12,-.056),edge(-d,.37*rise),edge(-d*.58,.68*rise),edge(.13,rise+.022),edge(.59,.34*rise-.076)];
     if(last)for(let m=0;m<4;m++)poly([0x8797a3,0xb5c6d4,0xeff4fa,0xe0ebf4][m],last[m],pt[m],pt[m+1],last[m+1]);
     last=pt;
    }
   }
   const profile=style.scrub||0;
   if(profile>.02&&rand()<min(.95,profile*(.85+grove*3.08))){
    const clusters=1+floor(R(0,3.3)),d=R(1.22,10.5),H=R(.84,2.67)+1.19*grove;
    for(let j=0;j<clusters;j++)plant(max(1.3,d+R(-1.44,1.44)),R(-1.8,1.8),H*R(.61,1.25),H*R(.99,2.08),13);
    if(grove>.64&&rand()<.6)plant(R(7,13),R(-.8,.8),H*1.6,H*1.9,13)
   }
   if(rand()<style.reeds*(.50+3.33*grove)+profile*.38){
    for(let n=0;n<4;n++)plant(R(.39,3.57),R(-1.6,1.6),R(.29,1.03),R(1.13,2.93),rand()<.54?14:15)
   }
   if(grove>.62&&profile>.19&&rand()<profile*.33){
    const d=R(.45,2.2),q=proximity(d,0);
    if(q){
     const a=R(-.7,.7)+p.yaw,len=R(1.3,4.4),top=[q[0]+len*sin(a),q[1]+R(.13,.42),q[2]-len*cos(a)];
     stick(q,top,.097,.046,0x594638);
     stick([q[0],q[1]+.073,q[2]],[top[0],top[1]+.045,top[2]],.058,.039,0xd9dfe4);
     stick(top,[top[0]+.52,top[1]+.68,top[2]+.11],.033,.013,0x493527)
    }
   }
   if(grove>.49&&shuff()<style.reeds+profile*.52){
    const d=.53+shuff()*2.41,P=proximity(d,0);
    if(P){
     const [x,y,z]=P;
     for(let j=0;j<14;j++){
       const a=shuff()*TAU,len=.187+shuff()*.58,drift=shuff()*.45;
       const base=[x+cos(a)*drift,y-.16,z+sin(a)*drift],bend=[base[0]+cos(a)*len*.34,y+len*.51,base[2]+sin(a)*len*.34];
       const tip=[bend[0]+.08+cos(a)*len*.18,bend[1]+shuff()*.26,bend[2]+sin(a)*len*.32];
       stick(base,bend,.011,.006,j%2?0x98734d:0xb99d72);
       stick(bend,tip,.007,.002,0x97734d)
     }
    }
   }
   // Rubble gathered just above the wet seam, on the local bank plane.
   if(rand()<style.rock*(1.4-.92*grove)){
    const tint=[0x655a4e,0x82776a,0x938572,0x504a43,0x756556];
    const count=2+floor(rand()*3),span=R(.14,.395)*(.71+.52*style.rock);
    const toe=R(.22,.91)+rand()**4*1.3,run=R(-.66,.66);
    const bankH=d=>surveyHeight(s,side,max(0,d))+edgeLift*max(0,1-abs(d-.75)/.75);
    for(let f=0;f<count;f++){
     const r=span*(f?R(.22,.69):1),d=max(.06,toe+R(-.39,.39)),u=run+R(-1.03,1.03);
     const shade=tint[floor(rand()*5)],H=bankH(d)-r*.13,peak=r*R(.41,.78);
     const slope=clamp((bankH(d+.2)-bankH(d-.2))*2.5,-.35,.78)*.64;
     const N=f?5:7,phase=R(-PI,PI),len=R(.89,1.53),hasSnow=rand()>.42&&r>.14;
     const point=(dx,y,dz)=>from(p,side*(w+d+dx),H+y+dx*slope,u+dz);
     const cap=point(-r*.11,peak,r*.17);
     let a,b,mid;
     for(let j=0;j<=N;j++){
      const alpha=phase+(j%N)*TAU/N,amp=r*(.99+.12*sin(3*alpha+.6)+.14*cos(2*alpha));
      const dx=amp*cos(alpha),dz=amp*len*sin(alpha);
      const foot=point(dx*.69,-r*.89-.36,dz*.78);
      const shoulder=point(dx,peak*(.33+.21*cos(alpha*2)),dz);
      const high=point(dx*.58-r*.076,peak*(.77+.139*sin(3*alpha)),dz*.59);
      if(j){
       poly(0x776857,a,foot,shoulder,mid);
       poly(shade,mid,shoulder,high,b);
       tri(hasSnow?0xdbe3e8:shade,b,high,cap)
      }
      a=foot;mid=shoulder;b=high
     }
    }
   }
   if(grove>.43&&rand()<profile+.22*style.reeds){
    const d=R(.56,4.31),P=proximity(d,R(-1,1));
    if(P){
     const [x,y,z]=P,h=R(.5,1.68),Y=y+max(0,1-abs(d-.75)/1.1)*edgeLift-.12;
     for(let j=0;j<6;j++){
      const a=R(-PI,PI),len=h*R(.39,.96),wx=cos(a)*len,wz=sin(a)*len;
      const root=[x+wx*.085,Y,z+wz*.085],knee=[x+wx*.27,Y+len*.59,z+wz*.27];
      const twig=[x+wx*.36+.09,Y+len,z+wz*.42];
      const hue=j%3?0x733e31:0x594430;
      stick(root,knee,.018,.009,hue);stick(knee,twig,.011,.003,hue);
      stick(knee,[twig[0]-wz*.16,twig[1]-.13,twig[2]+wx*.16],.009,.002,0x744e37)
     }
    }
   }


  }

  for(const side of [-1,1]){
   let prev=section(start,side);
   for(let s=start+step;s<=end&&s<=END+chSize;s+=step){
    const row=section(s,side);
    for(let i=1;i<8;i++)quad(prev[i-1],prev[i],row[i],row[i-1]);
    for(let i=8;i<row.length;i++){
     const a=prev[i-1],b=prev[i],c=row[i],d=row[i-1];
     if(b[5]<a[5])ground(a,b,c,side);
     if(c[5]<d[5])ground(a,c,d,side)
    }
    prev=row
   }
  }
  for(const b of lots.get(id)||[]){
   // A long footprint can span many cross-sections. Find the local station
   // for every corner before fitting its recessed foundation to the slope.
   const heights=b.ring.map(([x,z])=>surveyGround(river.nearest(x,z,b.s).s,x,z)).sort((a,b)=>a-b);
   const lo=heights[0],middle=heights[floor(heights.length*.5)];
   const base=min(lo+1.04,lerp(lo,middle,.72));
   drawSurveyBuilding({...b,base},tri,poly)
  }
  return {splats:gpu.mesh(splats,[3,2,4]),terrain:gpu.mesh(terrain,[3,3]),props:gpu.mesh(props),trees:gpu.mesh(trees,[3,3])}
 }
 const ceilEnd=floor((END+chSize-step)/chSize);
 function view(s,cam,quality){
  const id=floor(s/chSize),vis=[],range=quality>1.1?5:7;
  for(const [k,ch] of cache)if(abs(id-k)>range+2){for(const m of Object.values(ch))m?.free?.();cache.delete(k)}
  for(let i=max(-1,id-range);i<=min(id+range,ceilEnd);i++){
   const p=river.at((i+.5)*chSize),ahead=(p.x-cam.x)*sin(cam.yaw)-(p.z-cam.z)*cos(cam.yaw);
   if(ahead< -360&&abs(i-id)>1)continue;
   if(!cache.has(i))cache.set(i,create(i));
   vis.push(cache.get(i))
  }
  return vis
 }
 function dispose(){
  for(const c of cache.values()){for(const m of Object.values(c))m?.free?.()}
  cache.clear();base.free();
  for(const p of places)p.obj.traverse?.(o=>{if(o.geometry?._gpu){o.geometry._gpu.free();o.geometry._gpu=null}})
 }
 return {view,base,shelf,places,solids,dispose}
}
