// Trees, shrubs and reeds. winter.webp holds colour and coverage; the 'treeForm' map holds
// the card-space normal in red and green and ambient occlusion in blue.
function makeFoliage(R){
 const {G,program,common}=R;
 if(!MATERIAL_SETS.some(m=>m.name==='treeForm'))MATERIAL_SETS.push({name:'treeForm',flat:true,keep:true,files:['trees/form']});
 const trees=program(common+`
 layout(location=0) in vec3 pos;layout(location=1) in vec3 tex;
 out vec2 uv;out vec3 world;out vec4 info; // brightness, height, side -1..1, edge fade
 flat out vec2 heading;flat out float kind;
 void main(){
  // Unpack brightness, heading, kind and corner from the third number (see treeCard).
  float k=floor(tex.z*.5),right=step(512.,k),tip=step(256.,mod(k,512.)),turn=mod(k,64.)*.09817477;
  kind=floor(mod(k,256.)/64.);uv=tex.xy;heading=vec2(cos(turn),sin(turn));
  float dist=length(pos-eye),herb=step(1.5,kind);
  vec2 toEye=normalize(eye.xz-pos.xz+vec2(1.e-4,0.));
  // Cards seen on edge fade out. Another card of the same tree always faces the viewer.
  float facing=abs(dot(toEye,vec2(-heading.y,heading.x)));
  info=vec4(tex.z-2.*k,tip,right*2.-1.,mix(smoothstep(.05,.34,facing),1.,herb*.6));
  vec3 p=pos;
  float phase=dot(pos.xz,vec2(.162,.089))-clockTime*1.51;
  float pulse=smoothstep(-.32,1.06,sin(phase)+.28*sin(.31*phase+pos.z*.081));
  float flex=(.035+.075*herb-.02*step(.5,kind)*(1.-herb))*(pulse+.31*sin(phase*2.13+pos.z*.723)+.26*sin(phase*.51));
  p.xz+=vec2(.91,.44)*flex*tip*(1.-smoothstep(66.,228.,dist));
  world=pos;gl_Position=vp*vec4(p,1.);
 }
 `,common+`
 uniform sampler2D atlas,form;uniform vec2 coverage;
 in vec2 uv;in vec3 world;in vec4 info;flat in vec2 heading;flat in float kind;out vec4 pix;
 // One filtered tap of the cached sun map: crowns are too ragged to show a wider edge.
 float crownShade(vec3 p){
  if(sunFar.z==0.)return 0.;
  vec2 foot=p.xz+shadowDir*p.y,q=(foot-sunFar.xy)/sunFar.z;float slot=1.,fade=1.-smoothstep(.75,.97,max(abs(q.x),abs(q.y))),bias=.45;
  if(sunNear.z>0.){vec2 near=(foot-sunNear.xy)/sunNear.z;if(max(abs(near.x),abs(near.y))<.94){q=near;slot=0.;fade=1.;bias=.2;}}
  if(fade<=0.)return 0.;
  return fade*(1.-texture(sunTex,vec3((q.x*.5+.5+slot)*.5,q.y*.5+.5,.5-(p.y+bias)/128.)));
 }
 void main(){
  // Premultiplied linear colour (see prepare), so filtered edges carry no halo.
  vec4 c=texture(atlas,uv,-.2);float a=c.a*info.w;
  if(a<coverage.x||a>=coverage.y)discard;
  vec3 albedo=c.rgb/max(c.a,.004)*info.x;
  vec3 view=eye-world;float dist=length(view);view/=dist;
  vec4 m=texture(form,uv);
  vec3 across=vec3(heading.x,0.,heading.y),out_=vec3(-heading.y,0.,heading.x);
  if(dot(out_,view)<0.)out_=-out_;
  // Lean every card's frame towards the viewer: crossed planes of one tree then share their light.
  vec3 level=normalize(vec3(view.x,0.,view.z)+1.e-5),side=vec3(level.z,0.,-level.x);
  if(dot(side,across)<0.)side=-side;
  out_=normalize(mix(out_,level,.8));across=normalize(mix(across,side,.8));
  vec2 q=m.xy*2.-1.;
  float hard=1.-step(.5,kind),herb=step(1.5,kind),height=info.y,snow=smoothstep(.22,.5,dot(albedo,vec3(.333)));
  // Round the whole crown a little: a flat card then shades like a volume.
  vec3 n=normalize(across*(q.x+info.z*.45)+vec3(0.,q.y,0.)+out_*sqrt(max(.06,1.-dot(q,q))));
  float ao=mix(m.b*mix(1.,m.b,.6),1.,.45*hard);
  // Neighbours hide sky and sun from the lower crown. The shadow map takes over close by.
  float far=smoothstep(70.,150.,dist),open=smoothstep(-.15,.85,height);
  float shade=crownShade(world)*.9;
  float sun=(1.-shade)*mix(1.,.22+.78*open,mix(.35,1.,far))*mix(1.,ao,.75);
  float ndl=dot(n,solar),lit=max(0.,mix(ndl,(ndl+.35)/1.35,.35*hard+.5*herb));
  // Twigs, needles, straw and thin snow pass light when seen against the sun.
  float back=pow(max(0.,dot(-view,solar)),3.)*(.10+.22*herb+.25*snow)*(1.-lit);
  vec3 sky=ambient(n)*ao*mix(.42,1.,open);
  // Light from the snow below and between the trunks.
  sky+=sh[0]*.22*(1.-height)*(1.-.5*far);
  // Bare twigs shade each other through the depth of the crown, which one plane cannot show.
  float dense=1.-hard*mix(.52,.3,snow);
  vec3 col=albedo*(sky*mix(1.,.8,hard)+sunColor*sun*(lit*dense+back));
  pix=vec4(film(air(col,dist)),a);
 }`);
 // One pass per mip level turns the straight-alpha upload into premultiplied linear colour with
 // coverage that does not thin out with distance. 'pack' writes level 0, then each finer level feeds the next.
 const mip=program(`layout(location=0) in vec2 xy;void main(){gl_Position=vec4(xy,0.,1.);}`,`
 uniform highp sampler2D src;uniform float first,scale,gain;out vec4 pix;
 void main(){
  if(first>.5){
   vec2 t=gl_FragCoord.xy*scale/vec2(textureSize(src,0));vec4 c=scale>1.5?textureLod(src,t,1.):texelFetch(src,ivec2(gl_FragCoord.xy),0);
   c.rgb=mix(c.rgb/12.92,pow((c.rgb+.055)/1.055,vec3(2.4)),step(.04045,c.rgb));pix=vec4(c.rgb*c.a,c.a);return;
  }
  ivec2 p=ivec2(gl_FragCoord.xy)*2;vec4 s=vec4(0.);float top=0.;
  for(int i=0;i<4;i++){vec4 c=texelFetch(src,p+ivec2(i&1,i>>1),0);s+=c*.25;top=max(top,c.a);}
  float a=min(1.,mix(s.a,top,gain));pix=s.a>.001?s*(a/s.a):vec4(0.);
 }`);
 const tri=R.mesh([-1,-1,3,-1,-1,3],[2]);
 let ready=false;
 function prepare(){
  if(ready)return;ready=true;
  const small=typeof touch!=='undefined'&&touch,size=small?1536:3072,levels=9;
  const fb=G.createFramebuffer(),keep=G.getParameter(G.FRAMEBUFFER_BINDING),view=G.getParameter(G.VIEWPORT),blend=G.isEnabled(G.BLEND),test=G.isEnabled(G.DEPTH_TEST);
  G.activeTexture(G.TEXTURE1);const raw=G.getParameter(G.TEXTURE_BINDING_2D),tex=G.createTexture();if(!raw)return;
  G.activeTexture(G.TEXTURE12);const held=G.getParameter(G.TEXTURE_BINDING_2D);G.bindTexture(G.TEXTURE_2D,tex);
  G.texStorage2D(G.TEXTURE_2D,levels,G.SRGB8_ALPHA8,size,size);G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MIN_FILTER,G.LINEAR_MIPMAP_NEAREST);
  G.bindFramebuffer(G.FRAMEBUFFER,fb);G.disable(G.BLEND);G.disable(G.DEPTH_TEST);mip.use();
  for(let i=0;i<levels;i++){
   if(i){G.texParameteri(G.TEXTURE_2D,G.TEXTURE_BASE_LEVEL,i-1);G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MAX_LEVEL,i-1)}
   G.framebufferTexture2D(G.FRAMEBUFFER,G.COLOR_ATTACHMENT0,G.TEXTURE_2D,tex,i);
   G.viewport(0,0,size>>i,size>>i);mip.sam('src',i?12:1);mip.u('first',i?0:1);mip.u('scale',small?2:1);mip.u('gain',.055);tri.draw()
  }
  G.texParameteri(G.TEXTURE_2D,G.TEXTURE_BASE_LEVEL,0);G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MAX_LEVEL,levels-1);
  G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MIN_FILTER,G.LINEAR_MIPMAP_LINEAR);G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MAG_FILTER,G.LINEAR);
  G.texParameteri(G.TEXTURE_2D,G.TEXTURE_WRAP_S,G.CLAMP_TO_EDGE);G.texParameteri(G.TEXTURE_2D,G.TEXTURE_WRAP_T,G.CLAMP_TO_EDGE);
  const aniso=G.getExtension('EXT_texture_filter_anisotropic');if(aniso)G.texParameterf(G.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,small?2:4);
  G.bindTexture(G.TEXTURE_2D,held);G.activeTexture(G.TEXTURE1);G.bindTexture(G.TEXTURE_2D,tex);G.deleteTexture(raw);G.activeTexture(G.TEXTURE0);
  G.bindFramebuffer(G.FRAMEBUFFER,keep);G.deleteFramebuffer(fb);G.viewport(view[0],view[1],view[2],view[3]);if(blend)G.enable(G.BLEND);if(test)G.enable(G.DEPTH_TEST)
 }
 return {
  prepare,
  // Also used for the ice reflection pass, which draws without blending.
  draw(f){
   prepare();
   const {use,chunks,quality}=f,main=G.isEnabled(G.BLEND);
   use(trees);trees.sam('atlas',1);trees.map('form',9,'treeForm');
   const pass=(from,to)=>{trees.u('coverage',from,to);for(const c of chunks)c.trees.draw()};
   if(!main)return pass(.4,2);
   if(quality>1.1)return pass(.2,2);
   // Solid parts first with depth, then the soft fringe over them. Crowns need no sorting
   // this way, and no pale outline forms where they overlap.
   G.disable(G.BLEND);G.colorMask(true,true,true,false);pass(.5,2);
   G.enable(G.BLEND);G.colorMask(true,true,true,true);G.depthMask(false);pass(.03,.5);G.depthMask(true)
  },
  crowns(){}
 }
}
