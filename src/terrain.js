// Survey coordinates stay in world metres throughout. Only winter surface details,
// tree species, crown shapes and building finishes are interpreted.

// Ground relief in metres above the ice plane. A pure function of river station s and
// offset x from the centreline, so the mesh, the sled and its tracks all agree.
// Quintic value noise over the shared random table, about 0..1.
function landNoise(u,v){
 const i=floor(u),j=floor(v);let a=u-i,b=v-j;
 a=a*a*a*(a*(a*6-15)+10);b=b*b*b*(b*(b*6-15)+10);
 const r=(j&511)*512,R=((j+1)&511)*512,c=i&511,C=(i+1)&511,d=snowData;
 const p=d[(r+c)*4+1],q=d[(R+c)*4+1];
 return (p+(d[(r+C)*4+1]-p)*a+(q-p+(d[(R+C)*4+1]-q-d[(r+C)*4+1]+p)*a)*b)/255
}
// The scoured-ice field of onIce() in dynamics.js and iceLook() in ice.js. The snow thins out
// just before the visible edge, which sits halfway between the two ICE_FIELD values.
function landIce(s,x){
 const k=(u,v)=>{
  const i=floor(u),j=floor(v);let a=u-i,b=v-j;a=a*a*(3-2*a);b=b*b*(3-2*b);
  const r=(j&511)*512,R=((j+1)&511)*512,c=i&511,C=(i+1)&511,d=snowData;
  return lerp(lerp(d[(r+c)*4],d[(r+C)*4],a),lerp(d[(R+c)*4],d[(R+C)*4],a),b)/255
 };
 const u=s+3.2*sin(.19*x-.048*s)+.69*sin(.55*x+.327*s),l=x+.65*sin(.234*s+.17*x)+.26*sin(1.64*s-.43*x);
 const px=l*.117+u*.034,pz=u*.063-l*.036;
 const lo=ICE_FIELD[0]+ICE_TRAIL*(1-smooth(2.6,6.5,abs(x))),mid=(ICE_FIELD[1]-ICE_FIELD[0])*.5;
 return smooth(lo-.025,lo+mid,.57*k(px,pz)+.30*k(px*2.34+15,pz*2.34+36)+.13*k(px*5.71+4.72,pz*5.71+4.72))
}
function landWidth(s,side){
 const rows=SURVEY.rows,f=clamp(s/STEP,0,rows.length-1.001),i=floor(f),k=side<0?2:3;
 return lerp(rows[i][k],rows[i+1][k],f-i)
}
// Everything that stands on the river gets level ground.
const reliefPads=new Map();
function setReliefPads(solids){
 reliefPads.clear();
 for(const o of solids){
  const q=river.nearest(o.x,o.z,o.s),{cx,cz}=q,{c,t}=o;
  const pad={s:q.s,x:q.offset,rx:o.rx,rz:o.rz,a:cx*c+cz*t,b:cz*c-cx*t,c:cz*c-cx*t,d:-cz*t-cx*c};
  const reach=hypot(o.rx,o.rz)+4;
  for(let k=floor((q.s-reach)/16);k<=floor((q.s+reach)/16);k++){
   if(!reliefPads.has(k))reliefPads.set(k,[]);reliefPads.get(k).push(pad)
  }
 }
}
// Share of the open-river relief allowed here, 0 beside structures.
function reliefRoom(s,x){
 let room=smooth(44,75,s);
 const list=reliefPads.get(floor(s/16));
 if(list)for(const p of list){
  const u=x-p.x,v=s-p.s;
  const d=hypot(max(0,abs(u*p.a+v*p.b)-p.rx),max(0,abs(u*p.c+v*p.d)-p.rz));
  if(d<4)room*=smooth(.5,4,d)
 }
 if(x<-20)for(const f of facilities){
  const v=abs(s-f.s)-f.front*.5;
  if(v<14)room*=1-(1-smooth(4,14,v))*(1-smooth(16,34,x+landWidth(s,-1)))
 }
 return room
}
// The ploughed lane through the winter village, matching the ground shader.
function villageLane(s,x){
 const k=clamp((641-s)/82);
 return x-(-39+sin(.018*(s-542))*3-44*k*k)
}
// Where wind and current have shoved the ice against the shore, 0..1.
function iceForce(s,side){
 return smooth(.5,.74,landNoise(s*.031+side*51,91.5)*.72+landNoise(s*.12+side*23,57.5)*.28)
}
function reliefAt(s,x){
 const ax=abs(x),off=smooth(2.5,4.3,ax);
 // Shallow chop on the packed trail, in phase with contactHeight().
 const chop=.0085*(.46*sin(.97*s+.66*x)+.3*cos(2.07*s-1.38*x)+.24*sin(3.4*x+.41*s))-.003;
 if(off<=0||s<44)return chop;
 const side=x<0?-1:1,bank=landWidth(s,side)-ax;
 if(bank<=0)return 0;
 const ice=landIce(s,x),grow=.36+.64*smooth(5,34,ax);
 // Prevailing wind runs down the valley, slightly across the river.
 const warp=landNoise(s*.031+9,x*.045)*9,u=.9*s+.43*x+warp,v=-.43*s+.9*x+warp*.6;
 const broad=landNoise(u*.05,v*.105),mid=landNoise(u*.12+31,v*.25+7);
 let h=((broad-.44)*.46+(mid-.5)*.19)*grow;
 // Sastrugi: sharp wind-cut crests that come and go in fields.
 const field=smooth(.40,.70,landNoise(u*.036+51,v*.05+13));
 if(field>0){
  const r=1-abs(2*landNoise(u*.155+3,v*.52+mid*1.5+77)-1),r2=1-abs(2*landNoise(u*.31+63,v*.95+mid*2.1+5)-1);
  h+=field*(r*r*r*.23+r2*r2*r2*.08-.07)*(.55+.45*grow)
 }
 // Isolated humps with a long tail on the lee side.
 if(ax>5){
  const ci=floor(s/11),cj=floor(x/9);
  for(let i=ci-1;i<=ci+1;i++)for(let j=cj-1;j<=cj+1;j++){
   let q=Math.imul(i*1597+j*51749+77,2654435761|0);q^=q>>>15;q=Math.imul(q,2246822519|0);q^=q>>>13;
   if((q&1023)>390)continue;
   const kx=((q>>>10)&255)/255,ks=((q>>>18)&255)/255,k=((q>>>24)&255)/255;
   const X=(j+.25+.5*kx)*9,S=(i+.25+.5*ks)*11;if(abs(X)<8)continue;
   const a=.9*(s-S)+.43*(x-X),b=-.43*(s-S)+.9*(x-X),r=.8+1.15*k,l=a/(a>0?r*3.9:r*1.05),w=b/(r*(a>0?1-.35*min(1,a/(r*4)):1));
   const e=1-l*l-w*w;if(e>0)h+=(.11+.22*k*k)*e*e*(.4+.6*grow)
  }
 }
 // Windrow thrown up by grooming and passing sleds, broken where machines cross.
 const c=3.5+.32*sin(.11*s+side*1.7)+.17*sin(.41*s+side),e=ax-c;
 if(e<4){
  const lump=landNoise(s*.75+side*40,x*.9+17),body=landNoise(s*.105+side*21,4.5);
  const amp=(.055+.235*smooth(.2,.8,body))*(.62+.76*lump);
  h+=amp*(e<0?exp(-e*e*4.6):exp(-e*e*1.05))
 }
 const old=ax-(7.6+1.1*sin(.043*s+side*3));
 if(abs(old)<3)h+=.10*landNoise(s*.17+side*11,33.5)*exp(-old*old*.8);
 h=max(h+.035,-.05)*(1-.95*ice);
 // Snow swept against the shore.
 h*=smooth(.2,3.2,bank);
 if(bank<7)h+=(.24*landNoise(s*.13+side*5,61.5)+.34*iceForce(s,side)*landNoise(s*.6+side*3,bank*.7+5))*exp(-.38*(bank-1.7)*(bank-1.7))*smooth(0,1.2,bank);
 let room=reliefRoom(s,x);
 if(x<-8&&s>540&&s<1100){
  const l=abs(villageLane(s,x)),lane=smooth(549,568,s)*(1-smooth(1033,1076,s));
  const calm=lane*(1-smooth(20,30,l));
  h=h*(1-.86*calm)+lane*.17*(.55+.9*landNoise(s*.5,x*.4))*exp(-1.56*(l-5.1)*(l-5.1))
 }
 return lerp(chop,h*room,off)
}
// Pose the sled on the relief. a.pitch is nose-up, a.roll lifts the +offset side.
function rideRelief(a,t){
 const lead=a.velocity*.03,at=(x,f)=>reliefAt(a.s+lead*a.relativeCos+f*a.relativeCos-x*a.relativeSin,a.offset+lead*a.relativeSin+x*a.relativeCos+f*a.relativeSin);
 const l=at(-.54,.88),r=at(.54,.88),b=at(0,-.67),front=(l+r)*.5,k=damping(34,t);
 a.bounce=lerp(a.bounce,.003+(front*.67+b*.88)/1.55-.012*a.powder,k);
 a.pitch=lerp(a.pitch,clamp((front-b)/1.55,-.2,.2),k);
 a.roll=lerp(a.roll,clamp((r-l)/1.08,-.2,.2),k)
}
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
 setReliefPads(solids);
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
 // Builders are generators: view() runs them a few milliseconds per frame.
 const tuck=.7,drop=.3,sx=axes.length-1;
 const reachAt=(s,side)=>{
  const f=clamp(s/step+margin,0,sx),i=min(floor(f),sx-1),a=axes[i],b=axes[i+1],u=f-i;
  return side<0?lerp(a.landLeft,b.landLeft,u):lerp(a.landRight,b.landRight,u)
 };
 // Shared rim normal, so the river and the bank meet without a crease.
 function rimNormal(s,side,p){
  const e=.5,g=t=>shoreAt(t,side,e)/(2*e),hx=g(s)*side,hs=0,k=1/hypot(hx,1);
  return [-hx*k*p.cx,k,-hx*k*p.cz]
 }
 // Symmetric columns: fixed inside 24 m, then in proportion to the river's width.
 function columns(inner,outer){
  const half=[...inner];for(let i=1;i<=outer;i++)half.push(24+i/outer);
  return [...half.slice(1).reverse().map(x=>-x),...half]
 }
 const span=(a,b,d)=>Array.from({length:round((b-a)/d)},(_,i)=>a+i*d);
 const LEVELS=[
  {ds:.5,cols:columns([...span(0,6,.4),...span(6,12,.6),...span(12,24,1),24],84),calm:1},
  {ds:1,cols:columns([0,.9,1.8,2.5,3,3.5,4,4.7,5.6,7,9,11.5,14,17,20.5,24],42),calm:1},
  {ds:4,cols:columns([0,2,2.9,3.6,4.4,6,10,16,24],9),calm:.55}
 ];
 // River surface from s0 to s1 as one triangle strip with hidden skirts on every side.
 function* riverMesh(s0,s1,level){
  const {ds,cols,calm}=LEVELS[level],n=round((s1-s0)/ds),m=cols.length,W=m+2;
  const H=new Mat((n+3)*m),X=new Mat((n+3)*m);
  for(let r=0;r<n+3;r++){
   const s=s0+(r-1)*ds,wl=landWidth(s,-1)-24,wr=landWidth(s,1)-24;
   for(let c=0;c<m;c++){
    const k=cols[c],x=k<-24?-24+(k+24)*wl:k>24?24+(k-24)*wr:k;
    X[r*m+c]=x;H[r*m+c]=c&&c<m-1?reliefAt(s,x)*(abs(x)<2.6?1:calm):0
   }
   if(r%6===5)yield
  }
  // Rows of finished vertices: skirt, n+1 rows, skirt.
  const V=new Mat((n+3)*W*9);
  for(let r=0;r<n+3;r++){
   const q=clamp(r,1,n+1),s=s0+(q-1)*ds,p=river.at(clamp(s,-chSize,END+chSize)),low=r!==q?drop:0;
   for(let c=0;c<W;c++){
    const j=clamp(c-1,0,m-1),i=q*m+j,x=X[i]+(c===0?-tuck:c===W-1?tuck:0),h=H[i]-(c===0||c===W-1?drop:0)-low;
    let nx,ny,nz;
    if(j===0||j===m-1)[nx,ny,nz]=rimNormal(s,j?1:-1,p);
    else{
     const hx=(H[i+1]-H[i-1])/(X[i+1]-X[i-1])*calm,hs=((H[i+m]-H[i-m])-hx*(X[i+m]-X[i-m]))/(2*ds)*calm;
     const k=1/sqrt(1+hx*hx+hs*hs);
     nx=-(hx*p.cx+hs*p.cz)*k;ny=k;nz=-(hx*p.cz-hs*p.cx)*k
    }
    const o=(r*W+c)*9;
    V[o]=p.x+p.cx*x;V[o+1]=h;V[o+2]=p.z+p.cz*x;V[o+3]=x;V[o+4]=s;V[o+5]=x<0?p.l+x:p.r-x;V[o+6]=nx;V[o+7]=ny;V[o+8]=nz
   }
  }
  yield;
  return gpu.mesh(strip(V,n+3,W),[3,3,3])
 }
 function strip(V,rows,W,c0=0,c1=W){
  const out=new Mat((rows-1)*(2*(c1-c0)+2)*9);let o=0;
  const put=i=>{out.set(V.subarray(i*9,i*9+9),o);o+=9};
  for(let r=1;r<rows;r++){
   // Row order keeps the quad diagonal used by ground() for roads and roots.
   put(r*W+c0);
   for(let c=c0;c<c1;c++){put(r*W+c);put((r-1)*W+c)}
   put((r-1)*W+c1-1)
  }
  return out
 }
 const bareAt=(s,side)=>{
  if(s<0||s>END)return true;
  const p=river.at(s),e=from(p,side*((side<0?p.l:p.r)+.75));
  return skipFeature('tree',s,e[0],e[2])
 };
 const bareRows=new Map();
 function bareness(s,side){ // cached on the 2 m survey rows, blended between them
  const f=s/step,i=floor(f),get=j=>{
   const k=j*2+(side>0?1:0);let v=bareRows.get(k);
   if(v===undefined)bareRows.set(k,v=bareAt(j*step,side)?1:0);return v
  };
  return lerp(get(i),get(i+1),f-i)
 }
 const lipD=[0,.22,.75,1.17,1.51,2,2.84,3.57,4.06,5,7.5,10];
 function lipRow(s,side){
  const open=1-bareness(s,side);
  const drift=open*(.209+.092*sin(.24*s+side)+.112*cos(.51*s+side)+.056*sin(.103*s)+.033*sin(1.17*s-side));
  const g=open*(.068*sin(.875*s)+.093*cos(s*.37+side)+.084*sin(.126*s+side));
  return [0,drift*.155,drift,drift*.52+g,drift*.14+g*.58,0,g*1.36,drift*.47+g*.42,drift*.18-g*.75,0,drift*.29,0]
 }
 function lipAt(L,d){
  if(d>=10)return 0;let i=0;while(lipD[i+1]<d)i++;
  return lerp(L[i],L[i+1],(d-lipD[i])/(lipD[i+1]-lipD[i]))
 }
 const stationOf=s=>clamp(s,0,(SURVEY.rows.length-1)*SURVEY.step);
 function shoreAt(s,side,d){
  d=min(d,reachAt(s,side));return surveyHeight(stationOf(s),side,d)+lipAt(lipRow(s,side),d)
 }
 const blocked=(x,z,pad=0)=>{
  const t=plan.get(key(floor(x/cell),floor(z/cell)));
  return !!t&&(t.houses.some(o=>inside(x,z,o))||t.roads.some(o=>inside(x,z,o)))
 };
 // 0..1 strength of the overhanging snow lip.
 function corniceAt(s,side){
  const style=shoreProfile(clamp(s,0,END),side);if(!style)return 0;
  const steep=clamp(surveyHeight(stationOf(s),side,5)*.28+.42),n=landNoise(s*.06+side*37,71.5),b=landNoise(s*.27+side*13,29.5);
  return smooth(.42,.60,n*.5+b*.5)*smooth(.26,.42,landNoise(s*.13+side*19,97.5))*steep*(1-bareness(s,side))*smooth(2.4,3.4,reachAt(s,side))
 }
 const bandD=[0,.14,.3,.46,.62,.8,1,1.25,1.55,1.95,2.4,3,3.7,4.5,5.4,6.4,7.5,8.7,10,13];
 const lipX=[0,.30,.66,.74,.40,.22,.26,.52,1.02,1.75],lipY=[0,.03,.10,.44,.60,.80,.98,1.10,.98,.52];
 // Everything the bank surface needs at one station.
 function shoreRow(s,side){
  const p=river.at(clamp(s,-chSize,END+chSize));
  return {s,side,p,w:side<0?p.l:p.r,ss:stationOf(s),reach:reachAt(s,side),L:lipRow(s,side),C:corniceAt(s,side),open:1-bareness(s,side),
   tall:.42+.72*landNoise(s*.23+side*7,45.5)*(.7+.5*landNoise(s*.7+side*3,41.5)),bite:landNoise(s*.46+side*29,53.5),
   rib:landNoise(s*.29+side*17,83.5),rill:landNoise(s*.83+side*3,19.5)}
 }
 // Survey height with slumped ledges, runoff gullies and soft drifts, before the lip.
 function shoreFace(q,d){
  const {s,side,p,w,ss,reach,open,rib,rill}=q;let h=surveyHeight(ss,side,d);
  if(open>0&&d>0&&d<10&&d<reach){
   const [x,,z]=from(p,side*(w+d)),fade=open*smooth(0,.5,d)*(1-smooth(7,10,d))*(blocked(x,z)?0:1);
   if(fade>0){
    const slope=clamp((surveyHeight(ss,side,min(reach,d+.6))-surveyHeight(ss,side,max(0,d-.6)))/1.2,0,1.2),cut=smooth(.1,.5,slope);
    const t=h/.95+rib*2.2+.4*rill,f=t-floor(t),ledge=(smooth(.38,.95,f)-f)*.78;
    const soft=(landNoise(s*.21+side*9,d*.42+3)-.45)*.30+(landNoise(s*.62+side*31,d*.95+13)-.5)*.13;
    h=max(.01,h+fade*(cut*(ledge-.34*smooth(.55,.9,rib)*(.5+rill))+soft*(1-.35*cut)))
   }
  }
  return h+lipAt(q.L,d)
 }
 // Top of the finished shore surface, including the lip, for things that stand on it.
 function footing(s,side,d){
  const q=shoreRow(s,side);d=min(d,q.reach);
  const h=shoreFace(q,d);if(q.C<.02||d>2.4)return h;
  const base=surveyHeight(q.ss,side,d);
  return lerp(h,d<.62?base+.06*d:max(base,surveyHeight(q.ss,side,.9)+q.tall*smooth(2.6,1.2,d)),q.C)
 }
 // Shore strip from the waterline to 10 m inland at 1 m rows. Overhangs lean over the ice.
 function* shoreMesh(start,side){
  const n=chSize,m=bandD.length,edge=m-2,P=new Float64Array((n+3)*m*4);
  for(let r=0;r<n+3;r++){
   const s=start+r-1,q=shoreRow(s,side),{p,w,ss,reach,C,tall,bite,rill}=q,shelf=surveyHeight(ss,side,.9)+tall*1.02;
   for(let c=0;c<m;c++){
    let d=min(bandD[c],reach),h=shoreFace(q,d);
    if(C>0&&c<lipX.length+1){
     const j=min(c,lipX.length-1),k=c>=lipX.length?0:C,D=lipX[j]*(.86+.3*rill)+(j>1&&j<9?(bite-.5)*.42:0),y=lipY[j]*tall;
     d=lerp(d,D,k);h=lerp(h,c<4?surveyHeight(ss,side,D)+y:max(surveyHeight(ss,side,D),shelf-tall*(1.1-lipY[j])),k)
    }
    const [x,,z]=from(p,side*(w+d)),o=(r*m+c)*4;
    P[o]=x;P[o+1]=h;P[o+2]=z;P[o+3]=d
   }
   if(r%6===5)yield
  }
  // The inland edge follows the 2 m rows of the slope behind it.
  for(let r=2;r<n+2;r+=2)for(let k=0;k<3;k++){const o=(r*m+edge)*4+k;P[o]=(P[o-m*4]+P[o+m*4])/2}
  const V=new Mat((n+3)*m*9);
  gridNormals(P,V,n+3,m,side,start-1,1);yield;
  return strip(V.subarray(m*9,(n+2)*m*9),n+1,m,0,m-1)
 }
 // Smooth normals of a (rows+2) x columns grid in world space. The outer rows only guide them.
 function gridNormals(P,V,rows,m,side,s0,ds){
  for(let r=1;r<rows-1;r++){
   const s=s0+r*ds,p=river.at(clamp(s,-chSize,END+chSize)),w=side<0?p.l:p.r;
   for(let c=0;c<m;c++){
    const i=(r*m+c)*4,o=(r*m+c)*9,A=i-m*4,B=i+m*4;let lo=i,hi=i;
    if(c)lo-=4;if(c<m-1)hi+=4;
    const ax=P[B]-P[A],ay=P[B+1]-P[A+1],az=P[B+2]-P[A+2],bx=P[hi]-P[lo],by=P[hi+1]-P[lo+1],bz=P[hi+2]-P[lo+2];
    let x=(ay*bz-az*by)*-side,y=(az*bx-ax*bz)*-side,z=(ax*by-ay*bx)*-side,k=sqrt(x*x+y*y+z*z);
    if(k<1e-5||bx*bx+bz*bz+by*by<1e-6){
     if(c){for(let q=6;q<9;q++)V[o+q]=V[o-9+q]}else V[o+7]=1
    }else{V[o+6]=x/k;V[o+7]=y/k;V[o+8]=z/k}
    if(!c){const q=rimNormal(s,side,p);V[o+6]=q[0];V[o+7]=q[1];V[o+8]=q[2]}
    V[o]=P[i];V[o+1]=P[i+1];V[o+2]=P[i+2];V[o+3]=side*(w+P[i+3]);V[o+4]=s;V[o+5]=-P[i+3]
   }
  }
 }
 function painter(){
  const trees=[],props=[],splats=[];
  function tri(c,a,b,d){
   const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],bx=d[0]-a[0],by=d[1]-a[1],bz=d[2]-a[2];
   const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,m=sqrt(x*x+y*y+z*z)||1;
   const r=((c>>16)&255)/255+2*(c>>>24),g=((c>>8)&255)/255,k=(c&255)/255,nx=x/m,ny=y/m,nz=z/m;
   props.push(a[0],a[1],a[2],nx,ny,nz,r,g,k,b[0],b[1],b[2],nx,ny,nz,r,g,k,d[0],d[1],d[2],nx,ny,nz,r,g,k)
  }
  function poly(c,a,b,d,e){tri(c,a,b,d);tri(c,a,d,e)}
  function stick(a,b,r,R,c){
   const dx=b[0]-a[0],dz=b[2]-a[2],v=1/(hypot(dx,dz)||1),ax=dz*v,az=-dx*v;
   const u=hypot(ax,az)<.001?1:ax;
   const x=(p,k)=>[p[0]+u*k,p[1],p[2]+az*k];
   const y=(p,k)=>[p[0]-az*k,p[1],p[2]+u*k];
   poly(c,x(a,-r),x(a,r),x(b,R),x(b,-R));
   if(r>.038)poly(c,y(a,-r),y(a,r),y(b,R),y(b,-R))
  }
  // Vertices as [x,y,z,nx,ny,nz,colour]
  function soft(a,b,d){
   for(const v of [a,b,d]){const c=v[6];props.push(v[0],v[1],v[2],v[3],v[4],v[5],((c>>16)&255)/255+2*(c>>>24),((c>>8)&255)/255,(c&255)/255)}
  }
  return {tri,poly,stick,soft,trees,props,splats}
 }

 const wideD=[0,.22,.75,1.17,1.51,2,2.84,3.57,4.06,5,7.5,10,17,26,28,45,70,110,165,230,305,upland],seamD=11;
 function* create(id){
  const start=id*chSize,rows=[],n=chSize/step,m=wideD.length;
  const b_=painter(),{tri,poly,stick,trees,props,splats}=b_;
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
   if(ring.length<3||o.width<=1.62)return; // narrow footpaths lie under the snow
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
  const far=[],slope=[];
  for(const side of [-1,1]){
   const P=new Float64Array((n+3)*m*4),V=new Mat((n+3)*m*9);
   let prev=null;
   for(let r=0;r<n+3;r++){
    const s=start+(r-1)*step,p=axes[clamp(s/step+margin,0,sx)],w=side<0?p.l:p.r,reach=side<0?p.landLeft:p.landRight,L=lipRow(s,side),ss=stationOf(s),row=[];
    for(let c=0;c<m;c++){
     const d=min(wideD[c],reach),h=surveyHeight(ss,side,d)+lipAt(L,d),[x,,z]=from(p,side*(w+d)),o=(r*m+c)*4;
     P[o]=x;P[o+1]=h;P[o+2]=z;P[o+3]=d;row.push([x,h,z,side*(w+d),s,-d])
    }
    if(r>0&&r<n+2){
     if(prev)for(let i=1;i<m;i++){
      const a=prev[i-1],b=prev[i],c=row[i],d=row[i-1];
      if(b[5]<a[5])ground(a,b,c,side);
      if(c[5]<d[5])ground(a,c,d,side)
     }
     if(bareness(s,side)<1&&reach>2.1)edgeDetails(b_,p,s,w,side,false);
     prev=row
    }
    if(r%3===2)yield
   }
   gridNormals(P,V,n+3,m,side,start-step,step);yield;
   const V2=V.subarray(m*9,(n+2)*m*9);
   far.push(strip(V2,n+1,m,0,seamD+1));
   slope.push(strip(V2,n+1,m,seamD,m));yield
  }
  for(const b of lots.get(id)||[]){
   // A long footprint can span many cross-sections. Find the local station
   // for every corner before fitting its recessed foundation to the slope.
   const heights=b.ring.map(([x,z])=>surveyGround(river.nearest(x,z,b.s).s,x,z)).sort((a,b)=>a-b);
   const lo=heights[0],middle=heights[floor(heights.length*.5)];
   const base=min(lo+1.04,lerp(lo,middle,.72));
   drawSurveyBuilding({...b,base},tri,poly);yield
  }
  const water=yield* riverMesh(start,start+chSize,2);
  const ground3=a=>gpu.mesh(a,[3,3,3]);
  return {id,far:far.map(ground3),slope:slope.map(ground3),water,splats:gpu.mesh(splats,[3,2,4]),objects:gpu.mesh(props),trees:gpu.mesh(trees,[3,3])}
 }
 // Small things on the shore, built only for the chunks around the sled.
 function* shoreObjects(start){
  const b_=painter();
  for(let s=start;s<start+chSize;s+=step){
   for(const side of [-1,1]){
    const p=axes[clamp(s/step+margin,0,sx)],w=side<0?p.l:p.r;
    if(s<0||s>END||bareness(s,side)===1||reachAt(s,side)<=2.1)continue;
    edgeDetails(b_,p,s,w,side,true);icePush(b_,s,side)
   }
   if((s-start)%8===6)yield
  }
  return gpu.mesh(new Mat(b_.props))
 }
 // A closed lump on a longitude/latitude grid. at(dx,dy,dz) places local metres in the world.
 function lump(b_,at,rx,ry,rz,rnd,N,M,colour,snow){
  const ph=[rnd()*TAU,rnd()*TAU,rnd()*TAU],k1=.06+.09*rnd(),G=[],cuts=[];
  for(let i=0;i<7;i++){const a=rnd()*TAU,y=i?rnd()*1.3-.35:1,k=1/hypot(1,y);cuts.push(i?[cos(a)*k,y*k,sin(a)*k,.76+.22*rnd()]:[.25*cos(a),.95,.25*sin(a),.72+.2*rnd()])}
  for(let j=0;j<=M;j++){
   const lat=lerp(-.62,PI/2,j/M),cl=cos(lat),sl=sin(lat);
   for(let i=0;i<N;i++){
    const a=i*TAU/N,ux=cl*cos(a),uz=cl*sin(a);let f=1+k1*sin(2*a+ph[0]+lat)+.05*sin(3*a+ph[1]-lat*2);
    for(const c of cuts){const q=ux*c[0]+sl*c[1]+uz*c[2];if(q>.05)f=min(f,lerp(c[3]/q,f,.12))}
    G.push(at(rx*f*ux,ry*f*sl,rz*f*uz))
   }
  }
  const nrm=G.map((_,q)=>{
   const j=floor(q/N),i=q%N,A=G[j*N+(i+1)%N],B=G[j*N+(i+N-1)%N],C=G[min(M,j+1)*N+i],D=G[max(0,j-1)*N+i];
   if(j===M)return [0,1,0];
   const ax=A[0]-B[0],ay=A[1]-B[1],az=A[2]-B[2],bx=C[0]-D[0],by=C[1]-D[1],bz=C[2]-D[2];
   let x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx;const k=(ax*bz-az*bx>0?-1:1)/(sqrt(x*x+y*y+z*z)||1);
   return [x*k,y*k,z*k]
  });
  const dark=colour&0x7f000000|((colour>>>17)&127)<<16|((colour>>>9)&127)<<8|(colour&255)>>>1; // shade where stone meets snow
  const v=q=>{const n=nrm[q],p=G[q],cap=snow>0&&n[1]>snow;return [p[0],p[1]+(snow>0?.15*ry*smooth(snow-.15,.95,n[1]):0),p[2],n[0],n[1],n[2],cap?0x10e6ecf1:q<N*2?dark:colour]};
  for(let j=0;j<M;j++)for(let i=0;i<N;i++){
   const a=v(j*N+i),b=v(j*N+(i+1)%N),c=v((j+1)*N+(i+1)%N),d=v((j+1)*N+i);
   b_.soft(a,b,c);if(j<M-1)b_.soft(a,c,d)
  }
 }
 // Broken river ice: a skewed block with worn edges, tilted by yaw, pitch and roll.
 function iceBlock(b_,x,y,z,hx,hy,hz,yaw,pitch,roll,rnd,snowy){
  const M=move(x,y,z,yaw,pitch,roll),worn=min(hy,hx,hz)*(.22+.2*rnd());
  const hue=rnd(),ice=hue<.4?0x15a9bcc4:hue<.75?0x15bccbd1:0x1592a8b2,top=snowy?0x10e4ebf0:0x15c4d1d6;
  const corners=[];for(let i=0;i<8;i++)corners.push([(i&1?1:-1)*hx*(.74+.34*rnd()),(i&2?1:-1)*hy*(.82+.26*rnd()),(i&4?1:-1)*hz*(.74+.34*rnd())]);
  const world=(p,n,c)=>[M[0]*p[0]+M[4]*p[1]+M[8]*p[2]+M[12],M[1]*p[0]+M[5]*p[1]+M[9]*p[2]+M[13],M[2]*p[0]+M[6]*p[1]+M[10]*p[2]+M[14],
   M[0]*n[0]+M[4]*n[1]+M[8]*n[2],M[1]*n[0]+M[5]*n[1]+M[9]*n[2],M[2]*n[0]+M[6]*n[1]+M[10]*n[2],c];
  const vert=[[],[],[]];
  for(let i=0;i<8;i++)for(let a=0;a<3;a++){
   const s=[i&1?1:-1,i&2?1:-1,i&4?1:-1],p=corners[i].map((v,k)=>k===a?v:v-s[k]*worn),n=[0,0,0];n[a]=s[a];
   vert[a][i]=world(p,n,a===1&&s[1]>0?top:ice)
  }
  const quad=(a,b,c,d)=>{b_.soft(a,b,c);b_.soft(a,c,d)};
  for(let a=0;a<3;a++){
   const u=1<<(a+1)%3,w=1<<(a+2)%3,k=1<<a;
   for(const o of [0,k]){
    if(a===1&&!o)continue; // resting face
    quad(vert[a][o],vert[a][o|u],vert[a][o|u|w],vert[a][o|w])
   }
   // Worn edges parallel to axis a join the two neighbouring faces.
   const A=(a+1)%3,B=(a+2)%3;
   for(const o of [0,u,w,u|w])quad(vert[A][o],vert[A][o|k],vert[B][o|k],vert[B][o])
  }
  for(let i=0;i<8;i++)b_.soft(vert[0][i],vert[1][i],vert[2][i])
 }
 // Winter ice shoved against the shore in short pressure ridges.
 function icePush(b_,s,side){
  const force=iceForce(s,side);
  if(force<=.02)return;
  const rnd=seed(floor(s)*7717+side*991+5),R=(a,b)=>a+(b-a)*rnd(),count=round(force*R(1.5,7));
  for(let i=0;i<count;i++){
   const u=s+R(-1,1),big=rnd()**1.8*force,p=river.at(clamp(u,0,END)),d=R(-1.35,.75)-big*.2,off=side*((side<0?p.l:p.r)+d),[x,,z]=from(p,off);
   if(blocked(x,z))continue;
   const top=e=>e<0?reliefAt(u,side*((side<0?p.l:p.r)+e)):footing(u,side,e),slab=rnd()<.62;
   const a=slab?R(.25,.5)+big*.85:R(.12,.27)+big*.48,b=slab?R(.06,.11)+big*.09:a*R(.6,.95),c=a*R(.6,1.25);
   const tilt=slab?(rnd()<.55?R(.25,.95):R(-.12,.2)):R(-.35,.35);
   const y=min(top(d),top(d-a*.55),top(d+a*.55)+.1);
   // Slabs lean up the bank, with the raised edge on the land side.
   iceBlock(b_,x,y+b*.35+abs(sin(tilt))*a*.42-.05,z,a,b,c,p.yaw+R(-.5,.5),slab?R(-.2,.2):R(-.4,.4),side*tilt,rnd,abs(tilt)<.24&&rnd()<.75)
  }
 }
 function trunk(b_,a,b,r,R,colour){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],k=1/(hypot(dx,dz)||1),X=[-dz*k,0,dx*k],L=1/hypot(dx,dy,dz);
  const Y=[-dx*dy*k*L,hypot(dx,dz)*L,-dz*dy*k*L],N=7;let last;
  for(let i=0;i<=N;i++){
   const t=i*TAU/N,n=X.map((v,q)=>v*cos(t)+Y[q]*sin(t)),snow=sin(t)>.55,c=snow?0x10e3eaef:colour,g=snow?1.22:1;
   const v=(p,q)=>[p[0]+n[0]*q*g,p[1]+n[1]*q*g,p[2]+n[2]*q*g,...n,c],now=[v(a,r),v(b,R)];
   if(last){b_.soft(last[0],now[0],now[1]);b_.soft(last[0],now[1],last[1])}
   last=now
  }
 }
 // detail=false plants shrubs and reeds, detail=true adds rocks, driftwood, grass and twigs.
 function edgeDetails(b_,p,s,w,side,detail){
  const {stick}=b_;
   const style=shoreProfile(s,side);if(!style)return;
   const rand=seed((s+1)*25173+side*78487),R=(a,b)=>a+(b-a)*rand();
   const grove=clamp(.38+.28*sin(.082*s+side)+.21*cos(.221*s+side)+.1*sin(.73*s));
   const proximity=(d,along,checkOnly=false)=>{
    const q=river.at(s+along),b=side<0?q.l:q.r;
    if(q.s<0||q.s>END||d>min(reachAt(q.s,side),36))return null;
    const [x,,z]=from(q,side*(b+d));
    if(skipFeature('tree',q.s,x,z))return null;
    if(blocked(x,z))return null;
    if(checkOnly)return true;
    // Use the same ledges, gullies and snow lip as the detailed bank. The
    // old rim estimate could suspend short stems over a scoured hollow.
    return [x,d<10?footing(q.s,side,d):surveyHeight(q.s,side,d),z]
   };
   function plant(d,along,H,W,t){
    const P=proximity(d,along,detail);if(!P)return;
    // Both passes must consume the same stream even where a road or launch
    // rejects a planting site. Only the first pass draws the clump.
    if(detail){rand();rand();if(H<=1.35)rand();return}
    const [x,y,z]=P,Y=y-.08-H*.11;
    const HT=H/bounds[t][2],turn=p.yaw+R(-.65,.65)+1.57;
    flora(b_,x,Y,z,HT,W,t,turn,R(.77,1.12),true);
    if(H>1.35||rand()<.32)flora(b_,x,Y,z,HT*.92,W*.87,t,turn+1.49,.9)
   }
   const shuff=seed(1288+s*27849+side*72931);
   const profile=style.scrub||0;
   if(profile>.02&&rand()<min(.95,profile*(.85+grove*3.08))){
    const clusters=1+floor(R(0,3.3)),d=R(1.22,10.5),H=R(.84,2.67)+1.19*grove;
    for(let j=0;j<clusters;j++)plant(max(1.3,d+R(-1.44,1.44)),R(-1.8,1.8),H*R(.61,1.25),H*R(.99,2.08),13);
    if(grove>.64&&rand()<.6)plant(R(7,13),R(-.8,.8),H*1.6,H*1.9,13)
   }
   if(rand()<style.reeds*(.50+3.33*grove)+profile*.38){
    for(let n=0;n<4;n++)plant(R(.39,3.57),R(-1.6,1.6),R(.29,1.03),R(1.13,2.93),rand()<.54?14:15)
   }
   if(!detail)return;
   if(grove>.5&&shuff()<.05+profile*.3){
    const d=R(.3,2.4),q=proximity(d,0);
    if(q){
     const a=R(-.8,.8)+p.yaw,len=R(1.5,4.6),lift=R(.1,.38),r=R(.06,.15),y=q[1];
     const top=[q[0]+len*sin(a),y+lift,q[2]-len*cos(a)],foot=[q[0],y+r*.2,q[2]];
     trunk(b_,foot,top,r,r*.45,0x5b4a3c);
     for(let j=0;j<3;j++){
      const t=R(.35,.95),h=R(.25,.8),b=R(-1.2,1.2)+a,P=foot.map((v,k)=>lerp(v,top[k],t));
      stick(P,[P[0]+sin(b)*h*.7,P[1]+h,P[2]-cos(b)*h*.7],r*.28,.008,0x4c3c30)
     }
    }
   }
   if(grove>.42&&shuff()<style.reeds*1.2+profile*.6){
    const d=.45+shuff()*2.8,P=proximity(d,0);
    if(P){
     const [x,y,z]=P;
     for(let j=0;j<20;j++){
      const a=shuff()*TAU,len=.2+shuff()*.62,drift=shuff()*.4,base=[x+cos(a)*drift,y-.12,z+sin(a)*drift];
      const bend=[base[0]+cos(a)*len*.26+.05,y+len*.6,base[2]+sin(a)*len*.26],tip=[bend[0]+.1+cos(a)*len*.25,y+len*(.72+.3*shuff()),bend[2]+sin(a)*len*.3];
      stick(base,bend,.009,.006,j%2?0x98734d:0xb99d72);stick(bend,tip,.006,.002,0xa88657)
     }
    }
   }
   // Field stone along the waterline, frozen in and rounded over with snow.
   if(rand()<style.rock*(1.35-.8*grove)){
    const tint=[0x1268625b,0x127c766e,0x128c8378,0x1255514c,0x1273695f],count=2+floor(rand()*3),size=R(.15,.42)*(.75+.55*style.rock)*(rand()<.12?1.7:1);
    const toe=R(.1,.95)+rand()**4*1.6,run=R(-.7,.7);
    for(let f=0;f<count;f++){
     const r=size*(f?R(.25,.7):1),d=max(.05,toe+R(-.55,.6)),u=run+R(-1.1,1.1),turn=R(0,TAU),ct=cos(turn),st=sin(turn);
     const S=clamp(s+u,0,END),y=min(footing(S,side,d),footing(S,side,max(0,d-r*.9))+r*.05)-r*.22,[X,,Z]=from(p,side*(w+d),0,u);if(blocked(X,Z))continue;
     lump(b_,(a,b,c)=>[X+a*ct-c*st,y+b,Z+a*st+c*ct],r*R(.95,1.35),r*R(.55,.9),r*R(.8,1.1),rand,r>.22?11:7,r>.22?6:4,tint[floor(rand()*5)],rand()<.85?R(.42,.72):0)
    }
   }
   if(grove>.43&&rand()<profile+.22*style.reeds){
    const d=R(.56,4.31),P=proximity(d,R(-1,1));
    if(P){
     const [x,y,z]=P,h=R(.5,1.68),Y=y-.12;
     for(let j=0;j<6;j++){
      const a=R(-PI,PI),len=h*R(.39,.96),wx=cos(a)*len,wz=sin(a)*len;
      const root=[x+wx*.085,Y,z+wz*.085],knee=[x+wx*.27,Y+len*.59,z+wz*.27];
      const twig=[x+wx*.36+.09,Y+len,z+wz*.42];
      const hue=j%3?0x5c4a3f:0x4d4035;
      stick(root,knee,.018,.009,hue);stick(knee,twig,.011,.003,hue);
      stick(knee,[twig[0]-wz*.16,twig[1]-.13,twig[2]+wx*.16],.009,.002,0x5e4d41)
     }
    }
   }


  }
 const ceilEnd=floor((END+chSize-step)/chSize);
 // Work queue. After a jump everything in view is built at once; while riding, a small
 // time slice per frame keeps the frame rate steady.
 const jobs=new Map();let lastId=null;
 function run(name,make,done){
  if(!jobs.has(name))jobs.set(name,{it:make(),done})
 }
 function finish(name){
  const j=jobs.get(name);let r;do r=j.it.next();while(!r.done);
  jobs.delete(name);j.done(r.value)
 }
 function work(ms){
  const end=performance.now()+ms;
  for(const [name,j] of jobs){
   for(;;){
    const r=j.it.next();
    if(r.done){jobs.delete(name);j.done(r.value);break}
    if(performance.now()>end)return
   }
   if(performance.now()>end)return
  }
 }
 const STRIP=5; // gl.TRIANGLE_STRIP
 function wrap(c){
  c.mid=[];c.near=[];c.shore=null;c.rocks=null;c.fine=c.close=false;
  c.terrain={draw(){
   for(const m of c.slope)m.draw(STRIP);
   if(c.shore?.length===2)for(const m of c.shore)m.draw(STRIP);else for(const m of c.far)m.draw(STRIP);
   if(c.fine&&c.mid.filter(Boolean).length===4){
    for(let i=0;i<4;i++){const n=c.near[i];if(n?.[0]&&n[1]){n[0].draw(STRIP);n[1].draw(STRIP)}else c.mid[i].draw(STRIP)}
   }else c.water.draw(STRIP)
  }};
  c.props={draw(){c.objects.draw();c.rocks?.draw()}};
  return c
 }
 function freeNear(c,i){c.near[i]?.forEach(m=>m?.free?.());c.near[i]=null}
 function freeFine(c){
  c.mid.forEach(m=>m?.free?.());c.shore?.forEach(m=>m.free?.());c.rocks?.free?.();
  for(let i=0;i<4;i++)freeNear(c,i);
  c.mid=[];c.shore=c.rocks=null
 }
 function release(c){
  freeFine(c);for(const m of [...c.far,...c.slope,c.water,c.splats,c.objects,c.trees])m?.free?.()
 }
 function view(s,cam,quality){
  const id=floor(s/chSize),vis=[],range=quality>1.1?5:7,phone=quality>1.1;
  const jump=lastId===null||abs(id-lastId)>1;lastId=id;
  if(jump)jobs.clear();
  const keepFine=k=>k>=id-1&&k<=id+(phone?1:2),block=floor(s/32);
  for(const [k,c] of cache){
   if(abs(id-k)>range+2){release(c);cache.delete(k);continue}
   c.fine=keepFine(k);
   if(!c.fine&&(k<id-2||k>id+3))freeFine(c);
   for(let i=0;i<4;i++)if(c.near[i]&&(k*4+i<block-2||k*4+i>block+4))freeNear(c,i)
  }
  const wanted=[];
  for(let i=max(-1,id-range);i<=min(id+range,ceilEnd);i++){
   const p=river.at((i+.5)*chSize),ahead=(p.x-cam.x)*sin(cam.yaw)-(p.z-cam.z)*cos(cam.yaw);
   if(ahead< -360&&abs(i-id)>1)continue;
   wanted.push(i)
  }
  const add=i=>run('c'+i,()=>create(i),c=>cache.set(i,wrap(c)));
  // Nearest first: chunks at the sled, fine ground, then the distance.
  wanted.sort((a,b)=>abs(a-id)-abs(b-id));
  for(const i of wanted)if(!cache.has(i)&&abs(i-id)<=2){add(i);finish('c'+i)}
  for(let b=block-1;b<=block+3&&!phone;b++){
   const c=cache.get(b>>2),i=b&3;if(!c)continue;
   c.near[i]||=[null,null];
   for(const h of [0,1])if(!c.near[i][h])run('n'+b+'/'+h,()=>riverMesh(b*32+h*16,b*32+h*16+16,0),m=>{
    if(cache.get(b>>2)===c&&c.near[i])c.near[i][h]=m;else m.free?.()
   })
  }
  for(let k=id-1;k<=id+(phone?1:2);k++){
   const c=cache.get(k);if(!c)continue;c.fine=true;
   const put=(name,m,set)=>{if(cache.get(k)===c)set(m);else m.free?.()};
   for(let i=0;i<4;i++)if(!c.mid[i])run('m'+(k*4+i),()=>riverMesh(k*chSize+i*32,k*chSize+i*32+32,1),m=>put('',m,m=>{c.mid[i]=m}));
   if(!c.shore||c.shore.length<2)run('s'+k,function*(){return [yield* shoreMesh(k*chSize,-1),yield* shoreMesh(k*chSize,1)]},m=>{if(cache.get(k)===c)c.shore=m.map(a=>gpu.mesh(a,[3,3,3]))});
   if(!c.rocks)run('r'+k,()=>shoreObjects(k*chSize),m=>put('',m,m=>{c.rocks=m}))
  }
  for(const i of wanted)if(!cache.has(i))add(i);
  if(jump)for(const name of [...jobs.keys()])finish(name);else if(jobs.size)work(phone?3:2.5);
  wanted.sort((a,b)=>a-b);
  for(const i of wanted)if(cache.has(i))vis.push(cache.get(i));
  return vis
 }
 function dispose(){
  for(const c of cache.values())release(c);
  cache.clear();base.free();
  for(const p of places)p.obj.traverse?.(o=>{if(o.geometry?._gpu){o.geometry._gpu.free();o.geometry._gpu=null}})
 }
 return {view,base,shelf,places,solids,dispose}
}
