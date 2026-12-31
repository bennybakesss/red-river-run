// Clear lake ice. ICE_GLSL is available to the ground shader in snow.js.
// iceLook returns linear radiance in rgb and visible bare-ice coverage in a.
const ICE_GLSL=`
 vec4 iceLook(vec3 world,vec3 v,vec3 uvs,float shadow,float dist){return vec4(0.);}
`;
