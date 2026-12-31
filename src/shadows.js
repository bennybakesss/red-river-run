// Sun shadows. cover() reads two cached maps of the scenery, trackShade() the moving sled's map.
// Everything is projected along the sun onto the level plane y=0, so a shadow on the
// river keeps one texel density whatever the sun height. Depth is simply world height.
// Both cached maps sit side by side in one depth texture (unit 2). A small colour
// image beside it (unit 4) records how high the caster is: blurred by its mips, it
// tells how wide the sun's half-degree disc has spread the edge at each point.
const SHADOW_GLSL=`
 uniform highp sampler2DShadow sunTex;
 uniform sampler2D castTex;
 uniform vec4 sunNear,sunFar; // centre xz, half extent, texel in uv. Zero extent: off
 uniform vec4 contactOrigin; // centre of the sled map, half extent, texel
 uniform vec2 contactSled;
 uniform highp sampler2DShadow closeSun;
 // Eight points in the unit disc.
 const vec2 sunDisc[8]=vec2[8](vec2(.35,.09),vec2(-.13,.42),vec2(-.41,-.22),vec2(.18,-.52),vec2(.78,.45),vec2(-.62,.68),vec2(-.71,-.62),vec2(.66,-.68));
 // Penumbra ellipse of a caster h metres above the receiver: long towards the sun.
 mat2 sunEllipse(float h,float least){
  float cot=length(shadowDir),path=h*sqrt(1.+cot*cot),r=path*mix(.035,.0055,sunlit); // cloud spreads the sun in flurries
  vec2 along=shadowDir/max(cot,.001);
  return mat2(along*max(least,r*sqrt(1.+cot*cot)),vec2(-along.y,along.x)*max(least,r));
 }
 float trackShade(vec3 p){
  if(contactOrigin.z==0.)return 0.;
  vec2 q=(p.xz-contactOrigin.xy+shadowDir*p.y)/contactOrigin.z;
  if(max(abs(q.x),abs(q.y))>.97)return 0.;
  // Distance down-sun from the machine gives the height of the part that casts here.
  float cot=length(shadowDir),h=max(0.,dot(p.xz-contactSled,shadowDir)/max(cot,.001)-.9)/max(cot,.2);
  mat2 m=sunEllipse(clamp(h,0.,1.8),contactOrigin.w*2.*contactOrigin.z*1.1)*(.5/contactOrigin.z);
  vec3 at=vec3(q*.5+.5,.5-(p.y+.02)*.125);
  float s=2.*texture(closeSun,at);
  for(int i=0;i<8;i++)s+=texture(closeSun,vec3(at.xy+m*sunDisc[i],at.z));
  return 1.-s*.1;
 }
 float sunLook(vec4 c,float slot,vec3 p,vec2 q){
  vec2 at=q*.5+.5;
  // Blurred caster height. No caster anywhere near: fully lit, one fetch.
  vec2 wide=textureLod(castTex,vec2((clamp(at.x,.02,.98)+slot)*.5,at.y),slot<.5?4.5:3.).rg;
  if(wide.g<.004)return 0.;
  float h=max(0.,wide.r/wide.g*40.-p.y);
  float texel=c.w*2.*c.z;
  mat2 m=sunEllipse(h,texel*1.05)*(.5/c.z);
  float z=.5-(p.y+(slot<.5?.10:.22))/128.,s=0.;
  vec2 lo=vec2(slot*.5+.0012,.0012),hi=vec2(slot*.5+.4988,.9988);
  // On the level river a distant pixel covers metres along the view. Spread the
  // samples over it, or thin shadows break up into sparkle.
  vec2 line=p.xz-eye.xz;float far=length(line),level=1.-smoothstep(.5,1.6,p.y),foot=min(7.,far*far*.0013/max(.8,eye.y))*level;
  line*=foot/max(far,.01)*.5/c.z;
  // Far out, and under high crowns whose edges are wide, the blurred coverage
  // itself is the better filtered shadow.
  int n=haze<1.1?8:4;
  float across=length(m[1])*2.*c.z,blur=level*max(slot*smoothstep(16.,52.,far),smoothstep(1.8,4.5,across/texel));
  if(blur>0.){
   float lod=clamp(log2(max(across*1.25,foot*.22)/texel),0.,5.);
   vec2 step_=(line+m[0]*1.7)/float(n),o=at-step_*.5*float(n-1);
   for(int i=0;i<n;i++){s+=textureLod(castTex,vec2((clamp(o.x,.01,.99)+slot)*.5,o.y),lod).g;o+=step_;}
   s/=float(n);if(blur>=1.)return s;
  }
  float lit=0.;
  for(int i=0;i<n;i++){vec2 o=at+m*sunDisc[i]*(n==4?1.5:1.)+line*((float(i)+.5)/float(n)-.5);lit+=texture(sunTex,vec3(clamp(vec2((o.x+slot)*.5,o.y),lo,hi),z));}
  return mix(1.-lit/float(n),s,blur);
 }
 float cover(vec3 p){
  if(sunFar.z==0.)return 0.;
  vec2 foot=p.xz+shadowDir*p.y;
  vec2 q=(foot-sunNear.xy)/max(sunNear.z,.001),f=(foot-sunFar.xy)/sunFar.z;
  float inner=sunNear.z==0.?0.:1.-smoothstep(.78,.94,max(abs(q.x),abs(q.y)));
  float outer=1.-smoothstep(.62,.97,max(abs(f.x),abs(f.y)));
  float s=0.;
  if(inner<1.&&outer>0.)s=outer*sunLook(sunFar,1.,p,f);
  if(inner>0.)s=mix(s,sunLook(sunNear,0.,p,q),inner);
  return s;
 }
`;
function makeShadows(R){
 const {G,program,putGeometry,lightProjection}=R;
 const cast=program(`
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 attr;
 out vec2 uv;out float high;
 uniform vec2 shadowDir;uniform vec3 anchor;uniform mat4 model;
 void main(){
  vec3 world=(model*vec4(pos,1.)).xyz;
  uv=attr.xy;high=world.y;
  gl_Position=vec4((world.xz-anchor.xy+shadowDir*world.y)/anchor.z,-world.y/64.,1.);
 }`,`
 in vec2 uv;in float high;uniform float plants;uniform vec2 grid;uniform sampler2D atlas;
 out vec4 frag;
 // Fine twigs let part of the sun through. The pattern is fixed to the ground.
 float sieve(vec2 p){p=mod(p,vec2(289.));return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
 void main(){if(plants>.5&&texture(atlas,uv,-.7).a<.34+.6*sieve(floor(gl_FragCoord.xy)+grid))discard;frag=vec4(clamp(high/40.,0.,1.),1.,0.,1.);}
 `);
 const compact=typeof touch!=='undefined'&&touch,size=compact?1024:1536;
 const NEAR=30,FAR=172;
 function depthMap(unit,w,h,type,format){
  const t=G.createTexture();G.activeTexture(G.TEXTURE0+unit);G.bindTexture(G.TEXTURE_2D,t);
  G.texImage2D(G.TEXTURE_2D,0,format,w,h,0,G.DEPTH_COMPONENT,type,null);
  for(const key of [G.TEXTURE_MIN_FILTER,G.TEXTURE_MAG_FILTER])G.texParameteri(G.TEXTURE_2D,key,G.LINEAR);
  G.texParameteri(G.TEXTURE_2D,G.TEXTURE_COMPARE_MODE,G.COMPARE_REF_TO_TEXTURE);
  G.texParameteri(G.TEXTURE_2D,G.TEXTURE_COMPARE_FUNC,G.LEQUAL);
  for(const key of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,key,G.CLAMP_TO_EDGE);
  return t
 }
 const fb=G.createFramebuffer(),depth=depthMap(2,size*2,size,G.UNSIGNED_INT,G.DEPTH_COMPONENT24),casters=G.createTexture();
 G.activeTexture(G.TEXTURE0+4);G.bindTexture(G.TEXTURE_2D,casters);
 G.texStorage2D(G.TEXTURE_2D,8,G.RG8,size*2,size);
 G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MIN_FILTER,G.LINEAR_MIPMAP_LINEAR);G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MAG_FILTER,G.LINEAR);
 for(const key of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,key,G.CLAMP_TO_EDGE);
 G.bindFramebuffer(G.FRAMEBUFFER,fb);
 G.framebufferTexture2D(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,G.TEXTURE_2D,depth,0);
 G.framebufferTexture2D(G.FRAMEBUFFER,G.COLOR_ATTACHMENT0,G.TEXTURE_2D,casters,0);
 const sunOK=G.checkFramebufferStatus(G.FRAMEBUFFER)===G.FRAMEBUFFER_COMPLETE;
 G.bindFramebuffer(G.FRAMEBUFFER,null);

 const maps=[{slot:0,half:NEAR,lead:17,step:7},{slot:1,half:FAR,lead:62,step:34}];
 for(const m of maps)Object.assign(m,{x:0,z:0,ready:false,weather:-1,world:null});
 function fill(m,x,z,chunks,around,sim,world){
  // Steps of 32 whole texels: a standing shadow meets the same grid, and the same
  // mip cells, after every refresh.
  const texel=2*m.half/size,snap=texel*32;
  m.x=round(x/snap)*snap;m.z=round(z/snap)*snap;m.weather=weatherIndex;m.world=world;m.ready=true;
  G.bindFramebuffer(G.FRAMEBUFFER,fb);G.viewport(m.slot*size,0,size,size);
  G.enable(G.SCISSOR_TEST);G.scissor(m.slot*size,0,size,size);
  G.enable(G.DEPTH_TEST);G.depthMask(true);G.disable(G.BLEND);G.clearColor(0,0,0,0);G.clear(G.DEPTH_BUFFER_BIT|G.COLOR_BUFFER_BIT);
  cast.use();lightProjection(cast);cast.u('anchor',m.x,m.z,m.half);cast.u('grid',((round(m.x/texel)%289)+289)%289,((round(m.z/texel)%289)+289)%289);cast.u('model',identity);cast.u('plants',0);cast.sam('atlas',1);
  for(const c of chunks)c.props.draw();
  function renderDepth(o,mt){
   const tr=mul(mt,compose(o));
   if(o.geometry){
    if(!o.geometry._gpu)o.geometry._gpu=putGeometry(o);
    cast.u('model',tr);o.geometry._gpu.draw()
   }
   for(const ch of o.children)renderDepth(ch,tr)
  }
  const reach=m.half*1.42+(m.slot?90:150);
  for(const p of around)if(hypot(p.matrix[12]-m.x,p.matrix[14]-m.z)<reach+(p.radius||27))renderDepth(p.obj,p.matrix);
  cast.u('model',identity);cast.u('plants',1);for(const c of chunks)c.trees.draw();
  G.disable(G.SCISSOR_TEST);G.bindFramebuffer(G.FRAMEBUFFER,null);
  G.activeTexture(G.TEXTURE0+4);G.bindTexture(G.TEXTURE_2D,casters);G.generateMipmap(G.TEXTURE_2D);G.activeTexture(G.TEXTURE0)
 }
 function shadows(chunks,around,sim,world){
  if(!sunOK)return;
  // Look ahead of the rider. The location views pass a fixed point without a heading.
  const moving=typeof sim.yaw==='number',fx=moving?sin(sim.yaw):0,fz=moving?-cos(sim.yaw):0;
  let done=false;
  for(const m of maps){
   const x=sim.x+fx*m.lead,z=sim.z+fz*m.lead,stale=!m.ready||m.weather!==weatherIndex||m.world!==world,gone=hypot(m.x-x,m.z-z);
   // One refresh per frame, unless a map no longer fits at all.
   if(stale||gone>m.step*2.5||(gone>m.step&&!done)){fill(m,x,z,chunks,around,sim,world);done=true}
  }
 }
 const nearCast=program(`
 layout(location=0) in vec3 pos;
 uniform mat4 model;
 uniform vec2 shadowDir;uniform vec3 anchor;
 void main(){
   vec3 p=(model*vec4(pos,1.)).xyz;
   gl_Position=vec4((p.xz-anchor.xy+shadowDir*p.y)/anchor.z,-p.y*.25,1.);
 }`,`out vec4 frag;void main(){frag=vec4(1.);}`);
 const closeSize=1024,closeFbo=G.createFramebuffer(),contactMap=depthMap(5,closeSize,closeSize,G.UNSIGNED_SHORT,G.DEPTH_COMPONENT16);
 G.bindFramebuffer(G.FRAMEBUFFER,closeFbo);G.framebufferTexture2D(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,G.TEXTURE_2D,contactMap,0);
 G.drawBuffers([G.NONE]);G.readBuffer(G.NONE);
 const nearOK=G.checkFramebufferStatus(G.FRAMEBUFFER)===G.FRAMEBUFFER_COMPLETE;
 G.bindFramebuffer(G.FRAMEBUFFER,null);G.activeTexture(G.TEXTURE0);
 let boxX=0,boxZ=0,boxHalf=1;
 function castSled(ride,sim){
   // Fit the square around the machine and the full length of its shadow.
   const [x,y,z]=winterLights[weatherIndex],lift=1.75+max(0,sim.bounce||0),dx=-x/y*lift,dz=-z/y*lift;
   boxHalf=2.2+hypot(dx,dz)*.5;boxX=sim.x+dx*.5;boxZ=sim.z+dz*.5;
   G.bindFramebuffer(G.FRAMEBUFFER,closeFbo);G.viewport(0,0,closeSize,closeSize);
   G.enable(G.DEPTH_TEST);G.depthMask(true);G.disable(G.BLEND);G.clear(G.DEPTH_BUFFER_BIT);
   nearCast.use();lightProjection(nearCast);nearCast.u('anchor',boxX,boxZ,boxHalf);
   function visit(o,m){
    if(!o.visible)return;
    const model=mul(m,compose(o));
    if(o.geometry&&o.material.opacity>=.97){
     if(!o.geometry._gpu)o.geometry._gpu=putGeometry(o);
     nearCast.u('model',model);o.geometry._gpu.draw();
    }
    for(const ch of o.children)visit(ch,model);
   }
   visit(ride.root,move(sim.x,sim.bounce,sim.z,sim.yaw,sim.pitch,sim.roll));
   G.bindFramebuffer(G.FRAMEBUFFER,null)
 }
 return {sunOK,nearOK,shadows,castSled,uniforms(p,sim,quality,detailed){
  // The engine attaches its reflection depth on unit 4 while starting up.
  G.activeTexture(G.TEXTURE0+4);G.bindTexture(G.TEXTURE_2D,casters);G.activeTexture(G.TEXTURE0);
  const on=quality<1.24&&sunOK,[near,far]=maps;
  p.sam('sunTex',2);p.sam('castTex',4);p.sam('closeSun',5);p.map('skyMap',8,'sky');p.u('skyLayer',weatherIndex);
  p.u('contactOrigin',boxX,boxZ,detailed?boxHalf:0,1/closeSize);p.u('contactSled',sim.x,sim.z);
  p.u('sunNear',near.x,near.z,on&&near.ready?near.half:0,1/size);p.u('sunFar',far.x,far.z,on&&far.ready?far.half:0,1/size)
 }}
}
