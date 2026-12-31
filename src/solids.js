// Buildings, bridges, vehicles, props, bark and roads in linear, physically based light.
// The integer part of colour.r*.5 is the finish id. The fraction, green and blue are the sRGB paint colour.
//  0 plain (material settings)  1 cut limestone   2 brick        3 lap siding     4 ribbed metal  5 window glass
//  6 bark                       7 snow road       8 car paint    9 chrome        10 car glass    11 rubber
// 12 concrete                  13 painted steel  14 rusted steel 15 boards       16 snow         17 shingles
// 18 rock                      19 paint, canvas  20 zinc        22 lit window    23 upright boards
// Scans from Poly Haven (CC0), stored divided by their mean so the vertex colour keeps each building's identity.
const SOLID_SCANS=['dirty_concrete','rusty_metal_02','rusty_metal_04','brick_wall_09','stone_brick_wall_001','weathered_plank_siding',
 'weathered_brown_planks','roof_slates_03','box_profile_metal_sheet','bark_brown_02','tiger_rock','snow_02'];
// Choose a finish for a plain 0xRRGGBB colour. ny is the height of the face normal, kind the sort of structure.
function solidFinish(c,ny=0,kind=''){
 if(c>0xffffff)return c>>>24;
 const r=c>>16,g=(c>>8)&255,b=c&255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),lum=.3*r+.59*g+.11*b,sat=(mx-mn)/(mx||1);
 if(c===0x374b5b)return 5;
 if(c===0x8e4b32||c===0x66534a)return 14;
 if(lum>=184&&b>=r+5&&sat<.2)return c===0xf5f7fc&&ny<.25?19:16;
 if(mn>=192)return kind==='ship'?13:19;
 if(r>b+5){
  if(sat<.25)return kind==='quay'?(lum<130?14:12):kind==='building'?19:12;
  if(sat>.66||g<.5*r)return kind==='ship'?13:19;
  if(kind==='bridge'&&c!==0x64473a&&c!==0x483e36)return 12;
  return kind==='quay'?14:lum<152?15:19
 }
 if(lum<44)return 19;
 if(sat<.13&&lum>=112)return 20;
 return 13
}
function makeSolids(R){
 const {program,common}=R;
 // Registered here because materials.js follows this module in the bundle.
 MATERIAL_SETS.push({name:'solidColor',srgb:true,files:SOLID_SCANS.map(n=>'solids/'+n+'_c')},{name:'solidData',files:SOLID_SCANS.map(n=>'solids/'+n+'_d')});
 const p=program(common+`
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 nor;
 layout(location=2) in vec3 colour;
 uniform mat4 model;
 out vec3 partPos,toEye,norm,partNorm,albedo;flat out float finish;
 void main(){
 vec4 m=model*vec4(pos,1.);partPos=pos;partNorm=nor;toEye=eye-m.xyz;norm=transpose(inverse(mat3(model)))*nor;
 finish=floor(colour.r*.5);albedo=colour-vec3(2.*finish,0.,0.);gl_Position=vp*m;
 }`,common+`
 in vec3 partPos,toEye,norm,partNorm,albedo;flat in float finish;out vec4 pix;
 uniform vec3 tint;uniform vec4 surface;uniform float own; // own=1 for the sled, which motion blur skips
 uniform vec3 emit;
 uniform mediump sampler2DArray solidColor,solidData;
 // Tilt a normal by the screen-space slope of a height in metres.
 vec3 relief(vec3 n,float h){
  vec3 dx=dFdx(toEye),dy=dFdy(toEye),a=cross(dy,n),b=cross(n,dx);float k=dot(dx,a);
  return normalize(abs(k)*n-sign(k)*(dFdx(h)*a+dFdy(h)*b)+n*1e-9);
 }
 // What a glossy upright surface sees: sky, a dark line of trees along the bank, and lit snow below.
 vec3 surroundings(vec3 r,float rough){
  float a=atan(r.x,r.z),trees=.045+.05*cloudValue(vec2(a*9.,3.))+.03*cloudValue(vec2(a*41.,7.));
  vec3 snow=.8*(ambient(vec3(0.,1.,0.))+sunColor*solar.y*.8);
  float soft=.012+.3*rough;
  vec3 c=mix(skyMirror(r,rough),fogColor*.16,(1.-smoothstep(trees-soft,trees+soft,r.y))*.85);
  return mix(snow,c,smoothstep(-.03-soft,.0,r.y));
 }
 void main(){
  float d=length(toEye);vec3 v=toEye/d,world=eye-toEye;
  vec3 n=norm*inversesqrt(max(.000001,dot(norm,norm)));if(dot(n,v)<0.)n=-n;
  vec3 face=n,base=lin(albedo*tint);
  float id=finish,rough=surface.y,metal=surface.x,ao=1.;
  if(surface.w>.5){pix=vec4(film(base/max(exposure,.2)*.9),1.-own);return;}
  float shadow=max(cover(world),.9*trackShade(world));
  bool lite=haze>1.1; // phones and smooth mode
  bool loose=surface.y==.87&&surface.x==0.&&own<.5; // bank details drawn with the terrain
  // Planar coordinates in metres along the face: x level, y down the slope.
  vec3 L=normalize(partNorm+vec3(0.,1e-6,0.));
  vec3 T=abs(L.y)>.97?vec3(1.,0.,0.):normalize(vec3(L.z,0.,-L.x)),B=cross(L,T);
  vec2 uv=vec2(dot(partPos,T),-dot(partPos,B));
  float px=max(length(fwidth(uv)),.0005);
  float broad=cloudValue(uv*.37+11.),patchy=cloudValue(uv*1.9+3.);
  float layer=-1.,size=2.,bump=1.,amount=1.,hue=1.;
  if(id<.5){if(loose){layer=10.;size=2.55;bump=.8;amount=.7;rough=.88;}}
  else if(id<1.5){layer=4.;size=2.5;rough=.9;amount=.75;}
  else if(id<2.5){layer=3.;size=2.01;amount=.9;}
  else if(id<3.5){layer=5.;size=1.57;hue=.2;amount=.45;}
  else if(id<4.5){layer=8.;size=2.;hue=0.;amount=.6;}
  else if(id<5.5){}
  else if(id<6.5){layer=9.;size=1.;hue=.45;bump=1.3;}
  else if(id<7.5){layer=11.;size=2.;}
  else if(id<11.5){}
  else if(id<12.5){layer=0.;size=3.;hue=.7;}
  else if(id<13.5){layer=1.;size=1.7;amount=.42;}
  else if(id<14.5){layer=2.;size=2.;amount=.8;}
  else if(id<15.5){layer=6.;size=1.8;}
  else if(id<16.5){layer=11.;size=2.;}
  else if(id<17.5){layer=7.;size=3.;}
  else if(id<18.5){layer=10.;size=2.55;}
  else if(id<19.5){}
  else if(id<20.5){layer=1.;size=1.3;amount=.35;bump=.4;hue=.3;}
  else if(id>22.5){layer=6.;size=1.8;uv=uv.yx*vec2(1.,-1.);}
  if(layer>=0.){
   vec4 c=texture(solidColor,vec3(uv/size,layer)),s=texture(solidData,vec3(uv/size,layer));
   vec3 k=c.rgb/.42;k=mix(vec3(dot(k,vec3(.25,.6,.15))),k,hue);
   float rust=clamp((1.-c.a)*2.,0.,1.);
   if(layer==1.){
    // Paint is intact in most places. Rust creeps out from the scanned spots where water sits.
    rust*=smoothstep(.42,.8,broad*.6+patchy*.4)*amount*.8;
    base=mix(base*mix(vec3(1.),min(k,vec3(1.5)),.35),vec3(.16,.062,.024)*k.g,clamp(rust,0.,.9));
    rough=mix(id>19.5?.42:.48,.85,rust);metal=id>19.5?.55*(1.-rust):0.;
    bump*=.5;
   }else{base*=mix(vec3(1.),k,amount);rough=mix(rough,s.b,.85);}
   vec2 m=(s.rg*2.-1.)*bump;
   if(id>22.5)m=vec2(-m.y,m.x);
   vec3 t=T,b=B;
   // Placed objects are only turned about the vertical, so rotate the frame with the normal.
   vec2 q=normalize(norm.xz+vec2(1e-6,0.)),w=normalize(L.xz+vec2(1e-6,0.));
   float co=dot(q,w),si=q.y*w.x-q.x*w.y;
   if(abs(L.y)<.97){t=vec3(co*T.x-si*T.z,0.,si*T.x+co*T.z);b=cross(normalize(norm),t);}
   n=normalize(n+t*m.x+b*m.y);
   ao=clamp((s.a-.35)/.65,0.,1.);ao=mix(1.,ao,.8);
  }
  float up=face.y,wall=1.-smoothstep(.2,.7,abs(up)),fine=1.-smoothstep(.02,.09,px);
  bool vehicle=id>7.5&&id<11.5,masonry=(id>.5&&id<2.5)||(id>11.5&&id<12.5),glass=(id>4.5&&id<5.5)||(id>21.5&&id<22.5);
  float drift0=cloudValue(uv*9.);
  // Water streaks and grime run down porous walls and painted steel.
  if(!lite&&id>.5&&!vehicle&&!glass&&id!=7.&&id!=16.&&id!=6.){
   float run=cloudValue(vec2(uv.x*7.,uv.y*.45))*.45+cloudValue(vec2(uv.x*2.3+7.,uv.y*.7+3.))*.55;
   run=mix(.45,run,fine)*(.55+.9*cloudValue(uv*.45+vec2(5.,29.)));
   base*=1.-(masonry?.34:.13)*smoothstep(.42,.95,run)*wall;
   base*=mix(1.,.82+.36*broad,masonry||id>13.5?1.:.5);
   if(masonry)base=mix(base,base*.6+.12,.22*smoothstep(.6,.9,cloudValue(vec2(uv.x*4.1+31.,uv.y*.9))*.6+.4*drift0)*wall*fine); // lime and salt
  }
  vec3 spec=vec3(0.);
  float snow=0.,coat=0.;
  if(id==16.||(id<.5&&loose&&albedo.b>.6&&albedo.b>=albedo.r+.02)){snow=1.;base=mix(vec3(.84,.86,.89),base,.35);}
  else if(id<.5&&loose&&albedo.b>albedo.r+.04){ // broken ice and shaded snow blocks
   snow=.65;
  }
  // Snow lies on every level face and thins out on slopes. The noisy edge has thickness.
  float drift=cloudValue(partPos.xz*1.3+partPos.y)*.5+cloudValue(partPos.xz*4.7)*.35+(lite?.075:cloudValue(partPos.xz*17.)*.15)*fine+.075*(1.-fine);
  if(snow<.5&&!glass&&!vehicle&&id!=7.&&(id>.5||loose)){
   float h=up*1.25-.52+(drift-.5)*.95;
   // Wind packs snow against bark and rough masonry on the north-west side.
   if(id==6.)h=max(h,dot(face,normalize(vec3(-.72,.25,-.62)))*.5-.43+(drift-.5)*1.1+(1.-ao)*.4);
   float lie=smoothstep(.1,.24,h);
   n=normalize(mix(n,relief(face,.03*smoothstep(.02,.34,h)*fine),lie));
   snow=lie;
   // Hoar frost and wind-blown dust.
   if(id!=6.)base=mix(base,vec3(.62,.66,.71),.16*smoothstep(.45,.8,patchy*.55+drift*.45)*(1.-lie));
   // Spray and slush freeze over anything standing on the ice.
   float ice=(1.-smoothstep(.12,1.25,world.y+(drift-.5)*1.3-.2*patchy))*step(-.6,world.y)*(masonry||id==13.||id==14.?.8:.3);
   base=mix(base,vec3(.56,.63,.68),ice*(loose?0.:1.));rough=mix(rough,.35,ice*.6);
  }
  if(snow>0.){
   vec4 s=texture(solidData,vec3(partPos.xz/2.+partPos.y*.31,11.));
   vec2 o=mat2(.8,.6,-.6,.8)*partPos.xz/5.3;
   vec2 m=(s.rg*2.-1.)*(lite?.6:.3);if(!lite)m+=(texture(solidData,vec3(o,11.)).rg*2.-1.)*.55;
   vec3 sn=normalize(n+vec3(m.x,0.,-m.y)*max(up,.25));
   n=normalize(mix(n,sn,snow));
   base=mix(base,vec3(.85,.87,.9)*(.93+.12*drift),id==16.||id<.5?snow*.6:snow);
   rough=mix(rough,.82,snow);metal*=1.-snow;ao=mix(ao,.9+.1*s.a,snow);
  }
  if(id==7.){
   // Packed snow road: green is the offset from the centreline, blue the full width.
   float w=albedo.b,o=albedo.g+.16*(broad-.5),t=abs(o),wide=fwidth(o);
   float tyre=abs((w>5.4?abs(t-.244*w):t)-min(.83,w*.19));
   float rut=(1.-smoothstep(.1,.24+min(wide,.4),tyre))*(.65+.35*patchy);
   float edge=smoothstep(w*.5-.9,w*.5-.1,t+.5*(broad-.5));
   float tread=sin(uv.y*31.+sin(uv.x*3.)*.6)*rut*(1.-smoothstep(.01,.04,px));
   vec4 s=texture(solidData,vec3(partPos.xz/2.,11.));
   n=normalize(face+vec3(s.r*2.-1.,0.,1.-s.g*2.)*(.5+.5*edge));
   n=normalize(n+relief(face,(-.05*rut+.09*edge+.004*tread+.03*drift)*(1.-smoothstep(.12,.4,wide)))-face);
   base=mix(vec3(.74,.755,.775),vec3(.84,.86,.89),edge);
   base*=1.-rut*vec3(.17,.18,.2)-.1*smoothstep(.45,.75,drift)*(1.-edge);
   base=mix(base,vec3(.42,.36,.29),.22*(1.-edge)*smoothstep(.55,.8,cloudValue(uv*vec2(.7,.7)+5.)*.6+drift*.4)); // sand
   rough=mix(.75,.5,rut);ao=1.-.12*rut;snow=1.;
  }
  if(id==19.&&snow<.5)rough=.62;
  if(id==21.){float k=1.-snow;rough=mix(rough,.42,k);coat=.22*k;base*=mix(vec3(1.),vec3(.80,.90,.95)*(.62+.45*patchy),k);} // broken river ice
  if(vehicle){
   vec2 q=vec2(partPos.x+partPos.z,world.y+.37*(partPos.x-partPos.z));
   float dust=cloudValue(q*vec2(2.7,3.1))*.5+cloudValue(q*vec2(13.,9.))*.3+cloudValue(q*vec2(43.,31.))*.2*fine;
   float low=1.-smoothstep(.45,1.25,world.y+(dust-.5)*.7);
   float lie=up>.35&&world.y>.9?smoothstep(.42,.6,dust*.75+(up-.6)*.55+.12*drift):0.;
   if(id<8.5){
    coat=1.;rough=.42;
    // Pressed door skins: tucked under at the sill, a crease below the glass, then rolled in.
    if(abs(up)<.35&&world.y<1.32){float y=world.y;face=normalize(face+vec3(0.,(y-.82)*.75+.2*smoothstep(1.0,1.02,y)-.12*smoothstep(1.02,1.12,y),0.));n=face;}
   }
   else if(id<9.5){metal=.9;rough=.22;}
   else if(id<10.5){base*=.25;coat=1.;rough=.1;float rime=smoothstep(.35,1.15,dust*.75+.75*(1.-smoothstep(1.2,1.6,world.y))+.12*drift);lie=max(up>.35?.75*smoothstep(.38,.85,dust*.7+(up-.6)*.4+.4*(1.-smoothstep(1.25,1.6,world.y))):0.,rime*.8);}
   else{rough=.8;low*=.3;}
   float salt=low*(.35+.65*smoothstep(.3,.65,dust));
   base=mix(base,vec3(.36,.35,.335),salt*.55);rough=mix(rough,.85,salt);coat*=1.-salt*.85;metal*=1.-salt*.7;
   n=normalize(mix(n,relief(face,.018*lie*fine),lie));
   base=mix(base,vec3(.8,.83,.87),lie);rough=mix(rough,.85,lie);coat*=1.-lie;metal*=1.-lie;
   ao*=.35+.65*smoothstep(.0,.75,world.y+max(up,0.));
  }
  vec3 c;
  vec3 r=reflect(-v,n);float nv=max(dot(n,v),0.),fres=pow(1.-nv,5.);
  if(glass){
   // A shallow room behind the pane, seen in parallax, with curtains near the edges of some windows.
   vec3 ray=-v;float into=max(.12,-dot(ray,face));
   vec2 slide=vec2(dot(ray,normalize(vec3(face.z,1e-5,-face.x))),-ray.y)/into;
   vec2 back=uv+slide*2.4;
   float room=cloudValue(vec2(back.x*.9,back.y*.8)),drape=smoothstep(.56,.66,cloudValue(vec2(uv.x*.9+floor(uv.y*.36)*7.,floor(uv.y*.36)*3.)));
   vec3 inside=mix(vec3(.012,.014,.016),vec3(.075,.066,.054),room*room);
   inside=mix(inside,vec3(.2,.19,.175)*(ambient(n)+sunColor*max(dot(n,solar),0.)*(1.-shadow))*(.86+.09*sin(uv.x*37.+2.*patchy)*fine+.1*patchy),drape*.45);
   if(id>21.)inside=vec3(.95,.52,.2)*(.25+.55*room)+vec3(.2,.1,.03);
   n=normalize(n+.012*vec3(broad-.5,patchy-.5,drift-.5)*2.);r=reflect(-v,n);
   float f=.05+.95*fres;
   c=inside*(1.-f)+surroundings(r,.03)*min(1.,f*1.5+.1);
   c+=sunColor*max(dot(n,solar),0.)*(1.-shadow)*sunSpec(n,v,.08,vec3(.05));
   float rime=smoothstep(.62,.8,patchy*.5+drift*.5)*.5;
   c=mix(c,vec3(.7)*(ambient(n)+sunColor*max(dot(n,solar),0.)*(1.-shadow)),rime*.12);
  }else{
   // Snow scatters light past the terminator.
   if(snow>.5){float wrap=max(0.,(dot(n,solar)+.25)/1.25)-max(dot(n,solar),0.);spec+=base*sunColor*wrap*.35*(1.-shadow)*snow;}
   c=pbr(base,n,v,clamp(rough,.12,1.),metal,ao,shadow)+spec;
   if(metal>.3)c+=(surroundings(r,rough)-skyMirror(r,rough))*base*metal*.6*ao;
   if(coat>0.){
    vec3 r2=reflect(-v,face);float f=.04+.96*pow(1.-max(dot(face,v),0.),5.);
    c=mix(c,surroundings(r2,.04),min(.9,f)*coat);
    c+=coat*sunColor*max(dot(face,solar),0.)*(1.-shadow)*sunSpec(face,v,.13,vec3(.04));
   }
  }
  if(id==21.)c=min(c,.78*(ambient(vec3(0.,1.,0.))+sunColor*max(solar.y,0.))); // scoured ice never outshines the snow around it
  c+=lin(emit)*1.6;
  if(surface.z<.99){
   // Clear plastic: windshield and lamp covers with rime around the rim.
   vec3 sheen=skyMirror(r,.08)*(.06+.94*fres)+sunColor*max(dot(n,solar),0.)*sunSpec(n,v,.1,vec3(.04))*(1.-shadow);
   float alpha=min(1.,surface.z+fres*.5);
   if(d<1.2){
    vec2 q=partPos.xy;
    float rim=smoothstep(.15,.24,abs(q.x))+.67*smoothstep(1.312,1.374,q.y)+.35*smoothstep(-1.13,-1.02,-q.y);
    float glaze=smoothstep(.51,.92,.51*cloudValue(q*65.)+.41*cloudValue(q*288.)+.16*rim)*clamp(rim,0.,1.);
    alpha=.07+.5*glaze+.05*rim+.4*fres;
    c=mix(base*.5,vec3(.8)*(ambient(n)+sunColor*.35*(1.-shadow)),glaze);
   }
   pix=vec4(film(air(c*alpha+sheen,d)/max(alpha,.02)),alpha);return;
  }
  pix=vec4(film(air(c,d)),1.-own);
 }`);
 const use=p.use;p.use=()=>{use();p.map('solidColor',9,'solidColor');p.map('solidData',10,'solidData')};
 return p
}
