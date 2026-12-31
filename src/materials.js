// Scanned textures. build.cjs embeds assets/tex/**/*.webp as TEX['dir/name'] and
// assets/bin/**/*.bin as BIN['dir/name'] (base64). Register sets at module level:
//   MATERIAL_SETS.push({name:'snowColor',srgb:true,files:['snow/fresh_color','snow/packed_color']})
// Every file in a set must be square and share one size. Draw with
//   program.map('uniformName',unit,'snowColor')   // sampler2DArray, or sampler2D when flat:true
// Units 9-12 are free for each program to reuse. 0-8 are shared and 13-15 belong to post.js.
const MATERIAL_SETS=[];
async function loadMaterials(G,aniso,small){
 const out={};
 G.pixelStorei(G.UNPACK_COLORSPACE_CONVERSION_WEBGL,G.NONE);
 await Promise.all(MATERIAL_SETS.map(async set=>{
  const images=await Promise.all(set.files.map(async key=>{
   const img=new Image();img.src='data:image/webp;base64,'+TEX[key];await img.decode();return img
  }));
  const width=images[0].width||1,height=images[0].height||1,k=small&&width>512&&!set.keep?2:1,W=width/k,H=height/k;
  const target=set.flat?G.TEXTURE_2D:G.TEXTURE_2D_ARRAY,format=set.srgb?G.SRGB8_ALPHA8:G.RGBA8,levels=floor(Math.log2(max(W,H)))+1;
  const tex=G.createTexture();G.activeTexture(G.TEXTURE15);G.bindTexture(target,tex);
  if(set.flat)G.texStorage2D(target,levels,format,W,H);else G.texStorage3D(target,levels,format,W,H,images.length);
  images.forEach((img,i)=>{
   let src=img;
   if(k>1){src=document.createElement('canvas');src.width=W;src.height=H;const c=src.getContext('2d');c.imageSmoothingQuality='high';c.drawImage(img,0,0,W,H)}
   if(set.flat)G.texSubImage2D(target,0,0,0,G.RGBA,G.UNSIGNED_BYTE,src);
   else G.texSubImage3D(target,0,0,0,i,W,H,1,G.RGBA,G.UNSIGNED_BYTE,src)
  });
  G.generateMipmap(target);
  G.texParameteri(target,G.TEXTURE_MIN_FILTER,G.LINEAR_MIPMAP_LINEAR);G.texParameteri(target,G.TEXTURE_MAG_FILTER,G.LINEAR);
  if(set.clampY)G.texParameteri(target,G.TEXTURE_WRAP_T,G.CLAMP_TO_EDGE);
  if(aniso)G.texParameterf(target,aniso.TEXTURE_MAX_ANISOTROPY_EXT,min(small?4:8,G.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  out[set.name]={target,tex}
 }));
 G.activeTexture(G.TEXTURE0);
 return out
}
function binary(key){const s=atob(BIN[key]),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return a.buffer}
