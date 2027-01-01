/* River landmarks. Meshes built for this game from measured dimensions,
   historic descriptions, current images and interpreted details. References:
   https://www.canada.ca/en/public-services-procurement/services/infrastructure-buildings/bridges-docks-dams/st-andrews-lock-dam.html
   https://www.pc.gc.ca/apps/dfhd/page_nhs_eng.aspx?id=120
   https://www.mhs.mb.ca/docs/sites/standrewslockanddam.shtml
   https://www.mhs.mb.ca/docs/sites/selkirkliftbridge.shtml
   https://publications.gc.ca/collections/collection_2019/pc/R61-2-7-51-eng.pdf
   https://www.parkscanadahistory.com/publications/fortgarry/mgt-plan-e-1994.pdf
   https://www.mhs.mb.ca/docs/sites/marinemuseum.shtml
   https://notmar.gc.ca/publications/list-lights/inland-waters/iw15588-en
*/
function makeLandmarks(add) {
  const white=0xf5f7fc, snow=0xe9effb, cream=0xeae5d7, trim=0xefeada, stone=0xb7aa92, rock=0x968c80;
  const ink=0x242d35, glass=0x374b5b, wood=0x64473a, red=0xb93a2a, warm=0xe99b52, black=0x1b252a;
  const iron=0x505960, steel=0x7a8386, metal=0x949a9c, dark=0x323e46, grey=0x988f87, yellow=0xeec05b;
  const V=(a,b)=>a.map((n,i)=>n+b[i]), sub=(a,b)=>a.map((n,i)=>n-b[i]), mul=(a,t)=>a.map(n=>n*t);
  const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a],unit=a=>mul(a,1/(Math.hypot(...a)||1));
  const sides=[-1,1], pi=Math.PI;
  let pos,col,norm,shift=[0,0,0],cc=1,ss=0,sc=1;
  function frame(x=0,y=0,z=0,angle=0,scale=1){shift=[x,y,z];cc=Math.cos(angle);ss=Math.sin(angle);sc=scale;}
  function put([a,b,c]){return [shift[0]+sc*(cc*a+ss*c),shift[1]+sc*b,shift[2]+sc*(cc*c-ss*a)];}
  let historicMesh=false;
  let ids,tall=false,kind='';
  const kinds={dam:'bridge',lift:'bridge',quay:'quay',museumFleet:'ship'};
  // One child mesh. The baked occlusion scales the paint colour only, before the finish id is added.
  function build(draw,W,ao=''){
    pos=[]; col=[]; norm=[]; ids=[]; tall=false; frame(); draw(W); frame();
    if(ao.length&&ao.length>=ids.length)for(let j=0;j<ids.length;j++){
      const weight=(.33+.67*ao.charCodeAt(j)/255)**.7;
      for(let k=0;k<3;k++)col[j*3+k]*=weight;
    }
    if(!ao)soften();
    for(let j=0;j<ids.length;j++)col[j*3]+=2*ids[j];
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
    pos=col=norm=ids=null;
    return new THREE.Mesh(geo,new THREE.MeshLambertMaterial({color:0xffffff,vertexColors:true}));
  }
  // Round off car bodies, tyres and snow: share normals between touching faces that meet at a shallow angle.
  function soften(){
    const at=new Map(),flat=norm.slice();
    const key=j=>Math.round(pos[j*3]*400)+','+Math.round(pos[j*3+1]*400)+','+Math.round(pos[j*3+2]*400);
    const round=id=>id>=8&&id<=11||id===16;
    for(let j=0;j<ids.length;j++)if(round(ids[j])){const k=key(j);if(at.has(k))at.get(k).push(j);else at.set(k,[j])}
    for(const list of at.values())for(const j of list){
      const n=[0,0,0],limit=ids[j]===16?.5:.76;
      for(const i of list)if(ids[i]===ids[j]){
        const dot=flat[i*3]*flat[j*3]+flat[i*3+1]*flat[j*3+1]+flat[i*3+2]*flat[j*3+2];
        if(dot>limit)for(let k=0;k<3;k++)n[k]+=flat[i*3+k];
      }
      const u=unit(n);for(let k=0;k<3;k++)norm[j*3+k]=u[k];
    }
  }
  const mesh=(fn,extra)=>W=>{
    historicMesh=fn.name==="fort"||fn.name==="bunnHouse";
    kind=kinds[fn.name]||'';
    const g=new THREE.Group();
    // Pre-calculated winter overcast ambient shadowing for the two main bridges. It follows
    // the exact vertex order of the first child, so later additions are separate children.
    const baked=typeof BRIDGE_AO!=='undefined'&&(fn===dam||fn===lift)?atob(BRIDGE_AO[fn===dam?0:1]||''):'';
    g.add(build(W=>{fn(W);frame();if(fn===dam)lockportTrim(W)},W,baked));
    if(extra)g.add(build(extra,W));
    return g;
  };
  function t(c,a,b,d) {
    const p=put(a),q=put(b),r=put(d),n=unit(cross(sub(q,p),sub(r,p)));
    if(!(n[0]||n[1]||n[2])) return;
    pos.push(...p,...q,...r); norm.push(...n,...n,...n);
    if(historicMesh&&Math.abs(n[1])<.15){
      if(c===glass)c+=0x5000000;
      else if([0xb9ac95,0xc1ad87,0xb3a793,0xcbb68b,stone,0xc5b89f,0xc4b495,0xb6a484].includes(c))c+=0x1000000;
    }
    let id=solidFinish(c,n[1],kind);if(id===15&&tall)id=23;
    const rgb=[((c>>16)&255)/255,((c>>8)&255)/255,(c&255)/255];col.push(...rgb,...rgb,...rgb);ids.push(id,id,id);
  }
  function q(c,a,b,d,e){t(c,a,b,d); t(c,a,d,e);}
  function two(c,a,b,d,e){q(c,a,b,d,e); q(c,e,d,b,a);}
  // Link two rings ordered clockwise when viewed from outside the end cap.
  function hull(c,a,b,top=c,bottom=c) {
    for(let i=0,j=a.length-1;i<a.length;j=i++) q(c,a[j],b[j],b[i],a[i]);
    for(let j=2;j<a.length;j++) {t(bottom,a[0],a[j-1],a[j]); t(top,b[0],b[j],b[j-1]);}
  }
  const rect=(x,y,z,w,d)=>[[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2]];
  function fr(c,x,y,z,w,h,d,W,D,x1=x,z1=z,top=c){hull(c,rect(x,y,z,w,d),rect(x1,y+h,z1,W,D),top);}
  function b(c,x,y,z,w,h,d,cap=c){tall=h>Math.max(w,d);fr(c,x,y-h/2,z,w,h,d,w,d,x,z,cap);tall=false;}
  function pole(c,x,y,z,r,R,h,N=10,top=c) {
    const ring=(Y,r)=>Array.from({length:N},(_,i)=>[x+r*Math.cos(i*2*pi/N),Y,z+r*Math.sin(i*2*pi/N)]);
    hull(c,ring(y,r),ring(y+h,R),top);
  }
  function beam(c,a,d,r,w=r){
    const n=unit(sub(d,a)),u=mul(unit(cross(n,Math.abs(n[1])<.96?[0,1,0]:[1,0,0])),r*.5),v=mul(unit(cross(u,n)),w*.5);
    const ring=p=>[sub(sub(p,u),v),sub(V(p,u),v),V(V(p,u),v),V(sub(p,u),v)];
    tall=Math.abs(n[1])>.7;hull(c,ring(a),ring(d));tall=false;
  }
  function flag(x,y,z,h=11,s=1) {
    pole(metal,x,y,z,.13,.065,h,6);
    pole(yellow,x,y+h,z,.14,.12,.2,6);
    const vert=(X,Y,d=0)=>[x+s*X,y+h-.18+s*(-Y+.14*Math.sin(1.6*X)-X*.09),z+d+s*.3*Math.sin(2.1*X)];
    for(let i=0;i<12;i++){
      let a=i*.32,e=(i+1)*.32;
      two(i<3||i>8?0xcc2831:white,vert(a,0),vert(e,0),vert(e,1.92),vert(a,1.92));
    }
    const leaf=[[0,.08],[.18,.43],[.35,.34],[.26,.82],[.55,.6],[.58,.74],[.85,.69],[.74,.96],[.82,1],[.42,1.32],[.49,1.48],[.06,1.42],[.045,1.78]];
    const pts=[...leaf,...leaf.slice().reverse().map(([x,y])=>[-x,y])];
    for(const sign of sides)for(let i=0;i<pts.length-1;i++){
      let a=pts[i],d=pts[i+1];
      const map=([X,Y])=>vert(1.92+X,Y,.085*sign);
      t(0xca2631,map([0,1]),map(a),map(d));t(0xca2631,map([0,1]),map(d),map(a));
    }
  }
  function roof(x,y,z,w,d,rise,c=ink){
    fr(c,x,y,z,w,rise,d,w,.025);
    for(const side of sides) {
      beam(snow,[x-w/2-.05,y+.11,z+side*d*.502],[x+w/2+.05,y+.11,z+side*d*.502],.21);
      const a=[x-w/2-.08,y+rise+.125,z],e=[x+w/2+.08,y+rise+.125,z],f=[x+w/2+.08,y+.14,z+side*d*.5],g=[x-w/2-.08,y+.14,z+side*d*.5];
      two(snow,a,e,f,g);
    }
    b(c,x,y-.06,z,w+.05,.24,d+.08);
  }
  function cabin(x,z,w,d,h,c=stone,n=4) {
    b(rock,x,-.45,z,w+.4,1.5,d+.4);
    b(c,x,h/2,z,w,h,d);roof(x,h,z,w+.8,d+.8,d*.4,c);
    for(const k of sides) {
      b(wood,x,h-.24,z+k*(d/2+.06),w,.25,.18);
      for(let i=0;i<n;i++){
        const X=x+w*((i+.5)/n-.5);
        for(let j=0;j<(h>5.3?2:1);j++){
          b(cream,X,1.85+2.75*j,z+k*(d/2+.035),1.24,1.96,.12);
          b((i+j)%5?glass:0xdbaa65,X,1.85+2.75*j,z+k*(d/2+.111),.91,1.66,.06);
          b(trim,X,1.87+2.75*j,z+k*(d/2+.155),.075,1.62,.07);
        }
      }
      b(grey,x+k*w*.32,h+d*.31,z,1,d*.42,1);
      b(ink,x+k*w*.32,h+d*.525,z,1.15,.24,1.15,snow);
    }
  }
  function street(x,y,z) {
    const side=Math.sign(z);
    pole(steel,x,y,z,.101,.073,5.7,6);
    beam(steel,[x,y+5.63,z],[x,y+6.14,z-side*.72],.11);
    b(iron,x,y+6.14,z-side*1.15,.32,.15,1.12,snow);
    b(cream,x,y+6,z-side*1.28,.28,.11,.77);
  }
  function deck(len,y,d,c,style=0) {
    b(ink,0,y-.52,0,len,.26,d-.14);
    b(c,0,y-.29,0,len,.47,d);
    b(0x777c81,0,y-.06,0,len,.08,d-.25);
    const n=Math.ceil(len/4.2);
    for(let k of sides) {
      const z=k*(d/2-.19);
      b(0xdce3e7,0,y-.012,z-k*.41,len,.09,1.18,snow);
      b(c,0,y+.14,z,len,.33,.39,white);
      b(style?c:metal,0,y+.6,z,len,.10,.13);
      b(style?c:metal,0,y+1.04,z,len,.125,.19,snow);
      for(let i=0;i<=n;i++) b(c,len*(i/n-.5),y+.59,z,.115,.98,.16);
    }
    for(let x=-len/2+12,j=0;x<len/2;x+=23,j++)street(x,y,(j%2?1:-1)*(d/2-.33));
    // Snowed-in abutments and ramps.
    for(let s of sides) {
      const edge=s*(len/2-2);
      b(rock,edge,y/2-1.35,0,4,y+1.45,d+1,snow);
      if(style===2){
        // Keep the bank behind the end support. Terraced, snow-capped concrete
        // replaces the steep triangular approach on this narrow urban bank.
        fr(0xcbd2d6,edge+20*s,-.4,0,33,y-.45,d*3,2,d+.55,edge+s*2.98,0,snow);
        const X=edge+s*3.48;
        b(0x928779,X,4.62,0,4.3,12.34,12.72);
        b(0x706964,X,10.77,0,4.36,.44,12.96);
        b(0xb7afa2,X,11.14,0,5,.38,13,snow);
        for(let j=0;j<3;j++){
          const Z=-5.27-j*4.96,H=8.73-1.79*j;
          b(j%2?0xa8a195:0x9f998e,X+1.2*s,H/2-1, Z,6.2,H+2,5.1);
          b(0x8c857b,X+1.2*s,H-.13,Z,6.49,.27,5.04);
          b(0xb5b0a7,X+1.2*s,H+.09,Z,6.59,.2,5.11,snow);
          for(let k=0;k<3;k++)b(0x81786c,X-1.94*s,H*.42,Z-1.89+k*1.92,.08,H, .055);
          for(let h=1;h<H;h+=1.23)b(0x7f776f,X-1.94*s,h,Z,.062,.077,4.99);
        }
        b(0x868079,X+1.6*s,1.59,-17.63,13.31,5.12,2.16,snow);
        b(0x534f4d,X+1.6*s,.51,-17.63,13.53,1.72,2.23);
        b(0xb5afa6,X+1.6*s,4.14,-17.63,13.57,.26,2.31,snow);
        for(let j=0;j<=7;j++) b(iron,X+(j*1.84-4.92)*s,4.81,-18.42,.095,1.28,.094);
        for(let h of [4.84,5.41]) b(steel,X+1.52*s,h,-18.42,13.26,.076,.089);
        const lightX=X-3.93*s;
        pole(0x7e858a,lightX,4.2,-16.94,.161,.087,5.38,7);
        beam(iron,[lightX-.91,9.55,-16.94],[lightX+.91,9.55,-16.94],.112);
        for(let k of sides)b(0x505960,lightX+1.17*k,9.54,-16.94,.79,.22,.43,snow);
      }else{
        fr(0xc1c6c9,edge+s*9,-1.6,0,42,y+1.04,d*3.3,2,d+.6,edge+s*1.38,0,snow);
      }
      beam(0x939799,[edge+s*2,y-.42,0],[edge+s*32,style===1?(s<0?8.1:6.9):3.7,0],d,.65);
      for(const k of sides)beam(snow,[edge+s*2,y-.1,k*(d/2+.38)],[edge+s*30,style===1?(s<0?8.22:7.03):3.8,k*(d/2+.38)],1.52,.8);
    }
  }
  function truss(x1,x2,y,z,h,n,c,r){
    const span=(x2-x1)/n;
    for(const a of [y,y+h]) b(c,(x1+x2)/2,a,z,x2-x1,r*1.28,r*1.6);
    for(let j=0;j<n;j++){
      const x=x1+span*j;
      beam(c,[x,y,z],[x+span/2,y+h,z],r,r*.88);
      beam(c,[x+span,y,z],[x+span/2,y+h,z],r,r*.88);
      b(c,x,y+h/2,z,r*.76,h,r*.9);
      b(c,x+span/2,y+h-.13,z,r*2.48,r*2,r*1.04);
    }
    b(c,x2,y+h/2,z,r*.87,h,r);
  }
  // Portage geometry, ice-side view. Dimensions after Parks Canada and PSPC.
  // The bank-to-bank width is 240.1 m. The clear gaps and the truss pitch differ.
  const damPiers=W=>Array.from({length:7},(_,i)=>({x:(i-3)*W/6,z:-1.8,rx:2.48,rz:10.3}));
  // Fixed mesh lettering faces downstream. No texture atlas needed.
  const safetyType={D:"6,5,5,5,6",A:"2,5,7,5,5",N:"5,7,7,7,5",G:"7,4,5,5,7",E:"7,4,6,4,7",R:"6,5,6,5,5",K:"5,5,6,5,5",P:"6,5,6,4,4",W:"5,5,7,7,5",Y:"5,5,2,2,2",T:"7,2,2,2,2",U:"5,5,5,5,7",B:"6,5,6,5,6",L:"4,4,4,4,7"};
  function warning(x,y,z,label,width) {
    b(0x293137,x,y,z,width,1.31,.16,snow);
    b(0xedece4,x,y,z-.091,width-.1,1.19,.033);
    const step=(width-.33)/(label.length*4-1);
    for(let i=0;i<label.length;i++){
      const rows=safetyType[label[i]];if(!rows)continue;
      rows.split(',').forEach((row,j)=>{
        for(let k=0;k<3;k++) if((row*1)&(4>>k)){
          const X=x+(width-.33)/2-(i*4+k)*step,Y=y+.465-.186*j,Z=z-.115;
          q(0x1d2326,[X,Y,Z],[X-step,Y,Z],[X-step,Y-.186,Z],[X,Y-.186,Z]);
        }
      });
    }
  }
  // Snow cornices over altered ice. These facets stay entirely behind the start boundary.
  function frozenApron(W){
    const rand=seed(16307),D=50,water=0x597380;
    const edge=i=>-11.7-1.45*Math.sin(i*.82)-1.45*rand();
    let X=-W/2,Z=edge(0);
    for(let i=1;i<=D;i++){
      let B=-W/2+W*i/D,F=edge(i);
      q(water+0x10101*Math.floor(rand()*5),[X,.06,2],[X,.071,Z],[B,.071,F],[B,.06,2]);
      q(0xb9cbd6,[X,.071,Z],[X,.122,Z-1.08],[B,.122,F-1.11],[B,.071,F]);
      q(0xd8e3ec,[X,.122,Z-1.08],[X,-.03,Z-3.9],[B,-.03,F-3.8],[B,.122,F-1.11]);
      for(let j=0;j<7;j++){
        const x=X+rand()*(B-X),z=-5.8-rand()*5.1,len=.14+rand()*1.68;
        t(j%3?0x96b0bf:0xbdd1de,[x,.083,z],[x+len,.082,z+.11],[x+len*.33,.086,z-.11]);
      }
      X=B;Z=F;
    }
    // Wind-packed frazil, tilted pressure plates, blue broken edges and snow caps.
    for(let i=0;i<1030;i++){
      const x=(rand()-.5)*(W-5),crest=sin(x*.29)*1.6+cos(x*.095)*2.2;
      const z=-12.4-rand()**1.65*23.5+crest;
      const far=smooth(21,36,-z),pack=1-far*.72;
      const r=.16+rand()**2*(1.39+.62*sin(x*.76))*pack,tilt=rand()*.63-.26;
      const h=(.07+rand()**2*.8)*pack;
      const angle0=rand()*6.28, N=5+(i%3),arc=[];
      for(let j=0;j<N;j++){
        let a=angle0+j*2*pi/N,rr=r*(.67+.39*rand()),dx=cos(a)*rr,dz=.78*sin(a)*rr;
        arc.push([x+dx,h+tilt*dx+.07*rand(),z+dz])
      }
      const cap=[x-.1*r,h+.04+.18*r,z+.04*r];
      for(let j=0;j<N;j++){
        const u=arc[j],v=arc[(j+1)%N],low=p=>[p[0]-.12,-.08,p[2]-.14];
        const rim=p=>[p[0],p[1]-.07,p[2]];
        q(j%2?0x748fa3:0x8ca9b9,rim(u),rim(v),low(v),low(u));
        q(0xc2d7e4,u,v,rim(v),rim(u));
        t(i%4?0xe5eef7:0xd9e5eb,u,v,cap);
      }
    }
  }

  // Raised frames seen from below the St Andrews dam in winter.
  function lockportTrim(W){
    const span=W/6, pitch=(span-3.72)/15, rand=seed(1921);
    for(let j=0;j<6;j++){
      const x0=(j-3)*span+1.86;
      for(let i=0;i<(j?15:14);i++){
        const x=x0+pitch*(i+.5),w=pitch*.5-.065;
        const face=(u,y,z=-4.84)=>[x+u,y,z];
        q(i%3?0x2a3339:0x323839,face(-w,4.74),face(-w,5.59),face(w,5.59),face(w,4.74));
        for(const k of sides){
          const u=k*(w-.14);
          q(0x61717c,face(u-.061,4.75,-4.89),face(u-.061,5.58,-4.89),face(u+.061,5.58,-4.89),face(u+.061,4.75,-4.89));
        }
        // Small doubled iron loops hanging from the cross rail.
        const y=4.08+rand()*.25;
        for(const k of sides){
          const A=face(.19*k,4.84,-4.93),B=face(.15*k,y+.11,-4.96),C=face(0,y,-4.96);
          const strip=(a,d,dx,dy)=>two(0x242c2d,a,d,V(d,[dx,dy,0]),V(a,[dx,dy,0]));
          strip(A,B,k*.058,-.019);
          strip(B,C,k*.054,-.046);
        }
      }
    }
    for(const {x} of damPiers(W)){
      // Mineral staining follows all three inclined faces of each cutwater.
      for(let k of [-1,0,1]){
        const point=(u,y)=>{
          const r=2.33-.18*(y-.95)/1.78,f=12.56-.2*(y-.95)/1.78;
          return k?[x+k*(r*(.43+.57*u)+.025),y,-f+u*(f-10.8+.13*(y-.95)/1.78)-.03]:
            [x+r*(u-.5)*.86,y,-f-.037]
        };
        for(let i=0;i<11;i++){
          const u=i/11+rand()*.035,h=.99+rand()*.4,top=2.64-rand()*.27;
          const c=[0x805439,0x625749,0x855d40,0x6c6154][Math.floor(rand()*4)];
          two(c,point(u,top),point(u+.06,top),point(u+.038,h),point(u+.016,h-.06));
        }
      }
      for(const y of [5.78,7.32,8.85]){
        const r=1.95-(y-2.59)*.11/6.99;
        pole(0x726e64,x,y,-7.05,r+.021,r+.021,.048,14);
      }
    }
    // Crossed upper braces and the concrete barriers on either side of the roadway.
    const west=-W/2-25.5;
    for(const k of sides){
      for(let i=0;i<4;i++){
        const x=west+i*5.27;
        beam(0x657481,[x,17.06,4.59*k],[x+5.27,17.06,-4.59*k],.14,.16);
      }
      const x=(W-270)/2,z=k*3.85;
      fr(0x9ba0a4,x,11.67,z,268,.47,.62,268,.34);
      b(0xacb4b9,x,12.31,z,268,.36,.34,snow);
    }
    // Walkway and fenders along the chamber walls.
    for(const s of sides){
      const x=-W/2-14.95+s*9.41;
      for(let i=0;i<=14;i++)b(iron,x,5.78,-34+i*2,.075,1.21,.075);
      for(const y of [5.74,6.36])b(steel,x,y,-20,.092,.085,28,snow);
      for(const z of [-32,-28,-24,-16,-12]){
        b(0x483e36,x-s*2.69,2.33,z,.19,4.81,.37,snow);
        b(0x2f3538,x-s*2.69,3.84,z,.22,.29,.39);
      }
    }
  }
  function dam(W) {
    const span=W/6, y=11.7, d=10.5,base=5.97;
    const rand=seed(1910), graphite=0x384650, zinc=0x8394a0, trussBlue=0x526170;
    // The additional approach lies to the west, above the lock. Deck is 270 m in all.
    frame((W-270)/2,0,0);deck(270,y,d,0x929b9e,2);frame();
    frozenApron(W);
    for(const {x} of damPiers(W)) {
      // Polygonal cutwater, stained concrete courses and paired cylinders supporting the truss.
      const head=(Y,R,A,F)=>[[x-R,Y,-A],[x-.43*R,Y,-F],[x+.43*R,Y,-F],[x+R,Y,-A],[x+R,Y,7.5],[x+.58*R,Y,8.14],[x-.58*R,Y,8.14],[x-R,Y,7.5]];
      hull(0x54565a,head(-.4,2.58,11,12.76),head(.95,2.33,10.8,12.56));
      hull(0x79746d,head(.95,2.33,10.8,12.56),head(2.73,2.15,10.67,12.36),snow);
      hull(0x9c9386,head(2.73,2.15,7.66,8.14),head(5.85,1.85,7.41,7.93));
      for(const k of sides) {
        const xx=x+k*1.06;
        // Sloping buttress on the downstream side of each support.
        beam(0x776f68,[xx,2.78,-11.2],[xx,6.94,-7.72],1.42,1.16);
        beam(snow,[xx,3.07,-11.67],[xx,7.24,-8.17],1.45,.14);
        b(0x665e54,x+1.98*k,3.76,-2.51,.14,1.57,1.03);
        b(0x252828,x+2.06*k,3.81,-2.51,.11,1.43,.84);
        fr(0x292c2b,x+2.06*k,4.51,-2.51,.13,.41,.84,.13,.19);
        b(0xbfb5a6,x,2.68,6.48*k,4.28,.22,3.6,snow);
      }
      // Cast lines, vertical water marks and the recessed downstream openings.
      for(let k of sides){
        const p=(Y,Z,dx=0)=>[x+k*(2.15-(Y-2.73)*.096+dx),Y,Z];
        for(let j=0;j<20;j++){
          const z=-5.68+j*.667+rand()*.16,y=3.05+rand()*2.49;
          t(j%3===2?0x91877d:0x8c8277,p(5.75,z,.013),p(5.75,z+.12+rand()*.24,.013),p(y,z,.013));
        }
        for(let y of [3.27,4.91]){
          q(0x7b766d,p(y,-6,.026),p(y,6.44,.026),p(y+.046,6.44,.026),p(y+.046,-6,.026));
        }
        for(let j=0;j<5;j++){
          const z=-2.86+j*.175;
          b(iron,x+k*2.13,3.85,z,.037,1.37,.033);
        }
      }
      b(0x645e58,x,5.58,0,3.88,.29,13.77);
      b(0xb6ada1,x,5.9,0,4.1,.43,14.27,snow);
      pole(0xa5a095,x,2.59,-7.05,1.95,1.84,6.99,14);
      pole(0xaca699,x,9.51,-7.05,1.88,1.88,.14,14,snow);
      b(0x847e75,x,7.98,4.03,3.36,4.2,2.8);
      b(0xaaa297,x,10.31,4.07,3.72,.47,3.26,snow);
      for(let j=0;j<19;j++){
        const th=j*pi/18,h=rand()*2.4+.64;
        const point=(a,Y)=>[x+1.90*Math.cos(a),Y,-7.05-1.9*Math.sin(a)];
        t(j%2?0x8a8074:0x928a80,point(th,9.48),point(th+.09,9.48),point(th,9.48-h));
        const X=x+(rand()-.5)*1.78;
        t(0x545353,[X,.8,-12.61],[X+.19,.8,-12.61],[X+.034,1.4+rand(),-12.49]);
      }
      for(let j=0;j<4;j++){
        const dx=rand()-.5;
        b(0x6e665c,x+dx*2.81,2.01,-12.495,.07,.33+rand()*.9,.094);
      }
    }
    b(dark,0,base,0,W+.7,.32,10.75);
    for(const k of sides) {
      b(0x61717f,0,base+.12,k*5.31,W,.22,.32,snow);
      b(0x78848c,0,base+1.28,k*5.37,W,.089,.12,snow);
      b(0x707d81,0,base+.83,k*5.37,W,.085,.1);
    }
    for(let j=0;j<6;j++) {
      const a=(j-3)*span,bx=a+span;
      // Parallel side beams beneath the pedestrian walkway.
      b(0x3e4854,a+span/2,11.02,-4.86,span,.42,.36);
      b(0x909aa3,a+span/2,11.28,-5.09,span,.14,.37);
      for(let i=0;i<25;i++){
        const X=a+(i+.5)*span/25;
        b(0x71818b,X,12.36,-5.16,.059,.88,.065);
      }
      // Pratt trusses with gusset plates, cross bracing and snow on horizontal rails.
      for(const k of sides){
        const z=k*4.48,h=4.8,Y=base+.29;
        for(let v of [Y,Y+h]){
          b(graphite,a+span*.5,v,z,span,.41,.5);
          b(trussBlue,a+span*.5,v+.22,z,span,.087,.64,white);
        }
        for(let i=0;i<10;i++){
          const X=a+i*span/10,S=span/10;
          beam(trussBlue,[X,Y,z],[X,Y+h,z],.21,.29);
          beam(trussBlue,[X,Y+(i<5?h:0),z],[X+S,Y+(i<5?0:h),z],.3,.28);
          if(i===0||i===9)beam(zinc,[X,Y+(i<5?0:h),z],[X+S,Y+(i<5?h:0),z],.14,.12);
          for(let r of [0,1]){
            const s=1-r*2,m=Y+r*h;
            q(0x495867,[X-.59,m,z+k*.2],[X+.59,m,z+k*.2],[X+.19,m+s*.61,z+k*.2],[X-.19,m+s*.61,z+k*.2]);
          }
          if(k<0) {
            beam(graphite,[X,Y,z],[X+S,Y+h,-z],.15);
            beam(graphite,[X,Y,-z],[X+S,Y+h,z],.15);
          }
        }
      }
      // Centre girder, laced guard and narrow maintenance rail.
      truss(a,bx,base+.26,.35,4.78,10,0x424f5a,.205);
      b(0x36434e,a+span/2,5.66,-5.22,span,.24,.35);
      b(0x86939c,a+span/2,5.82,-5.27,span,.092,.41,snow);
      for(let i=0;i<106;i++){
        const X=a+i*span/106;
        q(0x65717b,[X,12.02,-5.127],[X+.045,12.02,-5.127],[X+.045,12.73,-5.127],[X,12.73,-5.127]);
      }
      for(let i=0;i<10;i++){
        const X=a+i*span/10;
        for(let y of [6.27,10.81]){
          b(0x455766,X,y,-4.79,.8,.63,.12);
          for(let k of sides)for(let v of sides)b(0x77808b,X+.267*k,y+.21*v,-4.875,.079,.079,.07);
        }
      }
      const count=j===0?14:15,clear=span-3.72;
      for(let i=0;i<count;i++){
        const x=a+1.86+clear*(i+.5)/15;
        b(iron,x,10.88,0,.27,.58,10.35);
        b(iron,x,5.62,0,.28,.49,9.67);
        // Hinged frames are parked above the ice and the timber curtains removed.
        b(0x413e39,x,5.23,-1,clear/15-.14,.63,7);
        b(dark,x,4.79,-1,.115,.35,7.5);
        for(let k of sides)b(steel,x,6.66,k*5.37,.087,1.22,.1);
        if(i%3===0){
          beam(iron,[x,5.58,-4.22],[x+.36,4.12,-4.11],.07);
          beam(iron,[x+.36,4.12,-4.11],[x+.72,5.58,-4.22],.07);
        }
      }
      if(j===2||j===4) {
        const x=(a+bx)*.5;
        warning(x+4.96,7.63,-5.49,'DANGER',3.85);
        warning(x,7.63,-5.49,'TURBULENT WATER',5.15);
        warning(x-5.26,7.63,-5.49,'KEEP AWAY',4.57);
      }
    }
    // A separated pedestrian railing on the downstream side.
    b(0x505960,0,y+.69,-5.24,W,.06,.08);
    b(0x626d72,0,y+1.13,-5.24,W,.15,.14,snow);
    // West lock. 62 m clear length, 13.7 m clear width and folded mitre gates.
    const a=-W/2,d0=a-29.9,z0=-1,X0=a-14.95;
    for(const z of [-4.72,4.72]){
      const h=5.4;
      beam(steel,[a,y,z],[a-4.4,y+h,z],.37);
      beam(steel,[d0,y,z],[d0+4.4,y+h,z],.37);
      truss(d0+4.4,a-4.4,y+.12,z,h-.12,4,steel,.26);
      b(metal,X0,y+h+.16,z,21.2,.14,.55,white);
    }
    for(let i=0;i<=4;i++)b(steel,d0+4.4+i*5.27,y+5.36,0,.32,.32,9.69,white);
    for(let k of sides) {
      let X=X0+8.35*k;
      b(grey,X,1.8,z0,3,6.1,68,white);
      b(0xafa89a,X,4.98,z0,3.1,.41,68.14,snow);
      for(let z=-33;z<=30;z+=4)b(iron,X,5.52,z,.36,.72,.4);
      for(let t of sides){
        beam(wood,[X-k*1.51,2.51,z0+t*31],[X0,2.51,z0+t*31+2.44],.49,5.07);
        beam(iron,[X-k*1.51,5.04,z0+t*31],[X0,5.04,z0+t*31+2.44],.67,.2);
      }
    }
    pole(steel,a-4,5.18,-31,.18,.1,6.7,6);
    b(cream,a-4,10.59,-31,1.52,2.16,.19);
    b(0xf4641c,a-4,10.59,-31.12,.5,2.16,.07);
    b(red,a-4,12.06,-31,.32,.28,.32);
    frame(a-24.2,5.1,-18,pi/2,.88);cabin(0,0,8,4.4,3.8,0xc1ad8c,3);frame();
    frame();
    for (let k of sides)flag(k*span,y,-4.9,6.85,1.03);
  }
  // Selkirk, five fixed spans flanking one vertical lift. Centre clear for play.
  const liftPiers=W=>[-.366,-.09,.09,.256,.42].map(f=>({
     x:f*W,z:0,rx:Math.abs(f)>.12?1.68:2.28,rz:Math.abs(f)>.12?4.34:5.62
  }));
  function lift(W) {
    const A=W*.09,H=9.86,D=7.925,T=H+19.65,L=225.552;
    const blue=0x5085a5, edge=0x94bed3, shadow=0x315775, pin=0x294555;
    deck(L,H,D,0x71828b,1);
    for(const {x,rx,rz} of liftPiers(W)) {
      fr(0x706e69,x,-1.55,0,2*rx+1.12,2.65,rz*2+.8,2*rx,2*rz);
      fr(0xaaa295,x,1,0,2*rx,5,2*rz,rx*1.62,rz*1.91);
      fr(0xd8dde0,x,-.25,0,2*rx+1.65,.54,rz*2+1.71,2*rx+.39,rz*2+.36,x,0,snow);
      b(rock,x,5.84,0,2*rx,.26,rz*1.95);
      b(0xbab7ab,x,6.12,0,2*rx+.24,.48,rz*2+.211,snow);
      for(const s of sides){
        b(0x898783,x,3.86,s*rz*.957,.66,4.6,.14);
        b(shadow,x,6.52,s*3.17,.94,.44,.77);
        b(0xd0c9ba,x,3.92,s*rz*.975,.44,1.63,.084);
      }
    }
    const xs=[-L/2,...liftPiers(W).map(p=>p.x),L/2];
    for(let j=0;j<xs.length-1;j++) {
      const a=xs[j],d=xs[j+1],n=Math.max(3,Math.round((d-a)/4.25));
      const centre=j===2, bottom=centre?H-.39:6.91;
      for(const k of sides){
        truss(a+.12,d-.12,bottom,3.3*k,centre?1.38:2.28,n,blue,.216);
        b(0x2d4d63,(a+d)/2,bottom-.146,3.32*k,d-a,.12,.49);
        if(!centre){
          for(let h=1;h<n;h+=2){
            const x=a+(d-a)*h/n;
            beam(edge,[x,bottom,3.41*k],[x,9.21,3.41*k],.096);
          }
        }
      }
      for(let i=0;i<n;i++) {
        const x=a+(d-a)*i/n,x1=a+(d-a)*(i+1)/n;
        b(shadow,x,bottom+.08,0,.24,.38,6.97);
        beam(shadow,[x,bottom+.18,-3.25],[x1,bottom+.18,3.25],.126);
        beam(shadow,[x,bottom+.18,3.25],[x1,bottom+.18,-3.25],.126);
        if(centre){
          b(0x455865,x,H-.78,0,.32,.35,7.47);
          for(let k of sides)b(0x627789,x+.12,H-.24,k*3.74,.15,.56,.22);
        }
      }
    }
    // Steel spreaders and shoes supporting each lift tower.
    for(const k of sides){
      const x=A*k;
      for(let s of sides){
        b(blue,x,8.08,s*3.3,1.12,2.36,.77);
        b(shadow,x,6.99,s*3.3,1.65,.19,1.35);
        b(blue,x,9.11,s*3.32,1.71,.26,1.01);
        beam(blue,[x,6.92,3.4*s],[x,9.01,4.17*s],.31);
        b(0x2e4e5c,x,8.9,s*4.23,.46,.58,.26);
        b(0xb7dbcb,x,8.92,s*4.4,.23,.23,.12);
      }
      b(blue,x,7.14,0,.71,.44,7.6);
      b(shadow,x,6.5,0,2.05,.19,7.47);
    }
    for(const k of sides) {
      const x=A*k;
      b(blue,x+k*.65,T-.14,0,3.23,1.26,10.52,edge);
      b(pin,x+k*.65,T-.76,0,3.33,.22,10.72);
      b(edge,x+k*.65,T+.56,0,3.45,.25,10.81,snow);
      for(const u of sides) {
        const z=u*4.13;
        const left=[x-.95*k,H-.58,z], right=[x+3.5*k,H-.58,z];
        const vert=(f,l)=>[x+k*(l<0?-.95:3.5-2*f),H-.58+(T-H+.58)*f,z];
        beam(blue,left,vert(1,-1),.42,.44);beam(blue,right,vert(1,1),.47);
        for(let i=0;i<5;i++) {
          let a=vert(i/5,-1),d=vert(i/5,1),e=vert((i+1)/5,-1),f=vert((i+1)/5,1);
          beam(edge,a,d,.21);beam(blue,a,f,.164);beam(blue,d,e,.164);
          b(blue,a[0],a[1],a[2],.46,.43,.52);b(blue,d[0],d[1],d[2],.49,.43,.52);
          if(i<2)continue;
          const zrev=p=>[p[0],p[1],-p[2]];
          beam(blue,a,zrev(e),.176);
          if(u<0)beam(edge,a,zrev(a),.22);
        }
        for(const off of [-.69,.69]) {
          const X=x+k*(.4+off),Y=T+1.15;
          // Sheave wheels with snow along their rims.
          for(let i=0;i<10;i++){
            const rim=i=>[X+.69*Math.cos(i*pi/5),Y+.69*Math.sin(i*pi/5),z];
            beam(i<5?edge:blue,rim(i),rim(i+1),.39,.17);
            if(i%2===0)beam(blue,[X,Y,z],rim(i),.23,.14);
          }
          beam(shadow,[X,Y,z-.56],[X,Y,z+.56],.27);
        }
        beam(pin,[x-.56*k,T+.86,z],[x-.56*k,H+.2,z],.094);
        beam(pin,[x+k*1.84,T+.86,z],[x+k*1.84,T-1.8,z],.09);
        b(pin,x+k*1.84,T-2.46,z,1.27,1.59,.65);
      }
      b(blue,x+.54*k,T+.02,0,3.45,.22,10.89);
      b(edge,x+.54*k,T-1.26,0,3.12,.33,9.45);
      b(0xa7aba3,x+.8*k,T-1.91,0,1.36,1.85,7.92);
      for(let j=-3;j<=3;j++)b(blue,x+.8*k,T-1.91,j*1.11,1.58,1.84,.114);
      // Top safety platforms with light railings and service access.
      for(let s of sides){
        b(edge,x+.7*k,T+1.61,s*5.18,3.26,.091,.098);
        for(let u of [-1.41,0,1.41])b(blue,x+.7*k+u,T+1.17,s*5.18,.092,.98,.11);
        const xx=x+.7*k+s*1.58;
        b(blue,xx,T+1.6,0,.09,.092,10.32);
        for(let u of [-2,0,2])b(blue,xx,T+1.17,u*1.77,.093,.99,.092);
      }
      for(let s of sides)beam(edge,[x-.77*k,H+.19,4.3*s],[x-.77*k,T,4.3*s],.12);
      for(const v of [-1,0,1])b(metal,x-k*.98,T-2.13,3.3*v,.154,.17,2.87);
      for(const z of [-2.9,2.9]) {
        b(blue,x,H+1.43,z,.08,1.34,.54);
        b(red,x-k*.06,H+1.76,z,.07,.34,.34);
      }
    }
    for(const s of sides)for(let i=0;i<32;i++){
      const curve=(i,drop,y)=>{let p=i/16-1;return [p*A,y-drop*(1-p*p),3.82*s];};
      beam(dark,curve(i,1.1,T+.45),curve(i+1,1.1,T+.45),.073);
      beam(dark,curve(i,10.15,T-3.68),curve(i+1,10.15,T-3.68),.077);
    }
    // Weathered operator cabin perched to one side of the roadway.
    const X=0,Z=-4.22,Y=H+1.74;
    b(blue,X,Y-.19,Z,4.22,.43,3.67);
    for(const s of sides){
      beam(blue,[1.51*s,H-.49,-3.29],[1.51*s,Y-.26,-5.81],.21);
      beam(blue,[1.51*s,H-.49,-3.29],[1.51*s,Y-.26,-3.45],.24);
      beam(blue,[1.85*s,H-.46,-3.36],[2.34*s,Y,-5.67],.24);
    }
    b(0x92948a,X,Y+1.24,Z,3.18,2.52,3.13);
    for(const s of sides){
      b(glass,X,Y+1.62,Z+s*1.581,2.93,1.22,.128);
      b(glass,X+1.62*s,Y+1.62,Z,.13,1.22,2.84);
      for(const v of [-1.41,-.52,.52,1.41]){
        b(edge,v,Y+1.62,Z+s*1.68,.075,1.25,.11);
        b(edge,1.72*s,Y+1.62,Z+v,.09,1.25,.08);
      }
      for(let j=-4;j<=4;j++){
        b(j%2?0x7d837e:0x898c84,j*.33,Y+.49,Z+1.581*s,.293,.94,.071);
      }
      b(metal,X,Y+.98,Z+1.64*s,3.37,.11,.23,snow);
    }
    fr(iron,X,Y+2.51,Z,4,.79,3.86,1.18,.77);
    fr(snow,X,Y+2.65,Z,4,.79,3.86,1.18,.77);
    pole(black,.41,Y+3.24,Z,.068,.041,2.3,6);
    for(let s of sides) {
      b(blue,0,H-.64,3.88*s,L,.44,.46);
      b(edge,0,H-.38,3.9*s,L,.11,.5);
    }
    // Winter obliques show enclosed rounded blue sheave caps, dark bearings,
    // plate gussets and inclined end panels. Retain the original interior wheels.
    for(const k of sides){
      const x=A*k-.57*k,z=k*4.72;
      for(const a of [-.36,.36])beam(edge,[x+a,H+.41,z],[x+a,T+.38,z],.079);
      for(let j=0;j<39;j++){
        const y=H+.76+j*.49;
        two(metal,[x-.36,y,z],[x-.36,y+.057,z],[x+.36,y+.057,z],[x+.36,y,z]);
        if(j%4===1){
          for(const a of [-.36,.36])beam(blue,[x+a,y,4.13*k],[x+a,y,z],.066);
        }
      }
    }
    for(const k of sides)for(const u of sides){
      const x=A*k,z=4.13*u;
      for(const off of [-.69,.69]){
        const X=x+k*(.4+off),Y=T+1.15;
        const hood=(j,face)=>[X+.763*Math.cos(j*pi/8),Y+.79*Math.sin(j*pi/8),z+face*.39];
        for(let j=0;j<8;j++){
          q(j>1&&j<6?snow:blue,hood(j,-1),hood(j+1,-1),hood(j+1,1),hood(j,1));
          for(const f of sides){
            const mid=[X,Y,z+.39*f];
            if(f>0)t(blue,mid,hood(j,f),hood(j+1,f));else t(blue,mid,hood(j+1,f),hood(j,f));
          }
        }
        b(blue,X,Y-.24,z,1.46,.49,.79);
        beam(pin,[X,Y,z-.49],[X,Y,z+.49],.24);
      }
      const Z=z+.246*u;
      for(let j=1;j<=4;j++){
        const y=H-.58+(T-H+.58)*j/5;
        for(const sign of sides){
          const X=x+k*(sign<0?-.95:3.5-.4*j);
          const tab=(d,h)=>[X-sign*k*d,y+h,Z];
          two(blue,tab(-.16,-.43),tab(.43,-.16),tab(.43,.16),tab(-.16,.43));
        }
      }
      const toe=x+k*3.5;
      b(shadow,toe,H+.22,z,.8,.45,.77);
      beam(blue,[toe,H+.43,z],[toe+1.34*k,H-.32,z],.18);
      // Additional upper chord on the moving span and the underside cross bearer.
      b(edge,x*.5,H+1.06,u*3.42,A-.41,.112,.26,snow);
      b(shadow,x*.5,H-.97,u*3.31,A-.15,.38,.28);
      for(let j=0;j<5;j++)beam(blue,[x*(j+.06)/5,H-.91,u*3.33],[x*(j+.87)/5,H-.32,u*3.33],.127);
      // Shoulder guard and handrail follow the surveyed bank elevation.
      const end=k<0?8.42:7.25,pt=(f,h)=>[k*(L/2+27.8*f),H+(end-H)*f+h,u*3.76];
      beam(steel,pt(0,.54),pt(1,.54),.13,.32);
      beam(metal,pt(0,1.04),pt(1,1.04),.115);
      for(let j=1;j<=7;j++)beam(iron,pt(j/7,-.17),pt(j/7,1.04),.106);
    }

  }
  // Broken shelf ice and drifts banked against a pier, and icicles below the deck.
  const rime=0x10c3d3de,drifted=0x10eef3f8;
  function collar(x,z,rx,rz,rand){
    const N=30,ring=[];
    for(let i=0;i<N;i++){
      const a=i*2*pi/N,c=Math.cos(a),s=Math.sin(a),k=1/Math.max(Math.abs(c)/rx,Math.abs(s)/rz,(Math.abs(c)/rx+Math.abs(s)/rz)*.76);
      // Wind from the north-west piles snow on the lee side.
      const lee=.5+.5*Math.cos(a-.8),w=.7+rand()*.7+1.5*lee,h=.2+.2*rand()+.5*lee,at=(r,y)=>[x+c*(k+r),y,z+s*(k+r)];
      ring.push([at(-.25,h+.16),at(.16,h),at(w*.42,h*(.52+.2*rand())),at(w,.1+.05*rand()),at(w+.55+rand()*.5,-.02)]);
    }
    for(let i=0;i<N;i++){const a=ring[i],d=ring[(i+1)%N];for(let j=0;j<4;j++)q(j===3?rime:drifted,a[j],d[j],d[j+1],a[j+1])}
  }
  function icicles(x0,x1,y,z,count,rand){
    for(let i=0;i<count;i++){
      const group=rand(),x=x0+(x1-x0)*(i+rand())/count;if(group<.35)continue;
      const h=.12+.75*rand()**2.2*group,r=.018+.03*h,tip=[x+.02*rand(),y-h,z];
      const c=[[x-r,y,z-r],[x+r,y,z-r],[x+r,y,z+r],[x-r,y,z+r]];
      for(let j=0;j<4;j++)t(rime,c[(j+1)%4],c[j],tip);
    }
  }
  function damWinter(W){
    const rand=seed(4471);
    for(const {x} of damPiers(W))collar(x,-2.2,2.6,10.4,rand);
    for(let j=0;j<6;j++)for(const z of [-5.36,-4.95,5.4])icicles((j-3)*W/6+2,(j-2)*W/6-2,z<-5?5.55:5.81,z,z<0?46:26,rand);
    for(let j=0;j<6;j++)icicles((j-3)*W/6+2,(j-2)*W/6-2,10.82,-5.05,38,rand);
  }
  function liftWinter(W){
    const rand=seed(5521),L=225.552,H=9.86;
    for(const {x,rx,rz} of liftPiers(W)){
      collar(x,0,rx+.62,rz+.55,rand);
      for(const s of sides)icicles(x-rx,x+rx,5.9,s*(rz+.08),16,rand);
    }
    const xs=[-L/2,...liftPiers(W).map(p=>p.x),L/2];
    for(let j=0;j<xs.length-1;j++){
      const a=xs[j],d=xs[j+1],n=Math.max(3,Math.round((d-a)/4.25)),centre=j===2,bottom=centre?H-.39:6.91;
      for(const k of sides){
        // Floor beam brackets carry the walkways outside each truss. Snow rests along both chords.
        for(let i=0;i<=n;i++){
          const x=a+(d-a)*i/n;
          beam(0x315775,[x,H-.55,k*4.05],[x,Math.max(bottom+.1,H-1.75),k*3.42],.13,.1);
          b(0x315775,x,H-.62,k*3.75,.14,.2,.86);
        }
        beam(drifted,[a+.3,bottom+.17,k*3.3],[d-.3,bottom+.17,k*3.3],.09,.3);
        b(0x5085a5,(a+d)/2,bottom+.02,k*3.52,d-a-.5,.36,.045);
        icicles(a+1,d-1,centre?H-.86:6.76,k*3.45,Math.round((d-a)*1.1),rand);
        icicles(a+1,d-1,H-.87,k*3.98,Math.round((d-a)*.9),rand);
      }
    }
  }
  function pointed(x,y,z,w,h,facing=1) {
    const win=(c,W,H,F,off)=> {
      const a=facing?W:.14,d=facing?.14:W;
      b(c,x+off*(1-facing),y+(H-W*.55)/2,z+off*facing,a,H-W*.55,d);
      fr(c,x+off*(1-facing),y+H-W*.55,z+off*facing,a,W*.55,d,facing?.03:.14,facing?.14:.03);
    };
    win(0xd3c8b2,w+.25,h+.24,.1,0);
    win(ink,w,h,.12,.079);
    b(metal,x+.163*(1-facing),y+h*.45,z+.163*facing,.067,h*.84,.067);
  }
  function masonry(x,z,u,v,Y,w,h,base) {
    let j=671;
    const rnd=()=>((j=(Math.imul(j,1664525)+1013904223)>>>0)/4294967296);
    for(let y=Y;y<Y+h-.16;y+=.398) {
      for(let offset=0;offset<w-.2;){
        const len=Math.min(w-offset,.41+rnd()*.72), tint=Math.round(-19+rnd()*31);
        const p=(a,b)=>[x+a*u,b,z+a*v],b=y+.351,r=offset+len-.042;
        if(rnd()<.7)q(base+0x10101*tint,p(offset,y),p(r,y),p(r,b),p(offset,b));
        offset+=len;
      }
    }
  }

  // Hipped roofs with an exposed shingle edge, stone stacks and sash windows.
  function hip(x,y,z,w,d,h,c=0x514338){
    const W=Math.max(.045,w-d),D=Math.max(.045,d-w);
    b(c,x,y-.04,z,w,.18,d);
    fr(c,x,y,z,w,h,d,W,D);
    fr(snow,x,y+.14,z,w+.08,h,d+.08,W,D);
  }
  function stack(x,z,y,h,c=stone){
    b(c,x,y+h*.5,z,.78,h,.81);
    b(c,x,y+h-.13,z,.94,.27,.94,snow);
    b(ink,x,y+h+.02,z,.46,.06,.42);
  }
  function shutter(x,y,z,side,w=.89,h=1.45,edge=cream){
    const Z=z+side*.036;
    b(edge,x,y,Z,w+.18,h+.2,.103);
    b(glass,x,y,Z+.076*side,w,h,.098);
    b(edge,x,y,Z+.135*side,w,.068,.055);
    b(edge,x,y,Z+.135*side,.053,h,.055);
    b(edge,x,y-h/2-.098,Z+.081*side,w+.29,.112,.21,snow);
  }
  function dormer(x,y,z,side,c=wood){
    b(c,x,y+.48,z-side*.66,1.42,1.18,1.6);
    fr(c,x,y+1.06,z-side*.66,1.63,.53,1.86,.01,1.86);
    fr(snow,x,y+1.16,z-side*.66,1.69,.53,1.93,.01,1.93);
    shutter(x,y+.58,z+side*.14,side,.75,.8,c);
  }
  function chapel(style){
    historicMesh=true;
    const Peter=style===2,Little=style===0;
    frame(0,0,0,Peter?-.32:Little?.77:1.16,Peter?1:.9);
    const wall=Peter?0xb9ac95:Little?0xc1ad87:0xb3a793,roofing=Peter?0x59564e:0x57524e;
    b(rock,0,-.49,0,21.95,1.7,12.52);
    b(wall,0,2.98,0,21.4,6,12);
    roof(0,6.12,0,21.9,12.52,4.65,wall);
    masonry(-10.7,6.023,1,0,.4,21.4,5.55,wall);
    masonry(10.7,-6.023,-1,0,.4,21.4,5.55,wall);
    for(const s of sides) {
      b(roofing,0,5.91,6.12*s,21.82,.31,.19);
      for(let i=0;i<4;i++) {
        const x=-7.97+i*5.27;
        if(s>0) pointed(x,1.34,6.02,1.15,3.5);
        else {
          b(ink,x,2.66,-6.08,1.15,2.73,.137);
          fr(ink,x,4,-6.08,1.15,.84,.137,.08,.137);
        }
        b(stone,x,1.31,6.15*s,1.52,.19,.43,snow);
      }
      for(const X of [-10.74,10.74])beam(roofing,[X,6,6.18*s],[X,10.87,0],.27);
    }
    b(wood,10.83,1.55,0,.24,3.1,1.84);
    if(Peter) {
      b(cream,-9.38,9.24,0,3.48,8.44,3.66);
      for(let u of sides)for(let i of sides)b(dark,-9.38+u*1.71,9.8,i*1.785,.16,7.3,.17);
      for(let i of sides){
        pointed(-9.38+i*.82,10.95,1.87,.9,1.93);
        b(glass,-11.19,11.95,i*.82,.18,1.86,.78);
      }
      for(let Y of [10.4,13.3])b(ink,-9.38,Y,0,3.72,.24,3.96,white);
      pole(roofing,-9.38,13.38,0,2.62,.078,6.07,8);
      pole(ink,-9.38,19.42,0,.058,.05,1.25,5);
      b(iron,-9.38,20.25,0,.086,.086,.69);
      b(trim,-11.77,1.61,0,2.14,3.27,3.28);roof(-11.77,3.24,0,2.33,3.66,1.41,trim);
      b(ink,-12.89,1.42,0,.17,2.84,2.16);
      for(let x of [0,6])b(cream,x,10.81,0,.72,1.33,.75,snow);
      flag(-13.3,0,5.2,10.9,.78);

    } else if(Little) {
      // Warm stone tower, cedar bell stage, round spoke window and red entry.
      const cedar=0x91684a,door=0x772c27,X=-10.64;
      b(0xcbb68b,X,4.43,0,3.93,9.44,4.78);
      fr(cedar,X,9.13,0,4.26,2.35,5.06,3.31,3.42);
      fr(snow,X,9.25,0,4.26,2.35,5.06,3.31,3.42);
      b(cedar,X,12.83,0,3.32,2.83,3.47);
      for(const s of sides){
        b(ink,X,12.46,s*1.76,1.64,1.61,.13);
        b(ink,X+s*1.68,12.46,0,.13,1.61,1.64);
        fr(ink,X,13.23,s*1.76,1.64,.81,.13,.04,.13);
        fr(ink,X+s*1.68,13.23,0,.13,.81,1.64,.13,.04);
        for(let j=0;j<9;j++){
          const w=1.6-Math.max(0,j-6)*.47;
          b(0x5e4839,X,11.85+j*.216,s*1.865,w,.073,.088);
          b(0x5e4839,X+s*1.79,11.85+j*.216,0,.088,.073,w);
        }
      }
      for(const h of [11.54,14.16]){
       b(0x584136,X,h,0,3.61,.156,3.71,snow);
       b(0x966f4e,X,h-.124,0,3.49,.109,3.63);
      }
      for(const s of sides){
       for(const k of sides)b(0x644532,X+1.62*s,12.86,k*1.724,.144,2.62,.145);
       b(cream,-14.52,1.37,s*1.035,.093,2.718,.105);
       for(let j=0;j<2;j++){
        b(0x491c1a,-14.486,.788+j*1.121,s*.522,.058,.907,.698);
        b(0x782c2a,-14.523,.788+j*1.121,s*.522,.035,.796,.59);
       }
       b(0xc09657,-14.563,1.233,s*.177,.065,.212,.052);
       beam(0x665952,[-14.7,1.038,s*1.294],[-15.91,.713,s*1.294],.07);
       for(let k of [0,1])b(iron,-14.7-k*1.21,.382-k*.134,s*1.294,.066,1.311-k*.315,.068);
      }
      for(let j=0;j<4;j++)b(rock,-14.628-j*.363,.133-j*.113,0,.4,.237,2.87,snow);
      hip(X,14.24,0,4.2,4.26,1.61);
      pole(iron,X,15.85,0,.065,.043,1.28,6);
      b(door,-13.39,1.52,0,1.87,3.12,3.06);roof(-13.42,3.04,0,2.14,3.44,1.82,door);
      for(let s of sides){
        b(0x602420,-14.39,1.35,.52*s,.16,2.7,.99);
        beam(white,[-14.53,3.11,1.74*s],[-14.53,4.96,0],.1);
      }
      const disk=(x,y,r,a)=>[x,y+r*Math.cos(a),r*Math.sin(a)];
      for(let j=0;j<24;j++){
        const a=j*pi/12;
        for(const [X,Y,R,c] of [[-12.66,6.75,.79,white],[-12.69,6.75,.666,glass],[-14.49,2.69,.93,glass]]){
          if(Y<3&&j>=6&&j<18)continue;
          t(c,[X,Y,0],disk(X,Y,R,a+pi/12),disk(X,Y,R,a));
          if(j%3===0)beam(white,[X-.04,Y,0],disk(X-.04,Y,R,a),.065);
        }
      }
    } else {
      // St Clement's square limestone tower, parapet, Gothic openings and vane.
      const X=-12.86;
      b(wall,X,5.82,0,5.4,12.04,5.54);
      masonry(-15.588,-2.77,0,1,.16,5.53,11.35,wall);
      masonry(-15.52,2.791,1,0,.13,5.35,11.35,wall);
      b(0xd4c9ae,X,11.66,0,5.73,.43,5.9,snow);
      hip(X,11.82,0,5.38,5.52,.48);
      for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)if(u||v)
        b(wall,X+u*2.17,12.23,2.31*v,1.1,.95,1.12,snow);
      for(const s of sides){
        b(ink,X,2.37,2.83*s,1.05,1.26,.15);
        b(cream,X,2.37,2.93*s,.063,1.26,.06);
        b(ink,X,8.34,2.83*s,1.18,2.9,.15);
        fr(ink,X,9.78,2.83*s,1.18,.92,.15,.03,.15);
        for(let j=0;j<10;j++)b(0x584d41,X,7.05+j*.28,2.92*s,1.13,.068,.08);
      }
      b(ink,-15.62,8.34,0,.15,2.9,1.07);fr(ink,-15.62,9.78,0,.15,.92,1.07,.15,.03);
      b(ink,-15.62,1.64,0,.16,3.4,2.01);fr(ink,-15.62,3.32,0,.16,1.47,2.01,.16,.05);
      for(const s of sides)b(0x50332b,-15.74,1.67,.48*s,.09,3.08,.91);
      pole(ink,X,12.15,0,.073,.046,2.32,5);
      b(ink,X,13.6,0,.093,.094,1.6);
      fr(ink,X,14,0,.11,.42,.85,.11,.5);
      beam(ink,[X,14,0],[X,14.66,.37],.18);
      beam(ink,[X,14,-.28],[X,14.53,-.65],.22);
    }
    // Low limestone headstones on the snow behind each historic church.
    for(let i=-4;i<=4;i++)for(let j=0;j<3;j++){
      const x=3.51*i+.24*Math.sin(j*i+3),z=-9-j*3.7+Math.sin(i+j),h=.57+.33*Math.cos(i*4+j);
      b(i%3?rock:metal,x,.46,z,.75,h+.35,.29,snow);
      b(grey,x,.085,z,1.12,.4,.71,snow);
    }
  }
  // Parks Canada, Lower Fort Garry. The full ride uses a 450 ft square
  // enclosure with roughly 50 ft bastions and 3 ft Tyndall stone walls.
  // Lower Fort Garry. Corner records, in order, represent the round SW tower,
  // the NW bakehouse, the NE powder magazine and the SE service building.
  // The latter three rectangles are inside their bastions, not substitutes for
  // them. The terrain pass draws all of the buildings except the circular SW.
  // https://www.mhs.mb.ca/docs/sites/lowerfortgarry.shtml
  // https://publications.gc.ca/collections/collection_2019/pc/R61-2-7-51-eng.pdf
  // https://www.parkscanadahistory.com/publications/fortgarry/mgt-plan-e-1994.pdf
  // https://winnipegarchitecture.ca/wp-content/uploads/2013/04/Tyndall-Stone.pdf
  {
    const records=new Map();
    for(const part of SURVEY.buildings){
      if(part.s<3000||part.s>3410)continue;
      const key=String(part.id).split('@')[0];
      if(!/^w(?:154197633|154198927|138740720[12]|15420018[0458]|154198936|154200179|639809132)$/.test(key))continue;
      part.kind='fort';
      const count=part.ring.length;
      records.set(key,{x:part.ring.reduce((a,p)=>a+p[0],0)/count,
                       z:part.ring.reduce((a,p)=>a+p[1],0)/count,h:part.height});
    }
    const corners=[
      records.get('w154197633')||{x:474.56,z:-3082.51,h:6.1},
      records.get('w154198927')||{x:562.95,z:-3189.90},
      records.get('w1387407201')||{x:670.925,z:-3102.10},
      records.get('w1387407202')||{x:583.125,z:-2994.775}
    ];
    const x=corners.reduce((t,k)=>t+k.x,0)/4,z=corners.reduce((t,k)=>t+k.z,0)/4;
    const lat=50.084329-z/111230,lon=x/71500-96.939653,s=river.toS(lat,lon);
    const y=surveyGround(s,x,z);
    function fort(){
      const stoneFace=0xc5b89f,opening=0x464337,R=7.62;
      const ground=(X,Z)=>surveyGround(river.toS(50.084329-Z/111230,X/71500-96.939653),X,Z)-y;
      const base=corners.map(c=>ground(c.x,c.z));
      let salt=17937;
      const rnd=()=>((salt=(Math.imul(1664525,salt)+1013904223)>>>0)/4294967296);
      const tint=()=>stoneFace+(Math.floor(25*rnd())-14)*0x10101;
      // The flagstaff is just inside the river gate. Historic photographs show
      // a red ensign here. The flag is undulating geometry with a Union canton.
      function ensign(X,Y,Z){
        const H=15.24;
        pole(cream,X,Y-.53,Z,.168,.091,H+.53,9);
        pole(yellow,X,Y+H,Z,.145,.087,.21,7);
        const pos=(u,v,r=0)=>[X+u,Y+H-.26-v+.089*Math.sin(3*u)-.035*u,Z+.22*Math.sin(2.36*u)+r];
        for(let j=0;j<16;j++){
          const a=j*.24,d=a+.24;
          const band=(c,l,h,l2=l,h2=h,r=0)=>two(c,pos(a,l,r),pos(a,h,r),pos(d,h2,r),pos(d,l2,r));
          if(j>=8){band(0xc1332a,0,1.92);continue}
          band(0x213a60,0,.96);band(0xc1332a,.96,1.92);
          for(const side of sides){
            const diag=(k,v)=>Math.max(0,Math.min(.96,k+v));
            for(const f of [u=>u/2,u=>.96-u/2]){
              const l=f(a),h=f(d);
              band(white,diag(l,-.082),diag(l,.082),diag(h,-.082),diag(h,.082),.012*side);
            }
            band(white,.327,.633,.327,.633,.022*side);
            band(red,.384,.576,.384,.576,.042*side);
            if(j===3||j===4){
              const a0=Math.max(a,.8),d0=Math.min(d,1.12);
              const bar=(c,a,d,r)=>two(c,pos(a,0,r),pos(a,.96,r),pos(d,.96,r),pos(d,0,r));
              bar(white,a0,d0,.031*side);
              bar(red,Math.max(a,.866),Math.min(d,1.054),.044*side);
            }
          }
        }
      }
      // Local +X follows each wall clockwise on the map. +Z faces the yard.
      // Locate the gates on the surveyed paths crossing the three walls.
      for(let side=0;side<4;side++){
        const A=corners[side],D=corners[(side+1)%4],dx=D.x-A.x,dz=D.z-A.z,
              L=Math.hypot(dx,dz),ux=dx/L,uz=dz/L,angle=Math.atan2(-uz,ux);
        // Move the south wall centreline out by half a thickness to clear the
        // back of the mapped York Boat shelter on the inner face.
        const correction=side===3?-.58:0;
        const X=A.x-uz*correction,Z=A.z+ux*correction;
        const level=(d,r=0)=>ground(X+ux*d-uz*r,Z+uz*d+ux*r);
        frame(X-x,0,Z-z,angle);
        function stretch(from,to){
          const bays=Math.max(1,Math.round((to-from)/4.572));
          const dd=(to-from)/bays,stations=[];
          for(let j=0;j<=bays;j++){
            const u=from+dd*j,lo=level(u);
            stations.push({u,lo,foot:Math.min(lo,level(u,-.53),level(u,.53))-.88});
          }
          for(let j=0;j<=bays;j++){
            const a=stations[j],before=stations[j-1]||a,after=stations[j+1]||a;
            a.h=a.lo+2.72+Math.min(.34,Math.max(-.34,(before.lo+after.lo-2*a.lo)*.23));
          }
          for(let j=0;j<bays;j++){
            const A=stations[j],B=stations[j+1],u=A.u,v=B.u;
            const face=(c,a,b,d,e,r)=>q(c,[u,a,r],[u,b,r],[v,d,r],[v,e,r]);
            // Three-foot Tyndall limestone wall with a narrow weathered base.
            face(stoneFace,A.foot,A.h,B.h,B.foot,-.4572);
            face(0xb8ad98,A.h,A.foot,B.foot,B.h,.4572);
            face(rock,A.foot,A.lo+.21,B.lo+.21,B.foot,-.469);
            face(0x9c927e,A.h-.13,A.h,B.h,B.h-.13,-.48);
            face(0xdce7f0,A.h,A.h+.129,B.h+.129,B.h,-.504);
            face(0xcbd7e4,A.h+.129,A.h,B.h,B.h+.129,.504);
            q(snow,[u,A.h+.129,-.504],[u,A.h+.129,.504],[v,B.h+.129,.504],[v,B.h+.129,-.504]);
            // Offset blocks with staggered joints, inclined with the wall top.
            const high=d=>A.h+(B.h-A.h)*(d-u)/dd;
            function patch(c,l,r,low,hi,out){
              q(c,[l,high(l)+low,out],[l,high(l)+hi,out],[r,high(r)+hi,out],[r,high(r)+low,out]);
            }
            for(let k=0;k<6;k++){
              let l=u;
              while(l<v-.14){
                const r=Math.min(v,l+.48+.74*rnd());
                if(rnd()<(side===2?.74:.29))patch(tint(),l+.023,r-.023,-.52-.36*k,-.195-.36*k,-.473);
                l=r;
              }
            }
            const m=(u+v)/2;
            patch(opening,m-.13,m+.13,-1.24,-.84,-.496);
            patch(0xe4d7c5,m-.217,m+.217,-1.315,-1.24,-.508);
          }
        }
        if(side===3){stretch(R-.36,L-R+.36);continue}
        // The crossings of the mapped path segments with each curtain wall,
        // west to east. The north opening lies 15 m west of its wall midpoint.
        const [px,pz]=[[518.526,-3135.927],[605.197,-3155.547],[626.858,-3048.234]][side];
        const mid=(px-X)*ux+(pz-Z)*uz,half=side===1?1.83:2.2,g=level(mid);
        stretch(R-.39,mid-half-.24);stretch(mid+half+.24,L-R+.39);
        for(const sign of sides){
          const post=mid+sign*(half+.49);
          b(0xb4a58b,post,g+1.23,0,1.05,4.17,1.27);
          b(rock,post,g+.05,0,1.22,.72,1.43);
          b(0xd6cbb5,post,g+3.06,0,1.22,.26,1.42);
          b(0xc1b49e,post,g+3.33,0,1.31,.25,1.56,snow);
          // The two main gates are folded back. The smaller north gate is shut.
          const closed=side===1;
          const U=mid+sign*half,V=closed?0:.24;
          frame(X-x+ux*U-uz*V,g,Z-z+uz*U+ux*V,angle+(closed?0:sign*pi/2));
          const m=-sign*half/2;
          for(let j=0;j<7;j++){
            const u=-sign*half*(j+.5)/7;
            b(j%2?0x725344:0x805e46,u,1.26,0,half/7-.008,2.6,.185);
          }
          for(const h of [.4,2.12])b(iron,m,h,-.116,half-.12,.12,.084);
          b(wood,m,2.61,0,half,.13,.24,snow);
          beam(wood,[-.08*sign,.29,.15],[-sign*(half-.08),2.28,.15],.125,.13);
          frame(X-x,0,Z-z,angle);
        }
        if(side===2)ensign(mid-5.1,level(mid-5.1,3.8),3.8);
      }
      // An open drum surrounds each east building. The NW bakehouse breaks
      // the circle toward the yard. Only the SW bastion has a full conical roof.
      for(let k=0;k<4;k++){
        const C=corners[k],g=base[k],N=36,face=Math.atan2(z-C.z,x-C.x);
        const H=k===0?2.97:2.84;
        frame(C.x-x,g,C.z-z,-face);
        const P=(j,r,h)=>[r*Math.cos(j*2*pi/N),h,r*Math.sin(j*2*pi/N)];
        const gap=k===1?4:1;
        for(let j=gap;j<N-gap;j++){
          const l=j+1;
          q(tint(),P(j,R,-1.55),P(j,R,H),P(l,R,H),P(l,R,-1.55));
          q(rock,P(j,R-.914,H),P(j,R-.914,-1.55),P(l,R-.914,-1.55),P(l,R-.914,H));
          q(snow,P(j,R+.06,H),P(j,R-.96,H),P(l,R-.96,H),P(l,R+.06,H));
          q(0xd9e3ec,P(j,R+.06,H-.13),P(j,R+.06,H),P(l,R+.06,H),P(l,R+.06,H-.13));
          if(j%3===0)q(opening,P(j+.32,R+.055,1.5),P(j+.32,R+.055,2),P(j+.68,R+.055,2),P(j+.68,R+.055,1.5));
        }
        for(const side of sides){
          const j=side*gap;
          two(stone,P(j,R,-1.55),P(j,R,H),P(j,R-.914,H),P(j,R-.914,-1.55));
        }
        if(k===0){
          const peak=C.h;
          b(wood,R-.35,1.27,0,.28,2.74,2.7);
          b(rock,R-.34,2.77,0,.95,.39,2.93,snow);
          pole(0x554a40,0,H-.05,0,R+.31,R+.31,.22,N);
          pole(snow,0,H+.17,0,R+.34,.08,peak-H-.17,N);
          for(const sign of sides){
            b(rock,-1.23,peak-.78,sign*2.21,.8,1.39,.81);
            b(stone,-1.23,peak-.11,sign*2.21,.94,.19,.93,snow);
            const u=sign*5.54;
            b(stone,u,H+.89,0,1.94,1.52,1.38);
            b(glass,u+sign*.99,H+1.09,0,.14,.87,.83);
            fr(snow,u,H+1.62,0,2.02,.64,1.62,2.02,.02);
          }
        }
      }

      // The main heritage footprints retain their own centre, angle and
      // LiDAR roof height. Distances below are in their local building frames.
      function heritageAt(key,angle,draw){
        const C=records.get(key);if(!C)return;
        frame(C.x-x,ground(C.x,C.z),C.z-z,-angle);
        draw(C.h);
      }
      heritageAt('w154198936',.681+Math.PI/2,H=>{
        // Big House. The long gallery faces the river. The kitchen projects to
        // the rear of the south end, with its own hipped roof and small dormer.
        const X=1.75,Z=-4.95,edge=0x633e32,facade=0xd9c9a7;
        b(rock,X,-.22,Z,22.65,2,8.96);
        b(facade,X,2.37,Z,22.65,3.29,8.96);
        b(white,X,.79,Z,26.53,.25,11.91);
        b(edge,X,3.7,Z,26.72,.26,12.25);
        hip(X,3.79,Z,26.85,12.48,H-3.93);
        b(rock,10,-.24,7.06,10.42,1.45,13.54);
        b(cream,10,1.96,7.06,10.42,3.18,13.54);
        hip(10,3.57,7.06,10.87,14.05,2.96);
        b(cream,-12.33,1.51,-3.61,5.96,4.07,8.8);
        hip(-12.33,3.55,-3.61,6.44,9.29,2.31);
        for(const side of sides){
          stack(X+side*6.27,Z,5.69,H-5.11,cream);
          for(let i=-3;i<=3;i++){
            const U=X+i*3.13;
            if(i===0){
              b(edge,U,2.05,Z+side*4.53,1.62,2.36,.18);
              shutter(U,3.38,Z+side*4.52,side,1.56,.34);
              continue;
            }
            shutter(U,2.39,Z+side*4.52,side,1.32,1.89);
          }
        }
        for(let i=0;i<=10;i++){
          const U=X+(i-5)*2.61;
          for(const u of (i===5?[-1.18,1.18]:[0])){
            b(edge,U+u,1.81,-10.77,.15,3.68,.15);
            b(edge,U+u,3.474,-10.77,.263,.171,.24);
            b(0x684337,U+u,.947,-10.77,.248,.167,.233);
            for(let s of sides)beam(edge,[U+u,3.026,-10.77],[U+u+s*.518,3.568,-10.77],.071);
            b(white,U+u,.44,-10.77,.23,.89,.23);
          }
          if(i<10){
            const start=U+(i===5?1.2:0),len=(i===4||i===5)?1.41:2.61;
            b(white,start+len*.5,1.76,-10.76,len,.095,.11,snow);
            for(let j=0;j<7;j++)b(cream,start+(j+.5)*len/7,1.31,-10.76,.061,.83,.06);
          }
        }
        for(const sign of sides){
          const u=X+sign*13;
          for(const z of [-8.4,-5.62,-2.82,-.15])b(edge,u,1.78,z,.147,3.66,.147);
          b(white,u,1.76,-5.16,.11,.096,11.1,snow);
          for(let j=0;j<29;j++)b(cream,u,1.312,-10.36+j*.37,.062,.819,.061);
          for(let zz of [-9.67,-7.23,-4.23,-1.47]){
           b(edge,u-.089*sign,3.275,zz,.19,.19,.192);
           beam(edge,[u,3.366,zz],[u-1.44*sign,3.366,zz],.112);
          }
          beam(white,[X+sign*1.14,1.77,-10.8],[X+sign*1.14,.94,-12.78],.103);
          for(let i=0;i<=12;i++){
            const x=X+sign*(1.78+i*1.43);
            b(cream,x,.49,-18.6,.146,1.26,.146,snow);
            if(i<12)b(white,x+sign*.715,.65,-18.6,1.43,.11,.084);
          }
        }
        for(let i=0;i<6;i++)b(white,X,.79-i*.15,-11.03-i*.31,2.34,.184,.356,snow);
        stack(11.73,4.94,4.58,2.9,cream);
        shutter(7.27,2,13.84,1);shutter(12.73,2,13.84,1);
        // Reverse the frame to detail the roof of the kitchen on its south side.
        const C=records.get('w154198936');
        frame(C.x-x,ground(C.x,C.z),C.z-z,-.681);
        dormer(-6.42,4.45,13.55,1,cream);
        for(const u of [-11.28,-7.22,-3.36])shutter(u,2.03,15.24,1,.86,1.3,wood);
      });

      heritageAt('w639809132',.708,H=>{
        // Open, braced York boat shelter beside the south wall.
        const post=0x51352a,eave=H-1.27;
        hip(0,eave,0,14.72,5.25,1.13);
        for(const u of sides){
          b(0x8f392b,0,eave-.09,2.49*u,14.57,.22,.16);
          for(const X of [-6.86,-2.29,2.29,6.86]){
            b(post,X,eave/2-.44,2.27*u,.23,eave+.88,.23);
            for(const sign of sides)if(Math.abs(X+sign)<7)
              beam(post,[X,eave-.74,u*2.27],[X+sign*.7,eave-.12,u*2.27],.144);
          }
        }
        function hullPoint(k,l,side){
          const curve=Math.pow(Math.abs(k),2.36);
          return [k*(5.52+.78*l),.33+.97*l+curve*.68,(.52+.84*l)*side*(1-curve)];
        }
        for(const sign of sides)for(let i=-8;i<8;i++){
          const a=i/8,d=(i+1)/8;
          for(let j=0;j<4;j++){
            const c=j===3?post:j===1?0x8d4630:0x753821;
            two(c,hullPoint(a,j/4,sign),hullPoint(a,(j+1)/4,sign),hullPoint(d,(j+1)/4,sign),hullPoint(d,j/4,sign));
          }
          if(i%3===0)beam(post,hullPoint(a,.91,-1),hullPoint(a,.91,1),.13);
        }
        for(const X of [-4,-1,1,4])b(wood,X,.26,0,.26,.5,2.23);
        for(const X of [-4.36,-3.31,4.8]){
          pole(0x916849,X,-.19,-2.69,.39,.396,1.18,9,snow);
          for(const Y of [.19,.77])pole(iron,X,Y,-2.69,.404,.408,.087,9);
        }
      });
      heritageAt('w154200179',.712,H=>{
        b(cream,0,1.08,0,5.54,3.78,4.38);
        roof(0,2.97,0,5.87,4.83,H-3.1,cream);
        for(const side of sides)shutter(side*1.59,1.62,2.2,1,.7,1.53);
        b(white,0,1.24,2.26,.96,2.19,.12);
        b(ink,0,2.43,2.31,.8,.14,.08);
        b(rock,0,.06,2.45,1.18,.31,.52,snow);
        stack(1.9,.03,3.85,1.92,0x965d48);
      });
      heritageAt('w154200185',.63+pi/2,H=>{
        b(cream,-.15,1.36,-4.47,17.6,4.22,11.14);
        b(cream,.14,1.23,4.54,10.08,3.86,6.64);
        hip(-.15,3.47,-4.47,18.03,11.55,H-3.61);
        hip(.14,3.16,4.54,10.44,7.42,1.86);
        for(const u of [-6.8,-3.11,3.46,7.04])shutter(u,1.68,-10.07,-1,.81,1.46,steel);
        b(steel,0,1.14,-10.16,1.16,2.36,.18);
        stack(1.64,-3.81,4.67,1.58,stone);
        dormer(-1.78,4.32,-7.79,-1,wood);
        for(const u of sides)shutter(2.87*u,1.73,7.87,1);
      });
      function tradingHouse(key,face,store=false){
        heritageAt(key,.67,H=>{
          const warehouse=face===1,X=store?2.87:0,Z=store?-3.51:0;
          const D=store?9.22:warehouse?9.82:10.18,E=H-2.76;
          const c=store?0xe9e8dc:0xc5b59d,paint=store?0x23433b:0x51362a;
          b(rock,X,-.28,Z,22.21,1.7,D+.09);
          b(c,X,(E+.39)/2,Z,22,E-.39,D);
          if(warehouse)b(cream,X,1.43,Z,22.04,2.98,D+.05);
          if(store){
            b(c,-2.89,1.43,3.5,6.29,4.34,4.8);
            roof(-2.89,3.62,3.5,6.56,5.13,1.65,c);
          }else{
            masonry(X-11,Z+D/2+.02,1,0,warehouse?3:.58,22,E-(warehouse?3.1:.74),c);
            masonry(X+11,Z-D/2-.02,-1,0,warehouse?3:.58,22,E-(warehouse?3.1:.74),c);
          }
          hip(X,E,Z,22.54,D+.62,H-E-.14);
          for(const side of sides){
            const f=Z+side*D*.5;
            stack(X+side*7.23,Z,E+1.08,H-E-.3,store?0x9e563c:stoneFace);
            for(let i=0;i<6;i++){
              const u=X+(i-2.5)*3.68;
              shutter(u,E-1.19,f,side,.84,1.28,paint);
              if(i===1||i===4)b(paint,u,1.49,f+side*.08,1.22,2.06,.19);
              else shutter(u,1.72,f,side,.83,1.29,paint);
            }
            if(!store)for(const dx of [-5.03,0,5.03])dormer(dx,E+1.13,Z+side*2.9,side,paint);
            for(let j=0;j<2;j++){
              const Y=j?E-1.19:1.73;
              b(paint,X+11.06*side,Y,Z,.15,1.4,.94);
              b(glass,X+11.16*side,Y,Z,.09,1.21,.72);
            }
          }
          const f=Z+(D/2+.72)*face;
          b(0x988273,X,.56,f,22.07,.16,1.51,snow);
          for(let j=-6;j<=6;j++)b(wood,X+1.76*j,.11,f+.53*face,.16,.8,.16);
          for(const side of sides)for(let j=0;j<3;j++)b(wood,X+side*5.52,.445-j*.18,f+face*(.87+j*.29),1.49,.18,.32,snow);
        });
      }
      tradingHouse('w154200184',-1);
      tradingHouse('w154200180',1);
      tradingHouse('w154200188',-1,true);
      frame();
    }
    add('Lower Fort Garry',lat,lon,mesh(fort),{bank:'L',s,x,y,z,yaw:0,radius:120});
  }


  // Thomas Bunn House. The two end stacks flank a five-dormer hipped roof.
  // MHS site point. Orientation and dimensions inferred from the river and photos.
  {
    const lat=50.12460,lon=-96.88928,s=river.toS(lat,lon);
    function bunnHouse(){
      const c=0xe5e2d4;
      b(rock,0,-.44,0,12.83,1.5,9.43);
      b(c,0,1.88,0,12.6,3.34,9.23);
      hip(0,3.56,0,13.3,9.88,3.5);
      for(const u of sides){
        stack(5.47*u,0,3.6,3.98,c);
        for(const v of sides){
          shutter(3.85*u,1.98,4.62*v,v,.96,1.78,wood);
          for(const j of sides)b(0x8e532e,3.85*u+.77*j,1.98,4.73*v,.4,1.96,.123);
        }
      }
      dormer(0,4.34,-3.76,-1);
      b(wood,0,1.58,-4.71,1.27,2.65,.2);
      b(wood,0,.29,-5.56,5.42,.62,2.16,snow);
      hip(0,3.02,-5.51,5.68,2.62,.59);
      for(const j of [-2.5,-1.06,1.06,2.5])b(wood,j,1.8,-6.5,.155,2.4,.155);
      for(let i=0;i<3;i++)b(wood,0,.48-i*.17,-6.67-.29*i,2.15,.18,.33,snow);
      frame(0,0,0,-pi/2);
      for(const u of sides)for(const v of sides){
        dormer(1.88*u,4.28,5.28*v,v);
        shutter(2.27*u,1.98,6.31*v,v,.91,1.74,wood);
        for(const j of sides)b(0x8e532e,2.27*u+.73*j,1.98,6.41*v,.4,1.94,.12);
      }
    }
    add('Thomas Bunn House',lat,lon,mesh(bunnHouse),{bank:'R',s,...llPoint(lat,lon),yaw:river.at(s).yaw-pi/2,radius:19});
  }

  function ship(c,passenger) {
    const ring=(y,w,d)=>[[-w,y,-d*.74],[-w*.77,y,-d*.89],[0,y+.4,-d],[w*.77,y,-d*.89],[w,y,-d*.74],[w,y,d*.58],[w*.75,y+.31,d*.79],[0,y+.65,d],[-w*.75,y+.31,d*.79],[-w,y,d*.58]];
    hull(passenger?0xdedccf:0xa35745,ring(.01,2.16,12.98),ring(1.6,3.4,15.3));
    hull(c,ring(1.58,3.38,15.28),ring(4.3,3.94,17.15));
    hull(passenger?0x244139:0x3f5156,ring(4.25,3.96,17.13),ring(4.52,4,17.26),snow);
    if(passenger)hull(cream,ring(4.55,3.83,16.99),ring(5.45,3.94,17.37),snow);
    const Y=passenger?5.48:4.56,D=passenger?21.75:13.8;
    b(trim,0,Y+1.17,-1.13,6.24,2.35,D);
    const front=D/2-1.07;
    b(ink,0,Y+2.46,-1.13,7.18,.38,D+.84,snow);
    b(cream,0,Y+3.61,front-2,5.43,2.05,4.75);
    b(ink,0,Y+4.76,front-2,6.17,.36,5.25,snow);
    for(let i=-3;i<=3;i++)b(glass,i*.74,Y+3.78,front+.4,.57,1.07,.12);
    for(const s of sides) {
      for(let j=0;j<12;j++){
        b(glass,s*3.142,Y+1.39,front-(j+.5)*D/12,.11,1.11,D/17);
        
      }
      for(let i=-1;i<=1;i++)b(glass,s*2.76,Y+3.78,front-2+i*1.33,.13,1.13,1.01);
      for(let i=-6;i<7;i++)b(steel,s*3.64,Y+.41,1.77*i,.078,.92,.078);
      b(steel,s*3.64,Y+.84,0,.089,.087,22.5);
    }
    // Bulwarks, anchor pockets, stacks and the furled forward signal mast.
    for(const k of sides){
      const bow=(j,v)=>[k*3.91*(1-j/6),Y+v+j*.09,9.95+1.2*j];
      for(let j=0;j<6;j++){
        beam(cream,bow(j,0),bow(j,.87),.072);
        beam(metal,bow(j,.86),bow(j+1,.86),.082);
      }
      beam(0x334341,[3.88*k,3.74,-11.14],[3.88*k,3.74,9.74],.126);
      beam(0x334341,[3.88*k,3.74,9.74],[.04*k,4.37,17.14],.125);
      beam(steel,[2.86*k,Y+2.54,front-2],[.03,Y+4.33,15.54],.04);
      for(let i=0;i<5;i++){
        const z=front-2.77-i*3.1;
        b(cream,k*2.84,Y+2.56,z,.084,.8,.08);
      }
      b(white,k*2.86,Y+3.01,front-8.89,.094,.087,12.8);
    }
    beam(iron,[0,Y+.62,16.73],[0,Y+2.4,20.92],.13);
    beam(steel,[0,Y+2.42,20.92],[0,Y+6.21,front-1.65],.043);
    pole(passenger?0x355670:yellow,0,Y+2.56,-3,.94,.84,3.23,10);
    pole(ink,0,Y+5.74,-3,.86,.86,.7,10);
    pole(steel,0,Y+4.75,front-1.72,.14,.072,4.6,7);
    beam(steel,[-1.66,Y+7.37,front-1.72],[1.66,Y+7.37,front-1.72],.118);
    for(const v of [-1,1]) beam(steel,[v*2.8,Y+4.63,front-2],[0,Y+8.43,front-1.72],.062);

    // Portholes follow the actual sloping skin rather than floating off its sides.
    for(const s of sides){
      for(const h of passenger?[3.31]:[3.53])for(let j=0;j<11;j++){
        const z=-10.77+1.88*j;
        const rim=i=>{
          const y=h+Math.sin(i*pi/4)*.197;
          return [s*(3.411+(y-1.58)*.56/2.72),y,z+.196*Math.cos(i*pi/4)]
        };
        for(let i=1;i<7;i++)t(0x18272d,rim(0),rim(i),rim(i+1));
      }
      beam(0x344941,[s*3.62,2.51,-11.3],[s*3.62,2.51,9.24],.089);
      if(passenger){
        beam(0x253e35,[s*3.62,2.51,9.24],[s*2.68,2.9,12.65],.089);
        beam(0x253e35,[s*2.68,2.9,12.65],[0,3.24,15.93],.089);
      }
      for(const z of [-9,-3,3,9]){
        b(wood,1.82*s,-.27,z,1.43,1.22,.62,snow);
        beam(iron,[2.69*s,.21,z],[3.39*s,1.97,z],.16);
      }
    }
    if(passenger){
      // Keenora's curved forward saloon and its wraparound glazing.
      const arc=(i,h,r)=>[r*Math.cos(i*pi/10),Y+h,front-.26+r*Math.sin(i*pi/10)];
      for(let i=0;i<10;i++){
        const band=(c,l,h,r)=>q(c,arc(i,l,r),arc(i+1,l,r),arc(i+1,h,r),arc(i,h,r));
        band(cream,0,2.27,2.52);band(glass,.89,1.99,2.55);band(0x294a3c,2.28,2.54,2.79);
        beam(white,arc(i,.79,2.59),arc(i,2.14,2.59),.081);
        t(snow,arc(i+1,2.54,2.79),arc(i,2.54,2.79),[0,Y+2.54,front-.26]);
      }
    }
  }
  function museumFleet(){
    frame(6,0,0,.36,1.14);ship(0xf1f3eb,true);
    frame(-6.4,0,3,.36,.93);ship(0x879693,false);
    // Tall yellow-and-black funnel in the entrance yard near the beacon.
    frame(-6.2,0,21.4);
    pole(rock,0,-.64,0,1.72,1.65,.87,8,snow);
    pole(0xd0a039,0,.2,0,1.12,1.11,3.41,12);
    pole(ink,0,3.54,0,1.13,1.13,.87,12,snow);
    for(let s of sides)beam(iron,[-1.08,.52,1.05*s],[1.08,3.36,1.05*s],.068);
    frame(.17,0,21.2);
    fr(trim,0,-.6,0,5.18,8.54,5.18,3.26,3.26);
    b(red,0,7.84,0,4.56,.46,4.56,snow);
    b(glass,0,9.07,0,2.88,2.28,2.88);
    for(let i=0;i<8;i++){
      let x=1.47*Math.round(Math.sin(pi*i/4)),z=1.47*Math.round(Math.cos(pi*i/4));
      b(white,x,9.05,z,.18,2.32,.18);
    }
    for(let k of sides){
      b(red,0,8.87,k*2.16,4.42,.11,.1);
      b(red,k*2.16,8.87,0,.11,.1,4.42);
      for(let j=-2;j<=2;j++){
        b(red,k*2.16,8.45,j*1.07,.081,.89,.081);
        b(red,j*1.07,8.45,k*2.16,.081,.89,.081);
      }
    }
    b(white,0,10.11,0,3.45,.26,3.45);fr(0xc23a33,0,10.21,0,3.71,1.25,3.71,.28,.28);
    pole(ink,0,11.46,0,.08,.048,.78,5);
    b(wood,0,1.52,2.49,1.54,3.08,.24);
    b(red,0,3.18,2.64,2.05,.23,1.22,snow);
    frame();flag(9.75,0,16.62,9.73,.75);
  }
  // Sheet pile quay, independently draped from the upper end to the slip.
  function quay(){
    const oo=facilities[1],pick=(s,d,h)=>{
      const p=river.at(s),a=from(p,-p.l-d,h);return [a[0]-oo.x,h,a[2]-oo.z]
    };
    for(let s=11648;s<11992;s+=4){
      const A=(d,h)=>pick(s,d,h),B=(d,h)=>pick(s+4,d,h);
      q(0x777b7c,A(-.12,-.15),A(-.12,1.85),B(-.12,1.85),B(-.12,-.15));
      q(snow,A(-.31,2.048),B(-.31,2.048),B(5.5,2.048),A(5.5,2.048));
      q(0xa2a3a0,A(-.31,1.71),B(-.31,1.71),B(-.31,2.048),A(-.31,2.048));
      for(let u=0;u<4;u++){
        const x=pick(s+u,-.16,0),y=pick(s+u,-.16,1.72);
        beam(0x685c50,x,y,.14,.21);
        const grooved=u%2?0x745e4e:0x58483c;
        for(const h of [.34,1.46]){
         const r=pick(s+u,-.263,h);b(grooved,...r,.082,.081,.084)
        }
      }
      if((s-11648)%16===0){
        const [x,,z]=A(.55,0);pole(ink,x,2,z,.135,.125,.4,8);
        pole(0x504f4a,x,2.4,z,.21,.21,.1,8,snow)
      }
      beam(0x554c47,A(-.208,1.609),B(-.208,1.609),.082);
      if((s-11648)%40===4){
        const [x,,z]=A(3.7,0);
        pole(0x47585d,x,1.6,z,.088,.065,4.9,7);
        pole(0xede5c9,x,6.45,z,.22,.26,.41,8);
        pole(ink,x,6.85,z,.32,.06,.22,8,snow)
      }
      if((s-11648)%48===12){
        for(const h of [.42,1.13]){
          const p=pick(s+h,-.27,0),r=pick(s+h,-.27,2.14);
          beam(metal,p,r,.054)
        }
        for(let v=.12;v<1.99;v+=.29)beam(steel,pick(s+.42,-.27,v),pick(s+1.13,-.27,v),.058)
      }
    }

    // MHS coordinates locate both landmarks on the higher paved terrace.
    // The winter view leaves the waterfront clear of temporary concert equipment.
    function site(lat,lon,yaw){
      const {x,z}=llPoint(lat,lon),s=river.nearest(x,z).s;
      frame(x-oo.x,surveyGround(s,x,z),z-oo.z,yaw);
    }
    site(50.14393,-96.86743,-.81);
    const bronze=0x394b49,patina=0x516661;
    pole(0xbbaf99,0,-.78,0,4.72,4.61,1.09,32,snow);
    pole(0xd2c4ac,0,.27,0,4.29,4.14,.63,28,snow);
    // A distant silhouette of a York boat and sail, about 22 feet long.
    const sheer=(i,k,high)=>{
      const u=i/7-1;
      return [u*3.35,.86+.58*(1+u)*u*u+(high?.81+.24*u*u:0),k*(1-u*u)*(high?.83:.44)];
    };
    for(let i=0;i<14;i++){
      for(const k of sides){
        two(k<0?bronze:patina,sheer(i,k,0),sheer(i+1,k,0),sheer(i+1,k,1),sheer(i,k,1));
        beam(0x293635,sheer(i,k,1),sheer(i+1,k,1),.111);
      }
      two(bronze,sheer(i,-1,1),sheer(i+1,-1,1),sheer(i+1,1,1),sheer(i,1,1));
    }
    beam(ink,[.04,1.39,0],[-1.24,5.11,0],.123);
    const sail=(u,k)=>[-1.36*u+.41+.22*(1-u*u),1.83+3.02*u,k*(1.21-.41*u)];
    for(let j=0;j<4;j++)two(0x53605b,sail(j/4,-1),sail(j/4,1),sail((j+1)/4,1),sail((j+1)/4,-1));
    for(const k of sides){
      beam(ink,sail(1,k),sheer(k>0?14:0,k,1),.044);
      beam(ink,sail(1,k),[-1.24,5.11,0],.083);
    }
    for(let i=0;i<14;i++){
      const arc=j=>[7.94*Math.cos(pi*(.9+j/14)),7.94*Math.sin(pi*(.9+j/14))];
      const u=arc(i),v=arc(i+1);
      beam(0x9e988f,[u[0],-.16,u[1]],[v[0],-.16,v[1]],.59,1.11);
      beam(snow,[u[0],.43,u[1]],[v[0],.43,v[1]],.68,.11);
    }
    site(50.14370,-96.86795,.79);
    for(let i=0;i<5;i++)b(i%2?0xced6dd:0xd4dce4,0,-.17,(i-2)*2.1,8.82,.39,2.11);
    b(0xb3aba0,0,.41,0,1.16,1.39,1.05,snow);
    b(0xb3aba0,.23,1.12,0,.52,.064,.97);
    beam(0x584b3c,[.08,1.19,0],[.61,1.11,0],.86,.052);
    for(let k of sides){
      const z=k*4.91;
      b(rock,1.45,.05,z,6.3,1.18,.59,snow);
      for(const h of [.85,1.21])b(iron,1.42,h,z,6.19,.083,.075);
      for(let j=0;j<4;j++)b(iron,-1.66+2.06*j,.9,z,.115,.66,.103);
      for(let j=0;j<3;j++)b(0xbab4a7,4.96+.66*j,-.31-j*.113,z,.66,1.62,.81,snow);
    }
    frame();
    // Dark handrails and low snow-capped retaining walls behind the apron.
    for(const a of [11674,11727]){
      const at=(s,d,h)=>pick(s,d,surveyHeight(s,-1,d)+h);
      for(let s=a;s<a+32;s+=4){
        q(0x9d988f,at(s,15,-.52),at(s,15,.41),at(s+4,15,.41),at(s+4,15,-.52));
        q(snow,at(s,15,.41),at(s,15.71,.41),at(s+4,15.71,.41),at(s+4,15,.41));
        for(const h of [.75,1.23])beam(0x364750,at(s,15.4,h),at(s+4,15.4,h),.082);
        for(let i=0;i<2;i++)beam(0x364750,at(s+i*2,15.4,.34),at(s+i*2,15.4,1.23),.09);
      }
      beam(0x364750,at(a+32,15.4,.34),at(a+32,15.4,1.23),.09);
    }
  }
  for(const [i,p] of bridges.entries()){
    add(p.name,p.lat,p.lon,mesh(i?lift:dam,i?liftWinter:damWinter),{...p,bank:'C',radius:i?124:172,piers:i?liftPiers:damPiers})
  }

  {
    const lat=50.13951,lon=-96.87373,pt=llPoint(lat,lon),s=river.nearest(pt.x,pt.z).s;
    add('Selkirk War Memorial',lat,lon,mesh(()=>{
      const granite=0xb9b6ad;
      for(let i=0;i<4;i++)b(granite,0,-.26+.36*i,0,5.39-.75*i,.61,4.91-.75*i,snow);
      b(granite,0,2.69,0,2.68,3.49,2.25,snow);
      b(0xc6c2b9,0,4.53,0,2.85,.29,2.41,snow);
      for(let k of sides){
        for(let j=-1;j<=1;j++)b(0x574f46,k*1.36,2.81,j*.63,.05,2.23,.55);
        for(let j=-1;j<=1;j++)b(0x574f46,j*.71,2.81,k*1.15,.62,2.23,.054);
      }
      b(0x4e4943,1.52,1.25,0,.42,.44,1.68);
      flag(-2.98,-.53,0,10.8,.62);
    }),{...pt,s,yaw:.38,bank:'L',radius:13});
  }
  for(const [i,p] of churches.entries()){
    add(p.name,p.lat,p.lon,mesh(()=>chapel(p.style)),{...p,bank:'L',yaw:i?.701:1.301,radius:26})
  }

  // Additional facade pieces use the same sampled base and exact wall
  // endpoints as each mapped building. No separate building shells.
  function facade(id,edge,name,fn){
    const h=SURVEY.buildings.find(v=>v.id===id||v.id===id+'@');
    if(!h)return;
    const heights=h.ring.map(([x,z])=>surveyGround(river.nearest(x,z,h.s).s,x,z)).sort((a,b)=>a-b);
    const y=Math.min(heights[0]+1.04,lerp(heights[0],heights[Math.floor(heights.length*.5)],.72));
    const [u,v]=h.ring[edge],[m,n]=h.ring[(edge+1)%h.ring.length];
    const x=(u+m)*.5,z=(v+n)*.5,{lat,lon}=geoPoint(x,z);
    add(name,lat,lon,mesh(()=>fn(Math.hypot(m-u,n-v),h.height)),{
      s:h.s,x,y,z,yaw:Math.atan2(n-v,m-u),bank:id==='w638361981'?'L':'R',radius:32
    });
  }
  facade('w303695813',2,'Lockport Grocery facade',(L,H)=>{
    const siding=0x867e72,letters=0x9b3027;
    b(siding,0,H*.5,.23,L,H,.27,snow);
    for(let i=0;i<3;i++){
      const w=L*(1-i*.21);
      b(0x827a71,0,H-.11+i*.6,.1,w,.63,.56,snow);
      b(0x544f4b,0,H+.11+i*.6,.4,w,.082,.095,snow);
    }
    for(let y=.5;y<H-.41;y+=.24)b(0x68645e,0,y,.38,L,.049,.071);
    for(let i=-4;i<=4;i++){
      const x=L*i/9;
      b(0x504b44,x,1.72,.42,2.86,2.87,.11);
      b(i%3?glass:wood,x,1.72,.5,2.52,2.65,.12);
      b(cream,x,2.54,.58,2.53,.1,.091);
      b(trim,x,1.69,.58,.087,2.63,.09);
      b(0x615545,x,3.83,1.06,2.68,.41,.14);
    }
    b(dark,0,4.22,.94,L,.27,1.36,snow);
    // Raised red letters across the weathered wood storefront.
    const glyph={...safetyType,O:'7,5,5,5,7',C:'7,4,4,4,7'};
    const text='LOCKPORT GROCERY',step=L*.88/(text.length*4);
    for(let i=0;i<text.length;i++){
      const g=glyph[text[i]];if(!g)continue;
      g.split(',').forEach((row,j)=>{
        for(let k=0;k<3;k++)if(row&(4>>k)){
          const x=(i*4+k-(text.length*4-2)/2)*step,y=5.96-j*.35;
          q(letters,[x,y,.51],[x+step,y,.51],[x+step,y+.35,.51],[x,y+.35,.51]);
        }
      })
    }
  });
  facade('w638361981',3,'Red River Cats river deck',(L,H)=>{
    const wood=0x9a8266;
    // Timber river deck. The space between posts and the open middle stair
    // give a clear view of the entrance from the foot of the launch.
    b(0x604e41,0,.313,2.39,L*.912,.31,.112);
    b(0x484944,0,H-.06,.22,L,.17,.62,snow);
    for(const sign of sides){
     const n=Math.ceil(.34*L/.168);
     for(let k=0;k<n;k++)b(0x957d60,sign*L*(.075+.346*(k+.5)/n),1.101,2.13,.047,.762,.055);
     b(wood,sign*L*.427,1.524,1.12,.16,.11,2.17,snow);
     for(let k=1;k<=10;k++)b(wood,sign*L*.427,1.05,.19*k,.066,.91,.076);
     b(0x60554c,sign*(L*.5-.18),H*.49,.135,.14,H,.18);
     for(let k=0;k<4;k++){
      b(0x8e7658,sign*L*.063,1.12-k*.19,2.49+k*.33,.087,.847,.078);
     }
     b(wood,sign*L*.063,.22,3.91,.159,1.04,.151,snow);
     for(let k=1;k<=5;k++){
      const X=sign*k*.071*L;
      beam(0x6a503c,[X,-.38,2.13],[X+.64*sign,.33,2.13],.128);
     }
    }
    b(0x4f4035,0,1.69,.202,1.81,2.34,.16);
    for(let sign of sides){
      b(0x9c4535,sign*.421,1.691,.312,.811,2.26,.08);
      b(0x52d4049,sign*.421,1.91,.382,.67,1.48,.07);
      b(steel,sign*.113,1.518,.454,.052,.346,.074);
    }
    b(0x82382c,0,2.96,.72,2.46,.198,1.38,snow);
    for(let sign of sides)beam(iron,[sign*1.08,2.21,.32],[sign*1.08,2.87,1.33],.068);
    b(wood,0,.42,1.17,L*.91,.28,2.48,snow);
    for(let i=-6;i<=6;i++){
      const x=L*.071*i;
      if(i) b(wood,x,.18,2.13,.19,2.71,.18,snow);
      if(Math.abs(i)>1)b(0x594738,x,1.03,2.13,.094,.84,.12);
    }
    for(const s of sides){
      const x=s*L*.25;
      for(let h of [.71,1.51])b(wood,x,h,2.13,L*.36,.13,.16,snow);
      for(let j=0;j<5;j++)b(wood,s*L*.063,.49-j*.19,2.49+j*.33,.21,.16,.4,snow);
      beam(wood,[s*L*.063,1.51,2.13],[s*L*.063,.61,3.92],.14);
    }
    for(let j=0;j<5;j++)b(0x948166,0,.49-j*.19,2.49+j*.33,L*.12,.16,.4,snow);
  });
  // Pale stone along the right side of the outlet. The upstream concrete
  // control structure is set well back from the edge of the Red River.
  {
    const p=river.at(885),[x,,z]=from(p,p.r),{lat,lon}=geoPoint(x,z);
    add('Floodway outlet riprap',lat,lon,mesh(()=>{
      const rand=seed(1968);
      for(let i=0;i<220;i++){
        const s=849+rand()*83,v=river.at(s),d=.6+rand()*6.1;
        const [a,,c]=from(v,v.r+d),Y=surveyHeight(s,1,d),r=.39+rand()*.96;
        const col=[0x998c7b,0x939193,0x918c85,0xb4b2ac,0x827e79][i%5];
        pole(col,a-x,Y-r*.82,c-z,r,r*.58,r*(.91+.69*rand()),5,i%5?snow:col);
      }
    }),{s:p.s,x,z,y:0,yaw:0,bank:'R',radius:79})
  }
  // Seasonal scene inspired by the LockportLIVE and Hunt Fish Manitoba aerials.
  // None of the bays, ploughed tracks or objects below are navigation data.
  {
   const anchor=river.at(813),winterSolids=[];
   function village(){
    const rand=seed(20261231),R=(a,d)=>a+(d-a)*rand(),choose=L=>L[Math.floor(rand()*L.length)];
    const trimBlue=0x355673,canvasRed=0x9c3633,tire=0x21272b,window=0x52b3941;
    function position(s,off,turn,w,d,label){
     const g=river.at(s),[x,,z]=from(g,off),yaw=g.yaw+turn;
     frame(x-anchor.x,0,z-anchor.z,-yaw);
     winterSolids.push({x,z,s,winter:true,c:Math.cos(yaw),t:Math.sin(yaw),rx:w*.5,rz:d*.5,label});
    }
    function driftSkirt(w,d){
     const edge=(j,extra,y)=>{
      const a=j*pi/13,x=Math.sin(a),z=Math.cos(a);
      const m=1/Math.max(.01,Math.abs(x),Math.abs(z)),f=extra*(.83+.21*Math.sin(7*a)+.17*Math.cos(9*a));
      return [x*(w*m+f),y*(.76+.26*Math.cos(5*a)+.18*Math.sin(8*a)),z*(d*m+f)]
     };
     for(let j=0;j<26;j++){
      q(0xb5c3d0,edge(j,.68,.009),edge(j+1,.68,.009),edge(j+1,.26,.128),edge(j,.26,.128));
      q(0xe4ebf2,edge(j,.26,.128),edge(j+1,.26,.128),edge(j+1,-.017,.213),edge(j,-.017,.213));
     }
    }
    function shack(col,i){
     driftSkirt(1.23,1.73);
     for(let u of sides){
       b(iron,.602,1.77,u*1.822,.124,.055,.038);
       b(iron,.602,.502,u*1.822,.124,.055,.038);
       b(bandColour(i),-.68,1.49,u*1.78,.404,.179,.063);
       b(cream,-.68,1.49,u*1.823,.307,.091,.023);
       b(steel,0,.256,u*1.849,2.44,.067,.066);
     }
     function bandColour(n){return n===2?0xd4a137:0x754338}
     pole(0x9b442a,.94,.04,-1.924,.158,.18,.37,12,0xe3e6e2);
     pole(0x303f4a,.94,.36,-1.924,.186,.191,.042,12,snow);
     const W=2.44,L=3.45,y=2.21;
     for(const side of sides){
      b(wood,.87*side,.103,0,.14,.195,3.72);
      beam(wood,[.87*side,.1,-1.8],[.87*side,.26,-2.1],.13)
     }
     b(0x53483e,0,.22,0,W+.08,.18,L+.07);
     b(col+0x3000000,0,1.26,0,W,1.93,L);
     const band=i===2?yellow:choose([trimBlue,0x85382f,0x564535,0x424a4b]);
     for(const sign of sides){
      const face=sign*(L/2+.021);
      t(col,[-W/2,y,face],[W/2,y,face],[0,y+.36,face]);
      b(band,0,2.04,face,W,.245,.052);
      b(ink,.23,1.11,face,.85,1.67,.048);
      b(i%2?band:cream,.23,1.105,face+sign*.037,.76,1.62,.057);
      b(window,.23,1.483,face+sign*.072,.43,.41,.033);
      b(metal,-.062,1.058,face+sign*.091,.077,.045,.05);
      b(band,W/2*sign,2.04,0,.062,.25,L);
      b(band,W/2*sign,1.397,-.29,.09,.64,1.07);
      b(window,1.273*sign,1.399,-.29,.035,.543,.96);
      b(trim,1.30*sign,1.4,-.29,.045,.58,.052);
      b(snow,1.30*sign,1.085,-.29,.14,.063,1.14);
      for(const end of sides)b(band,1.214*sign,1.26,1.7*end,.11,1.98,.105);
      const x=1.36*sign;
      q(snow,[0,2.69,-1.87],[0,2.69,1.87],[x,2.325,1.87],[x,2.325,-1.87]);
      b(0x696666,x,2.248,0,.086,.14,3.73,snow);
      for(const v of sides)beam(iron,[0,2.62,v*1.868],[x,2.26,v*1.868],.13,.081)
     }
     // Ice auger leaning by the door, propane bottle and a covered gear sled.
     const lean=[.98,.05,-2.02];beam(i%2?0xc8542b:0x2f5f8c,lean,[1.07,1.32,-1.83],.055);
     for(let k=0;k<7;k++)beam(0x3b4043,[.9+.004*k,.14+k*.1,-2.09],[1.09+.004*k,.18+k*.1,-1.93],.17,.02);
     b(0x33383b,1.08,1.36,-1.82,.32,.16,.2,snow);
     pole(0xe3e1da,-.98,.05,-2,.15,.15,.36,12);pole(0xe3e1da,-.98,.41,-2,.15,.07,.08,12,snow);
     b(0x22282b,-1.95,.13,.35,.62,.2,1.5);fr(0x2b4c66,-1.95,.22,.35,.56,.3,1.34,.4,1.1,-1.95,.35,snow);
     pole(iron,-.655,2.357,-1.03,.083,.077,.74,8);
     pole(metal,-.655,3.065,-1.03,.15,.12,.062,8,snow);
    }
    function hub(col){
     driftSkirt(1.21,1.21);
     const peak=2.05;
     function pt(j,h,r){let a=(j+.5)*pi/2;return [r*Math.sin(a),h,r*Math.cos(a)]}
     for(let j=0;j<4;j++){
      const a=pt(j,.021,1.68),c=pt(j+1,.021,1.68),d=pt(j+1,1.69,1.34),e=pt(j,1.69,1.34),mid=pt(j+.5,1,1.40);
      q(tire,pt(j,.009,1.86),pt(j+1,.009,1.86),pt(j+1,.24,1.67),pt(j,.24,1.67));
      t(col,a,c,mid);t(col,c,d,mid);t(col,d,e,mid);t(col,e,a,mid);
      beam(0x56433a,mid,pt(j,.065,1.97),.014);
      beam(0x56433a,mid,pt(j+1,.065,1.97),.014);
      beam(0xb4c4d1,pt(j,1.694,1.34),[0,peak,0],.032);
      t(0x30363b,e,d,[0,peak,0]);beam(ink,e,a,.038);beam(ink,e,d,.041);
      const v=(k,y)=>{const [x,,z]=pt(j+.5,0,1.38-(y-1)*.39);return [x+k*Math.cos((j+1)*pi*.5),y,z-k*Math.sin((j+1)*pi*.5)]};
      q(ink,v(-.24,1.20),v(.24,1.20),v(.24,1.54),v(-.24,1.54));
      q(0x697a83,v(-.19,1.23),v(.19,1.23),v(.19,1.49),v(-.19,1.49));
     }
    }
    let vehicleNo=0;
    function vehicle(paint){
     const id=vehicleNo++,suv=[1,5,9].includes(id),sport=id%3===2,work=id%4===3;
     const enamel=0x8000000+paint,chrome=0x9cad2d6,seal=0xb191c20,rub=0xb26292c,
       pane=0xa182430,smoke=0xa0b121b,alloy=sport?0x958636c:0x9a8b1b8,trim=sport?seal:chrome;
     const end=suv?2.47:2.69,front=suv?-2.53:-2.69,tail=suv?end-.025:work?.73:1.054;
     const a=suv?-1.57:-1.77,r=suv?1.58:1.79,hood=suv?-1.432:-1.39;
     const root=suv?1.204:1.291,roof=suv?1.827:work?1.875:1.95;
     const len=tail-hood,H=roof-root,mid=(hood+tail)*.5,rad=suv?.381:.419;
     const tyreY=rad-.011,centre=(front+end)*.5;
     const band=(col,L,R)=>{for(let j=1;j<R.length;j++)q(col,L[j-1],L[j],R[j],R[j-1])};
     // Recessed underbody. The wheel cutouts go all the way through the fenders.
     b(seal,0,.524,centre,1.39,.378,end-front-.21);
     // End the slab at the back of the cab so the load floor is visible.
     const cabEnd=suv?end:tail;
     b(enamel,0,root-.133,(front+cabEnd)*.5,1.87,.216,cabEnd-front);
     if(!suv)for(const side of sides){
      b(enamel,side*.905,root-.159,(tail+end)/2,.114,.292,end-tail);
      b(rub,side*.818,root-.157,(tail+end)/2,.065,.326,end-tail);
      fr(seal,side*.735,.938,r,.27,.19,.97,.226,.74);
     }
     for(let z of [a,r])b(seal,0,tyreY,z,1.7,.158,.129);
     // Tyres push snow to either side of each rut. Keep the low irregular ridges
     // inside the level ground provided by the village collision pads.
     for(const side of sides){
      const phase=id*13+side;
      for(const k of sides){
       const crown=[],toe=[],base=[],track=[];
       for(let j=0;j<=23;j++){
        const z=a-.46+(r-a+.92)*j/23,near=Math.min(Math.abs(z-a),Math.abs(z-r));
        const noise=Math.sin(phase+1.75*j+2*k),load=.38+.62*Math.max(0,1-1.9*near);
        const h=(j===0||j===23)?-.01:(.069+.026*noise+.015*Math.cos(j*7+id))*load;
        const edge=u=>side*(.876+k*u);
        const floorY=j===0||j===23?-.01:.011+.003*Math.cos(j+id);
        track.push([edge(0),floorY,z]);toe.push([edge(.132),floorY+.004,z]);
        crown.push([edge(.194+.021*noise),h,z]);
        base.push([edge(.231+.121*load+.048*noise),-.011,z+.027*noise]);
       }
       band(0xb8d9bab,track,toe);band(0x1093a2af,toe,crown);band(0x10d7e1e9,crown,base);
      }
     }
     for(let sign of sides){
      const P=(x,y,z)=>[x*sign,y,z];
      const exterior=(z,h)=>P(.968+.022*Math.sin((h-.5)*4.2)-.062*Math.max(0,Math.abs(z)-2.27),h,z);
      const wall=(u,v,y=.506)=>{
       for(const [h,k] of [[y,.73],[.73,root-.226],[root-.226,root-.091],[root-.091,root-.025]]){
        q(enamel,exterior(u,h),exterior(v,h),exterior(v,k),exterior(u,k))
       }
      };
      // Colour-matched sill and secondary crease just above the running board.
      const opening=rad+.097;
      const lower=suv||sport?rub:work?alloy:enamel;
      const bottom=a+opening,top=r-opening;
      band(lower,[P(.931,.472,bottom),P(.931,.472,top)],[P(.99,.564,bottom),P(.99,.564,top)]);
      band(lower,[P(.99,.564,bottom),P(.99,.564,top)],[P(.98,.601,bottom),P(.98,.601,top)]);
      for(const j of [bottom+.31,top-.31])b(seal,sign*.877,.439,j,.404,.062,.10);
      // Rolled bumper returns and inset fog lamp housings.
      const faceCol=sport?rub:suv?enamel:trim;
      const lip=[P(.53,.681,front-.086),P(.87,.681,front-.085),P(.956,.691,front+.036),P(.971,.717,front+.29)];
      band(faceCol,lip,lip.map(([x,y,z])=>[x*.994,y-.174,z+.018]));
      band(rub,lip.map(([x,y,z])=>[x*.994,y-.174,z+.018]),lip.map(([x,y,z])=>[x*.939,.406,z+.078]));
      b(enamel,sign*.724,.84,front-.021,.414,.307,.052);
      wall(front,a-opening,.628);wall(a+opening,r-opening);wall(r+opening,end,.626);
      for(const z of [a,r]){
       const N=24;
       const ring=(x,R,n=N)=>Array.from({length:n+1},(_,j)=>P(x,tyreY+R*Math.sin(j*2*pi/n),z+R*Math.cos(j*2*pi/n)));
       const disk=(col,x,R,n)=>{const A=ring(x,R,n);for(let k=1;k<A.length;k++)t(col,P(x,tyreY,z),A[k-1],A[k])};
       const hoop=(col,x,R,X,B)=>band(col,ring(x,R),ring(X,B));
       hoop(rub,.704,rad-.035,.74,rad);hoop(seal,.74,rad,1.008,rad);
       hoop(rub,1.008,rad,1.035,rad-.033);hoop(rub,1.035,rad-.033,1.044,.281);
       hoop(seal,1.044,.281,1.034,.25);hoop(alloy,1.034,.25,1.043,.228);
       hoop(0x434850,1.043,.228,1,.215);disk(0x252b31,1.001,.217,18);disk(rub,.704,rad-.035,14);
       for(let j=0;j<(sport?8:6);j++){
        const ang=2*pi*j/(sport?8:6);
        const A=(x,v,d)=>P(x,tyreY+v*Math.sin(ang+d),z+v*Math.cos(ang+d));
        for(let s of sides)q(s===1?alloy:chrome,A(1.053,.068,0),A(1.052,.074,s*.32),A(1.043,.234,s*.163),A(1.042,.223,s*.044));
        {const [x,y,w]=A(1.058,.061,0);
         const tip=P(1.069,y,w);
         const rim=[[.016,0],[0,.016],[-.016,0],[0,-.016]].map(([u,v])=>[x,y+u,w+v]);
         for(let l=0;l<4;l++)t(l%2?alloy:seal,tip,rim[l],rim[(l+1)%4]);
        }
       }
       disk(alloy,1.055,.082,12);disk(chrome,1.061,.037,10);
       for(let m=0;m<36;m++){
        const V=(x,k,R=rad+.005)=>P(x,tyreY+R*Math.sin(2*pi*(m+k)/36),z+R*Math.cos(2*pi*(m+k)/36));
        q(m%7?rub:0xb48505a,V(.769,.33),V(.773,.89),V(1.014,.55),V(1.014,.08));
        q(0xb373b3e,V(1.014,.55),V(1.014,.08),V(1.039,.05,rad-.056),V(1.039,.48,rad-.056))
       }
       const arch=(x,off)=>Array.from({length:15},(_,k)=>{
        const theta=k*pi/14;return P(x,.536+(opening+off)*Math.sin(theta),z-(opening+off)*Math.cos(theta))
       });
       const lip=arch(1.043,-.032),out=arch(1.024,.009),outer=arch(.99,.022);
       const liner=arch(.654,-.034);
       for(let j=1;j<liner.length;j++)t(seal,P(.654,.517,z),liner[j-1],liner[j]);
       band(seal,liner,lip);band(sport||suv?rub:enamel,lip,out);band(enamel,out,outer);
       band(enamel,outer,outer.map(p=>exterior(p[2],root-.025)));
       b(rub,sign*.879,.419,z+opening,.29,.325,.029);
      }
      // Belt line, glass, raked front pillars and separate rear cargo section.
      const back=tail-(suv?.23:.087),start=hood+.609;
      const glassX=(f,z)=>P(.955-.151*f,root+H*f,z);
      const A=glassX(0,hood),B=glassX(1,start),C=glassX(1,back),D=glassX(0,tail);
      q(seal,A,B,C,D);
      const breakZ=suv?.203:-.064,div=suv?1.28:tail;
      const glazing=(u,U,v,V,col)=>{
        const at=(f,z)=>{let p=glassX(f,z);p[0]+=.011*sign;return p};
        q(col,at(.065,u),at(.913,U),at(.913,V),at(.065,v));
        beam(steel,at(.047,u),at(.047,v),.015)
      };
      glazing(hood+.131,start+.033,breakZ-.082,breakZ-.075,pane);
      glazing(breakZ+.04,breakZ+.026,div-.12,div-.152,smoke);
      if(suv)glazing(div-.038,div-.04,tail-.119,back-.107,smoke);
      beam(enamel,A,B,.072,.075);beam(enamel,C,D,suv?.146:.109,.107);
      beam(enamel,B,C,.097,.088);
      beam(seal,P(.98,root-.014,front+.02),P(.98,root-.014,end-.018),.018,.018);
      for(let Z of [a+opening+.035,breakZ,div-.06]){
       const cut=Math.abs(Z-r)<opening?.56+Math.sqrt(opening*opening-(Z-r)**2):.539;
       beam(seal,P(.99,cut,Z),P(.99,root-.012,Z),.013,.014);
      }
      for(let Z of [breakZ-.24,div-.318]){
       b(seal,sign*.99,root-.123,Z,.039,.056,.232);
       b(trim,sign*1.021,root-.111,Z,.038,.024,.184);
      }
      b(rub,sign*1.003,.468,-.008,.162,.073,suv?2.01:2.424,sport?iron:steel);
      const mirror=hood+.31;
      beam(seal,P(.94,root+.03,mirror),P(1.081,root+.085,mirror+.053),.079);
      fr(seal,sign*1.124,root+.057,mirror+.08,.205,.132,.12,.223,.12,sign*1.124,mirror+.101);
      b(enamel,sign*1.124,root+.184,mirror+.09,.221,.038,.124);
      b(chrome,sign*1.124,root+.131,mirror+.164,.183,.083,.012);
      b(0xeaab55,sign*1.218,root+.123,mirror+.025,.034,.018,.021);
      // Front fascia with projector lenses and C-shaped running lights.
      const lampY=root-(suv?.112:work?.206:.158),lampH=suv?.135:work?.318:.243;
      b(seal,sign*.724,lampY,front-.022,.427,lampH+.016,.107);
      if(suv){
       b(0x967818e,sign*.735,lampY,front-.084,.364,.091,.019);
       for(let j=0;j<4;j++)b(0xbac9d4,sign*(.59+j*.079),lampY+.004,front-.098,.064,.058,.009);
       b(0x9f1f2ec,sign*.714,lampY+.064,front-.098,.407,.019,.018);
       b(enamel,sign*.74,root-.29,front-.019,.436,.201,.121);
       b(seal,sign*.776,root-.374,front-.081,.189,.127,.033);
       b(chrome,sign*.776,root-.367,front-.105,.156,.041,.015);
      }else if(work){
       for(let y of [lampY-.073,lampY+.071]){
        b(0x9b4bbbf,sign*.721,y,front-.084,.356,.12,.021);
        b(0x9d1dade,sign*.711,y,front-.106,.189,.078,.018);
       }
       b(chrome,sign*.718,lampY,front-.088,.44,.036,.039);
      }else{
       for(let x of [.638,.801]){
        b(0x9586473,sign*x,root-.161,front-.084,.14,.129,.021);
        b(0x9e4ecf1,sign*x,root-.15,front-.096,.087,.086,.013);
       }
       for(let y of [.056,.261])b(0x9e4e8e5,sign*.727,root-y,front-.086,.394,.026,.031);
       if(sport)b(0x9f1f0dd,sign*.536,root-.161,front-.091,.029,.216,.023);
      }
      b(0xdd8721,sign*.918,lampY,front-.089,.032,lampH*.83,.033);
      if(!suv){
       b(seal,sign*.709,.644,front-.067,.287,.117,.066);
       b(alloy,sign*.716,.648,front-.102,.179,.054,.014);
      }
      b(enamel,sign*.952,lampY,front+.077,.049,lampH,.17);
      b(0xd67c23,sign*.978,lampY+.014,front+.065,.015,.048,.119);
      if(suv){
       beam(enamel,[sign*.952,root-.364,front-.056],[sign*.898,root-.446,front-.067],.072);
       b(0x81d2930,sign*.749,root-.228,end+.068,.32,.104,.034);
      }
      b(0x8901415,sign*.876,root-.211,end+.019,.179,.422,.091);
      for(let k=0;k<3;k++)b(k===1?0x9d3c8b9:0x8e12c22,sign*.884,root-.082-.118*k,end+.077,.13,k===1?.047:.066,.016);
      b(trim,sign*.853,.598,end+.082,.124,.052,.034);
      if(!suv){
       b(rub,sign*.907,root+.001,(tail+end)/2,.134,.081,end-tail,snow);
       b(seal,sign*.982,.899,tail,.018,.722,.021);
      }else{
       beam(seal,P(.649,roof+.084,start+.31),P(.649,roof+.084,back-.14),.058);
       for(const z of [start+.35,back-.18])b(rub,sign*.649,roof+.048,z,.087,.082,.148)
      }
     }
     // Compound hood profile, recessed centre panel and folded outer shoulders.
     for(const sign of sides){
      const ridge=(z,up)=>[[0,.018],[.46,.024],[.593,.052],[.676,.052],[.834,.012],[.954,-.029]].map(([x,h])=>[x*sign,root+h+up,z]);
      // Carry the hood over the radiator, dropping its lip to the headlamps.
      const nose=ridge(front,0),leading=nose.map(([x,y,z])=>[x*.975,y-.047,z-.107+.09*Math.abs(x)**6]);
      band(enamel,nose,ridge(hood,.019));band(enamel,leading,nose);
      band(enamel,leading,leading.map(([x,y,z])=>[x,root-.048,z+.006]));
     }
     const back=tail-(suv?.23:.087),start=hood+.609;
     // The front screen bows into the centre of the cowl. Follow its curve
     // with a black frit around the perimeter and a narrow tinted sun strip.
     const screen=f=>[-1,-.78,-.46,0,.46,.78,1].map(u=>[u*(.946-.134*f),root+f*H,hood+.609*f-(1-u*u)*(.073-.056*f)]);
     const screenBottom=screen(.042),screenTop=screen(.894);
     band(seal,screen(0),screenBottom);band(pane,screenBottom,screenTop);
     band(smoke,screenTop,screen(.975));band(seal,screen(.975),screen(1));
     for(const side of sides){
      const wiper=(x,f)=>[side*x,root+f*H,hood+.609*f-(1-(x/.93)**2)*(.073-.056*f)-.014];
      beam(seal,wiper(.052,.204),wiper(.439,.179),.021);
      beam(seal,wiper(.439,.179),wiper(.781,.149),.021);
      beam(rub,wiper(.709,.065),wiper(.417,.181),.023)
     }
     q(smoke,[-.946,root,tail],[.946,root,tail],[.812,roof,back],[-.812,roof,back]);
     // Crowned roof skin, rolled at the gutters.
     {
      const tier=[[1.689,.094,-.056],[1.672,.07,-.01],[1.61,.0,.026],[1.44,-.16,.05],[.8,-.6,.062]].map(([w,l,h])=>rect(0,roof+h,(start+back)/2,w,back-start+l));
      for(let j=1;j<tier.length;j++)hull(enamel,tier[j-1],tier[j]);
     }
     fr(seal,0,roof+.052,back-.38,.087,.079,.201,.027,.049,0,back-.334);
     b(0xb3211a,0,roof-.008,back+.056,.426,.036,.022);
     if(!suv){
      b(seal,0,.901,(tail+end)/2,1.76,.121,end-tail);
      b(enamel,0,1.009,tail,1.934,.51,.123);
      if(id%3===0)b(rub,0,root+.014,(tail+end)/2,1.79,.066,end-tail,snow);
      else{
       for(let j=-5;j<=5;j++)b(iron,j*.151,.966,(tail+end)/2,.049,.019,end-tail);
       b(0x364655,.32,1.081,tail+.346,.693,.241,.51);
       for(const j of [.065,.557])b(0xb292e31,j,1.109,tail+.61,.049,.136,.027);
       b(0x202429,.32,1.222,tail+.346,.726,.061,.532,snow);
       pole(id%2?0xdb6231:cream,-.49,.954,tail+.43,.147,.175,.359,12,snow)
      }
     }else{
      beam(seal,[-.21,root+.071,tail+.003],[.426,root+.12,tail-.021],.028);
      b(enamel,0,roof-.012,back+.051,1.61,.082,.158,snow);
     }
     b(enamel,0,.936,end-.048,1.897,.674,.109);
     if(!suv){
      b(rub,0,root+.003,end-.029,1.745,.048,.126,snow);
      for(const sign of sides)beam(seal,[sign*.776,.728,end+.011],[sign*.776,root-.021,end+.011],.018);
      beam(enamel,[-.773,.818,end+.009],[.773,.818,end+.009],.044);
      b(alloy,-.603,.917,end+.019,.183,.036,.017);
     }
     b(seal,0,root-.103,end+.017,.353,.103,.065);
     b(trim,0,root-.076,end+.056,.183,.022,.026);
     b(enamel,0,.886,front+.042,1.888,.595,.113);
     if(suv){
      const grille=(y,w)=>[[-w,root-y,front-.109],[w,root-y,front-.109]];
      const edge=grille(.045,.554),low=grille(.464,.389);
      q(seal,edge[0],edge[1],low[1],low[0]);
      for(const s of [0,1])beam(chrome,edge[s],low[s],.029);
      for(let j=0;j<7;j++){
       const x=(j-3)*.118;
       beam(alloy,[x,root-.058,front-.123],[x*.88,root-.444,front-.123],.023);
      }
      b(chrome,0,root-.053,front-.109,1.113,.042,.042);
      b(iron,0,root-.45,front-.119,.774,.037,.036)
     }else{
      b(trim,0,root-.277,front-.04,1.086,.562,.084);
      b(seal,0,root-.276,front-.089,1.008,.463,.023);
      if(sport){
       for(let k=-5;k<=5;k++)b(0x33393e,k*.079,root-.267,front-.115,.026,.432,.016);
       for(let j=0;j<6;j++)b(0x33383c,0,root-.082-.075*j,front-.108,.994,.019,.031);
       b(0x23262a,0,root-.269,front-.131,1.03,.158,.028);
       for(let x of [-.67,0,.67])b(0xe18c32,x,roof+.047,start+.089,.101,.052,.108);
      }else if(work){
       b(chrome,0,root-.261,front-.106,1.18,.069,.047);
       for(let x of [-.291,0,.291])b(alloy,x,root-.269,front-.112,.049,.462,.035);
      }else{
       for(let j=0;j<4;j++)b(chrome,0,root-.082-.386*j/3,front-.11,.99,.026,.027);
      }
     }
     b(alloy,0,root-.262,front-.138,.228,.108,.043);
     b(seal,0,root-.262,front-.166,.168,.065,.02);
     for(let s of sides){
      const Z=s===1?end:front;
      fr(seal,0,.396,Z,1.66,.19,.161,1.924,.162);
      if(s<0){
       fr(suv?alloy:rub,0,.406,Z-.066,1.29,.079,.107,1.47,.11);
       b(seal,0,.527,Z-.079,1.09,.071,.062);
       for(let x of sides){
        b(sport?0xa32d1f:alloy,x*.498,.512,Z-.113,.152,.052,.049);
        beam(suv?enamel:trim,[x*.913,.596,Z-.068],[x*.962,.623,Z+.166],.102,.146);
       }
      }
      b(trim,0,.617,Z,1.91,.161,.16);
      b(0x252b2e,0,.618,Z+.086*s,.435,.171,.04);
      b(0xc2c9bf,0,.618,Z+.111*s,.308,.132,.014);
      b(0x3c5b70,0,.612,Z+.122*s,.24,.039,.007)
     }
     b(seal,0,.39,end+.047,.114,.098,.241);
     pole(chrome,0,.427,end+.161,.052,.046,.084,7);
    }

    const huts=[[644,0],[663,1],[691,0],[723,1],[741,0],[772,0],[795,1],[820,0],[849,1],[869,0],[913,1],[954,0],[998,1],[1032,0]];
    for(let i=0;i<huts.length;i++){
     const [s,l]=huts[i],offset=-39+Math.sin(.018*(s-542))*3+(l?-1:1)*R(11.4,17.8);
     if(i%3===2||i===3){
       position(s,offset,R(-.36,.36),2.64,3.92,'Fishing hut');shack(i===2?cream:choose([white,cream,0xa56141,0xa5b5b5]),i)
     }else{
       position(s,offset,R(-.74,.58),2.73,2.73,'Fishing shelter');hub(choose([canvasRed,0x9c3927,0x244861,ink,0x435352,0xb35527]))
     }
     if(i%4!==3){
       position(s+R(4.99,7.2),offset+(l?1:-1)*R(2.35,4.8),R(-.32,.26)+(i%2?0:pi),2.15,5.74,[1,5,9].includes(vehicleNo)?'Parked SUV':'Parked pickup');
       vehicle(choose([0x4a5357,0xf0f1ed,0x8f9da5,0x2c3a44,0x7b3232,0x2a3038]))
     }
    }
    frame();
   }
   const {lat,lon}=geoPoint(anchor.x,anchor.z);
   add('Lockport ice village',lat,lon,mesh(village),{x:anchor.x,z:anchor.z,yaw:0,bank:"seasonal",y:0,radius:268,s:813,winterSolids})
  }

  for(const f of facilities){
    const wh=f.kind==='wharf';
    add(f.name,f.lat,f.lon,wh?mesh(quay):()=>makeRamp(f.kind,f.width,f.front),{...f,bank:'L',radius:wh?305:40,y:0,yaw:wh?0:f.yaw+PI})
  }
  {
    const m=fleetPoint;
    add(museum.name,m.lat,m.lon,mesh(museumFleet),{...m,bank:'L',yaw:0,radius:60})
  }
}
