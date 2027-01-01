// Survey provides the footprint and height. Roof profile, colours and facade
// details are inferred. Every roof plane and gable shares the same edge heights.
function drawSurveyBuilding(b,rawTri,rawPoly){
 const tag=c=>c>0xffffff?c:c+solidFinish(c,0,'building')*0x1000000;
 const tri=(c,...p)=>rawTri(tag(c),...p),poly=(c,...p)=>rawPoly(tag(c),...p);
 // These surveyed footprints supply the custom meshes at Lower Fort Garry.
 if(b.kind==='fort'&&/^w(?:154198936|15420018[0458]|154200179|639809132)(?:@|$)/.test(b.id))return;
 const {abs,min,max,round,hypot,floor}=Math,base=b.base,H=b.height,top=base+H;
 if(!(H>0)||!Number.isFinite(top)||!b.ring||b.ring.length<3)return;
 const ring=[],cross=(a,c,d)=>(c[0]-a[0])*(d[1]-a[1])-(c[1]-a[1])*(d[0]-a[0]);
 for(const p of b.ring){
  if(!Number.isFinite(p[0]+p[1]))return;
  const prev=ring[ring.length-1];
  if(!prev||p[0]!==prev[0]||p[1]!==prev[1])ring.push(p);
 }
 const first=ring[0],last=ring[ring.length-1];
 if(last[0]===first[0]&&last[1]===first[1])ring.pop();
 const n=ring.length;if(n<3)return;
 let signed=0;
 for(let i=1;i<n-1;i++)signed+=cross(first,ring[i],ring[i+1]);
 if(abs(signed)<.01)return;
 if(signed<0)ring.reverse();
 const merchant=b.id==='m859',club=b.id==='w1044416940';
 const kind=merchant?'hotel':b.kind,area=b.area||abs(signed)*.5;
 const house=kind==='house',shed=kind==='outbuilding',factory=kind==='industrial',
   historic=kind==='hotel'||kind==='bank',shop=b.id!=='w1044416892'&&(kind==='shop'||kind==='commercial'),
   chapel=kind==='church',fort=kind==='fort',rail=kind==='railway';
 let state=2166136261;
 for(const c of String(b.id??first))state=Math.imul(state^c.charCodeAt(0),16777619);
 function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
 const choose=arr=>arr[floor(random()*arr.length)];
 const station=b.id==='w1044416895',traders=b.id==='lidar-bank',riverApt=b.id==='w1044416892';
 const siding=station?0xc1a882:traders?0xd4c4a8:riverApt?0xe4dccc:merchant?0xd7bf94:club?0x92745c:house?choose([0xcbb8a0,0x9babb1,0x879591,0xe3ddd0,0xb2b8b7,0xa46b53,
    0xc5b59b,0x7a8890,0x938a80,0xcac5b0,0x916258,0x6e817c]):
   shed?choose([0x9d4e44,0x9d9690,0x8b9292,0x738792,0xb6b1a6,0x835c49]):
   historic?(kind==='hotel'?0xb99870:0xcab18a):rail?0x996349:
   chapel||fort?0xb5aa94:factory?choose([0xbeb9aa,0x8d9ea5,0x9a9c99,0x867f77]):
   choose([0xaa785e,0xb6b5a9,0x89594e,0x939894,0xc5b7a1,0xb3a18b]);
 const trim=0x13000000+(historic||fort?0xe0cfae:choose([0xeeeae1,0xd8d6cd,0xe0ded2,0xb9c2c4])),
   fascia=choose([0x564943,0x453f3d,0x3e4951,0x484940,0x654d46]),
   glass=choose([0x344852,0x475e69,0x283d4a,0x495b65,0x364550]),
   paint=choose([0x294a4c,0x624939,0x74362d,0x363f4b,0x4a5150]),
   snow=choose([0xf2f6f8,0xe9f0f4,0xf1f5f7,0xe5edf4]);
 // Wind scours some roofs down to the shingles. The rest carry a settled slab of snow.
 const bared=(house||shed)&&random()<.34,roofing=0x11000000+choose([0x5a5753,0x4b4642,0x62564c,0x505459]);
 const load=bared?.05:.13+.17*random();
 // Counterclockwise x,z footprint. Edge normal (dz,-dx) points outwards.
 let convex=true;
 const edges=ring.map((a,i)=>{
  const d=ring[(i+1)%n],dx=d[0]-a[0],dz=d[1]-a[1],length=hypot(dx,dz);
  if(cross(a,d,ring[(i+2)%n])<0)convex=false;
  return {a,d,length,ux:dx/length,uz:dz/length};
 });
 const byLength=edges.slice().sort((a,c)=>c.length-a.length);
 // Orient the ridge using the narrowest bounding rectangle along a dominant
 // edge. Use coordinates relative to the lot for numerical stability.
 let best=Infinity,u,v,span,width;
 for(const edge of byLength.slice(0,12)){
  const {ux,uz}=edge;
  const along=p=>(p[0]-first[0])*ux+(p[1]-first[1])*uz;
  const across=p=>(p[1]-first[1])*ux-(p[0]-first[0])*uz;
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(const p of ring){const x=along(p),z=across(p);x0=min(x0,x);x1=max(x1,x);z0=min(z0,z);z1=max(z1,z)}
  const l=x1-x0,w=z1-z0;if(l*w>=best-.00001)continue;
  best=l*w;span=max(l,w);width=min(l,w);
  const X=p=>along(p)-x0,Z=p=>across(p)-z0;
  u=l>=w?X:Z;v=l>=w?Z:X;
 }
 if(!(width>.001))return;
 const pitch=chapel?.84:fort?.68:shed?.38:house?(.40+.27*random()):.31;
 const pitched=!station&&(house||shed||chapel||fort||rail)&&H>2.85&&width>1.6;
 const rise=pitched?min(width*.5*pitch,H-(shed?2.18:2.64),H*(chapel?.48:.39)):0;
 const eave=top-rise,hip=pitched&&(fort||house&&random()<.32)&&convex&&area>.88*best;
 // Upper surface is the lower envelope of these planes. Clip each triangular
 // roof independently on concave lots to avoid covering open courtyards.
 const planes=pitched?[p=>eave+rise*2*v(p)/width,p=>eave+rise*2*(width-v(p))/width]:[()=>top];
 if(hip){const end=min(.48*width,.38*span);planes.push(p=>eave+rise*u(p)/end,p=>eave+rise*(span-u(p))/end)}
 const roofY=p=>min(...planes.map(fn=>fn(p)));
 const mix=(a,d,t)=>[a[0]+(d[0]-a[0])*t,a[1]+(d[1]-a[1])*t];
 function clip(loop,fn){
  const out=[];let a=loop[loop.length-1],x=fn(a);
  for(const d of loop){
   const y=fn(d);
   if((x<0&&y>0)||(x>0&&y<0))out.push(mix(a,d,x/(x-y)));
   if(y<=0)out.push(d);
   a=d;x=y;
  }return out;
 }
 let used=0;
 const pt=(p,y)=>[p[0],y,p[1]];
 // On simple commercial blocks, set the snowfield down inside a capped
 // parapet. A homothetic inset stays inside every convex footprint.
 let surface=ring,recess=0;
 if(!pitched&&convex&&!house&&!shed&&area>55&&width>3.5&&n<=10&&H>3.5){
  const mid=[0,0];
  for(const p of ring){mid[0]+=p[0]/n;mid[1]+=p[1]/n}
  recess=min(.42,.06*H);
  surface=ring.map(p=>mix(p,mid,min(.13,.74/width)));
  for(let i=0;i<n;i++){
   const j=(i+1)%n,a=surface[i],d=surface[j];
   poly(0xf6fafc,pt(ring[i],top),pt(a,top),pt(d,top),pt(ring[j],top));used+=2;
   strip(d,a,top-recess,top-recess,top,top,0x858580);
  }
 }
 const pieces=convex?[surface]:THREE.ShapeUtils.triangulateShape(surface.map(p=>new THREE.Vector2(...p)),[]).map(t=>t.map(i=>surface[i]));
 for(const f of planes)for(const piece of pieces){
  let face=piece;
  for(const g of planes)if(f!==g&&face.length>2)face=clip(face,p=>f(p)-g(p));
  for(let j=1;j+1<face.length;j++){
   const a=face[0],c=face[j],d=face[j+1],s=cross(a,c,d);
   if(abs(s)<1e-7)continue;
   const A=pt(a,f(a)-recess),C=pt(c,f(c)-recess),D=pt(d,f(d)-recess);
   if(s>0)tri(bared&&pitched?roofing:snow,A,D,C);else tri(bared&&pitched?roofing:snow,A,C,D);
   used++;
  }
 }
 const compact=n>10||H<1.5,lip=min(.155,H*.065),drip=lip+(compact?0:min(.23,H*.08));
 const plinth=compact?0:min(.36,H*.11);
 function strip(a,d,lowA,lowD,highA,highD,color){
  poly(color,pt(a,lowA),pt(a,highA),pt(d,highD),pt(d,lowD));used+=2
 }
 // Eaves and rakes run past the walls and carry the edge of the snow slab.
 const eaves=pitched&&!compact,reach=chapel||fort?.3:shed?.24:.42;
 // Mitre the run at each corner. Positive on outside corners, negative on inside ones.
 const mitre=(e,f)=>clamp((e.ux*f.uz-e.uz*f.ux)/max(.3,1+e.ux*f.ux+e.uz*f.uz),-1.5,1.5);
 function overhang(A,D,edge,first,last){
  const i=edges.indexOf(edge),{ux,uz}=edge,out=(p,r,along=0)=>[p[0]+uz*r+ux*along,p[1]-ux*r+uz*along];
  const e0=first?-mitre(edges[(i+n-1)%n],edge):0,e1=last?mitre(edge,edges[(i+1)%n]):0,P=(r,h)=>{const p=out(A,r,e0*max(0,r));return pt(p,roofY(p)+h)},Q=(r,h)=>{const p=out(D,r,e1*max(0,r));return pt(p,roofY(p)+h)};
  const face=(c,r,h,R,H)=>rawPoly(tag(c),P(r,h),P(R,H),Q(R,H),Q(r,h));
  const top=bared?roofing:snow,k=load;
  face(top,-.06,.004,reach,.004);
  if(!bared){face(snow,reach,.004,reach+.05,-.3*k);face(snow,reach+.05,-.3*k,reach+.035,-k)}
  else face(0xe4e9ee,reach,.004,reach+.01,-k);
  face(0x7d8790,reach+.035,-k,reach-.02,-k);
  face(fascia,reach-.02,-k,reach-.02,-k-.19);
  face(trim,reach-.02,-k-.19,-.01,-k-.13);
 }
 for(const e of edges){
  const {a,d}=e;
  // A wall may cross a ridge or a hip. Split only at active plane changes.
  const cuts=[0,1];
  for(let i=0;i<planes.length;i++)for(let j=0;j<i;j++){
   const f=planes[i],g=planes[j],x=f(a)-g(a),y=f(d)-g(d);
   if(x*y<0){
    const t=x/(x-y),p=mix(a,d,t);
    if(abs(f(p)-roofY(p))<1e-5)cuts.push(t);
   }
  }
  cuts.sort((x,y)=>x-y);
  if(plinth)strip(a,d,base-1.35,base-1.35,base+plinth,base+plinth,traders?0x1ae9d83:0xc776f66);
  for(let i=1;i<cuts.length;i++){
   if(cuts[i]-cuts[i-1]<1e-7)continue;
   const A=mix(a,d,cuts[i-1]),D=mix(a,d,cuts[i]),ya=roofY(A),yd=roofY(D),lo=plinth?base+plinth:base-1.35;
   strip(A,D,lo,lo,ya-drip,yd-drip,siding+(fort||chapel?1:factory||shed?4:house||club||riverApt?3:2)*0x1000000);
   if(!compact)strip(A,D,ya-drip,yd-drip,ya-lip,yd-lip,fascia);
   strip(A,D,ya-lip,yd-lip,ya,yd,0xcfdfe9);
   if(eaves)overhang(A,D,e,i===1,i===cuts.length-1);
  }
 }
 const usable=eave-drip-base;
 if(usable<1.25)return;
 // Merchant's Hotel has a continuous canopy returning across the corner.
 // At the golf clubhouse the covered gallery follows the edge of the course.
 if(merchant||club){
   const roof=merchant?3.43:3.29,depth=merchant?2.16:2.57;
   const wood=merchant?0x624537:0x77553b;
   const visible=edges.filter(e=>merchant?e.uz>.36:e.uz>.86||e.ux<-.85);
   for(const e of visible){
     const {length:L,a,ux,uz}=e;
     const pt=(u,h,d=0)=>[a[0]+u*ux+d*uz,base+h,a[1]+u*uz-d*ux];
     // Join neighbouring canopies with mitred corner cuts.
     const end=(sign,h)=>{
       const i=edges.indexOf(e),adj=edges[(i+sign+n)%n];
       const u=sign<0?0:L;
       if(!visible.includes(adj))return pt(u,h,depth);
       const advance=depth*(ux*adj.uz-uz*adj.ux)/(1+ux*adj.ux+uz*adj.uz);
       return pt(u+advance,h,depth);
     };
     poly(snow,pt(0,roof+.26),pt(L,roof+.26),end(1,roof+.12),end(-1,roof+.12));
     poly(wood,end(-1,roof-.2),end(-1,roof+.12),end(1,roof+.12),end(1,roof-.2));
     poly(wood,pt(0,roof),end(-1,roof-.2),end(1,roof-.2),pt(L,roof));
     // Merchant's street veranda has open cross-braced bays and a dark
     // planked wall at ground level. The two upper storeys are buff brick.
     // https://www.mhs.mb.ca/docs/sites/merchantshotel.shtml (2017, 2019)
     const posts=max(1,round(L/(club?3.4:3.62)));
     if(merchant){
       poly(0x17412e27,pt(0,.08,.017),pt(0,roof,.017),pt(L,roof,.017),pt(L,.08,.017));
       for(let k=0;k<posts;k++){
         if(k===floor((posts-1)/2))continue; // keep an opening at the entrance
         const a=.41+(L-.82)*k/posts,c=.41+(L-.82)*(k+1)/posts;
         const rail=(h,j,t,r)=>poly(wood,pt(a,h,r),pt(a,h+t,r),pt(c,j+t,r),pt(c,j,r));
         rail(.1,.1,.11,depth-.14);rail(.91,.91,.106,depth-.14);
         rail(.12,.86,.12,depth-.12);rail(.86,.12,.12,depth-.16);
         poly(snow,pt(a,1.05,depth-.20),pt(c,1.05,depth-.20),pt(c,1.02,depth-.08),pt(a,1.02,depth-.08));
       }
     }
     poly(0xe7e5df,end(-1,roof+.06),end(-1,roof+.118),end(1,roof+.118),end(1,roof+.06));
     for(let k=0;k<posts;k++){
       const x=.41+(L-.82)*(k+.5)/posts;
       poly(0x332b23,pt(x-.36,roof-.34,depth-.26),pt(x+.36,roof-.34,depth-.26),pt(x+.36,roof-.08,depth-.26),pt(x-.36,roof-.08,depth-.26));
       poly(0x16eac79d,pt(x-.277,roof-.304,depth-.24),pt(x+.277,roof-.304,depth-.24),pt(x+.277,roof-.238,depth-.24),pt(x-.277,roof-.238,depth-.24));
     }
     for(let i=0;i<=posts;i++){
       const x=.41+(L-.82)*i/posts,z=depth-.18;
       poly(wood,pt(x-.093,-.55,z),pt(x-.093,roof,z),pt(x+.093,roof,z),pt(x+.093,-.55,z));
       poly(wood,pt(x,-.55,z-.093),pt(x,roof,z-.093),pt(x,roof,z+.093),pt(x,-.55,z+.093));
       for(const h of [.11,roof-.41]){
        poly(0x493831,pt(x-.144,h,z+.094),pt(x+.144,h,z+.094),pt(x+.144,h+.18,z+.094),pt(x-.144,h+.18,z+.094))
       }
       for(const dir of [-1,1])if(i+dir>=0&&i+dir<=posts){
         poly(wood,pt(x,roof-.97,z),pt(x,roof-.73,z),pt(x+.76*dir,roof-.09,z),pt(x+1.02*dir,roof-.09,z));
       }
     }
     if(club)poly(wood,pt(0,.37,depth),pt(0,.51,depth),pt(L,.51,depth),pt(L,.37,depth));
   }
 }

 const limit=riverApt?9100:traders?6500:historic?5200:station?1150:house?900:shed?76:factory?222:shop?740:380;
 // A brick flue emerges from a single roof plane, never above the recorded
 // peak. Restrict this to nearly rectangular roofs so all corners stay inside.
 if((fort||house&&random()<.36)&&rise>1.25&&n===4&&convex&&width>5.6&&area>.95*best){
  const {a,d,ux,uz}=byLength[0],origin=mix(a,d,.36),back=.18*width;
  const flue=[[-.40,-.28],[.40,-.28],[.40,.28],[-.40,.28]].map(([x,z])=>
   [origin[0]+ux*x-uz*(back+z),origin[1]+uz*x+ux*(back+z)]);
  const lid=min(top,max(...flue.map(roofY))+.98);
  if(lid-max(...flue.map(roofY))>.34){
   for(let i=0;i<4;i++){
    const A=flue[i],D=flue[(i+1)%4];
    strip(A,D,roofY(A)-.09,roofY(D)-.09,lid-.14,lid-.14,fort?0xa39682:0x8b5844);
    strip(A,D,lid-.14,lid-.14,lid,lid,0x635752);
   }
   poly(0xdce4ea,...flue.slice().reverse().map(p=>pt(p,lid)));used+=2;
  }
 }
 else if((house||shed)&&rise>.7&&convex&&width>3.6){
  // Metal furnace vent beside the ridge, with a cowl.
  const {a,d,ux,uz}=byLength[0],along=.3+.4*random(),p=mix(a,d,along),back=.42*width,c=[p[0]-uz*back,p[1]+ux*back],y=roofY(c),s=.11;
  if(y>eave+.3){
   const corner=(k,r)=>[c[0]+(k===0||k===3?-r:r),c[1]+(k<2?-r:r)],hi=y+.72;
   for(let k=0;k<4;k++){
    const A=corner(k,s),D=corner((k+1)%4,s),E=corner(k,.17),F=corner((k+1)%4,.17);
    strip(A,D,y-.1,y-.1,hi,hi,0x14a3a8ab);strip(E,F,hi,hi,hi+.12,hi+.12,0x14868c90);
   }
   poly(snow,...[3,2,1,0].map(k=>pt(corner(k,.17),hi+.12)));
  }
 }
 // Each facade competes for the same window budget. Place at least the
 // centre bays first, spreading detail around the entire perimeter.
 const floors=riverApt?4:historic?min(3,max(1,floor(usable/2.25))):
  (shed||factory||chapel||rail)?1:max(1,min(house?3:6,round(usable/(house?2.88:3.35))));
 const level=usable/floors;
 const openings=[];
 const front=riverApt?river.at(b.s):null;
 const cutEntry=traders?edges.filter(o=>o.length>2.28&&o.length<4.8).sort((a,b)=>a.length-b.length)[0]:null;
 const doorEdge=cutEntry||(merchant&&edges.find(e=>e.length>3.75&&e.length<4.75&&e.uz>.88))||byLength[0],perimeter=edges.reduce((s,e)=>s+e.length,0);
 const spacing=max(((historic?4:house?3.2:2.2)*perimeter*floors)/max(12,limit-used-12),
    (shed||factory)?6.2:shop?4.7:house?3.9:historic?3.22:3.5);
 for(const edge of byLength){
  const {length:L,a,ux,uz}=edge;
  if(L<1.95)continue;
  const point=(x,y,r)=>[a[0]+ux*x+uz*r,base+y,a[1]+uz*x-ux*r];
  function panel(col,x,y,w,h,r){
   poly(col,point(x-w/2,y,r),point(x-w/2,y+h,r),point(x+w/2,y+h,r),point(x+w/2,y,r));used+=2
  }
  // The station and adjacent premises share one surveyed outline. Model a
  // buff-brick parapet and paired shop windows on the Eveline Street end.
  // https://www.mhs.mb.ca/docs/sites/selkirkrailwaybuilding.shtml (2017, 2023)
  if(station){
   const street=uz<-.75;
   const brick=0x2c8b088;
   if(street){
    const W=L*.58,C=W/2;
    panel(0x13a28b72,(L+W)/2,.11,L-W,usable-.12,.024);
    panel(brick,C,usable-.41,W,.73,.086);
    panel(0x2795d46,C,usable-.28,W,.062,.138);
    panel(0x2aa906a,C,usable-.15,W,.12,.141);
    for(let i=0;i<14;i++)panel(brick,W*(i+.5)/14,usable-.037,.37,.184,.172);
    for(const x of [.47,C,W-.47]){
     panel(0x2ac9476,x,usable+.12,.89,.235,.156);
     panel(snow,x,usable+.34,.94,.045,.17);
    }
    for(const k of [-1,1]){
     const x=C+k*.265*W;
     panel(0x13655143,x,.51,1.84,2.53,.068);
     panel(trim,x,.51,1.78,1.98,.106);
     panel(0x532454b,x,.61,1.61,1.8,.138);
     panel(0x1837262,x,.45,1.96,.107,.172);
     panel(snow,x,.551,1.96,.051,.188);
     for(let j=-3;j<=3;j++)panel(0x2a58b6b,x+j*.26,3.041+.08*(1-j*j/9),.233,.31,.093);
    }
    panel(0x13242221,C,.014,1.27,3.14,.095);
    panel(0x52c3536,C,.12,.94,2.1,.127);
    panel(0x14adaca7,C+.37,.76,.051,.59,.163);
    panel(trim,(L+W)/2,.55,3.67,2.06,.074);
    panel(0x5354a53,(L+W)/2,.62,3.5,1.92,.112);
    continue
   }
   if(ux<-.75)panel(0x1390775c,L*.5,.22,L,1.07,.058);
  }
  // The angled corner and both street elevations have dark projecting
  // cornices, limestone bands and groups of three windows.
  // https://www.historicplaces.ca/en/rep-reg/place-lieu.aspx?id=5012
  // https://www.mhs.mb.ca/docs/sites/images/tradersbank4.jpg
  const bankFront=traders&&(edge===cutEntry||uz>.76||ux<-.74);
  if(bankFront){
    const iron=0x132e2929,gold=0x13d6ab71,stone=0x1c1b69f;
    for(const [Y,h] of [[usable-.64,.65],[level-.14,.43]]){
     panel(iron,L*.5,Y,L,h,.163);
     panel(iron,L*.5,Y+h-.105,L,.106,.27);
     panel(gold,L*.5,Y+.032,L,.033,.195);
     panel(iron,L*.5,Y-.117,L,.126,.214);
     const count=round(L/.48);
     for(let i=0;i<count;i++)panel(gold,(i+.5)*L/count,Y+h-.174,.18,.056,.187);
    }
    for(const f of [1,2])panel(stone,L*.5,f*level+.589,L,.164,.117);
    if(edge===cutEntry){
      const C=L/2,Y=level-.34;
      tri(iron,point(C-1.19,Y-.74,.362),point(C,Y,.362),point(C+1.19,Y-.74,.362));
      tri(gold,point(C-.96,Y-.68,.387),point(C,Y-.098,.387),point(C+.96,Y-.68,.387));
      tri(iron,point(C-.79,Y-.651,.399),point(C,Y-.15,.399),point(C+.79,Y-.651,.399));
      panel(iron,C,Y-.83,2.39,.105,.395);
    }
  }
  if(merchant&&uz>.36){
    panel(0x134b3024,L*.5,usable-.095,L,.25,.27);
    for(let k=0;k<floor(L/.4);k++)panel(0x2a78c6a,(k+.5)*.4,usable-.33,.21,.173,.154);
  }
  if(historic&&!bankFront&&used<limit-10){
   for(const X of [.196,L-.196]){
    panel(0xb09f85,X,0,.385,usable-.29,.097);
    panel(0xd3c3ac,X,.37,.266,usable-.80,.143);
    panel(trim,X,usable-.68,.48,.234,.18);
   }
   panel(0x87745c,L*.5,0,L,.37,.104);
   panel(0x594e43,L*.5,usable-.59,L,.072,.137);
   panel(0x80644e,L*.5,usable-.42,L,.18,.045);
   panel(trim,L*.5,level-.20,L,.18,.06);
  }
  if((house||historic||riverApt)&&L>4.2&&used<limit-30){
   const Y=usable+.059;
   if(!eaves&&(!pitched||abs(roofY(mix(edge.a,edge.d,.5))-eave)<.21)){
    const reach=house?.389:historic?.288:.218;
    poly(0x544f4a,point(0,Y,.03),point(L,Y,.03),point(L,Y,reach),point(0,Y,reach));
    panel(fascia,L*.5,Y,L,.136,reach);
    poly(snow,point(0,Y+.176,.008),point(L,Y+.176,.008),point(L,Y+.136,reach),point(0,Y+.136,reach));
    panel(0x66594d,.153,.197,.081,Y-.194,.135);
    panel(0xb7b7ad,.19,.197,.045,Y-.193,.151);
    used+=4;
   }
  }
  if(!bankFront&&(house||shop||historic||riverApt)&&L>5){
   const X=L-.274,Y=usable-.059;
   panel(0x625950,X,.21,.149,Y-.19,.129);
   panel(0xb6b1a8,X+.038,.216,.058,Y-.25,.16);
   for(let k=.77;k<Y;k+=2.56)panel(0x474949,X,k,.167,.064,.178);
   if(!pitched){
    panel(0x7f7971,L*.5,Y-.28,L,.088,.155);
    panel(0xeadfc8,L*.5,Y-.201,L,.161,.169);
    panel(0x4c4440,L*.5,Y-.58,L,.083,.117);
   }
  }
  if(factory&&usable>4&&used<limit-20)panel(paint,L*.5,usable*.80,L,.38,.06);
  if(used<limit-26&&pitched&&!hip&&rise>1.35&&L>5.3&&
     roofY(mix(edge.a,edge.d,.5))>top-.13){
   const high=usable+.23*rise;
   panel(trim,L*.5,high,.91,.48,.036);
   panel(fascia,L*.5,high+.07,.76,.34,.081);
  }
  const wide=(shed||factory)&&L>4.4;
  const triplets=bankFront&&edge!==cutEntry&&L>10;
  const bays=triplets?9:max(1,min(riverApt?14:factory?5:shop?7:historic?7:house?4:6,round(L/spacing)));
  const step=L/bays;
  for(let f=0;f<floors;f++)for(let j=0;j<bays;j++){
   const door=edge===doorEdge&&f===0&&j===floor((bays-1)/2);
   if(shed&&!door&&(j>0||L<4))continue;
   const x=(j+.5)*step+(triplets?(.21*(1-j%3))*step:0),store=shop&&!f;
   const w=triplets?min(1.14,step*.595):min(step*.72,door?(wide?3.66:store?1.75:1.02):store?3.4:chapel?1.04:historic?1.42:factory?2.45:1.22+random()*.52);
   const h=min(level*(store?.69:.80),door?(wide?3.4:2.14):store?2.38:chapel?4.25:historic?1.84:1.44);
   const y=f*level+(bankFront&&!door?.755:door?.03:store?.14*level:(level-h)*.56);

   if(bankFront&&!door){
    // Black awnings and strong horizontal cornices at the former bank.
    const a=x-w*.58,c=x+w*.58,high=y+h+.13;
    poly(0x2f3537,point(a,high,.15),point(c,high,.15),point(c,high-.55,.69),point(a,high-.55,.69));
    panel(0x282f32,x,high-.68,c-a,.13,.69);

   }
   if(riverApt&&f>0&&L>11&&((front.x-a[0])*uz-(front.z-a[1])*ux>5)&&j%2===0){
    // Recessed warm-white apartments on the upper terrace. Snow-covered
    // balcony sills and rails break the long park-facing elevations.
    const a=x-step*.41,c=x+step*.41,m=f*level+.061;
    poly(snow,point(a,m,.03),point(c,m,.03),point(c,m,1.29),point(a,m,1.29));
    panel(trim,x,m-.18,c-a,.18,1.29);
    panel(0x60554b,x,m+.82,c-a,.085,1.29);
    panel(snow,x,m+.905,c-a,.053,1.29);
    panel(0x7a7169,x,m+.135,c-a,.076,1.29);
    for(const X of [a,c]){
      poly(0x746d66,point(X,m+.8,.02),point(X,m+.8,1.29),point(X,m+.89,1.29),point(X,m+.89,.02));
      for(let k=1;k<4;k++)poly(trim,point(X,m,k*.3),point(X,m,k*.3+.063),point(X,m+.83,k*.3+.063),point(X,m+.83,k*.3));
    }
    for(let k=0;k<5;k++)panel(trim,a+(c-a)*k*.25,m,.08,.84,1.29);
   }
   if(riverApt&&f>0){
    panel(0x9e9180,x,f*level-.064,step,.17,.097);
    panel(0xf5f1e9,x,f*level+.079,step,.123,.125)
   }
   const priority=door?-5:Math.abs(j-(bays-1)/2)*.4+f*.23+1/L+random()*.08;
   openings.push({panel,point,priority,x,y,w,h,door,wide,store,upper:merchant&&f>0});
  }
 }
 openings.sort((a,c)=>a.priority-c.priority);
 let remaining=openings.length;
 const framed=used+4*remaining+4<=limit;
 for(const o of openings){
  if(used+2>limit)break;
  // Keep enough triangles for glazing on the less visible elevations before
  // committing to secondary trim, especially on multi-storey footprints.
  const available=limit-(framed?4:2)*(--remaining);
  const {panel,x,y,w,h,door,store,wide}=o;
  const frame=(framed||door)&&used+4<=available;
  if(house&&!door&&used+12<=available){
   // Casing boards stand proud of the glass, with a returned head that shades it.
   for(const k of [-1,1]){
    panel(trim,x+k*(w*.5+.055),y-.08,.11,h+.17,.125);
    const X=x+k*w*.5;poly(0x8d8a84,o.point(X,y,.07),o.point(X,y,.125),o.point(X,y+h,.125),o.point(X,y+h,.07));
   }
   panel(trim,x,y+h,w,.1,.125);panel(trim,x,y-.09,w,.09,.125);
   poly(0x6b6965,o.point(x-w*.5,y+h,.07),o.point(x+w*.5,y+h,.07),o.point(x+w*.5,y+h,.125),o.point(x-w*.5,y+h,.125));used+=6;
  }else if(frame||historic||riverApt)panel(historic?0x514841:trim,x,y-.09,w+.19,h+.19,.035);
  if(!door&&(historic||riverApt||store||house&&used+12<available)){
   const p=o.point,span=w*.5+.16,d=historic?.30:.18;
   const sill=y-.037;
   panel(historic?0xb39f80:fascia,x,sill-.116,w+.32,.117,d);
   poly(snow,p(x-span,sill,d),p(x+span,sill,d),p(x+span,sill+.04,.016),p(x-span,sill+.04,.016));used+=2;
   if(historic||riverApt||store){
    // A projecting header, recessed sides and sill shadow give each opening depth.
    const lip=historic?.217:.157;
    panel(0x463e36,x,y-.226,w+.36,.072,.029);
    panel(0x655b51,x,y+h-.094,w,.094,.096);
    poly(0x70675d,p(x-w*.5,y+h,.083),p(x+w*.5,y+h,.083),p(x+w*.5,y+h,lip),p(x-w*.5,y+h,lip));
    poly(snow,p(x-w*.5-.10,y+h+.179,.038),p(x+w*.5+.10,y+h+.179,.038),p(x+w*.5+.10,y+h+.122,lip),p(x-w*.5-.10,y+h+.122,lip));
    if(historic){
     const casing=0xa29178;
     if(!traders||w>=1.2)for(const side of [-1,1])panel(casing,x+side*(w/2+.104),y-.063,.094,h+.172,.099);
     panel(0x252f33,x,y+.043,w-.059,.055,.113);
     if(traders)for(const side of [-1,1])panel(0x48443c,x+side*w*.259,y+h*.702,.031,h*.291,.143);
    }
    const trimCol=o.upper?0x132d493c:historic?0x7c674f:0x8b9291;
    for(const sign of [-1,1]){
      const X=x+sign*w*.5;
      panel(trimCol,X,y-.038,.084,h+.09,.134);
      poly(0x494139,p(X,y,.071),p(X,y,.134),p(X,y+h,.134),p(X,y+h,.071));
    }
    panel(trimCol,x,y+h-.029,w+.09,.073,.14);
    panel(0x403d3a,x,y+.27*h,w,.046,.123);
    if(riverApt||store)panel(0x524f49,x,y+.71*h,w,.064,.126);
   }else if(house&&used+6<available){
    panel(trim,x,y+.56*h,w,.046,.093);
    panel(0x4d4742,x,y+h-.025,w,.042,.082);
   }
   if(historic){
    panel(0xd5c4a6,x,y+h+.085,w+.37,.174,.146);
    panel(0x887b69,x,y+h+.046,w+.24,.06,.154);
    panel(0x403e3c,x,y,.064,h,.096);
   }
  }
  const col=door?(wide?0x797b77:paint):random()<.07&&!factory?0x16d9af76:glass;
  panel(col===glass?col+0x5000000:col,x,y,w,h,.071);
  if(door&&!wide&&(historic||house||riverApt||shop)&&used+22<=available){
    const P=o.point,S=historic?1.14:.89;
    // Door reveal and raised threshold, with snow swept to each side.
    const H=y+h+.22;
    const face=(col,x1,x2,y1,y2,r1,r2)=>poly(col,P(x1,y1,r1),P(x2,y1,r1),P(x2,y2,r2),P(x1,y2,r2));
    face(0x93867a,x-S,x+S,.031,.032,.012,.86);
    panel(0x75675b,x,-.31,S*2,.34,.86);
    face(snow,x-S,x+S,H+.08,H-.01,.011,.84);
    panel(fascia,x,H-.169,S*2,.16,.84);
    for(const sign of [-1,1]){
     const X=x+sign*(w*.5+.087);
     panel(trim,X,y,.15,h+.145,.17);
     poly(fascia,P(X,y,.17),P(X,y+h,.17),P(X,y+h,.032),P(X,y,.032))
    }
    panel(0x393b3b,x,y+.21,w*.73,h*.31,.132);
    panel(paint,x,y+.26,w*.62,h*.24,.153);
    panel(0x4b453e,x+w*.35,y+.887,.103,.232,.11);
    panel(0xe5c68f,x+w*.35,y+.923,.061,.146,.118);
    used+=10;
   }
   if(door&&used+4<=available){
   if(wide){
    for(let y0=.32;y0<h-.07;y0+=.43)panel(0x555756,x,y+y0,w,.038,.092);
    panel(0x39464c,x,y+h*.64,w*.86,.30,.108);
    panel(0x434949,x,y+.14,w,.12,.108);
   }else{
    panel(0x262725,x,y+h*.5-.028,w*.77,h*.38+.064,.096);
    if(historic||shop){
     for(const u of [-1,1]){
      panel(0xb2a38a,x+u*(w*.5+.12),y-.04,.12,h+.25,.184);
      panel(0x3a3830,x+u*(w*.5+.31),y+1.65,.157,.41,.153);
      panel(0xebca8b,x+u*(w*.5+.31),y+1.706,.11,.27,.184);
     }
    }
    panel(glass+0x5000000,x,y+h*.5,w*.72,h*.38,.11);
    panel(snow,x,y+h+.1,w+.38,.12,.17);
    if(kind==='hotel'&&!merchant&&used+8<=available&&level>2.6&&x>3){
     const {point}=o;
     const Y=y+h+.29;
     poly(0xe2eaf0,point(x-2.9,Y,.04),point(x+2.9,Y,.04),point(x+2.9,Y,1.7),point(x-2.9,Y,1.7));
     panel(0x715449,x,Y-.21,5.8,.21,1.7);
     for(const side of [-1,1])panel(trim,x+side*2.69,0,.18,Y-.20,1.62);
     used+=2;
    }
   }
  }
  if(chapel&&!door&&used<available){
   const {point}=o;
   tri(col,point(x-w/2,y+h,.071),point(x,y+h+min(level-y-h,w*.52),.071),point(x+w/2,y+h,.071));used++;
  }
  if(used+2<=available&&!door&&(store||w>1.58||chapel))panel(trim,x,y,.078,h,.112);
  if(store&&level>1.95&&used+2<=available)panel(paint,x,y+h+.11,w+.31,.2,.14);
  if(historic&&!door&&used+2*(remaining+1)<=available)panel(0x403e3c,x,y+.7*h,w,.08,.115);
 }
}
