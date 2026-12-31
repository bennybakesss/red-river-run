// Winter sun vectors in east, up, south coordinates. The second and third
// positions rotate the January Takram reference around the local polar axis.
let sunlit=0,weatherIndex=2;
const winterLights=[[-.666011,.179684,.723978],[.003342,.355709,.934591],[-.392692,.300926,.869043]];

const snowData=(()=>{
 const noise=new Uint8Array(512*512*4),rnd=seed(1987);for(let i=0;i<noise.length;i++)noise[i]=rnd()*256;
 return noise})();
// Red River Run | original WebGL renderer, metric coordinates. Light calculations in display space.
const {sin,cos,tan,atan2,abs,min,max,sqrt,hypot,PI,exp,floor,round,pow}=Math;
const TAU=2*PI, clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t, smooth=(a,b,t)=>{t=clamp((t-a)/(b-a));return t*t*(3-2*t)}, angle=a=>atan2(sin(a),cos(a)), damping=(k,t)=>1-exp(-k*t);
function seed(n){return function(){n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
THREE.ColorManagement.enabled=false;
function rgb(x){return [((x>>16)&255)/255,((x>>8)&255)/255,(x&255)/255]}
// Blender hemisphere visibility, ordered by the Three.js mesh hierarchy.
function shadeSled(model,baked){
 let k=0;
 model.root.traverse(o=>{
  if(!o.isMesh)return;
  const g=o.geometry.attributes.color,ao=atob(baked[k++]||'');
  if(g.count!==ao.length)return;
  for(let i=0;i<g.count;i++){
   let f=ao.charCodeAt(i)/255;
   g.array[i*3]*=f;g.array[i*3+1]*=f;g.array[i*3+2]*=f;
  }
 });
 model.installExtras?.();return model
}
const Mat=Float32Array,identity=new Mat([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function mul(a,b){
 let m=new Mat(16);
 for(let i=0;i<16;i+=4)for(let j=0;j<4;j++)m[i+j]=a[j]*b[i]+a[4+j]*b[i+1]+a[8+j]*b[i+2]+a[12+j]*b[i+3];return m;
}
function compose(obj){
 obj.updateMatrix();return obj.matrix.elements
}
function move(x,y,z,yaw=0,pitch=0,roll=0){
 let ca=cos(yaw),sa=sin(yaw),cp=cos(pitch),sp=sin(pitch),cr=cos(roll),sr=sin(roll);
 return new Mat([ca*cr-sa*sp*sr,cp*sr,sa*cr+ca*sp*sr,0,-ca*sr-sa*sp*cr,cp*cr,-sa*sr+ca*sp*cr,0,-sa*cp,-sp,ca*cp,0,x,y,z,1])
}
function cameraMatrix(cam){
 let t=move(cam.x,cam.y,cam.z,cam.yaw,cam.pitch,cam.roll||0),v=new Mat(identity);
 for(let i=0;i<3;i++){
  for(let j=0;j<3;j++)v[j*4+i]=t[i*4+j];
  v[12+i]=-(cam.x*v[i]+cam.y*v[4+i]+cam.z*v[8+i]);
 }
 let k=1/tan(cam.fov/2),f=1350,n=cam.cockpit?.076:.18;
 return mul(new Mat([k/cam.aspect,0,0,0,0,k,0,0,-(cam.shiftX||0),-(cam.shiftY||0),-(f+n)/(f-n),-1,0,0,-2*f*n/(f-n),0]),v)
}
function bootGL(gl){
 const G=gl;let maps={};
 const aniso=G.getExtension('EXT_texture_filter_anisotropic')||G.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
 function shader(type,source){
  const s=G.createShader(type);G.shaderSource(s,'#version 300 es\nprecision highp float;\n'+source);G.compileShader(s);
  if(!G.getShaderParameter(s,G.COMPILE_STATUS))throw Error(G.getShaderInfoLog(s));return s;
 }
 function program(vs,fs){
  const p=G.createProgram();G.attachShader(p,shader(G.VERTEX_SHADER,vs));G.attachShader(p,shader(G.FRAGMENT_SHADER,fs));G.linkProgram(p);
  if(!G.getProgramParameter(p,G.LINK_STATUS))throw Error(G.getProgramInfoLog(p));
  const loc={};return {p,use(){G.useProgram(p)},u(name,...values){
   if(!(name in loc))loc[name]=G.getUniformLocation(p,name);let l=loc[name]; if(l===null||l===-1)return;
   if(typeof values[0]==='object')G.uniformMatrix4fv(l,false,values[0]);else G['uniform'+values.length+'f'](l,...values)
  },vec3s(name,flat){ // vec3 array
   if(!(name in loc))loc[name]=G.getUniformLocation(p,name);if(loc[name]!==null)G.uniform3fv(loc[name],flat)
  },map(name,unit,set){ // bind a scanned texture set from materials.js
   const m=maps[set];if(m){G.activeTexture(G.TEXTURE0+unit);G.bindTexture(m.target,m.tex);G.activeTexture(G.TEXTURE0)}this.sam(name,unit)
  },sam(name,i){if(!(name in loc))loc[name]=G.getUniformLocation(p,name); if(loc[name]!==null)G.uniform1i(loc[name],i)}};
 }
 function mesh(arr,layout=[3,3,3],dynamic=false){
  const vao=G.createVertexArray(),buf=G.createBuffer();G.bindVertexArray(vao);G.bindBuffer(G.ARRAY_BUFFER,buf);
  const stride=layout.reduce((a,b)=>a+b);let off=0;
  layout.forEach((k,i)=>{G.enableVertexAttribArray(i);G.vertexAttribPointer(i,k,G.FLOAT,false,stride*4,off*4);off+=k});
  let data={count:0,update(ar){G.bindBuffer(G.ARRAY_BUFFER,buf);G.bufferData(G.ARRAY_BUFFER,ar instanceof Mat?ar:new Mat(ar),dynamic?G.DYNAMIC_DRAW:G.STATIC_DRAW);this.count=ar.length/stride},draw(type=G.TRIANGLES){if(!this.count)return;G.bindVertexArray(vao);G.drawArrays(type,0,this.count)},free(){G.deleteVertexArray(vao);G.deleteBuffer(buf)}};
  if(arr)data.update(arr);return data
 }
 function texture(i,w,h,px){
  const t=G.createTexture();G.activeTexture(G.TEXTURE0+i);G.bindTexture(G.TEXTURE_2D,t);G.texImage2D(G.TEXTURE_2D,0,G.RGBA,w,h,0,G.RGBA,G.UNSIGNED_BYTE,px);G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MIN_FILTER,G.LINEAR_MIPMAP_LINEAR);G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MAG_FILTER,G.LINEAR);G.generateMipmap(G.TEXTURE_2D);
  if(aniso)G.texParameterf(G.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,min(4,G.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
 }
 const noise=snowData;
 texture(0,512,512,noise);
 // A periodic metre-scale snow height field. Red and green record the two
 // slopes, blue records a wind-packed ridge, alpha records large grain clusters.
 function windSlab(){
  const N=512,m=N-1,H=new Float32Array(N*N),A=new Uint8Array(N*N*4),rnd=seed(2544);
  for(let i=0;i<7600;i++){
   const x=rnd()*N,y=rnd()*N,f=rnd(),r=.72+f**7*37,depth=r*(.13+.24*rnd()),bend=rnd()-.5;
   const amp=(.19+.67*rnd())*(.046+.028*r)*(rnd()<.27?-1:1);
   const wid=Math.ceil(r),height=Math.ceil(depth*2.3+1);
   for(let j=-height;j<=height;j++)for(let k=-wid;k<=wid;k++){
    const u=k/r,v=(j/depth)+bend*(2.2*u*u-.67),t=1-u*u-v*v;
    if(t>0)H[((floor(y)+j)&m)*N+((floor(x)+k)&m)]+=amp*t*t*(.91+.66*v);
   }
  }
  function byte(n){return min(255,max(0,n|0))}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const j=y*N+x,k=j*4,dx=H[y*N+((x+1)&m)]-H[y*N+((x-1)&m)],dy=H[((y+1)&m)*N+x]-H[((y-1)&m)*N+x];
   A[k]=byte(128-dx*498);A[k+1]=byte(128-dy*388);A[k+2]=byte(91+H[j]*180);A[k+3]=byte(43+205*rnd()**4);
  }
  return A
 }
 texture(7,512,512,windSlab());
 const common=LOOK_UNIFORMS+SKY_GLSL+LOOK_GLSL+SHADOW_GLSL;
 function putGeometry(o){
  let a=o.geometry.attributes, p=a.position.array,n=a.normal?.array,c=a.color?.array,idx=o.geometry.index?.array,sz=idx?idx.length:p.length/3,buf=new Mat(sz*9);
  for(let i=0;i<sz;i++){
   let j=idx?idx[i]*3:i*3; for(let k=0;k<3;k++){buf[i*9+k]=p[j+k];buf[i*9+k+3]=n?n[j+k]:(k==1?1:0);buf[i*9+k+6]=c?c[j+k]:1}
  }
  return mesh(buf)
 }
 function lightProjection(p){const [x,y,z]=winterLights[weatherIndex];p.u('shadowDir',-x/y,-z/y)}
 const R={G,program,mesh,texture,common,putGeometry,lightProjection};
 const post=makePost(R),sun=makeShadows(R),sky=makeSky(R),groundPass=makeGround(R),solid=makeSolids(R),foliage=makeFoliage(R),spray=makeSpray(R),sledLook=makeSledLook(R);
 const pool=G.createFramebuffer(),mirror=G.createTexture(),zMirror=G.createTexture();
 const reflectionSize=640;
 function attachPoolTexture(tex,unit,depth){
  G.activeTexture(G.TEXTURE0+unit);G.bindTexture(G.TEXTURE_2D,tex);
  G.texImage2D(G.TEXTURE_2D,0,depth?G.DEPTH_COMPONENT16:post.ok?G.RGBA16F:G.RGBA8,reflectionSize,reflectionSize,0,depth?G.DEPTH_COMPONENT:G.RGBA,depth?G.UNSIGNED_SHORT:post.ok?G.HALF_FLOAT:G.UNSIGNED_BYTE,null);
  for(let k of [G.TEXTURE_MIN_FILTER,G.TEXTURE_MAG_FILTER])G.texParameteri(G.TEXTURE_2D,k,depth?G.NEAREST:G.LINEAR);
  for(let k of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,k,G.CLAMP_TO_EDGE);
  G.framebufferTexture2D(G.FRAMEBUFFER,depth?G.DEPTH_ATTACHMENT:G.COLOR_ATTACHMENT0,G.TEXTURE_2D,tex,0);
 }
 G.bindFramebuffer(G.FRAMEBUFFER,pool);
 attachPoolTexture(mirror,3,false);attachPoolTexture(zMirror,4,true);
 const mirrorOK=G.checkFramebufferStatus(G.FRAMEBUFFER)===G.FRAMEBUFFER_COMPLETE;
 G.bindFramebuffer(G.FRAMEBUFFER,null);G.activeTexture(G.TEXTURE0);
 const flip=new Mat(identity);flip[5]=-1;
 G.enable(G.DEPTH_TEST);G.depthFunc(G.LEQUAL);
 // Keep the scene's alpha channel for the motion mask while blending colour.
 G.blendFuncSeparate(G.SRC_ALPHA,G.ONE_MINUS_SRC_ALPHA,G.ZERO,G.ONE);
 function object(o,m,trans){
  if(!o.visible)return;
  let world=mul(m,compose(o));
  if(o.geometry){
   if(o.material.opacity<.99)trans.push([o,world]);else drawObject(o,world);
  }
  for(let ch of o.children)object(ch,world,trans)
 }
 function drawObject(o,m){
  let mat=o.material,c=mat.color,e=mat.emissive;
  if(!o.geometry._gpu)o.geometry._gpu=putGeometry(o);
  solid.u('model',m);solid.u('surface',mat.metalness??.025,mat.roughness??.76,mat.opacity,mat.isMeshBasicMaterial?1:0);solid.u('tint',c.r,c.g,c.b);solid.u('emit',e?.r||0,e?.g||0,e?.b||0);o.geometry._gpu.draw()
 }
 function plain(){solid.u('tint',1,1,1);solid.u('emit',0,0,0);solid.u('surface',0,.87,1,0);solid.u('model',identity)}
 let previous=null;
 function draw(cam,sim,world,ride,w,h,quality,particles,ribbon){
  const chunks=world.view(sim.s,cam,quality),around=world.places.filter(p=>abs(p.s-sim.s)<850);
  if(quality<1.24)sun.shadows(chunks,around,cam.focus?{x:cam.focus.x,z:cam.focus.z,s:sim.s}:sim,world);
  const detailed=!cam.focus&&quality<1.1&&sun.nearOK;
  if(detailed)sun.castSled(ride,sim);
  post.begin(w,h);
  const t=tan(cam.fov/2),light=LIGHTS[weatherIndex],pose=move(sim.x,sim.bounce,sim.z,sim.yaw,sim.pitch,sim.roll);
  // Everything a pass needs for this frame. 'last' is the previous frame, or null after a cut.
  const f={cam,sim,world,ride,w,h,quality,particles,ribbon,chunks,around,t,vp:cameraMatrix(cam),direct:0,light,pose,reflect:false,last:null};
  f.use=p=>{
   p.use();p.u('vp',f.vp);p.u('eye',cam.x,cam.y,cam.z);p.u('haze',quality);p.u('sunlit',sunlit);p.u('solar',...winterLights[weatherIndex]);p.u('dusk',weatherIndex===0?sunlit:0);
   p.u('sunColor',...light.sun);p.vec3s('sh',light.shFlat||=new Mat(light.sh.flat()));p.u('fogColor',...light.fog);p.u('fogDensity',light.density);p.u('exposure',light.exposure);p.u('direct',f.direct);
   lightProjection(p);p.u('clockTime',sim.time);p.sam('nt',0);sun.uniforms(p,sim,quality,detailed)
  };
  const {use}=f;
  if(previous&&!cam.focus&&!previous.focus&&previous.cockpit===!!cam.cockpit&&hypot(previous.x-cam.x,previous.z-cam.z)<6)f.last=previous;
  const reflect=mirrorOK&&quality<1.1&&(quality<.97||around.some(p=>p.bank==='C'&&abs(p.s-sim.s)<224)||abs(sim.offset)>2.5||sim.ice>.04);
  if(reflect){
   const keep=f.vp;f.vp=mul(keep,flip);
   G.bindFramebuffer(G.FRAMEBUFFER,pool);G.viewport(0,0,reflectionSize,reflectionSize);
   G.clearColor(0.,0.,0.,0.);G.depthMask(true);G.disable(G.BLEND);G.enable(G.DEPTH_TEST);
   G.clear(G.COLOR_BUFFER_BIT|G.DEPTH_BUFFER_BIT);
   use(solid);solid.u('own',0);solid.u('eye',cam.x,-cam.y,cam.z);plain();
   const glass=[];
   for(const p of around)if(abs(p.s-sim.s)<280)object(p.obj,p.matrix,glass);
   if(!cam.focus)object(ride.root,pose,glass);
   if(quality<.97){plain();for(const c of chunks)c.props.draw();foliage.draw(f)}
   f.vp=keep
  }
  f.reflect=reflect;f.direct=post.ok?0:1;
  post.begin(w,h);G.viewport(0,0,w,h);G.clearColor(.6,.65,.7,1);G.depthMask(true);G.clear(G.COLOR_BUFFER_BIT|G.DEPTH_BUFFER_BIT);
  G.disable(G.DEPTH_TEST);G.disable(G.BLEND);
  sky.draw(f);
  G.enable(G.DEPTH_TEST);
  groundPass.draw(f);
  use(solid);solid.u('own',0);plain();
  for(const c of chunks)c.props.draw();
  const trans=[];
  for(const p of around)object(p.obj,p.matrix,trans);
  G.enable(G.BLEND);
  foliage.draw(f);
  foliage.crowns(f);
  spray.tracks(f);
  G.disable(G.BLEND);
  use(solid);
  if(!cam.focus){
   // Leave the entire rider present in the ice reflection and shadow pass.
   if(cam.cockpit)ride.torso.visible=false;
   if(sledLook)sledLook.draw(f,trans);else{solid.u('own',1);object(ride.root,pose,trans);solid.u('own',0)}
   ride.torso.visible=true
  }
  G.enable(G.BLEND);G.depthMask(false);
  use(solid);solid.u('own',0);
  for(const [o,m] of trans)drawObject(o,m);
  spray.draw(f);
  G.depthMask(true);
  post.end(f);
  previous={x:cam.x,y:cam.y,z:cam.z,yaw:cam.yaw,pitch:cam.pitch,roll:cam.roll||0,vp:f.vp,focus:cam.focus,cockpit:!!cam.cockpit,time:sim.time}
 }
 async function materials(small){maps=await loadMaterials(G,aniso,small)}
 return {mesh,texture,draw,materials}
}
