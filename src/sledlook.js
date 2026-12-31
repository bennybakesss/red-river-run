// The rider's own sled: indexed meshes with a material id per vertex, a baked detail
// atlas for the parts nearest the eye, and one physically based program for all of it.
MATERIAL_SETS.push({name:'sledBake',files:['sled/atlas'],flat:true,keep:true},{name:'sledGrain',files:['sled/leather','sled/grain','sled/weave']});
let sledUpload=null;
function makeSledLook(R){
 const {G,program,common}=R;
 // One vertex array serves this program, the shadow casters and the ice reflection:
 // position, normal and colour keep the locations used by the shared solid shader.
 sledUpload=(geometry,d)=>{
  const n=d.count,buf=new ArrayBuffer(n*28),v=new DataView(buf);
  for(let i=0;i<n;i++){
   const o=i*28;for(let k=0;k<3;k++){v.setFloat32(o+k*4,d.position[i*3+k],true);v.setInt8(o+12+k,round(d.normal[i*3+k]*127));v.setUint8(o+16+k,round(d.color[i*3+k]*255))}
   v.setUint16(o+20,d.uv[i*2],true);v.setUint16(o+22,d.uv[i*2+1],true);v.setUint8(o+24,d.kind[i]);v.setUint8(o+25,d.ao[i]);
  }
  const vao=G.createVertexArray(),vb=G.createBuffer(),ib=G.createBuffer();
  G.bindVertexArray(vao);G.bindBuffer(G.ARRAY_BUFFER,vb);G.bufferData(G.ARRAY_BUFFER,buf,G.STATIC_DRAW);
  G.bindBuffer(G.ELEMENT_ARRAY_BUFFER,ib);G.bufferData(G.ELEMENT_ARRAY_BUFFER,d.index,G.STATIC_DRAW);
  [[0,3,G.FLOAT,false,0],[1,3,G.BYTE,true,12],[2,3,G.UNSIGNED_BYTE,true,16],[3,2,G.UNSIGNED_SHORT,true,20],[4,2,G.UNSIGNED_BYTE,false,24]].forEach(([l,k,t,norm,o])=>{G.enableVertexAttribArray(l);G.vertexAttribPointer(l,k,t,norm,28,o)});
  G.bindVertexArray(null);
  geometry._gpu={draw(){G.bindVertexArray(vao);G.drawElements(G.TRIANGLES,d.index.length,G.UNSIGNED_SHORT,0)}}
 };
 // Positions are relative to the eye: 32-bit world coordinates are too coarse
 // for engraved digits and gloves half a metre away, ten kilometres downriver.
 const look=program(common+`
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 nor;
 layout(location=2) in vec3 colour;
 layout(location=3) in vec2 uv;
 layout(location=4) in vec2 extra;
 uniform mat4 model,view_;
 out vec3 rel,part,norm,partNorm;out vec2 bakeUv;out float ao,shade;out vec3 flatColour;flat out float kind;
 void main(){
  rel=(model*vec4(pos,1.)).xyz;
  vec3 s=vec3(length(model[0].xyz),length(model[1].xyz),length(model[2].xyz));
  part=pos*s;partNorm=nor;norm=mat3(model)*(nor/(s*s));bakeUv=uv;kind=extra.x;ao=extra.y/255.;flatColour=colour;
  shade=cover(eye+rel);
  gl_Position=view_*vec4(rel,1.);
 }`,common+`
 in vec3 rel,part,norm,partNorm;in vec2 bakeUv;in float ao,shade;in vec3 flatColour;flat in float kind;
 uniform sampler2D bake;uniform highp sampler2DArray grain;
 uniform mat4 model;uniform float glow,snowLoad,fine;uniform vec3 lampGlow;
 out vec4 pix;
 mat3 tangents(vec3 n,vec3 p,vec2 t){
  vec3 dx=dFdx(p),dy=dFdy(p);vec2 a=dFdx(t),b=dFdy(t);
  vec3 py=cross(dy,n),px=cross(n,dx);vec3 T=py*a.x+px*b.x,B=py*a.y+px*b.y;
  float m=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));return mat3(T*m,B*m,n);
 }
 // Planar projections in the part's own space, so the scans stay fixed to it.
 vec3 detail(vec3 p,vec3 n,float layer,float size,float depth,inout float cavity){
  p/=size;vec3 dx=dFdx(p),dy=dFdy(p);
  vec3 w=pow(abs(n),vec3(6.));w/=w.x+w.y+w.z;vec3 g=vec3(0.);float c=0.;
  if(w.x>.04){vec3 t=textureGrad(grain,vec3(p.zy,layer),dx.zy,dy.zy).xyz;g+=w.x*vec3(0.,t.y-.502,t.x-.502);c+=w.x*t.z;}
  if(w.y>.04){vec3 t=textureGrad(grain,vec3(p.xz,layer),dx.xz,dy.xz).xyz;g+=w.y*vec3(t.x-.502,0.,t.y-.502);c+=w.y*t.z;}
  if(w.z>.04){vec3 t=textureGrad(grain,vec3(p.xy,layer),dx.xy,dy.xy).xyz;g+=w.z*vec3(t.x-.502,t.y-.502,0.);c+=w.z*t.z;}
  cavity=min(1.,c+w.x*step(w.x,.04)+w.y*step(w.y,.04)+w.z*step(w.z,.04));
  g-=n*dot(g,n);return g*2.*depth;
 }
 float speck(vec3 p){return texture(nt,p.xz+p.y*vec2(.71,.37)).g;}
 void main(){
  if(glow>.5){pix=vec4(film(flatColour*flatColour*lampGlow),0.);return;}
  float dist=length(rel);vec3 V=-rel/dist,world=eye+rel;
  vec3 N=normalize(norm),P=normalize(partNorm);int m=int(kind+.5);
  vec3 face=cross(dFdx(rel),dFdy(rel));if(dot(N,face)*dot(face,V)<0.){N=-N;P=-P;}
  if(m==16){ // clear windshield and lamp lens
   float f=.04+.96*pow(1.-max(dot(N,V),0.),5.);
   // Faint grey tint, a film of frost that thickens low down, reflections on top.
   float fr=texture(nt,part.xy*vec2(1.7,1.3)).g*.6+texture(nt,part.xy*vec2(6.1,5.3)).r*.4;
   float frost=.20*smoothstep(.42,.80,fr)*(1.-smoothstep(1.0,1.28,part.y));
   vec3 g=vec3(.012)*ambient(N)+frost*vec3(.7)*(ambient(N)+sunColor*.12*(1.-shade))+skyMirror(reflect(-V,N),.05)*f+sunColor*max(dot(N,solar),0.)*sunSpec(N,V,.12,vec3(.04))*(1.-shade);
   float a=clamp(.15+frost+.85*f,0.,1.);pix=vec4(film(g/a),a);return;
  }
  float open=ao;vec3 n=N;
  if(fine>.5&&bakeUv.x+bakeUv.y>.0001){
   vec3 t=texture(bake,bakeUv).xyz;vec2 xy=t.xy*2.-1.004;
   n=normalize(tangents(N,rel,bakeUv)*vec3(xy,sqrt(max(.02,1.-dot(xy,xy)))));open*=t.z;
  }
  vec3 al=vec3(.02);float rough=.6,metal=0.,coat=0.,layer=1.,size=.09,depth=.0,wear=0.,fuzz=0.;
  float blot=texture(nt,part.xz*.021+part.y*vec2(.017,.011)).r,g1=speck(part*1.9),g2=speck(part*5.3+.37);
  blot=blot*.6+.4*texture(nt,part.zy*.071+part.x*.05).b;
  if(m==0){al=vec3(.345,.355,.36);rough=.46;coat=.55;}
  else if(m==1){al=vec3(.040,.041,.044);rough=.50;depth=.42;size=.085;wear=1.;}
  else if(m==2){al=vec3(.020);rough=.62;depth=.30;size=.12;wear=.7;}
  else if(m==3){al=vec3(.56,.57,.58);rough=.34;metal=1.;depth=.10;size=.2;}
  else if(m==4){al=vec3(.024,.025,.026);rough=.34;depth=.10;size=.07;wear=1.3;}
  else if(m==5){al=vec3(.030,.0275,.025);rough=.50;layer=0.;depth=.62;size=.062;wear=.6;}
  else if(m==6){al=vec3(.020,.0195,.019);rough=.86;layer=2.;depth=.9;size=.055;fuzz=.6;}
  else if(m==7){al=vec3(.36,.0155,.0105);rough=.70;layer=2.;depth=.55;size=.040;fuzz=.35;}
  else if(m==8){al=vec3(.016,.016,.0175);rough=.72;layer=2.;depth=.65;size=.050;fuzz=.35;}
  else if(m==9){al=vec3(.017,.018,.021);rough=.76;layer=2.;depth=.55;size=.045;fuzz=.4;}
  else if(m==10){al=vec3(.014,.0145,.016);rough=.38;coat=1.;}
  else if(m==11){al=vec3(.03,.012,.004);rough=.12;coat=1.6;}
  else if(m==12){al=vec3(.026);rough=.52;layer=0.;depth=.45;size=.13;wear=.4;}
  else if(m==13){pix=vec4(film(vec3(1.6,.05,.02)*lampGlow+.03),0.);return;}
  else if(m==14){pix=vec4(film(vec3(4.2,3.7,2.9)*(.10+.9*pow(max(dot(N,V),0.),3.))*(.6+.4*cos(part.x*420.))/exposure),0.);return;}
  else if(m==15){al=vec3(.60,.61,.62);rough=.40;metal=1.;depth=.10;size=.16;}
  else if(m==17){al=vec3(.50,.022,.012);rough=.40;coat=.4;}
  else if(m==18){al=vec3(.026,.028,.032);rough=.55;}
  else if(m==19){al=vec3(.095,.115,.145);rough=.52;}
  else if(m==20){al=vec3(.72);rough=.5;}
  else if(m==21){al=vec3(.88,.40,.012);rough=.32;coat=.7;}
  else if(m==22){al=vec3(.76,.17,.012);rough=.5;}
  else if(m==23){al=vec3(.018,.075,.40);rough=.3;coat=1.;}
  else if(m==24){al=vec3(.58,.50,.22);rough=.35;coat=.6;}
  else if(m==25){al=vec3(.82,.83,.84);rough=.12;metal=1.;}
  else if(m==26){al=vec3(.50,.51,.52);rough=.50;metal=1.;depth=.12;size=.12;}
  float close=1.-smoothstep(1.4,5.5,dist),cav=1.;
  if(depth>0.&&close>0.){vec3 g=detail(part,P,layer,size,depth*close,cav);n=normalize(n+normalize(mat3(model)*P)*0.+mat3(model)*g);cav=mix(1.,cav,.55*close);}
  // Rubbed edges, dust and dried frost keep black parts from reading as holes.
  float dust=smoothstep(.40,.72,blot)*(.35+.65*clamp(N.y,0.,1.));
  al=mix(al,vec3(.115,.115,.118),wear*.13*dust);rough=clamp(rough+wear*(.16*dust-.06),.08,1.);
  al*=mix(1.,cav,.55);
  // Snow: loose flecks on upward faces, drifts in the corners as the machine loads up.
  float up=n.y*.55+N.y*.45;
  float fl=smoothstep(.845-.07*snowLoad,.90,g1*.6+g2*.4)*smoothstep(.05,.45,up);
  float corner=clamp((1.-open)*1.35,0.,1.)*smoothstep(.30,.80,up);
  float lodged=smoothstep(.66,.90,corner*(.30+.62*snowLoad)+.30*blot+.26*g1+.06*snowLoad-(m==0?.12:0.));
  float snow=clamp(fl*(m==0||m==10||m==11?.35:.85)+lodged,0.,1.);
  if(m==11||m==3||m==25)snow*=.4;
  float self=0.;
  if(contactOrigin.z>0.)self=trackShade(world+N*.018+solar*.012);
  float shadow=1.-(1.-shade)*(1.-self),nl=max(dot(n,solar),0.),nv=max(dot(n,V),0.);
  vec3 f0=mix(vec3(.04),al,metal),F=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);
  float occ=clamp(pow(nv+open,exp2(-16.*rough-1.))-1.+open,0.,1.);
  vec3 sky=ambient(n)*open,sun=sunColor*(1.-shadow);
  vec3 c=al*(1.-metal)*(sky+sun*nl)+skyMirror(reflect(-V,n),max(rough,.21))*F*occ*mix(1.,.55,rough);
  c+=sun*nl*sunSpec(n,V,rough,f0)*mix(1.,cav,.6);
  // Cloth scatters a little light at grazing angles.
  if(fuzz>0.)c+=fuzz*al*pow(1.-nv,3.)*(sky+sun*.25)*2.2;
  if(coat>0.){
   vec3 H=normalize(N+.006*(vec3(blot,g2,g1)-.5));
   float hv=max(dot(H,V),0.),f=min(1.,(.04+.96*pow(1.-hv,5.))*coat);
   c=c*(1.-f)+skyMirror(reflect(-V,H),m==0?.045+.10*dust:.06)*f*smoothstep(.05,.6,open);
   c+=coat*sun*max(dot(H,solar),0.)*sunSpec(H,V,.13,vec3(.04));
  }
  if(snow>0.){vec3 sn=normalize(n+vec3(g1-.5,.5,g2-.5)*.5);c=mix(c,vec3(.86,.88,.90)*(ambient(sn)*mix(.55,1.,open)+sun*max(dot(sn,solar),0.)),snow);}
  pix=vec4(film(air(c,dist)),0.);
 }`);
 return {draw(f){
  const {ride,sim,cam,use}=f,near=cam.cockpit?.076:.18,view=new Mat(f.vp),glass=[];
  view[12]=view[13]=view[15]=0;view[14]=-2*1350*near/(1350-near);
  ride.view?.(!!cam.cockpit);
  use(look);look.map('bake',9,'sledBake');look.map('grain',10,'sledGrain');look.u('view_',view);
  look.u('snowLoad',clamp(sim.buildup||0));look.u('fine',cam.cockpit?1:0);look.u('glow',0);
  let glow=0;
  function visit(o,m){
   if(!o.visible)return;
   const w=mul(m,compose(o));
   if(o.geometry){
    const mat=o.material,c=mat.color,g=mat.isMeshBasicMaterial?1:0,k=g?1.6/f.light.exposure:mat.level??1;
    if(g!==glow){look.u('glow',g);glow=g}
    look.u('lampGlow',c.r*k,c.g*k,c.b*k);look.u('model',w);
    if(!o.geometry._gpu)o.geometry._gpu=R.putGeometry(o);
    if(mat.opacity<.99)glass.push([o,w]);else o.geometry._gpu.draw()
   }
   for(const ch of o.children)visit(ch,w)
  }
  visit(ride.root,move(sim.x-cam.x,sim.bounce-cam.y,sim.z-cam.z,sim.yaw,sim.pitch,sim.roll));
  if(glass.length){
   look.u('glow',0);G.enable(G.BLEND);G.depthMask(false);
   for(const [o,w] of glass){look.u('model',w);o.geometry._gpu.draw()}
   G.disable(G.BLEND);G.depthMask(true)
  }
  ride.view?.(false)
 }}
}
