// HDR scene target and the single final pass. Scene alpha: 1 = moving scenery, 0 = the rider's own sled.
function makePost(R){
 const {G,program,mesh,common}=R;
 const float=G.getExtension('EXT_color_buffer_float')||G.getExtension('EXT_color_buffer_half_float');
 G.getExtension('OES_texture_float_linear');
 let W=0,H=0,ok=!!float,samples=0;
 const ms=G.createFramebuffer(),flat=G.createFramebuffer(),colorRb=G.createRenderbuffer(),depthRb=G.createRenderbuffer();
 let color=null,depth=null,last=null;
 function resize(w,h){
  if(w===W&&h===H)return;W=w;H=h;
  samples=min(4,G.getParameter(G.MAX_SAMPLES)||0);
  G.bindFramebuffer(G.FRAMEBUFFER,ms);
  G.bindRenderbuffer(G.RENDERBUFFER,colorRb);G.renderbufferStorageMultisample(G.RENDERBUFFER,samples,G.RGBA16F,w,h);
  G.framebufferRenderbuffer(G.FRAMEBUFFER,G.COLOR_ATTACHMENT0,G.RENDERBUFFER,colorRb);
  G.bindRenderbuffer(G.RENDERBUFFER,depthRb);G.renderbufferStorageMultisample(G.RENDERBUFFER,samples,G.DEPTH_COMPONENT24,w,h);
  G.framebufferRenderbuffer(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,G.RENDERBUFFER,depthRb);
  ok=ok&&G.checkFramebufferStatus(G.FRAMEBUFFER)===G.FRAMEBUFFER_COMPLETE;
  if(color){G.deleteTexture(color);G.deleteTexture(depth)}
  color=G.createTexture();G.activeTexture(G.TEXTURE13);G.bindTexture(G.TEXTURE_2D,color);G.texStorage2D(G.TEXTURE_2D,1,G.RGBA16F,w,h);
  for(const k of [G.TEXTURE_MIN_FILTER,G.TEXTURE_MAG_FILTER])G.texParameteri(G.TEXTURE_2D,k,G.LINEAR);
  for(const k of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,k,G.CLAMP_TO_EDGE);
  depth=G.createTexture();G.activeTexture(G.TEXTURE14);G.bindTexture(G.TEXTURE_2D,depth);G.texStorage2D(G.TEXTURE_2D,1,G.DEPTH_COMPONENT24,w,h);
  for(const k of [G.TEXTURE_MIN_FILTER,G.TEXTURE_MAG_FILTER])G.texParameteri(G.TEXTURE_2D,k,G.NEAREST);
  for(const k of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,k,G.CLAMP_TO_EDGE);
  G.bindFramebuffer(G.FRAMEBUFFER,flat);
  G.framebufferTexture2D(G.FRAMEBUFFER,G.COLOR_ATTACHMENT0,G.TEXTURE_2D,color,0);
  G.framebufferTexture2D(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,G.TEXTURE_2D,depth,0);
  ok=ok&&G.checkFramebufferStatus(G.FRAMEBUFFER)===G.FRAMEBUFFER_COMPLETE;
  G.bindFramebuffer(G.FRAMEBUFFER,null);G.activeTexture(G.TEXTURE0);
 }
 const final=program(`layout(location=0) in vec2 xy;out vec2 uv;void main(){uv=xy*.5+.5;gl_Position=vec4(xy,0.,1.);}`,common+`
  in vec2 uv;out vec4 pix;uniform sampler2D scene;uniform highp sampler2D sceneDepth;
  void main(){pix=vec4(tone(texture(scene,uv).rgb),1.);}`);
 const tri=mesh([-1,-1,3,-1,-1,3],[2]);
 return {
  get ok(){return ok},
  // Bind the framebuffer the scene is drawn into.
  begin(w,h){resize(w,h);G.bindFramebuffer(G.FRAMEBUFFER,ok?ms:null)},
  end(f){
   if(!ok)return;
   const {w,h,use}=f;
   G.bindFramebuffer(G.READ_FRAMEBUFFER,ms);G.bindFramebuffer(G.DRAW_FRAMEBUFFER,flat);
   G.blitFramebuffer(0,0,w,h,0,0,w,h,G.COLOR_BUFFER_BIT|G.DEPTH_BUFFER_BIT,G.NEAREST);
   G.bindFramebuffer(G.READ_FRAMEBUFFER,ms);G.invalidateFramebuffer(G.READ_FRAMEBUFFER,[G.COLOR_ATTACHMENT0,G.DEPTH_ATTACHMENT]);
   G.bindFramebuffer(G.FRAMEBUFFER,null);G.viewport(0,0,w,h);
   G.disable(G.DEPTH_TEST);G.disable(G.BLEND);
   use(final);final.sam('scene',13);final.sam('sceneDepth',14);
   G.activeTexture(G.TEXTURE13);G.bindTexture(G.TEXTURE_2D,color);G.activeTexture(G.TEXTURE14);G.bindTexture(G.TEXTURE_2D,depth);G.activeTexture(G.TEXTURE0);
   tri.draw();G.enable(G.DEPTH_TEST)
  }}
}
