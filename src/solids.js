// Buildings, bridges, vehicles, props, bark, roads and the sled. The integer part of colour.r*.5 is the finish id.
function makeSolids(R){
 const {program,common}=R;
 return program(common+`
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 nor;
 layout(location=2) in vec3 colour;
 uniform mat4 model;out vec3 partPos;out vec3 world,norm,albedo;flat out float finish;
 void main(){
 vec4 m=model*vec4(pos,1.);partPos=pos;world=m.xyz;norm=transpose(inverse(mat3(model)))*nor;finish=floor(colour.r*.5);albedo=colour-vec3(2.*finish,0.,0.);gl_Position=vp*m;
 }`,common+`
 in vec3 partPos;in vec3 world,norm,albedo;flat in float finish;out vec4 pix;
 uniform vec3 tint;uniform vec4 surface;uniform float own; // own=1 for the sled, which motion blur skips
 uniform vec3 emit;float layBark(vec2 uv){return texture(nt,uv/512.).r-.5;}
 void main(){
  vec3 e=eye-world;float d=length(e);vec3 v=e/d;
  vec3 n=norm*inversesqrt(max(.000001,dot(norm,norm)));if(dot(n,v)<0.)n=-n;
  vec3 l=solar;
  float ndl=dot(n,l);
  float hemi=.76+.21*n.y+.125*ndl+.056*max(0.,-n.y);
  float metal=surface.x;float gloss=1.-surface.y;
  float fres=pow(clamp(1.-dot(n,v),0.,1.),3.);
  vec3 refl=reflect(-v,n);float skyLight=smoothstep(-.12,.29,refl.y);
  float shine=pow(max(dot(n,normalize(l+v)),0.),8.+gloss*66.);
  vec3 base=albedo*tint;
  float shadow=cover(world);
  shadow=max(shadow,.84*trackShade(world));
  vec3 c=base*hemi*vec3(1.005,1.01,1.026);
  float grit=texture(nt,world.xz*.035+world.y*vec2(.019,.088)).r-.5;
  float weave=texture(nt,world.xz*.334+world.y*vec2(.133,.148)).g-.5;
  float stone=texture(nt,(world.xz+world.y*.791)*.006).b-.5;
  float grain=(.062*grit+.047*weave+.084*stone)*surface.y;
  c+=grain*(.13+c)*smoothstep(2.3,9.,d);
  // Mineral streaks on porous walls, less pronounced near the top.
  float upright=1.-smoothstep(.14,.62,abs(n.y));
  float wet=(.5-texture(nt,(world.xz*1.22+vec2(world.y*.046,-world.y*.071))/512.).r);
  c+=vec3(.051,.046,.043)*upright*wet*surface.y*smoothstep(5.,22.,d);
  c-=vec3(.082,.065,.045)*upright*surface.y*(1.-smoothstep(.06,3.6,world.y+wet*.8));
  c+=weave*.023*surface.y*(1.-smoothstep(4.,12.,d));
  c*=1.-shadow*vec3(.164,.132,.104);
  vec3 rim=mix(vec3(1.),vec3(1.0000000,0.7885684,0.5979244),.59)*max(0.,dot(refl,l));
  c+=rim*(.033+metal*.14)*gloss;
  c+=vec3(.056,.067,.087)*pow(max(0.,-n.y),2.)*.46;
  c+=vec3(.74,.84,.97)*((.027+.151*gloss+.24*metal)*skyLight*(.31+.69*fres)+(.078+.23*gloss)*fres+(.06+.43*gloss)*shine);
  c*=1.-.23*(1.-smoothstep(.01,.47,world.y));
  // Metre-scale finishes. Filter each course as it approaches one pixel.
  if(finish>.5&&finish<7.5){
    vec2 tangent=normalize(vec2(norm.z+1.e-6,-norm.x));
    vec2 uv=vec2(dot(world.xz,tangent),world.y);
    vec2 fp=max(fwidth(uv),vec2(.002));
    float stria=texture(nt,uv*vec2(.035,.139)).r-.5;
    if(finish<2.5){
      bool rock=finish<1.5;
      vec2 span=rock?vec2(.55,.219):vec2(.219,.085);
      vec2 tile=uv/span;
      tile.x+=.5*mod(floor(tile.y),2.);
      if(rock)tile.x+=fract(sin(mod(floor(tile.y),37.)*73.)*211.);
      vec2 edge=min(fract(tile),1.-fract(tile))*span;
      vec2 seam=1.-smoothstep(-.38*fp,.38*fp+vec2(.008),edge-vec2(.004));
      float joint=max(seam.x,seam.y);
      float variation=texture(nt,(floor(tile)+.5)/512.).g-.5;
      float visibility=1.-smoothstep(.32,1.52,fp.y/span.y);
      float mortar=max(seam.x,seam.y)*visibility;
      float patina=cloudValue(uv*vec2(.84,.36)+.13*stria);
      float drip=layBark(uv*vec2(9.,.63)+.27*patina);
      float flake=smoothstep(.13,.41,grit+.27*weave+.24*drip);
      c+=vec3(.112,.083,.057)*(patina-.5)+.067*drip;
      c-=vec3(.073,.069,.052)*flake*(.28+.72*mortar);
      c=mix(c,vec3(.73,.68,.593)+.09*stria,mortar*.28);
      c*=1.+visibility*(variation*(rock?.33:.245)-.216*joint+stria*.16);
      c+=visibility*vec3(.032,.03,.027)*smoothstep(.82,.99,fract(tile.y));
      c+=(.09*stria+.07*wet)*vec3(.75,.72,.68);
    }else if(finish<4.5){
      bool siding=finish<3.5;
      float t=siding?uv.y/.172:uv.x/.255;
      float k=1.-smoothstep(.20,.89,siding?fp.y/.172:fp.x/.255);
      float head=fract(t);
      float seams=abs(fract(uv.x*.205+floor(t)*.37)-.5);
      float oxidation=smoothstep(.27,.5,layBark(uv*vec2(13.,1.31))+.29*stria);
      c-=.072*oxidation*vec3(.81,.94,1.);
      if(siding)c+=k*(.049*smoothstep(.77,.92,head)-.087*(1.-smoothstep(.002,.015,seams)));
      c*=1.+k*(.075*(.5-fract(t))-.19*smoothstep(.77,1.,fract(t))+.065*stria);
    }else if(finish>6.5){ c=vec3(.67); }else if(finish>5.5){
      vec2 barkUV=vec2(uv.x*23.+.34*stria,uv.y*2.2);
      float fiber=layBark(barkUV)+.44*layBark(barkUV*vec2(2.17,.71));
      c+=vec3(.17,.15,.125)*fiber+.052*grit;
      c*=.86+.16*smoothstep(.2,2.,world.y);
    }else{
      float hills=cloudValue(vec2(atan(refl.x,refl.z)*92.,.71*uv.y))-.5;
      float reflection=smoothstep(-.14,.15,refl.y+stria*.067+wet*.13+.17*hills);
      vec3 panes=mix(vec3(.092,.143,.169),vec3(.58,.68,.73),reflection);
      float curtains=cloudValue(vec2(floor(uv.x*.57),floor(uv.y*.32))*5.71);
      float veil=.5+.5*sin(uv.x*28.+.25*stria);
      float interior=smoothstep(.46,.71,curtains)*(.79+.21*veil);
      panes+=interior*vec3(.13,.095,.072);
      panes+=vec3(.062,.076,.097)*smoothstep(-.5,.09,refl.y+.25*hills)+.042*wet;
      float skyline=cloudValue(vec2(atan(refl.z,refl.x)*58.+.37*uv.x,uv.y*.52));
      float reflected=smoothstep(-.028,.064,refl.y+(skyline-.5)*.32+wet*.03);
      panes=mix(panes,vec3(.22,.295,.347)+.039*stria,.25+.25*reflected);
      panes+=.147*reflected+.031*veil*interior;
      c=mix(c,panes,.62+.20*fres)+.043*stria;
      c+=vec3(.19,.163,.114)*pow(max(0.,dot(refl,l)),21.);
      c*=.93+.15*smoothstep(-.05,.14,refl.y+.15*hills);
      c*=1.-.25*shadow;
    }
  }

  c+=emit;
  // Cool diffuse bounce and a broad, soft-edged reflection of the cloud break.
  vec3 key=solar;
  float wrap=smoothstep(-.2,.69,dot(n,key))*(1.-shadow);
  c*=mix(vec3(.902,.954,1.024),vec3(1.103,1.063,1.003),wrap);
  float lobe=pow(max(dot(key,refl),.0),10.+47.*gloss);
  c+=vec3(.71,.553,.391)*lobe*(.058+.38*gloss+.36*metal);
  c+=vec3(.162,.224,.27)*(1.-skyLight)*metal*fres;
  if(d>6.&&surface.y>.72){
    // Mineral streaks below the waterline, pores in weathered concrete.
    vec2 vert=vec2(world.x+world.z,world.y);
    float wet=(.75+.67*stone)*(1.-smoothstep(.63,3.06,world.y));
    float stain=texture(nt,vert*vec2(.024,.00056)).g-.5;
    c*=1.-(1.-abs(n.y))*(.28*wet+.22*stain+.076*grit);
  }
  if(surface.w>.5)c=base;
  if(surface.z<.99)c+=.28*skyLight+.064;
  float sparkle=pow(max(0.,dot(refl,l)),34.);
  c+=vec3(1.,.903,.815)*sparkle*gloss*(.093+.24*metal);
  if(finish<6.5&&base.b>.84&&base.r>.79&&n.y>.35&&surface.y>.68&&d>9.){
    c=min(c,vec3(.925,.945,.964)+.037*grit+.026*stone);
    vec2 rp=world.xz*vec2(.16,.39);
    float sweep=.65*cloudValue(rp)+.35*cloudValue(rp*.27);
    c-=.031*max(0.,wet)+vec3(.103,.082,.048)*smoothstep(.43,.83,sweep+.24*grit);
    c+=.023*weave;
    c-=vec3(.093,.071,.042)*shadow;
  }
  c*=mix(vec3(1.),mix(vec3(.842,.907,1.016),vec3(1.179,1.119,1.015),wrap),sunlit*.84);
  if(finish>4.5&&finish<5.5)c+=sunlit*vec3(.003,.067,.112)*(.48+.52*skyLight);
  if(finish>7.5){
    float Y=world.y;
    float farBank=cloudValue(vec2(atan(refl.x,refl.z)*17.,Y*4.))-.5;
    float line=refl.y+.105*farBank+.068*stone;
    float canopy=smoothstep(-.076,.12,line);
    vec3 env=mix(vec3(.176,.231,.256),vec3(.696,.795,.898),canopy);
    env=mix(env,vec3(.763,.807,.852),1.-smoothstep(-.49,-.135,line));
    float highlight=exp(-abs(line-.143)*13.);
    vec2 sheet=vec2(dot(world.xz,normalize(vec2(n.z+.0001,-n.x))),Y);
    float spatter=texture(nt,sheet*.106).g-.5;
    float salt=texture(nt,sheet*vec2(.043,.29)).b-.5;
    float spray=smoothstep(-.919,-.48,-Y+.18*spatter+.084*salt+.09*stone);
    float occlude=(1.-.153*shadow)*(.58+.42*smoothstep(.03,.41,Y));
    if(finish<8.5){
      c=base*clamp(.714+.19*ndl+.325*n.y,.37,1.19);
      c=mix(c,env,.137+.358*fres)+.128*highlight+.173*shine;
      c=mix(c,vec3(.531,.519,.492)+.163*weave,spray*(.462+.37*spatter+.27*salt));
    }else if(finish<9.5){
      c=base*(.309+env*.85)+.24*highlight+.27*shine;
    }else if(finish<10.5){
      float wash=smoothstep(1.22,1.93,Y);
      float silhouettes=cloudValue(vec2(atan(refl.z,refl.x)*42.,Y*2.8+2.*refl.y));
      c=base*.66+env*(.217+.25*wash+.21*fres)+.077*highlight+.056*farBank;
      c+=vec3(.067,.071,.073)*smoothstep(.44,.6,wash+.15*silhouettes)*smoothstep(.3,.61,silhouettes);
      c+=.034*smoothstep(.31,.48,spatter+.32*salt);
    }else{
      c=base*(.77+.264*ndl)+.031*weave+.024*grit+.056*fres;
      c+=.048*spray*smoothstep(-.22,.3,spatter+.4*salt);
    }
    c*=occlude;
  }
  if(finish>6.5&&finish<7.5){
    float w=albedo.b;
    float t=abs(albedo.g+.12*grit+.032*weave);
    float tyre=abs((w>5.4?abs(t-.244*w):t)-min(.83,w*.19));
    float shoulder=smoothstep(w*.5-.98,w*.5,t+.28*stone+.24*grit);
    float path=1.-smoothstep(.056,.271+min(fwidth(t),.41),tyre);
    float wear=(w>=6.?.119:.067)*path;
    vec3 road=mix(vec3(.592,.645,.692),vec3(.817,.854,.895),clamp(shoulder+.2*grit+.39*stone+.37*weave+(w<5.?.42:.1),0.,1.));
    c=(road-wear+.07*weave+.09*grit+.041*stone)*vec3(.982,.994,1.);
    c+=sunlit*vec3(.085,.058,.024);
    c*=1.-vec3(.34,.26,.17)*shadow;
  }
  c*=mix(vec3(1.),mix(vec3(.826,.876,.983),vec3(1.175,1.045,.889),wrap),dusk);
  c+=vec3(.173,.078,.013)*dusk*pow(max(dot(refl,solar),0.),24.)*gloss;
  c=clamp((c-.34)*1.061+.338,0.,1.);
  if(d<1.2&&surface.z<.99){
    vec2 uv=vec2(partPos.x,partPos.y);
    float rim=smoothstep(.15,.24,abs(uv.x))+.67*smoothstep(1.312,1.374,uv.y)+.35*smoothstep(-1.13,-1.02,-uv.y);
    float glaze=smoothstep(.51,.92,.51*cloudValue(uv*65.)+.41*cloudValue(uv*288.)+.16*rim)*clamp(rim,0.,1.);
    float strip=smoothstep(.72,.985,sin(uv.x*128.+uv.y*46.))*smoothstep(.154,.27,abs(uv.x));
    pix=vec4(mix(vec3(.29,.445,.54)+.22*uv.y,vec3(.977,.984,1.),min(1.,glaze+strip*.45)),.112+.49*glaze+.133*strip+.038*rim);
    return;
  }
  pix=vec4(mist(c,d),surface.z>.98?1.-own:min(1.,surface.z+fres*.26));
 }`);
}
