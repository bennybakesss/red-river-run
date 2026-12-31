// Mapped yards and pitches. Local east and south in metres.
/*FIELDS*/
// Trees and shrubs. The atlas holds flat renders of modelled winter trees, made for
// this game with Blender. b is the chunk being built: {tri,poly,stick,trees,props,splats}.
// bounds: left, right and top of the painted part of each cell. The foot is the cell base.
/*BOUNDS*/
// Atlas rectangle u,v,width,height and kind (0 hardwood, 1 spruce, 2 shrub or grass).
/*CELLS*/
// Main limbs of the eight hardwoods as x,y,z,radius polylines, in metres for a cell 12.3 m high.
// They coincide with the painted limbs: cards a and b are the same tree seen from two sides.
/*WOOD*/
// 0-11 hardwood pairs, 12 and 16 single hardwoods, 13 shrub, 14 cattail, 15 grass (used by terrain.js),
// 17-20 spruce, 21 dogwood, 22 willow, 23 reed, 24 hardwood limb, 25 spruce bough.
// The third number packs brightness (below 2), the card heading and the corner.
function treeCard(trees,x,y,z,H,W,i,a,v,from=.5){
 const [lo,hi]=bounds[i],[cu,cv,cw,ch,kind]=TREE_CELLS[i],dx=cos(a)*W,dz=sin(a)*W;
 const X=x+dx*(lo-from),Z=z+dz*(lo-from),X1=x+dx*(hi-from),Z1=z+dz*(hi-from),L=cu+cw*lo,U=cu+cw*hi,B=cv+ch-.0004,T=cv+ch*(1-bounds[i][2]);
 const h=y+H*bounds[i][2],turn=floor(((a/TAU)%1+1)%1*64),low=min(1.9,v)+2*(turn+64*kind),top=low+512,r=1024;
 trees.push(X,y,Z,L,B,low, X1,y,Z1,U,B,low+r, X1,h,Z1,U,T,top+r,
            X,y,Z,L,B,low, X1,h,Z1,U,T,top+r, X,h,Z,L,T,top)
}
function flora(b_,x,y,z,H,W,i,a,v){
 // Vary the brush and reeds by place, so that thickets of one kind form.
 if(i>12&&i<16){
  const m=sin(x*.031+1.7*sin(z*.023))+.55*sin(x*.37+z*.29);
  if(i===13)i=m>.35?21:m<-.45?22:13;else if(i===14&&m>.1)i=23;
  W*=1.12
 }
 treeCard(b_.trees,x,y,z,H,W,i,a,v)
}
const BARKS=[0x4f473f,0x3f3833,0x4c453d,0x463e36,0x514941,0x3f3833,0x4a433b,0x4f473f];
function winterTree(b_,t,y,side,d){
 const {poly,trees,props}=b_,[s,x,z,H]=t,profile=shoreProfile(s,side);
 const rand=seed((floor(x*13)*1517^floor(z*21)*7351)>>>0),R=(a,b)=>lerp(a,b,rand());
 const spruce=rand()<(profile?.spruce??.025),turn=rand()*TAU,v=R(.84,1.12),root=y-.13-.012*H,near=d<40&&H>4;
 if(spruce){
  const i=17+floor(rand()*4),ht=(H+y-root)/bounds[i][2],W=ht*.667*R(.86,1.14),n=near?3:2;
  for(let j=0;j<n;j++)treeCard(trees,x,root,z,ht*(1-.02*j),W,17+(i-17+j)%4,turn+j*PI/n,v);
  if(d<16&&H>4)for(let j=0;j<3;j++){ // separate laden boughs stand clear of the crossed planes
   const h=R(.10,.42),w=W*.44*(1.06-h)*R(.85,1.1);
   treeCard(trees,x,root+ht*h-w*.18,z,w*.5,w,25,turn+.5+j*2.1,v,.02)
  }
  return
 }
 const kind=floor(rand()*8),pair=kind<6,i=pair?kind*2:kind===6?12:16,ht=(H+y-root)/bounds[i][2],W=ht*.667*R(.88,1.18);
 treeCard(trees,x,root,z,ht,W,i,turn,v);
 treeCard(trees,x,root,z,ht,W*(pair?1:.93),pair?i+1:i,turn+PI/2,v*.97);
 const c=cos(turn),k=sin(turn),m=ht/12.3,q=W/8.2;
 const wood=TREE_WOOD[kind];
 if(near)for(let j=0,n=d<16?2:1;j<n;j++){
  // Finer limbs in the open quarters between the planes, rooted on the real wood.
  const l=wood[1+floor(rand()*(wood.length-1))],w=m*R(3.1,4.4),px=l[0],py=l[1];
  let a=atan2(-l[l.length-3]+py,l[l.length-4]-px)+turn+R(-.5,.5);
  treeCard(trees,x+q*(px*c+py*k),root+l[2]*m-w*.09,z+q*(px*k-py*c),w*.5,w,24,a,v,.012)
 }
 // A low layer of dogwood and saplings in clumps around likely mature trees.
 // Stick to the same root and elevation so these do not occupy paths or lots.
 if(H>5&&d<42&&profile){
  const brush=seed((floor(x*8)*37991^floor(z*8)*811)>>>0),patch=.54+.32*sin(s*.081+side)+.18*cos(s*.258-d*.074);
  if(brush()<patch*(.15+1.44*profile.scrub)){
   const h=min(.57*H,1.16+3.46*brush())/bounds[13][2],w=h*(1.2+brush()*.7),a=turn+.19;
   flora(b_,x,root-.13,z,h,w,13,a,.72+.34*brush());flora(b_,x,root-.13,z,h*.8,w*1.1,13,a+1.78,.8+.27*brush())
  }
 }
 if(H<3.2||d>64)return;
 // Solid trunk and main limbs. N sides near the river, fewer farther back.
 const paint=BARKS[kind],br=12+(paint>>16)/255,bg=((paint>>8)&255)/255,bb=(paint&255)/255,limbs=d<14?4:d<24?2:1,white=0x10dfe6ec;
 const corner=(a,k)=>{k*=6;props.push(a[k],a[k+1],a[k+2],a[k+3],a[k+4],a[k+5],br,bg,bb)};
 for(let j=0;j<min(limbs,wood.length);j++){
  const l=wood[j],N=j?3:d<24?5:3;let last=null,lastR=0,lp=null;
  const count=d<24?l.length/4:min(3,l.length/4);
  for(let e=0;e<count;e++){
   const o=e*4,lx=l[o],ly=l[o+1],r=l[o+3]*(m+q)*.5,p=[x+q*(lx*c+ly*k),root+max(-.1,l[o+2])*m,z+q*(lx*k-ly*c)];
   // The ring lies across the limb: flat for trunks, upright for spreading limbs.
   const f=min(l.length-4,o+4),b=max(0,f-4),dx=q*((l[f]-l[b])*c+(l[f+1]-l[b+1])*k),dz=q*((l[f]-l[b])*k-(l[f+1]-l[b+1])*c),dy=m*(l[f+2]-l[b+2]),run=hypot(dx,dz),len=hypot(run,dy)||1;
   const ax=run>.001?dx/run:1,az=run>.001?dz/run:0,ring=[];
   for(let g=0;g<N;g++){
    const w=g*TAU/N+.4,k1=cos(w),k2=sin(w),R1=r*(e||j?1:1.5),nx=k1*ax*dy/len-k2*az,ny=-k1*run/len,nz=k1*az*dy/len+k2*ax;
    ring.push(p[0]+R1*nx,p[1]+R1*ny,p[2]+R1*nz,nx,ny,nz)
   }
   if(last){
    for(let g=0;g<N;g++){const n=(g+1)%N;corner(last,g);corner(last,n);corner(ring,n);corner(last,g);corner(ring,n);corner(ring,g)}
    // Snow lies on top of leaning wood. The bark shader adds what the wind packs on trunks.
    if(d<24&&run/len>.3){
     const sh=(P,rr,t)=>[P[0]-az*rr*.6*t,P[1]+rr*.8,P[2]+ax*rr*.6*t],mid=(P,rr)=>[P[0],P[1]+rr*1.22+.012,P[2]],a1=mid(lp,lastR),b1=mid(p,r);
     poly(white,sh(lp,lastR,-1),a1,b1,sh(p,r,-1));poly(white,a1,sh(lp,lastR,1),sh(p,r,1),b1)
    }
   }
   last=ring;lastR=r;lp=p
  }
 }
}
