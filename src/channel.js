// Geodetic origin at the original dam station. Horizontal axes east and south.
const scale=1,STEP=SURVEY.step,START=62,END=12910;
function llPoint(lat,lon){return {x:(lon+96.939653)*71500, z:(50.084329-lat)*111230}}
function geoPoint(x,z){return {lat:50.084329-z/111230,lon:x/71500-96.939653}}
function from(p,off,h=0,d=0){return [p.x+p.cx*off+p.cz*d,h,p.z+p.cz*off-p.cx*d]}
function islandAt(s){return null}
function makeRiver(){
 const line=SURVEY.rows.map(([x,z,l,r],i)=>({s:i*STEP,x,z,l,r})),last=line.length-1;
 for(let i=0;i<=last;i++){
  let a=line[max(0,i-1)],b=line[min(last,i+1)];
  line[i].yaw=atan2(b.x-a.x,a.z-b.z)
 }
 function at(s){
  let i=clamp(floor(s/STEP),0,last-1),u=s/STEP-i,a=line[i],b=line[i+1],q=clamp(u),yaw=a.yaw+angle(b.yaw-a.yaw)*q;
  return {s,x:lerp(a.x,b.x,u),z:lerp(a.z,b.z,u),yaw,l:lerp(a.l,b.l,q),r:lerp(a.r,b.r,q),cx:cos(yaw),cz:sin(yaw),lc:460,rc:460}
 }
 function nearest(x,z,s){
  const mid=round(s/STEP),has=Number.isFinite(s);
  let best=Infinity,ss=0;
  for(let i=has?clamp(mid-17,0,last-1):0;i<(has?clamp(mid+18,1,last):last);i++){
   let a=line[i],b=line[i+1],dx=b.x-a.x,dz=b.z-a.z,dd=dx*dx+dz*dz;
   let t=clamp(((x-a.x)*dx+(z-a.z)*dz)/dd,i===0&&has?-80:0,i===last-1&&has?80:1);
   let xx=x-a.x-dx*t,zz=z-a.z-dz*t;
   if(xx*xx+zz*zz<best){best=xx*xx+zz*zz;ss=(i+t)*STEP}
  }
  let p=at(ss);p.offset=(x-p.x)*p.cx+(z-p.z)*p.cz;return p
 }
 function toS(lat,lon){let pt=llPoint(lat,lon);return nearest(pt.x,pt.z).s}
 return {at,line,nearest,toS}
}
const river=makeRiver();
const bridges=[{name:'St. Andrews Lock and Dam',lat:50.084351,lon:-96.939303,yaw:-.1076,w:240.1},{name:'Selkirk Lift Bridge',lat:50.14143695,lon:-96.86925555,yaw:.8010,w:196}];
for(const b of bridges)Object.assign(b,llPoint(b.lat,b.lon),{s:river.toS(b.lat,b.lon)});
bridges[0].s=0;
const facilities=[
 ['cats','Red River Cats launch',50.0892031,-96.9386465,7.8,35],
 ['wharf','Selkirk Waterfront',50.14328,-96.86779,14.5,73.62],
 ['drydock','Selkirk Dry Dock',50.145391,-96.86424,12,24],
 ['park','Selkirk Park Boat Launch',50.1495886,-96.8561983,12,40]
].map(([kind,name,lat,lon,width,front])=>{
 const s=river.toS(lat,lon),p=river.at(s),shore=t=>{const q=river.at(t);return from(q,-q.l)};
 const [x,,z]=shore(s),a=shore(s-front*.48),b=shore(s+front*.48),yaw=atan2(b[0]-a[0],a[2]-b[2]);
 return {kind,name,s,x,z,width,front,yaw,...geoPoint(x,z)}
});
function surveyHeight(s,side,inland){
 const offsets=SURVEY.offsets,d=clamp(inland,0,offsets[offsets.length-1]),n=offsets.length;
 const f=clamp(s/STEP,0,SURVEY.rows.length-1),a=min(floor(f),SURVEY.rows.length-2);
 let i=0;while(i<n-2&&offsets[i+1]<d)i++;
 const j=4+(side>0?n:0)+i,u=(d-offsets[i])/(offsets[i+1]-offsets[i]);
 const A=SURVEY.rows[a],B=SURVEY.rows[a+1];
 let h=lerp(lerp(A[j],A[j+1],u),lerp(B[j],B[j+1],u),f-a);
 if(side<0&&d<48)for(const r of facilities){
  if(abs(s-r.s)>r.front+24)continue;
  const p=river.at(s),x=p.x-p.cx*(p.l+d)-r.x,z=p.z-p.cz*(p.l+d)-r.z;
  const v=x*sin(r.yaw)-z*cos(r.yaw),w=-x*cos(r.yaw)-z*sin(r.yaw);
  if(r.kind==='wharf'){
   h=lerp(h,1.76*smooth(-.04,1.5,d),smooth(43,35,abs(v))*smooth(23,12,w))
  }else{
   const blend=smooth(r.front*.5+6,r.front*.5,abs(v))*smooth(39,26,w);
   h=lerp(h,max(0,min(w,26)*3.4/26-.055),blend)
  }
 }
 return max(0,h)
}
function surveyGround(s,x,z){
 const p=river.at(s),off=(x-p.x)*p.cx+(z-p.z)*p.cz;
 return surveyHeight(s,off<0?-1:1,abs(off)-(off<0?p.l:p.r))
}
const churches=[
 {name:'Little Britain United Church',lat:50.102755,lon:-96.939838,style:0},
 {name:'St. Clement’s Anglican Church',lat:50.125156,lon:-96.895104,style:1}
];
const museum={name:'Marine Museum of Manitoba',lat:50.146362,lon:-96.864964};
const fortCentre={name:'Lower Fort Garry',lat:50.11213014,lon:-96.93164055};
for(const b of [...churches,museum,fortCentre])Object.assign(b,llPoint(b.lat,b.lon),{s:river.toS(b.lat,b.lon)});
const marks=[['Lockport',START],['Little Britain',churches[0].s],['Lower Fort Garry',fortCentre.s],['St. Clements',churches[1].s],['Selkirk',9620],['Lift bridge',bridges[1].s],['Selkirk Park',END]];
const bankNames=[{s:0,name:'Lockport'},{s:540,name:'Red River Cats'},{s:863,name:'Floodway outlet'},{s:1150,name:'St. Andrews'},{s:1990,name:'Little Britain'},{s:2930,name:'Lower Fort Garry'},{s:3630,name:'St. Andrews'},{s:6260,name:'St. Clements'},{s:6600,name:'Thomas Bunn House'},{s:6940,name:'South Selkirk'},{s:7840,name:'Selkirk'},{s:9200,name:'Golf course bend'},{s:10910,name:'Selkirk'},{s:11440,name:'Lift bridge'},{s:11570,name:'Selkirk Waterfront'},{s:11950,name:'Dry dock'},{s:12120,name:'Selkirk Park'}];
function skipFeature(kind,s,x,z){
 if(kind==='tree'&&hypot(x-3601.67,z+4479.34)<11)return true;
 if(kind==='building')return hypot(x-474.56,z+3082.51)<2||churches.some(b=>hypot(x-b.x,z-b.z)<5);
 if(abs(s-bridges[1].s)<38){
  const b=bridges[1];
  if(abs((x-b.x)*sin(b.yaw)-(z-b.z)*cos(b.yaw))<7.2)return true
 }
 if(s<42&&abs(z+.108*x)<12)return true;
 if(hypot(x-museum.x,z-museum.z)<26)return true;
 for(const r of facilities)if(abs(r.s-s)<70){
  const v=(x-r.x)*sin(r.yaw)-(z-r.z)*cos(r.yaw),w=-(x-r.x)*cos(r.yaw)-(z-r.z)*sin(r.yaw);
  if(abs(v)<r.front*.5+1.3&&w<(r.kind==='wharf'?16:27)&&w> -6)return true
 }
 return false
}

