// Shared light. Every shader works in linear radiance. A white, level, fully lit
// snowfield is about 1.0 at midday. Tone mapping happens once, in post.js.
// Lights per weather (0 low sun, 1 midday, 2 flurries): sun = irradiance/PI on a
// surface facing the sun; sh = nine RGB irradiance/PI coefficients for the sky.
const LOOK_UNIFORMS=`
 uniform mat4 vp;uniform vec3 eye;uniform float clockTime;
 uniform vec3 solar;uniform vec2 shadowDir;uniform float dusk;uniform float sunlit;uniform float haze;
 uniform vec3 sunColor;uniform vec3 sh[9];uniform vec3 fogColor;uniform float fogDensity;
 uniform float direct;uniform float exposure;
 uniform sampler2D nt;`;
const LOOK_GLSL=`
 vec3 lin(vec3 c){return pow(max(c,vec3(0.)),vec3(2.2));}
 // Filmic curve (ACES fit, Hill). Input linear radiance, output display sRGB.
 vec3 tone(vec3 c){
  c*=exposure;
  c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;
  c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081);
  c=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c;
  c=clamp(c,0.,1.);
  return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));
 }
 // Call film() on every final colour. It is the identity except when a device
 // cannot render to float targets and the scene is drawn straight to the canvas.
 vec3 film(vec3 c){return direct>.5?tone(c):c;}
 float cloudValue(vec2 p){vec2 i=floor(p),f=fract(p);return textureLod(nt,(i+f*f*(3.-2.*f)+.5)/512.,0.).r;}
 // Sky irradiance / PI for a surface normal.
 vec3 ambient(vec3 n){
  return max(vec3(0.),sh[0]+sh[1]*n.y+sh[2]*n.z+sh[3]*n.x+sh[4]*n.x*n.y+sh[5]*n.y*n.z+sh[6]*(3.*n.z*n.z-1.)+sh[7]*n.x*n.z+sh[8]*(n.x*n.x-n.y*n.y));
 }
 // GGX specular of the sun. Multiply by sunColor*visibility*ndl. f0 is about .02 ice, .04 dielectrics.
 vec3 sunSpec(vec3 n,vec3 v,float rough,vec3 f0){
  vec3 h=normalize(v+solar);float a=max(rough*rough,.002),nh=max(dot(n,h),0.),nv=max(dot(n,v),.001),nl=max(dot(n,solar),0.),vh=max(dot(v,h),0.);
  float d=nh*nh*(a*a-1.)+1.,D=a*a/(d*d),k=a*.5,G=1./((nv*(1.-k)+k)*(nl*(1.-k)+k));
  return min(vec3(60.),.25*D*G*(f0+(1.-f0)*pow(1.-vh,5.)));
 }
 // One physically based surface. shadow: 0 lit, 1 shaded. ao: 0..1.
 vec3 pbr(vec3 albedo,vec3 n,vec3 v,float rough,float metal,float ao,float shadow){
  vec3 f0=mix(vec3(.04),albedo,metal),diff=albedo*(1.-metal);
  float nl=max(dot(n,solar),0.),nv=max(dot(n,v),0.);
  vec3 F=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);
  vec3 c=diff*ambient(n)*ao+skyMirror(reflect(-v,n),rough)*F*ao*mix(1.,.6,rough);
  return c+sunColor*nl*(1.-shadow)*(diff+sunSpec(n,v,rough,f0));
 }
 // Aerial perspective in linear light. The second term closes the haze before the
 // surveyed ground ends (840 m from eye level), so land and sky meet in one colour.
 // It lifts away for the raised cameras of the location views.
 vec3 air(vec3 c,float dist){
  float wall=dist*.0016*(1.-smoothstep(9.,40.,eye.y));wall*=wall;
  float a=1.-exp(-dist*fogDensity*haze-wall*wall);
  return mix(c,fogColor,a);
 }
 // V9 shaders wrote display colours. Remove calls as each one becomes physical.
 vec3 mist(vec3 c,float dist){return film(air(lin(c),dist));}
`;
