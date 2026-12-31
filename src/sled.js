function makeSled() {
  const T=THREE, tau=2*Math.PI, sin=Math.sin, cos=Math.cos, pow=Math.pow, signs=[-1,1];
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],
    cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a],unit=a=>mul(a,1/(Math.hypot(...a)||1)), mix=(a,b,t)=>add(a,mul(sub(b,a),t));
  const fill=(n,f)=>Array.from({length:n},(_,i)=>f(i)), signed=(v,p)=>Math.sign(v)*pow(Math.abs(v),p);
  const color=c=>[(c>>16)/255,((c>>8)&255)/255,(c&255)/255];
  const group=(parent,x=0,y=0,z=0)=>{const g=new T.Group();g.position.set(x,y,z);if(parent)parent.add(g);return g;};
  const root=group(), chassis=group(root), steering=group(chassis,0,.986,-.217), torso=group(chassis,0,.744,.256), head=group(torso,0,.682,-.122);
  const black=0x10151c, rubber=0x191e26, jet=0x242a33, fabric=0x303742, edge=0x47525f, steel=0x8191a0, silver=0xc6cdd1, bright=0xe2ebef, gray=0xabb3b3, charcoal=0x333a42,
      pop=0xec4923, popHi=0xff6330, popLo=0xb32e19, white=0xe7e9dd, optics=0x122d41;
  // Hard edges by default. All parts in a batch use a single material and draw call.
  class Batch {
    constructor(){this.p=[];this.n=[];this.c=[];}
    tri(c,a,b,d,na,nb,nd){
      const norm=na||unit(cross(sub(b,a),sub(d,a))), rgb=color(c);
      this.p.push(...a,...b,...d); this.n.push(...norm,...(nb||norm),...(nd||norm)); this.c.push(...rgb,...rgb,...rgb);
    }
    face(c,...p){for(let i=2;i<p.length;i++)this.tri(c,p[0],p[i-1],p[i]);}
    rings(c,r,smooth=false,cap=true){
      const q=r[0].length,m=r.length;
      let n;
      if(smooth)n=r.map((row,j)=>row.map((p,i)=>unit(cross(sub(row[(i+1)%q],row[(i+q-1)%q]),sub(r[Math.min(m-1,j+1)][i],r[Math.max(0,j-1)][i])))));
      for(let j=0;j<m-1;j++)for(let i=0;i<q;i++){
        const k=(i+1)%q,A=r[j],B=r[j+1],col=typeof c==='function'?c(j,i):c;
        if(smooth){
          this.tri(col,A[i],A[k],B[k],n[j][i],n[j][k],n[j+1][k]);
          this.tri(col,A[i],B[k],B[i],n[j][i],n[j+1][k],n[j+1][i]);
        } else this.face(col,A[i],A[k],B[k],B[i]);
      }
      if(cap)for(let j of [0,m-1])this.face(typeof c==='function'?c(Math.max(0,j-1),0):c,...(j?r[j]:r[j].slice().reverse()));
    }
    // Each section is [axis position, transverse centre, vertical/depth centre, half-width, half-height].
    loft(c,axis,rows,n=12,p=.7,smooth=true){
      this.rings(c,rows.map(([d,x,y,u,v])=>fill(n,i=>{
        const a=tau*i/n, h=signed(cos(a),p)*u, k=signed(sin(a),p)*v;
        return axis==='z'?[x+h,y+k,d]:axis==='x'?[d,y+k,x-h]:[x+h,d,y-k];
      })),smooth);
    }
    egg(c,[x,y,z],u,v,w,n=12,p=.84){
      this.loft(c,'y',[-1.51,-1.06,-.55,0,.55,1.06,1.51].map(t=>[y+v*signed(sin(t),p),x,z,u*pow(cos(t),p),w*pow(cos(t),p)]),n,p);
    }
    box(c,[x,y,z],a,b,d,tilt=0){
      this.rings(c,signs.map(k=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([i,j])=>[x+a*i*.5,y+(cos(tilt)*b*j-sin(tilt)*d*k)*.5,z+(sin(tilt)*b*j+cos(tilt)*d*k)*.5])));
    }
    rod(c,a,b,r,n=7,s=r){
      const ax=unit(sub(b,a)),u=unit(cross(ax,Math.abs(ax[1])>.9?[0,0,1]:[0,1,0])),v=cross(ax,u);
      this.rings(c,[a,b].map((pt,k)=>fill(n,i=>add(pt,mul(add(mul(u,cos(tau*i/n)),mul(v,sin(tau*i/n))),k?s:r)))));
    }
    pipe(c,pts,r,n=7){
      const tang=pts.map((p,i)=>unit(sub(pts[Math.min(pts.length-1,i+1)],pts[Math.max(0,i-1)])));
      let u=unit(cross(tang[0],Math.abs(tang[0][1])>.9?[0,0,1]:[0,1,0]));
      this.rings(c,pts.map((p,i)=>{const v=unit(cross(tang[i],u));u=cross(v,tang[i]);return fill(n,k=>add(p,mul(add(mul(u,cos(tau*k/n)),mul(v,sin(tau*k/n))),r)));}),true);
    }
    coil(c,a,b,r,h,turns){
      const ax=unit(sub(b,a)),u=unit(cross(ax,[1,0,0])),v=cross(ax,u),count=turns*7;
      this.pipe(c,fill(count+1,i=>add(mix(a,b,i/count),add(mul(u,r*cos(tau*i/7)),mul(v,r*sin(tau*i/7))))),h,5);
    }
    draw(parent,params={},unlit=false){
      const geo=new T.BufferGeometry();
      for(const [k,arr] of [['position',this.p],['color',this.c],['normal',this.n]])geo.setAttribute(k,new T.Float32BufferAttribute(arr,3));
      const material=new (unlit?T.MeshBasicMaterial:T.MeshStandardMaterial)({color:0xffffff,side:T.DoubleSide,vertexColors:true,...(unlit?{}:{metalness:.08,roughness:.65}),...params});
      const mesh=new T.Mesh(geo,material);mesh.castShadow=!params.transparent;mesh.receiveShadow=true;parent.add(mesh);return mesh;
    }
  }
  const body=new Batch(),metal=new Batch(),susp=new Batch(),glass=new Batch(),rider=new Batch(),jacket=new Batch(),helmet=new Batch(),hands=new Batch(), glow=new Batch(),tail=new Batch();
  const runner=[],arms=[],ties=[],rime=[];
  // Full linkage pivots are in sled coordinates. The anchors on the tunnel
  // and shock towers move with the chassis while the rails remain planted.
  function link(side,fixed,mobile,radius,spring=false){
    const b=new Batch(),len=Math.hypot(...sub(fixed,mobile));
    b.rod(spring?steel:black,[0,0,0],[0,len,0],radius,8);
    if(spring){
      b.rod(0xa3b3bc,[0,.56*len,0],[0,len,0],radius*1.87,10);
      b.rod(jet,[0,.07*len,0],[0,.65*len,0],radius*1.14,8);
      b.coil(0x353f49,[0,.11*len,0],[0,.76*len,0],radius*2.24,.007,7);
      for(let v of [.08,.76])b.rod(edge,[0,v*len,0],[0,(v+.048)*len,0],radius*2.59,10);
    }
    const part=b.draw(root,{metalness:.51,roughness:.44});
    ties.push({side,fixed,mobile,part,len});
  }
  // Track belt follows the ground path, curled around the drive and idler wheels.
  const belt=new Batch(),tread=new Batch(), returnRun=new Batch();
  const rz=1.166,fy=-.11,r=.126,cy=.162;
  for(let i=0;i<2;i++){
    const z=i?rz:fy, t=i?0:Math.PI;
    for(let j=0;j<14;j++){
      const a=t+Math.PI*(j+.5)/14;
      belt.box(rubber,[0,cy-r*cos(a),z+r*sin(a)],.381,.025,.032,-a);
    }
    for(let j=0;j<6;j++){
      const a=t+Math.PI*(j+.5)/6;
      belt.box(j%2?jet:rubber,[0,cy-(r+.020)*cos(a),z+(r+.020)*sin(a)],.378,.024,.022,-a);
    }
  }
  belt.box(rubber,[0,cy+r,(rz+fy)/2],.38,.022,rz-fy);
  belt.box(black,[0,cy-r,(rz+fy)/2],.38,.022,rz-fy);
  for(let j=0;j<20;j++){
    const z=fy+j*.064+.032;
    tread.box(j%2?rubber:jet,[0,.016,z],.381,.027,.023);
    returnRun.box(rubber,[0,.308,z],.38,.027,.023);
    for(let s of signs)tread.box(0x3e4550,[s*.17,.021,z+.005],.04,.02,.028);
  }
  belt.draw(root);const bottom=tread.draw(root),topBelt=returnRun.draw(root);
  for(let s of signs){
    const x=s*.16;
    susp.pipe(steel,[[x,.207,-.14],[x,.158,-.025],[x,.102,.15],[x,.085,.31],[x,.085,1.01],[x,.122,1.19]],.02,6);
    susp.rod(black,[x,.058,.27],[x,.058,1.10],.012,5);
    susp.pipe(silver,[[x,.163,-.08],[x,.119,.24],[x,.116,.77],[x,.162,1.06],[x,.162,1.21]],.014,5);
    for(let i=0;i<8;i++)susp.rod(steel,[x,.08,.19+i*.115],[x,.119,.22+i*.115],.009,4);
    for(let [z,y,size] of [[-.11,.16,.106],[.179,.122,.073],[.433,.121,.075],[.817,.128,.078],[rz,cy,.115],[.769,.311,.067]]){
      const axle=(c,x1,x2,rad,n=14)=>susp.rod(c,[s*x1,y,z],[s*x2,y,z],rad,n);
      axle(black,.125,.186,size);axle(charcoal,.186,.19,size*.8);axle(rubber,.19,.193,size*.67);
      axle(steel,.193,.198,size*.26,8);axle(silver,.198,.202,.01,6);
      for(let j=0;j<7;j++){
        const a=j*tau/7;
        susp.rod(edge,[s*.194,y+sin(a)*size*.25,z+cos(a)*size*.25],[s*.194,y+sin(a+.2)*size*.75,z+cos(a+.2)*size*.75],.004,4);
      }
    }
    link(0,[s*.108,.468,.46],[s*.108,.124,.21],.019);
    link(0,[s*.112,.448,.69],[s*.112,.136,.81],.018);
    link(0,[s*.106,.392,1.055],[s*.106,.132,.87],.013);
    link(0,[s*.065,.39,.811],[s*.065,.15,.49],.016,true);
  }
  susp.draw(root);
  // Suspension arms, steering links, springs, spindles and curled skis.
  for(let s of signs){
    const pivot=group(root,s*.54,0,-.88),ski=new Batch();runner.push(pivot);
    ski.loft((j,i)=>i<4?jet:rubber,'z',[[-.67,0,.17,.025,.015],[-.64,0,.139,.048,.018],[-.56,0,.08,.063,.024],[-.438,0,.038,.07,.024],[-.304,0,.025,.069,.021],[-.13,0,.023,.068,.019],[.23,0,.023,.069,.018],[.33,0,.04,.063,.019],[.375,0,.068,.053,.012]],8,.38,false);
    ski.box(black,[0,.049,.002],.068,.046,.33);
    ski.box(steel,[0,.009,-.043],.012,.015,.615);
    for(let d of signs)ski.pipe(black,[[d*.046,.07,-.514],[d*.046,.044,-.30],[d*.046,.045,.226],[d*.046,.065,.34]],.008,5);
    ski.pipe(black,[[0,.163,-.644],[0,.197,-.648],[0,.225,-.627],[0,.235,-.601],[0,.22,-.574],[0,.175,-.537],[0,.052,-.424]],.014);
    ski.rod(black,[-.047,.085,0],[.047,.085,0],.033);
    for(let d of signs){
      ski.pipe(silver,[[d*.022,.09,0],[d*.024,.125,-.012],[d*.027,.224,-.057],[d*.02,.267,-.035],[d*.015,.291,-.01]],.014,5);
      ski.pipe(steel,[[d*.022,.09,0],[d*.022,.216,.04],[d*.014,.289,-.01]],.013,5);
      ski.rod(edge,[d*.027,.195,-.046],[d*.027,.195,.037],.009,4);
      ski.rod(silver,[d*.047,.083,0],[d*.055,.083,0],.014,6);
    }
    for(const h of [.197,.285]){
      for(const z of [-1.034,-.58])link(s,[s*.163,h+.037,z],[s*.525,h,-.886],.014);
      ski.rod(steel,[-.038,h,-.006],[.038,h,-.006],.021,7);
      ski.rod(black,[-.043,h,-.006],[-.039,h,-.006],.013,6);
      ski.rod(black,[.039,h,-.006],[.043,h,-.006],.013,6);
    }
    for(let k=0;k<15;k++){
      const z=-.453+.045*k;
      ski.box(0x343d46,[0,.06,z],.055,.011,.01);
    }
    ski.draw(pivot);
    metal.rod(black,[s*.163,.23,-1.034],[s*.126,.369,-.968],.027,6);
    metal.rod(black,[s*.163,.23,-1.034],[s*.163,.336,-1.034],.018,7);
    link(s,[s*.188,.248,-.649],[s*.522,.237,-.846],.008);
    link(s,[s*.268,.589,-.766],[s*.506,.218,-.878],.018,true);
  }
  // Folded aluminium tunnel, running boards, grab rail and cargo rack.
  metal.loft((j,i)=>i===2||i===3?bright:silver,'z',[[-.38,0,.357,.24,.127],[-.05,0,.378,.225,.125],[.38,0,.409,.218,.11],[.94,0,.474,.218,.075],[1.38,0,.525,.218,.038],[1.419,0,.543,.208,.02]],8,.16,false);
  for(let s of signs){
    const x=s*.221;
    metal.pipe(bright,[[x,.498,-.08],[x,.524,.314],[x,.563,1.377]],.008,6);
    metal.pipe(steel,[[x,.258,-.08],[x,.304,.32],[x,.412,.91],[x,.49,1.36]],.009,6);
    for(let i=0;i<15;i++){
      const z=.038+.085*i;
      metal.rod(steel,[x-.007*s,.476+.045*z,z],[x+.002*s,.476+.045*z,z],.0045,6);
    }
    metal.box(silver,[s*.289,.295,.26],.139,.019,.689,-.136);
    metal.pipe(silver,[[s*.354,.24,-.118],[s*.355,.265,.007],[s*.354,.345,.588],[s*.233,.411,.913]],.017,6);
    for(let i=0;i<8;i++){
      const z=.045+i*.074,y=.277+.136*z;
      metal.box(steel,[s*.276,y,z],.079,.008,.034,-.136);
      for(let ix=0;ix<3;ix++)metal.box(bright,[s*(.236+ix*.044),y+.006,z-.024],.014,.01,.017,-.136);
    }
    body.box(0x8695a3,[s*.102,.559,1.065],.146,.012,.446,-.033);
    metal.rod(0xb2b5b7,[s*.062,.553,.835],[s*.062,.569,1.344],.007,5);
    body.rod(0x717e8d,[s*.13,.554,.845],[s*.13,.569,1.395],.007);
    body.rod(0xa5b4bf,[s*.024,.554,.816],[s*.024,.569,1.317],.012,6);
    body.box(steel,[s*.128,.573,1.219],.076,.007,.031,-.033);
    body.box(0xfb9a36,[s*.128,.578,1.225],.069,.004,.011,-.033);
    metal.rod(bright,[s*.136,.556,.845],[s*.136,.57,1.395],.006);
    body.box(black,[x,.538,1.226],.012,.033,.096);
    body.box(0xd21c16,[x+s*.007,.538,1.226],.006,.024,.082);
    body.pipe(black,[[s*.19,.542,.543],[s*.19,.574,.575],[s*.185,.703,.935],[s*.185,.706,1.237],[s*.18,.564,1.151]],.012);
    body.rod(black,[s*.187,.552,.637],[s*.187,.558,1.155],.010);
    body.rod(jet,[s*.186,.55,.744],[s*.186,.703,1.108],.009);
    body.rod(jet,[s*.186,.703,.866],[s*.186,.556,1.04],.009);
    body.pipe(black,[[s*.185,.623,.674],[s*.212,.741,.592],[s*.234,.759,.543],[s*.238,.759,.447],[s*.238,.723,.416],[s*.212,.553,.477]],.014);
    body.rod(jet,[s*.235,.752,.578],[s*.238,.756,.445],.025,10);
    body.pipe(black,[[s*.173,.666,.803],[s*.157,.713,.891],[s*.149,.744,.922],[s*.149,.866,.941]],.014);
    for(let z of [.56,1.154]){
      body.box(jet,[s*.184,.557+.027*(z-.56),z],.046,.018,.063);
      metal.rod(bright,[s*.184,.55+.027*(z-.56),z+.013],[s*.184,.568+.027*(z-.56),z+.013],.008,6);
    }
  }
  for(let z of [.942,1.102])body.rod(black,[-.182,.701,z],[.182,.701,z],.009);
  body.pipe(black,[[-.185,.703,1.2],[-.181,.703,1.236],[-.149,.703,1.258],[.148,.703,1.258],[.18,.703,1.236],[.185,.703,1.2]],.012);
  metal.pipe(silver,[[-.226,.546,1.118],[-.234,.551,1.446],[-.216,.551,1.493],[-.169,.551,1.512],[.169,.551,1.512],[.216,.551,1.493],[.234,.551,1.446],[.226,.546,1.118]],.016,10);
  // Rubber flap with raised moulding. Independent movement, attached along its top edge.
  const flapPivot=group(chassis,0,.545,1.407),flap=new Batch();
  flap.loft(j=>j===2?jet:rubber,'y',[[-.392,0,.02,.135,.012],[-.367,0,.016,.196,.013],[-.281,0,.004,.201,.018],[-.12,0,0,.207,.018],[-.054,0,0,.218,.018],[.008,0,0,.218,.029]],8,.28,false);
  for(let s of signs){
    flap.pipe(charcoal,[[s*.188,-.069,.016],[s*.164,-.284,.022],[s*.138,-.354,.033]],.005,5);
    flap.box(black,[s*.107,-.207,.02],.011,.116,.006);
  }
  flap.box(black,[0,-.152,.02],.294,.09,.008);
  flap.box(charcoal,[0,-.152,.026],.267,.059,.005);
  // Inset lettering follows the injection-moulded stamp on the flap.
  const glyphs={P:'111101111100100',O:'111101101101111',L:'100100100100111',A:'010101111101101',R:'110101110101101',I:'111010010010111',S:'111100111001111'};
  [...'POLARIS'].forEach((l,k)=>{[...glyphs[l]].forEach((bit,j)=>{if(bit==='1')flap.box(steel,[(k-3)*.033+(j%3-1)*.0085,-.152+(2-((j/3)|0))*.008,.03],.0087,.0082,.004);});});
  flap.draw(flapPivot); flapPivot.rotation.x=-.464;
  for(let i=-2;i<=2;i++)metal.rod(steel,[i*.085,.554,1.396],[i*.085,.574,1.396],.007,6);
  body.box(jet,[0,.59,1.346],.231,.061,.102,.28);
  body.box(black,[0,.592,1.394],.222,.069,.029,.28);
  body.box(0x8a131f,[0,.591,1.406],.213,.058,.021,.28);
  tail.box(0xe06466,[0,.591,1.421],.185,.04,.012,.28);
  for(let i=-5;i<=5;i++)tail.box(0xffffff,[i*.016,.591,1.43],.009,.023,.005,.28);
  const lamp=tail.draw(chassis,{color:0xff2518},true);
  // Powder lodges on the cargo rails, bumper, running boards and flap.
  // Each patch gains depth with snow thrown from the track.
  let fleck=1554;
  const frost=()=>((fleck=Math.imul(1664525,fleck)+1013904223>>>0)/4294967296);
  function crust(parent,y,rows){
    const mound=new Batch();
    for(const [x,z,w,d,count] of rows){
      for(let k=0;k<count;k++){
        const dx=x+(frost()-.5)*w,dz=z+(frost()-.5)*d,h=.003+frost()*.009;
        const r=.008+frost()*.021;
        const rim=fill(6,i=>[dx+cos(i*tau/6)*r,-.002,dz+sin(i*tau/6)*r*.75]);
        for(let i=0;i<6;i++)mound.tri(frost()>.5?0xdce7f0:0xd1dfec,[dx,h,dz],rim[i],rim[(i+1)%6]);
      }
    }
    const m=mound.draw(parent,{roughness:.97,metalness:0});
    m.position.y=y;rime.push(m);
  }
  crust(chassis,.714,[[0,1.256,.34,.007,23],[-.185,1.084,.007,.33,12],[.185,1.084,.007,.33,11]]);
  crust(chassis,.566,[[0,1.509,.308,.006,12],[-.224,1.378,.007,.18,10],[.224,1.378,.007,.18,9]]);
  for(const direction of signs){
    const pivot=runner[direction<0?0:1];
    crust(pivot,.047,[[direction*.042,-.13,.022,.39,11],[-direction*.046,.086,.018,.274,9]]);
  }
  // Rear lamp housing, fasteners and stitched pull strap on the passenger pad.
  for(const s of signs){
    body.rod(jet,[s*.104,.595,1.411],[s*.104,.595,1.424],.006,8);
    metal.rod(bright,[s*.104,.595,1.424],[s*.104,.595,1.426],.0037,6);
    body.pipe(0x5e666b,[[s*.178,.82,.981],[s*.168,.936,.986],[s*.126,.979,1.001],[s*.081,1.002,1.002],[0,1.003,1.002]],.002,5);
    for(let k=0;k<6;k++)body.rod(edge,[s*(.007+.012*k),.949,1.002],[s*(.013+.012*k),.949,1.002],.0015,4);
  }
  // Driver saddle, raised passenger saddle and upholstered backrest.
  body.loft((j,i)=>i<6?jet:rubber,'z',[[-.19,0,.596,.132,.108],[-.126,0,.615,.16,.137],[.046,0,.605,.154,.119],[.204,0,.604,.168,.095],[.32,0,.617,.181,.092],[.418,0,.628,.186,.141],[.523,0,.658,.19,.137],[.752,0,.677,.183,.112],[.817,0,.704,.143,.057]],12,.58);
  body.loft(rubber,'z',[[-.237,0,.516,.183,.136],[.08,0,.543,.178,.064],[.327,0,.548,.179,.061],[.566,0,.569,.16,.041]],10,.57);
  body.loft((j,i)=>i<6?jet:rubber,'x',[[-.208,.926,.834,.033,.041],[-.193,.938,.873,.047,.082],[-.148,.946,.927,.055,.094],[-.092,.946,.953,.056,.079],[.092,.946,.953,.056,.079],[.148,.946,.927,.055,.094],[.193,.938,.873,.047,.082],[.208,.926,.834,.033,.041]],12,.57);
  body.pipe(charcoal,[[-.202,.827,.929],[-.187,.936,.944],[-.132,1.008,.951],[-.083,1.032,.952],[.083,1.032,.952],[.132,1.008,.951],[.187,.936,.944],[.202,.827,.929]],.0045,5);
  for(let s of signs)body.pipe(charcoal,[[s*.143,.683,-.071],[s*.158,.677,.25],[s*.17,.71,.357],[s*.17,.752,.493],[s*.17,.748,.729]],.0035,5);
  // Nose, cowling and radiator louvers. Panel edges are built from cross sections.
  body.loft((j,i)=>i<6?jet:rubber,'z',[[-1.126,0,.457,.14,.059],[-1.023,0,.415,.213,.148],[-.747,0,.403,.239,.208],[-.537,0,.46,.328,.244],[-.243,0,.469,.322,.252],[-.059,0,.467,.254,.226],[.024,0,.44,.202,.161]],12,.65,false);
  body.loft((j,i)=>i>=2&&i<4?charcoal:jet,'z',[[-1.13,0,.511,.139,.029],[-.991,0,.548,.179,.078],[-.787,0,.631,.206,.129],[-.543,0,.726,.233,.164],[-.347,0,.789,.221,.138],[-.224,0,.747,.194,.126],[-.104,0,.651,.183,.095]],12,.66,false);
  metal.pipe(bright,[[-.243,.555,-.94],[-.203,.513,-1.1],[-.131,.502,-1.169],[0,.498,-1.19],[.131,.502,-1.169],[.203,.513,-1.1],[.243,.555,-.94]],.015,9);
  for(let s of signs){
    const f=(c,...pts)=>body.face(c,...pts.map(([x,y,z])=>[s*x,y,z]));
    const p=(c,...pts)=>body.pipe(c,pts.map(([x,y,z])=>[s*x,y,z]),.005,5);
    const a=[.147,.551,-1.09],b=[.229,.547,-1.046],c=[.324,.622,-.764],d=[.377,.61,-.581],e=[.373,.672,-.429],g=[.32,.81,-.333],h=[.225,.85,-.337],v=[.267,.738,-.564],j=[.224,.656,-.82];
    f(silver,a,b,c,j);f(silver,j,c,d,v);f(silver,d,e,g,v);f(bright,v,g,h);f(gray,v,h,[.159,.721,-.778],j);
    f(gray,b,c,[.297,.5,-.788],[.216,.439,-.997]);f(charcoal,[.216,.439,-.997],[.297,.5,-.788],[.227,.325,-.849]);
    f(0xfba927,[.238,.504,-.997],[.297,.554,-.837],[.296,.504,-.843]);
    f(0x969e9f,c,d,[.385,.397,-.582],[.32,.407,-.704]);
    f(gray,d,e,g,[.343,.713,-.148],[.382,.467,-.099],[.385,.397,-.582]);
    f(0x899293,[.385,.397,-.582],[.382,.467,-.099],[.277,.294,-.114],[.305,.264,-.431]);
    f(gray,[.385,.397,-.582],[.305,.264,-.431],[.257,.314,-.694],[.32,.407,-.704]);
    f(jet,[.343,.713,-.148],[.382,.467,-.099],[.277,.294,-.114],[.218,.279,.017],[.187,.67,-.062]);
    f(steel,h,g,[.343,.713,-.148],[.187,.67,-.062],[.178,.807,-.21]);
    f(jet,[.389,.618,-.412],[.367,.701,-.286],[.39,.519,-.134],[.399,.484,-.25]);
    for(let k=0;k<4;k++){
      const dz=k*.026;
      p(edge,[.385,.661-k*.009,-.324-dz],[.4,.519-k*.01,-.19-dz]);
    }
    f(charcoal,[.21,.576,-.996],[.253,.661,-.793],[.359,.739,-.452],[.343,.785,-.393],[.246,.697,-.786]);
    f(edge,[.235,.596,-.941],[.281,.632,-.808],[.267,.638,-.826],[.226,.604,-.952]);
    p(bright,[.305,.643,-.788],[.358,.704,-.579],[.371,.701,-.506]);
    f(silver,[.388,.397,-.562],[.393,.421,-.485],[.393,.633,-.353],[.386,.653,-.414]);
    f(edge,[.383,.396,-.562],[.39,.408,-.53],[.39,.628,-.392],[.384,.609,-.414]);
    const text=(word,size,base,up,forward,col)=>{
      [...word].forEach((letter,index)=>[...glyphs[letter]].forEach((bit,k)=>{
        if(bit==='0')return;
        const v=(u,w)=>add(base,add(mul(forward,(4*index+k%3+u)*size),mul(up,(4-Math.floor(k/3)+w)*size)));
        f(col,v(0,0),v(1.05,0),v(1.05,1.05),v(0,1.05));
      }));
    };
    text('POLARIS',.0082,s>0?[.396,.622,-.379]:[.396,.434,-.496],[0,.53,-.847],[0,-s*.847,-s*.53],0x313d49);
    f(0x3e4953,[.384,.684,-.421],[.399,.532,-.268],[.379,.515,-.146],[.373,.624,-.278]);
    for(let k=0;k<3;k++){
      const z=-.992+k*.106,y=.636+k*.069;
      f(black,[.052,y,z],[.157,y-.029,z],[.167,y-.008,z+.034],[.056,y+.026,z+.035]);
      p(edge,[.052,y+.004,z],[.156,y-.025,z]);
    }
    // Faceted headlight, reflector and mirror stalk.
    const lens=[[.022,.782,-.772],[.183,.85,-.634],[.197,.907,-.545],[.047,.846,-.711]];
    f(black,[0,.752,-.78],[.217,.786,-.658],[.218,.937,-.507],[0,.894,-.706]);
    f(steel,[0,.773,-.789],[.197,.835,-.641],[.207,.921,-.527],[0,.855,-.731]);
    glow.face(0xeaf8ff,...lens.map(([x,y,z])=>[s*x,y,z-.028]));
    p(bright,[.03,.819,-.775],[.18,.882,-.624]);
    body.rod(rubber,[s*.219,.786,-.353],[s*.341,.924,-.256],.018);
    body.egg(rubber,[s*.37,.929,-.267],.083,.049,.036,10);
    metal.egg(0xa7c0cf,[s*.37,.931,-.241],.072,.039,.014,10);
  }
  metal.rod(black,[-.163,.231,-1.032],[.163,.231,-1.032],.021,7);
  body.pipe(edge,[[0,.54,-1.115],[0,.601,-1.032],[0,.694,-.907],[0,.791,-.75]],.013,7);
  body.egg(0x0e2c51,[0,.585,-1.072],.032,.014,.025,10);
  metal.rod(silver,[-.021,.591,-1.087],[.021,.591,-1.087],.0035,4);
  body.loft(j=>j<1?charcoal:rubber,'z',[[-.742,0,.851,.026,.037],[-.512,0,.86,.195,.116],[-.315,0,.841,.161,.092]],12,.69,false);
  // Clear formed touring windscreen with rubber edge trim and highlights.
  for(let s of signs){
    const rim=[[0,1.37,-.442],[.137,1.352,-.399],[.218,1.322,-.34],[.235,1.312,-.322],[.247,1.191,-.291],[.263,1.174,-.272],[.41,1.133,-.203],[.418,1.107,-.196],[.274,.945,-.292],[.208,.877,-.363],[.12,.857,-.541],[0,.836,-.68]].map(([x,y,z])=>[s*x,y,z]);
    body.pipe(jet,rim,.006,6);
    const center=[s*.136,1.079,-.531];
    for(let i=0;i<rim.length-1;i++)glass.face(i===2||i===4||i===6?0xe5effc:0x8eacc0,center,rim[i],rim[i+1]);
    glass.face(0xa6bbce,center,rim[rim.length-1],rim[0]);
    glass.pipe(bright,[[s*.187,1.304,-.383],[s*.208,1.174,-.424],[s*.198,1.15,-.442]],.003,4);
  }
  body.box(black,[0,.901,-.38],.208,.11,.059,.48);
  body.box(steel,[0,.904,-.351],.155,.072,.005,.48);
  body.box(optics,[0,.907,-.346],.137,.058,.006,.48);
  body.rod(rubber,[0,.702,-.302],[0,.981,-.219],.039);
  hands.box(black,[0,0,0],.134,.052,.064);
  hands.box(edge,[0,.016,.03],.11,.027,.009);
  for(let s of signs){
    hands.pipe(black,[[0,0,0],[s*.105,0,-.01],[s*.156,.081,.014],[s*.219,.099,.021],[s*.392,.099,.061]],.014);
    hands.rod(rubber,[s*.243,.099,.024],[s*.39,.1,.06],.022);
    hands.box(black,[s*.226,.103,.027],.066,.068,.069);
    hands.box(s>0?0xd8251a:0x616f7c,[s*.226,.139,.033],.036,.018,.026);
    hands.pipe(jet,[[s*.216,.119,.006],[s*.236,.099,-.045],[s*.396,.092,-.021]],.008);
    hands.pipe(black,[[s*.215,.083,.022],[s*.11,-.056,.02],[s*.038,-.083,-.028],[0,-.201,-.028]],.006);
    hands.egg(rubber,[s*.313,.116,.048],.064,.043,.048);
    hands.egg(fabric,[s*.313,.14,.062],.052,.026,.047,10);
    for(let k=0;k<4;k++)hands.egg(jet,[s*(.275+.025*k),.105,.007+.005*k],.013,.037,.017,8);
    hands.egg(black,[s*.268,.084,.076],.024,.023,.04,9);
    hands.rod(pop,[s*.278,.162,.05],[s*.343,.164,.059],.005,5);
  }
  body.draw(chassis);metal.draw(chassis,{metalness:.76,roughness:.32});glass.draw(chassis,{transparent:true,opacity:.23,depthWrite:false,roughness:.14});
  glow.draw(chassis,{},true);hands.draw(steering);
  // Insulated bib, jacket and boots.
  rider.egg(rubber,[0,.76,.249],.199,.118,.157);
  for(let s of signs){
    rider.loft((j,i)=>j===0||j===1?rubber:(i===0||i===5?jet:fabric),'z',[
      [-.134,.255*s,.625,.049,.062],[-.108,.257*s,.63,.083,.098],[-.056,.254*s,.638,.096,.112],[.022,.244*s,.66,.093,.11],[.099,.211*s,.709,.103,.111],[.179,.177*s,.746,.104,.118],[.28,.119*s,.76,.101,.108],[.352,.106*s,.76,.078,.085]],10,.72);
    rider.loft(j=>j===0||j===4?rubber:jet,'y',[[.339,s*.271,.103,.065,.074],[.425,s*.27,.088,.082,.083],[.483,s*.267,.049,.087,.082],[.505,s*.261,.045,.092,.085],[.544,s*.26,.012,.094,.086],[.59,s*.259,-.03,.092,.095],[.66,s*.25,-.044,.092,.098]],10);
    rider.loft(j=>j===0?black:rubber,'y',[[.286,s*.276,.03,.065,.137],[.316,s*.276,.03,.073,.143],[.352,s*.276,.036,.071,.136],[.386,s*.276,.082,.065,.079],[.428,s*.275,.078,.069,.076]],10,.42);
    rider.rod(edge,[s*.33,.377,.016],[s*.331,.389,.138],.01);
    rider.pipe(steel,[[s*.338,.548,.018],[s*.348,.621,-.036],[s*.331,.699,.002]],.006,5);
    rider.pipe(pop,[[s*.333,.572,.004],[s*.341,.649,-.021],[s*.324,.691,.026]],.008,5);
  }
  rider.draw(chassis);
  const sections=[
    [.008,0,.002,.17,.13],[.032,0,.003,.199,.147],[.072,0,.005,.207,.146],[.085,0,-.003,.196,.143],
    [.107,0,.003,.204,.145],[.157,0,-.011,.19,.145],[.196,0,-.009,.198,.142],[.207,0,-.009,.195,.141],
    [.254,0,-.023,.191,.137],[.313,0,-.037,.206,.139],[.377,0,-.06,.224,.145],[.426,0,-.073,.246,.154],
    [.482,0,-.085,.253,.146],[.526,0,-.091,.241,.136],[.558,0,-.093,.179,.115],[.57,0,-.093,.102,.094]];
  jacket.loft((j,i)=>{
    if(j===0)return black;
    if(j>=14)return rubber;
    if(j>=10)return i===0||i===7?popLo:pop;
    if(j===9)return jet;
    if(i===0||i===7||i===8||i===15)return j>4?rubber:black;
    return j===3||j===6?rubber:jet;
  },'y',sections,16,.76);
  // Reflective stripes, contrast side inserts, jacket hem adjustment, shoulder yoke.
  for(let s of signs){
    const half=(c,...pts)=>jacket.face(c,...pts.map(([x,y,z])=>[s*x,y,z]));
    const trim=(c,r,...pts)=>jacket.pipe(c,pts.map(([x,y,z])=>[s*x,y,z]),r,5);
    half(popLo,[.202,.441,.035],[.167,.393,.06],[.103,.285,.095],[.147,.293,.073]);
    half(pop,[.102,.286,.098],[.075,.322,.106],[.138,.405,.08],[.178,.406,.058]);
    half(pop,[.107,.297,.1],[0,.343,.111],[0,.388,.09],[.124,.365,.08]);
    half(popHi,[.101,.3,.103],[0,.346,.113],[0,.363,.106],[.116,.317,.1]);
    trim(white,.0065,[.195,.393,.031],[.143,.361,.078],[.104,.329,.101],[.002,.371,.102]);
    trim(edge,.0036,[.138,.109,.095],[.113,.23,.112],[.111,.282,.105]);
    trim(black,.005,[.195,.066,.058],[.123,.06,.13],[.001,.059,.153]);
    trim(black,.006,[.107,.535,.022],[.167,.513,.021],[.213,.485,.003]);
    trim(edge,.002,[.107,.544,.024],[.16,.523,.017],[.201,.497,.005]);
    jacket.box(black,[s*.18,.118,.065],.039,.027,.024);
  }
  jacket.pipe(black,[[0,.084,-.153],[0,.196,-.155],[0,.32,-.186],[0,.407,-.228],[0,.48,-.236],[0,.55,-.223]],.008,6);
  jacket.box(steel,[0,.443,-.235],.017,.033,.012,-.14);
  for(let s of signs){
    jacket.rod(white,[s*.028,.38,-.211],[s*.146,.412,-.202],.005,5);
    jacket.pipe(rubber,[[s*.038,.367,-.213],[s*.117,.388,-.21],[s*.179,.406,-.182]],.006,5);
  }
  jacket.loft(j=>j===2?black:jet,'y',[[.452,0,-.029,.137,.13],[.496,0,-.023,.161,.125],[.523,0,-.034,.167,.127],[.529,0,-.045,.155,.134],[.55,0,-.056,.166,.135],[.571,0,-.082,.143,.129],[.578,0,-.101,.122,.104]],14,.81);
  jacket.egg(rubber,[0,.564,-.107],.106,.117,.103);
  jacket.draw(torso);
  // Helmet shell and trim, vented chin, reflective visor, peak and rear extractor.
  helmet.loft((j,i)=>{
    if(j<2)return black;
    if(j===2)return steel;
    if(j===3||j===4)return rubber;
    if(j===5)return i>9?popLo:jet;
    if(j===6)return i>9?pop:jet;
    return i===4||i===5||i===14||i===15?jet:0x364350;
  },'y',[[-.129,0,-.045,.083,.122],[-.119,0,-.027,.105,.141],[-.102,0,-.023,.124,.153],[-.094,0,-.017,.126,.154],[-.052,0,-.005,.135,.151],[-.023,0,.001,.139,.155],[.01,0,.003,.14,.154],[.052,0,.003,.137,.15],[.095,0,.006,.125,.138],[.13,0,.007,.099,.113],[.153,0,.011,.064,.082],[.163,0,.009,.028,.043]],20,.88);
  for(let s of signs){
    const patch=(c,...pts)=>helmet.face(c,...pts.map(([x,y,z])=>[s*x,y,z]));
    const line=(c,r,...pts)=>helmet.pipe(c,pts.map(([x,y,z])=>[s*x,y,z]),r,5);
    patch(black,[.017,.068,.159],[.069,.067,.15],[.095,.088,.113],[.056,.109,.138]);
    patch(black,[.016,.071,.16],[.065,.07,.152],[.048,.096,.149],[.026,.092,.15]);
    line(white,.004,[0,.019,.161],[.068,.03,.148],[.107,.058,.107],[.132,.055,.051]);
    line(popHi,.005,[.034,.16,.06],[.057,.138,.096],[.075,.121,.1],[.098,.099,.095],[.129,.067,.056],[.128,.041,-.076]);
    line(edge,.003,[.112,-.071,.084],[.092,-.063,.118],[.055,-.058,.139],[0,-.06,.149]);
    line(black,.01,[0,.077,-.129],[.112,.057,-.101],[.139,.029,-.028],[.122,-.051,-.106],[.063,-.064,-.16],[0,-.061,-.17]);
    patch(optics,[0,.074,-.151],[.111,.059,-.114],[.12,-.048,-.116],[0,-.055,-.18]);
    patch(0x345c71,[.111,.06,-.114],[.144,.021,-.034],[.142,-.018,-.046],[.119,-.048,-.116]);
    patch(0x7799a7,[.003,.06,-.16],[.097,.051,-.126],[.121,.03,-.1],[.055,.048,-.153]);
    patch(0x3a6177,[.0,.051,-.162],[.079,.042,-.143],[.108,.002,-.126],[.0,.013,-.178]);
    patch(0x678da1,[.003,.038,-.167],[.065,.032,-.15],[.094,.012,-.136],[.03,.019,-.169]);
    patch(0x24323e,[0,-.128,-.19],[.101,-.093,-.126],[.122,-.041,-.11],[.055,-.036,-.169],[0,-.032,-.192]);
    patch(black,[0,-.103,-.198],[.069,-.089,-.158],[.076,-.059,-.164],[0,-.067,-.198]);
    line(pop,.004,[.003,-.116,-.197],[.077,-.095,-.155],[.129,-.055,-.077]);
    patch(jet,[.127,.073,-.042],[.102,.092,-.19],[.056,.092,-.214],[0,.102,-.222],[0,.127,-.078]);
    patch(white,[.103,.094,-.19],[.075,.094,-.203],[.055,.117,-.12],[.084,.108,-.114]);
    helmet.rod(black,[s*.127,.022,-.016],[s*.147,.022,-.016],.029,10);
    helmet.rod(steel,[s*.147,.022,-.016],[s*.151,.022,-.016],.012,7);
  }
  helmet.box(black,[0,-.044,.151],.079,.043,.011,-.18);
  helmet.box(white,[0,-.044,.158],.052,.018,.004,-.18);
  helmet.draw(head,{metalness:.17,roughness:.31});
  for(let s of signs){
    const upper=new Batch(),lower=new Batch();
    upper.loft(j=>[popLo,pop,pop,pop,popHi,pop,white,jet,jet,rubber][j],'y',[
      [-.19,0,0,.041,.043],[-.106,0,0,.082,.082],[.04,0,0,.098,.103],[.22,0,0,.095,.099],[.31,0,0,.096,.09],[.49,0,0,.082,.086],[.54,0,0,.084,.088],[.59,0,0,.086,.09],[.76,0,0,.077,.079],[.9,0,0,.084,.082],[1.047,0,0,.073,.07]],12,.85);
    lower.loft(j=>[rubber,jet,fabric,jet,rubber,pop,rubber,jet,rubber][j],'y',[
      [-.18,0,0,.046,.044],[-.069,0,0,.079,.08],[.12,0,0,.083,.082],[.265,0,0,.085,.078],[.35,0,0,.075,.072],[.54,0,0,.077,.07],[.60,0,0,.072,.068],[.7,0,0,.068,.065],[.77,0,0,.064,.06],[.969,0,0,.048,.047]],12,.85);
    arms.push({s,u:upper.draw(chassis),l:lower.draw(chassis)});
  }
  function align(o,a,b){
    const d=sub(b,a),len=Math.hypot(...d)||1;
    o.position.set(...a);o.scale.y=len;
    o.rotation.z=-Math.asin(Math.max(-1,Math.min(1,d[0]/len)));o.rotation.x=Math.atan2(d[2],d[1]);
  }
  let lastTime=0,phase=0,lastBrake=false;
  lamp.material.color.setHex(0xff3629);
  let setDisplay;
  function installExtras(){
    const dash=group(chassis,0,1.046,-.384),frame=new Batch(),trim=new Batch(),gear=new Batch();
    dash.rotation.x=-.55;
    frame.box(rubber,[0,-.035,-.029],.18,.136,.047);
    frame.box(black,[0,0,0],.205,.099,.032);
    frame.box(edge,[0,.001,.016],.178,.084,.004);
    frame.box(0x0b191f,[0,.001,.019],.17,.077,.003);
    frame.box(jet,[0,.05,-.001],.206,.009,.059);
    for(const s of signs){
      for(const m of signs)frame.rod(steel,[s*.095,m*.037,.014],[s*.095,m*.037,.019],.0035,6);
      frame.rod(black,[s*.094,.047,0],[s*.059,-.157,-.052],.009);
      gear.rod(gray,[s*.045,.017,.032],[s*.045,.017,.038],.006,6);
      gear.rod(jet,[s*.045,.017,.038],[s*.045,.017,.039],.003,6);
      const x=s*.226;
      for(let k=0;k<5;k++)gear.rod(edge,[x-.015,.118-.006*k,.062],[x+.015,.118-.006*k,.062],.0012,5);
      for(let k=0;k<4;k++)gear.pipe(0x49505a,[[s*(.276+k*.022),.15,.089],[s*(.288+k*.022),.158,.078],[s*(.292+k*.022),.162,.062]],.0022,5);
      gear.rod(steel,[s*.247,.128,.059],[s*.247,.128,.064],.0035,6);
      gear.pipe(jet,[[s*.2,.09,.057],[s*.122,.053,.037],[s*.086,-.053,.062],[s*.037,-.14,-.052]],.004);
    }
    gear.draw(steering);
    frame.draw(dash);
    for(let k=0;k<19;k++)trim.box(k<15?0x67949e:pop,[-.072+.008*k,.032,.021],.006,.004,.001);
    const icy=0xb3eff6;
    ['101101110101101','1000111011101011010110001','001001010010100','101101111101101'].forEach((str,j)=>{
      let w=str.length/5;
      for(let k=0;k<str.length;k++)if(str[k]==='1')trim.box(icy,[.031+[0,4,10,14][j]*.0028+(k%w)*.0028,.004-Math.floor(k/w)*.0028,.021],.0027,.0027,.001);
    });
    trim.draw(dash,{},true);
    const nums=fill(3,j=>fill(10,k=>{
      const glyph=new Batch();
      const code=[63,6,91,79,102,109,125,7,127,111][k];
      [[0,1],[1,.5],[1,-.5],[0,-1],[-1,-.5],[-1,.5],[0,0]].forEach(([x,y],bit)=>{
        if(code&(1<<bit))glyph.box(icy,[-.06+.032*j+x*.011,.022*y-.003,.021],x?.004:.019,x?.018:.004,.001);
      });
      return glyph.draw(dash,{},true)
    }));
    const gauge=group(dash,-.075,.032,.023),bar=new Batch(),rev=new Batch();
    bar.box(0xb5f3ff,[.075,0,0],.15,.004,.001);
    bar.draw(gauge,{},true);
    for(let k=0;k<15;k++)if('110101110101101'[k]==='1')rev.box(popHi,[.048+.004*(k%3),.024-.004*Math.floor(k/3),.023],.0039,.0039,.001);
    const reverseLamp=rev.draw(dash,{},true);
    setDisplay=(speed,rpm=1400)=>{
      reverseLamp.visible=speed<-.1;
      gauge.scale.x=Math.max(.01,Math.min(1,rpm/8250));
      let str=String(Math.min(999,Math.round(Math.abs(speed)*3.6))).padStart(3,' ');
      nums.forEach((row,k)=>row.forEach((m,c)=>m.visible=str[k]===String(c)));
    };
    setDisplay(0);
  }

  function update(steer=0,lean=0,speed=0,time=0,throttle=0,brake=0,state={}){
    const v=Math.min(1,Math.abs(speed)*.036), angle=-steer*(.414-.20*v),dt=Math.max(0,Math.min(.08,time-lastTime));
    lastTime=time;
    phase=(phase+(state.spin??speed)*dt)%0.064;bottom.position.z=phase;topBelt.position.z=-phase;
    steering.rotation.y=angle;setDisplay?.(speed,state.rpm);
    const pitchBody=state.bodyPitch||0,rollBody=state.bodyRoll||0;
    const vibrate=(.71*sin(time*41)+.29*sin(time*53.3))*(.00057+.00048*throttle);
    const bounce=(state.heave||0)+vibrate;
    chassis.position.y=bounce;
    chassis.rotation.x=pitchBody;
    chassis.rotation.z=rollBody;
    const cy=cos(pitchBody),sy=sin(pitchBody),cr=cos(rollBody),sr=sin(rollBody);
    for(let k=0;k<2;k++){
      const side=2*k-1, ski=runner[k];
      ski.rotation.y=angle*(1+side*steer*.076);
      ski.position.y=(k?state.rightSki:state.leftSki)||0;
      ski.rotation.x=(k?state.rightTip:state.leftTip)||0;
    }
    for(let {part,fixed,mobile,len,side} of ties){
      const [x,y,z]=fixed,ry=x*sr+y*cr;
      const hi=[x*cr-y*sr,bounce+ry*cy-z*sy,ry*sy+z*cy];
      const lo=side?add(mobile,[0,runner[side>0?1:0].position.y,0]):mobile;
      align(part,lo,hi);
      part.scale.y/=len;
    }
    for(const m of rime)m.scale.y=.21+1.93*(state.buildup||0);
    const rebound=state.rebound||0,brace=state.brace||0;
    const flex=.023*sin(time*19)+.014*sin(time*32.73)+.016*sin(time*8.52);
    flapPivot.rotation.x=-.464-v*.127+v*flex-(state.spinSlip||0)*.009+rebound*.107;
    if((brake>.08)!==lastBrake){lastBrake=brake>.08;lamp.material.color.setHex(lastBrake?0xffc1a6:0xff3629);}
    // Keep the hips planted and allow the shoulders to wind up against
    // the bars. Three.js Euler order XYZ rotates the local shoulder offset
    // around Z, then Y, then X. Recompute both arm chains from those points.
    const twist=state.shoulder??lean;
    const shift=state.counterweight??lean;
    const look=state.gaze??steer;
    const breath=.0065*sin(time*1.65)+.004*sin(time*2.04);
    const pitch=-.024-.102*v-.035*throttle-.062*brace-.48*pitchBody-breath+.035*rebound;
    const roll=-.163*shift-.146*twist-.52*rollBody;
    const yaw=-.155*twist;
    torso.position.x=.051*shift;
    torso.position.y=.744-.29*bounce+.016*(state.rough||0)-.019*rebound;
    torso.position.z=.256-.024*brace-.016*Math.abs(shift);
    torso.rotation.x=pitch;torso.rotation.y=yaw;torso.rotation.z=roll;
    head.rotation.y=-.305*look+.026*sin(time*1.22)*(1-v);
    head.rotation.z=-roll*.58-.41*rollBody;
    head.rotation.x=-pitch*.69-.018*brace+.021*sin(time*2.8)-.024*rebound;
    for(let {s,u,l} of arms){
      const x=s*.205,y=.479,z=-.081,rx=x*cos(roll)-y*sin(roll),ry=x*sin(roll)+y*cos(roll);
      const hx=rx*cos(yaw)+z*sin(yaw),hz=z*cos(yaw)-rx*sin(yaw);
      const sh=[torso.position.x+hx,torso.position.y+ry*cos(pitch)-hz*sin(pitch),torso.position.z+ry*sin(pitch)+hz*cos(pitch)];
      const hand=[s*.312*cos(angle)+.064*sin(angle),1.114,-.217-s*.312*sin(angle)+.064*cos(angle)];
      const out=state.elbow||0;
      const delta=sub(hand,sh),d=unit(delta),bend=unit(cross(d,cross([s*(.62+.24*out),-.69+.27*out-.13*s*twist,.61+.07*s*twist],d)));
      const ext=Math.sqrt(Math.max(.003,.294*.294-.25*Math.pow(Math.hypot(...delta),2)));
      const elbow=add(mix(sh,hand,.5),mul(bend,ext));
      align(u,sh,elbow);align(l,elbow,hand);
    }
  }
  update();
  return {root,update,torso,installExtras};
}

