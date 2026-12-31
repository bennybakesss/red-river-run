// Sun shadows. cover() is the wide cached map, trackShade() the moving sled's map.
const SHADOW_GLSL=`
 uniform highp sampler2DShadow sunTex;
 uniform vec4 sunCentre;
 uniform vec3 contactOrigin;
 uniform highp sampler2D closeSun;
 // The rider moves independently from the distant, cached bridge shadow.
 float trackShade(vec3 p){
   if(contactOrigin.z==0.)return 0.;
   vec2 d=p.xz-contactOrigin.xy+shadowDir*p.y;
   if(max(abs(d.x),abs(d.y))>8.9)return 0.;
   vec2 uv=.5+d/18.;
   float z=.5-(p.y+.021)*.125;
   float v=max(0.,z-textureLod(closeSun,uv,0.).r);
   float r=(.00275+min(v*.051,.009));
   vec2 offset=vec2(.87,.5)*r;
   vec4 a=vec4(textureLod(closeSun,uv+offset,0.).r,textureLod(closeSun,uv-offset,0.).r,textureLod(closeSun,uv+vec2(offset.y,-offset.x),0.).r,textureLod(closeSun,uv+vec2(-offset.y,offset.x),0.).r);
   vec4 b=vec4(textureLod(closeSun,uv+vec2(0.,r),0.).r,textureLod(closeSun,uv-vec2(0.,r),0.).r,textureLod(closeSun,uv+vec2(r,0.),0.).r,textureLod(closeSun,uv-vec2(r,0.),0.).r);
   return dot(smoothstep(vec4(.0001),vec4(.007),z-a)+smoothstep(vec4(.0001),vec4(.007),z-b),vec4(.125));
 }
 float cover(vec3 p){
  if(sunCentre.w==0.)return 0.;
  vec2 q=(p.xz-sunCentre.xy+shadowDir*p.y)*sunCentre.z;
  float fade=1.-smoothstep(.36,.478,max(abs(q.x),abs(q.y)));
  if(fade<=0.)return 0.;
  float depth=.5-(p.y+.14)/128.;
  vec2 tc=q+.5;
  vec2 u=vec2(.36,.86)*sunCentre.w;
  vec2 v=vec2(u.y,-u.x);
  float bias=depth-.00095;
  float pass=texture(sunTex,vec3(tc+u,bias))+texture(sunTex,vec3(tc-u,bias));
  pass+=texture(sunTex,vec3(tc+v,bias))+texture(sunTex,vec3(tc-v,bias));
  pass+=2.*texture(sunTex,vec3(tc,bias));
  return fade*(1.-pass/6.);
 }
`;
function makeShadows(R){
 const {G,program,putGeometry,lightProjection}=R;
 // Reuse a local orthographic depth map as the rider moves down the river.
 const cast=program(`
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 attr;
 out vec2 uv;
 uniform vec2 shadowDir;uniform vec2 anchor;uniform mat4 model;
 void main(){
  vec3 world=(model*vec4(pos,1.)).xyz;
  uv=attr.xy;
  gl_Position=vec4((world.xz-anchor+shadowDir*world.y)/150.,-world.y/64.,1.);
 }`,`
 in vec2 uv;uniform float plants;uniform sampler2D atlas;
 out vec4 frag;
 void main(){if(plants>.5&&texture(atlas,uv).a<.5)discard;frag=vec4(1.);}
 `);
 const shadowSize=1536,fb=G.createFramebuffer(),depth=G.createTexture();
 G.activeTexture(G.TEXTURE0+2);G.bindTexture(G.TEXTURE_2D,depth);
 G.texImage2D(G.TEXTURE_2D,0,G.DEPTH_COMPONENT24,shadowSize,shadowSize,0,G.DEPTH_COMPONENT,G.UNSIGNED_INT,null);
 for(let key of [G.TEXTURE_MIN_FILTER,G.TEXTURE_MAG_FILTER])G.texParameteri(G.TEXTURE_2D,key,G.LINEAR);
 G.texParameteri(G.TEXTURE_2D,G.TEXTURE_COMPARE_MODE,G.COMPARE_REF_TO_TEXTURE);
 G.texParameteri(G.TEXTURE_2D,G.TEXTURE_COMPARE_FUNC,G.LEQUAL);
 for(let key of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,key,G.CLAMP_TO_EDGE);
 G.bindFramebuffer(G.FRAMEBUFFER,fb);
 G.framebufferTexture2D(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,G.TEXTURE_2D,depth,0);
 G.drawBuffers([G.NONE]);G.readBuffer(G.NONE);
 const sunOK=G.checkFramebufferStatus(G.FRAMEBUFFER)===G.FRAMEBUFFER_COMPLETE;
 G.bindFramebuffer(G.FRAMEBUFFER,null);

 let shadowWeather=-1;
 let shadowX=0,shadowZ=0,shadowWorld=null;
 function shadows(chunks,around,sim,world){
  if(!sunOK||(shadowWeather===weatherIndex&&shadowWorld===world&&hypot(shadowX-sim.x,shadowZ-sim.z)<19))return;
  shadowWeather=weatherIndex;shadowWorld=world;shadowX=sim.x;shadowZ=sim.z;
  G.bindFramebuffer(G.FRAMEBUFFER,fb);G.viewport(0,0,shadowSize,shadowSize);
  G.enable(G.DEPTH_TEST);G.depthMask(true);G.disable(G.BLEND);G.clear(G.DEPTH_BUFFER_BIT);
  cast.use();lightProjection(cast);cast.u('anchor',shadowX,shadowZ);cast.u('model',identity);cast.u('plants',0);cast.sam('atlas',1);
  for(let c of chunks)c.props.draw();
  function renderDepth(o,m){
    let tr=mul(m,compose(o));
    if(o.geometry){
      if(!o.geometry._gpu)o.geometry._gpu=putGeometry(o);
      cast.u('model',tr);o.geometry._gpu.draw()
    }
    for(let ch of o.children)renderDepth(ch,tr)
  }
  for(let p of around)if(abs(p.s-sim.s)<328)renderDepth(p.obj,p.matrix);
  cast.u('model',identity);cast.u('plants',1);for(let c of chunks)c.trees.draw();
  G.bindFramebuffer(G.FRAMEBUFFER,null)
 }
 const nearCast=program(`
 layout(location=0) in vec3 pos;
 uniform mat4 model;
 uniform vec2 shadowDir;uniform vec2 anchor;
 void main(){
   vec3 p=(model*vec4(pos,1.)).xyz;
   gl_Position=vec4((p.xz-anchor+shadowDir*p.y)/9.,-p.y*.25,1.);
 }`,`out vec4 frag;void main(){frag=vec4(1.);}`);
 const closeFbo=G.createFramebuffer(),contactMap=G.createTexture();
 G.activeTexture(G.TEXTURE0+5);G.bindTexture(G.TEXTURE_2D,contactMap);
 G.texImage2D(G.TEXTURE_2D,0,G.DEPTH_COMPONENT16,512,512,0,G.DEPTH_COMPONENT,G.UNSIGNED_SHORT,null);
 for(let key of [G.TEXTURE_MIN_FILTER,G.TEXTURE_MAG_FILTER])G.texParameteri(G.TEXTURE_2D,key,G.NEAREST);
 for(let key of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,key,G.CLAMP_TO_EDGE);
 G.bindFramebuffer(G.FRAMEBUFFER,closeFbo);G.framebufferTexture2D(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,G.TEXTURE_2D,contactMap,0);
 G.drawBuffers([G.NONE]);G.readBuffer(G.NONE);
 const nearOK=G.checkFramebufferStatus(G.FRAMEBUFFER)===G.FRAMEBUFFER_COMPLETE;
 G.bindFramebuffer(G.FRAMEBUFFER,null);G.activeTexture(G.TEXTURE0);
 function castSled(ride,sim){
   G.bindFramebuffer(G.FRAMEBUFFER,closeFbo);G.viewport(0,0,512,512);
   G.enable(G.DEPTH_TEST);G.depthMask(true);G.disable(G.BLEND);G.clear(G.DEPTH_BUFFER_BIT);
   nearCast.use();lightProjection(nearCast);nearCast.u('anchor',sim.x,sim.z);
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
  p.sam('sunTex',2);p.sam('closeSun',5);p.u('contactOrigin',sim.x,sim.z,detailed?1:0);
  p.u('sunCentre',shadowX,shadowZ,1/300,quality<1.24&&sunOK?1/shadowSize:0)
 }}
}
