// Trees, shrubs and reeds.
function makeFoliage(R){
 const {G,program,common}=R;
 const trees=program(common+`
 layout(location=0) in vec3 pos;layout(location=1) in vec3 tex;
 out vec2 uv;out float dist;out float shade;
 void main(){
   uv=tex.xy;dist=length(pos-eye);shade=tex.z;
   vec3 displaced=pos;
   float tip=clamp((1.-fract(tex.y*4.)-.006)*1.03,0.,1.);
   float cell=floor(tex.y*4.)*4.+floor(tex.x*4.);
   float herb=step(13.5,cell);
   float bough=step(9.5,cell)*(1.-step(12.5,cell));
   float phase=dot(pos.xz,vec2(.162,.089))-clockTime*1.51;
   float pulse=smoothstep(-.32,1.06,sin(phase)+.28*sin(.31*phase+pos.z*.081));
   float ripple=sin(phase*2.13+pos.z*.723+.72*cell);
   float flex=(.042+.083*herb-.027*bough)*(pulse+.31*ripple+.26*sin(phase*.51));
   displaced.xz+=vec2(.91,.44)*flex*tip*tip*(1.-smoothstep(66.,228.,dist));
   displaced.y-=abs(flex)*tip*tip*herb*.11;
   gl_Position=vp*vec4(displaced,1.);
 }
 `,common+`
 uniform sampler2D atlas;
 in vec2 uv;in float dist;in float shade;out vec4 pix;
 void main(){
  vec4 c=texture(atlas,uv,-.44);if(c.a<.034)discard;
  float cell=floor(uv.y*4.)*4.+floor(uv.x*4.);
  float brush=step(12.5,cell);
  float height=1.-fract(uv.y*4.);
  vec3 tree=mix(vec3(.286,.275,.27),c.rgb*vec3(1.08,1.04,1.025),smoothstep(.0,.64,c.a))*shade;
  vec3 twig=mix(vec3(.277,.253,.233),vec3(.415,.356,.279),brush);
  tree=mix(twig*shade,tree,smoothstep(.02,.79,c.a));
  tree*=.84+.21*height;
  tree+=vec3(.044,.041,.038)*smoothstep(.43,.91,height)*(1.-brush);
  tree*=mix(vec3(1.),vec3(1.08,1.03,.973),sunlit);
  tree*=mix(vec3(1.),vec3(1.13,1.,.907),dusk);
  pix=vec4(mist(tree,dist),smoothstep(.021,.746,c.a));
 }`);
 // Project the axial Gaussian crown lobes from the Spark build into screen space.
 const crowns=program(common+`
 layout(location=0) in vec3 pos;
 layout(location=1) in vec2 axes;
 layout(location=2) in vec4 tint;
 out vec4 rgba;
 out vec2 ratio;
 uniform float scale;
 void main(){
  gl_Position=vp*vec4(pos,1.);
  float d=distance(eye,pos);
  float dp=abs((eye.y-pos.y)/max(.1,d));
  vec2 sigma=vec2(axes.x,mix(axes.y,axes.x,dp*dp));
  float s=max(sigma.x,sigma.y);
  ratio=vec2(5.6*s)/sigma;
  float pixels=5.6*s*scale/max(.12,gl_Position.w);
  gl_PointSize=clamp(pixels,1.,96.);
  if(d>445.||pixels<.8||gl_Position.w<.12)gl_Position=vec4(2.,2.,2.,1.);
  rgba=vec4(mist(tint.rgb,d),tint.a*smoothstep(.8,3.,pixels)*(1.-smoothstep(190.,445.,d))*smoothstep(2.,8.,d));
 }`,`
 in vec4 rgba;in vec2 ratio; out vec4 pix;
 void main(){
  vec2 uv=(gl_PointCoord-.5)*ratio;
  float a=rgba.a*exp(-.5*dot(uv,uv));
  if(a<.003)discard;
  pix=vec4(rgba.rgb,a);
 }`);
 return {
  // Also used for the ice reflection pass.
  draw(f){const {use,chunks}=f;use(trees);trees.sam('atlas',1);for(const c of chunks)c.trees.draw()},
  crowns(f){
   const {use,chunks,h,t,quality}=f;if(quality>=1.29)return;
   G.depthMask(false);use(crowns);crowns.u('scale',h/(2*t));
   for(const c of chunks)c.splats.draw(G.POINTS);
   G.depthMask(true)
  }}
}
