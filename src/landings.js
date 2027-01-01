/* Winter shore installations. Local x inland, y up, z downstream, dimensions in metres.
   The landing types are documented. Building finishes, lot arrangements, snow, rails
   and equipment are visual interpretations. Floating docks are out for winter.
   https://redrivercats.com/about-us/
   https://www.redrivernorthtourism.com/red-river-cats
   https://campground.myselkirk.ca/boat-launch/
   https://mhs.mb.ca/docs/sites/selkirkdrydock.shtml
   https://redrivernorthheritage.com/wp-content/uploads/2020/05/Red_River_Heritage_North_Treasures_May-2020.pdf#page=46
*/
function makeRamp(kind,width,length){
  const dry=kind==='drydock',cats=kind==='cats'||kind==='rrc';
  const W=width||(dry?12:cats?7.8:12),D=length||(dry?24:46);
  const e=W/2,sides=[-1,1],snow=0xedf1fa,white=0xf9fafb,blue=0x1b587d,iron=0x44515a;
  const steel=0x798589,black=0x242930,rust=0x8e4b32,cream=0xf6e9d1,amber=0xe8ad37;
  const P=[],N=[],C=[],add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]);
  const mul=(a,k)=>a.map(v=>v*k),unit=a=>mul(a,1/(Math.hypot(...a)||1));
  const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
  function tri(c,p,q,r){
    const n=unit(cross(sub(q,p),sub(r,p)));
    if(!n.some(Boolean))return;
    P.push(...p,...q,...r);N.push(...n,...n,...n);
    const col=[((c>>16)&255)/255+2*solidFinish(c,n[1],'landing'),((c>>8)&255)/255,(c&255)/255];
    C.push(...col,...col,...col);
  }
  function quad(c,p,q,r,s){tri(c,p,q,r);tri(c,p,r,s)}
  function hull(c,a,b,top=c){
    for(let i=0,j=a.length-1;i<a.length;j=i++)quad(c,a[j],b[j],b[i],a[i]);
    for(let j=2;j<a.length;j++){
      tri(c,a[0],a[j-1],a[j]);tri(top,b[0],b[j],b[j-1]);
    }
  }
  const grade=x=>3.4*Math.min(1,x/26);
  function block(c,x,y,z,w,h,d,cap=c,slope=false){
    const p=(i,j,v)=>[x+i*w/2,v+(slope?grade(x+i*w/2):0),z+j*d/2];
    const rect=v=>[p(-1,-1,v),p(1,-1,v),p(1,1,v),p(-1,1,v)];
    hull(c,rect(y-h/2),rect(y+h/2),cap);
  }
  const slab=(c,x,y,z,w,h,d,cap)=>block(c,x,y,z,w,h,d,cap,true);
  function pole(c,x,y,z,r,h,cap=c){
    const section=v=>Array.from({length:8},(_,i)=>[x+r*Math.cos(i*Math.PI/4),v,z+r*Math.sin(i*Math.PI/4)]);
    hull(c,section(y),section(y+h),cap);
  }
  function beam(c,a,b,w,d=w){
    const n=unit(sub(b,a)),u=mul(unit(cross(n,Math.abs(n[1])<.96?[0,1,0]:[1,0,0])),w/2),v=mul(unit(cross(u,n)),d/2);
    const ring=p=>[sub(sub(p,u),v),sub(add(p,u),v),add(add(p,u),v),add(sub(p,u),v)];
    hull(c,ring(a),ring(b));
  }
  function sign(x,z,parking){
    const y=grade(x);
    pole(steel,x,y-.16,z,.061,2.68);
    block(white,x-.07,y+2.05,z,.092,1.11,1.12,snow);
    block(blue,x-.121,y+2.05,z,.02,1,1.01);
    const bar=(z0,y0,z1,y1,w)=>beam(white,[x-.14,y+2.05+y0,z+z0],[x-.14,y+2.05+y1,z+z1],w);
    if(parking){
      bar(-.18,-.34,-.18,.29,.125);bar(-.23,.29,.15,.29,.125);
      bar(.15,.29,.21,.16,.117);bar(.21,.16,.16,-.02,.117);bar(.17,-.02,-.2,-.02,.12);
    }else{
      bar(-.35,-.25,.3,.01,.058);bar(-.31,-.08,.23,.136,.145);
      bar(-.02,.03,-.093,.24,.06);bar(-.12,.25,.1,.26,.058);
    }
  }
  // A blade leaves a slumped roll, heaped intermittently at the outer
  // shoulder. Sample the cross-section along the actual ramp grade. The
  // sides and crest share vertices so there are no seams between pushes.
  function windrow(start,end,z,half,height){
    const n=Math.ceil((end-start)/.81),sign=Math.sign(z);
    let last;
    for(let j=0;j<=n;j++){
      const t=j/n,x=start+(end-start)*t,phase=x*1.39+z;
      const swell=.86+.17*Math.sin(phase)+.11*Math.sin(phase*2.5+.83);
      const taper=Math.min(1,.16+Math.min(j,n-j)*.56);
      const crest=height*taper*swell;
      const shift=.12*Math.sin(.8*phase)+.066*Math.cos(3.13*phase);
      const point=(off,h)=>[x,grade(x)+h,z+sign*half*(shift+off*(.77+.25*swell)*(.64+.36*taper))];
      const row=[point(-1,-.05),point(-.5,crest*.69),point(-.17,crest),
                 point(.24,crest*.91),point(.72,crest*.53),point(1.12,-.05)];
      if(last){
        const colours=[0x10adb6bb,0x10d3dde3,snow,0x10e8eff3,0x10cad6db];
        for(let k=0;k<5;k++){
          if(sign>0)quad(colours[k],last[k],last[k+1],row[k+1],row[k]);
          else quad(colours[k],row[k],row[k+1],last[k+1],last[k]);
        }
      }
      if(!j||j===n)for(let k=1;k<5;k++){
        if((j===n)===(sign>0))tri(snow,row[0],row[k],row[k+1]);
        else tri(snow,row[0],row[k+1],row[k]);
      }
      last=row;
    }
  }
  // Packed, ploughed snow over a concrete ramp. Narrow transverse score marks
  // run between the scuffed wheel tracks. Retain clean aprons at the ice edge.
  slab(0x838789,13,-.101,0,26,.296,W+.57,0xafb7bc);
  function tyre(i,mid,side){
    // One continuous contact strip, tapering into the packed apron.
    const path=x=>mid+side*.91+.126*Math.sin(.24*x+i)+.042*Math.sin(.51*x+i*.68);
    const point=(x,d,y)=>[x,grade(x)+y,path(x)+d];
    for(let j=0;j<26;j++){
      const t=Math.min(1,.5*(j+1),.5*(26-j));
      // Keep the packed surface and small tread ridges facing upwards on both wheels.
      const strip=(c,a,b,y)=>quad(c,point(j,a,y),point(j,b,y),point(j+1,b,y),point(j+1,a,y));
      strip(0x10abb6bd,-.155,.155,.083);
      strip(0x109aa6ae,side*.096-.022,side*.096+.022,.096);
      for(let k=0;k<3;k++){
        const x=j+(k+.36)/3;
        for(const dir of sides){
          const tread=(r,d)=>point(x+.056*r+d,dir*.122*r*t,.103);
          const a=dir>0?0:1,b=1-a;
          quad(0x10949fa7,tread(a,0),tread(b,0),tread(b,.047),tread(a,.047));
        }
      }
    }
  }
  const lanes=dry?1:Math.max(1,Math.min(3,Math.round(W/4.6)));
  for(let i=0;i<lanes;i++){
    const mid=((i+.5)/lanes-.5)*W;
    for(let j=0;j<13;j++){
      slab(0x969fa6,j*2+1,.05,mid,1.964,.047,W/lanes-.046,dry?0xc4cbd2:j%3?0xcdd4d9:0xc7cfd6);
    }
    if(!dry)for(const k of sides)tyre(i,mid,k);
  }
  for(const k of sides){
    slab(0x969390,13,.04,k*(e+.26),26,.31,.45,snow);
    windrow(0,26,k*(e+.78),.58,dry?.33:.49);
    for(let x of [1.2,8,16,24.5]){
      const y=grade(x),z=k*(e+.33);
      pole(dry?iron:amber,x,y-.16,z,.119,1.16,snow);
      pole(dry?rust:black,x,y+.65,z,.124,.135);
      pole(white,x,y+.86,z,.126,.078);
    }
  }
  function railway(){

    // Selkirk marine railway. The cradle sits on dry land with raised guides,
    // an uninterrupted planked bed, keel blocks and outside ladders.
    const a=e*.58;
    for(let j=0;j<25;j++)slab(j%2?0x654d40:0x715745,j+1,.15,0,.29,.2,W*.87,j%4?0x92867a:snow);
    const rail=0x393834,plate=0x66534a;
    for(const k of sides){
      slab(iron,13,.276,k*a,26,.1,.4);
      slab(rust,13,.416,k*a,26,.22,.12);
      slab(steel,13,.546,k*a,26,.092,.24,0xafaeaa);
      slab(iron,6,.33,k*.18,12,.067,.067);
      for(const z of [k*a,k*(e-.55)]){
        slab(rail,17.7,.82,z,16.6,.46,.47,iron);
        block(rail,31.65,grade(26)+.82,z,11.3,.46,.47);
      }
      const z=k*(e-.48),high=grade(26)+7.28;
      for(let j=0;j<=8;j++){
        const x=9.91+3.31*j,y=grade(x)+1.12;
        block(rail,x,(y+high)*.5,z,.31,high-y+.15,.31,snow);
        block(plate,x,high-.69,z,.44,.46,.41);
        block(black,x,high-1.04,z,.42,.14,.41);
        if(j===0||j===8){
          const at=(u,h)=>[x+(j===0?1:-1)*u,h,z+k*.44];
          for(const u of [.11,.82])beam(iron,at(u,y-.18),at(u,high+1.07),.088);
          for(let h=y;h<high+1.01;h+=.424)beam(steel,at(.11,h),at(.82,h),.068);
          beam(iron,[x,y,z],at(2.93,high-.65),.14);
        }
      }
      block(rail,23.16,high-.18,z,27.13,.43,.42,snow);
      block(iron,23.16,high+.1,z,27.24,.15,.51,snow);
    }
    for(let i=0;i<14;i++){
      let x=10.43+2*i;
      slab(plate,x,1.18,0,2,.36,W-.6,i%3?snow:0xcbd1d9);
      slab(i%2?0x836c54:0x6c5144,x,1.73,0,1.66,.78,1.12,snow);
    }
  }
  function access(){
    // Selkirk Park's loop is kept open. The trailer parking is in a separate
    // lot and the floating sections are removed for winter.
    sign(3.56,e+.53,false);
    for(let k of sides){
      const z=k*(e+2.67);
      slab(0x939ba3,18.12,-.042,z,15.74,.19,4.54,0xdae3eb);
      windrow(10.26,26,k*(e+5.12),.79,.72);
      const y=grade(21.8);
      pole(iron,21.8,y-.55,z,.101,5.89);
      block(steel,21.22,y+5.28,z,1.25,.19,.14);
      block(iron,20.58,y+5.21,z,.79,.26,.42,snow);
      block(cream,20.58,y+5.07,z,.61,.061,.36);
    }
  }
  function lot(){
    sign(3.56,e+.53,false);
    const available=D*.5-e-1.16;
    if(available<2.1)return;
    // Edge of the trailer lot. Taper the upstream end to stay within the footprint.
    for(let k of sides){
      const z=k*(e+1+available*.5);
      slab(0x929797,18.13,0,z,15.74,.136,available,0xdadfe3);
      
      sign(11.26,k*(e+1.716),true);
      const stalls=Math.max(1,Math.floor(available/3.85));
      for(let i=0;i<stalls;i++){
        const d=k*(e+1+(i+.5)*available/stalls);
        slab(0x959595,12.24,.115,d,.265,.235,1.991,snow);
        slab(0xe2d6a9,18.75,.087,d+k*1.539,11.12,.022,.089);
        slab(0xc3cbd1,17.17,.081,d-.84,8.56,.019,.228);
        slab(0xc3cbd1,17.17,.081,d+.84,8.56,.019,.228);
      }
      const d=k*(e+.34+available),y=grade(19.4);
      pole(iron,19.4,y-.22,d,.109,6.64);
      block(steel,18.87,y+6.31,d,1.12,.135,.13);
      block(iron,18.21,y+6.21,d,.87,.22,.54,snow);
      block(cream,18.21,y+6.08,d,.69,.046,.417);
      windrow(9,25,d,.55,.57);
      for(let x of [11,15,19,23]){
        pole(0x5c514b,x,grade(x),d,.122,.93,snow);
      }
    }

    if(cats){
      // A tall winter information board with a timber frame, fitted clear
      // of the launch lanes. The graphic is an original snow crystal.
      const x=4.8,z=-e-2.13,y=grade(x),wood=0x714d34;
      for(const k of sides)block(wood,x,y+1.3,z+.61*k,.135,2.93,.136,snow);
      block(wood,x,y+2.73,z,.18,.12,1.39,snow);
      block(white,x-.026,y+1.49,z,.061,2.39,1.095);
      block(0x8cbac7,x-.072,y+1.63,z,.032,1.98,.96);
      for(let i=0;i<9;i++)block(i%3?steel:blue,x-.105,y+.74+i*.13,z,.027,.039,i%3?.78:.52);
      for(let i=0;i<3;i++){
        const dz=.239*Math.cos(i*Math.PI/3),dy=.239*Math.sin(i*Math.PI/3);
        beam(blue,[x-.12,y+2.22-dy,z-dz],[x-.12,y+2.22+dy,z+dz],.053);
      }
      for(const k of sides)for(let i=0;i<4;i++){
        const xx=1.2+i*2.25,yy=grade(xx),zz=k*(e+1.06);
        pole(0xd45c32,xx,yy-.22,zz,.049,1.67);
        pole(white,xx,yy+1.2,zz,.053,.135);
      }
    }
  }
  if(dry)railway();else if(kind==='park')access();else lot();
  const group=new THREE.Group(),geo=new THREE.BufferGeometry();
  for(const [name,data] of [['position',P],['normal',N],['color',C]])geo.setAttribute(name,new THREE.Float32BufferAttribute(data,3));
  group.add(new THREE.Mesh(geo,new THREE.MeshLambertMaterial({color:0xffffff,vertexColors:true})));
  return group;
}
