// Cut seamless 512 px normal tiles from Poly Haven 2k scans (raw/2k_<id>.png), pack the bake.
const sharp=require('sharp'),fs=require('fs');
(async()=>{
 const list=process.argv[2]==='atlas'?[]:[['brown_leather','leather'],['leather_red_02','grain'],['hessian_380','weave']];
 for(const [id,name] of list){
  const N=512,O=112,M=N+O,a=await sharp(`raw/2k_${id}.png`).extract({left:500,top:560,width:M,height:M}).removeAlpha().raw().toBuffer();
  let mx=0,my=0;for(let i=0;i<M*M;i++){mx+=a[i*3];my+=a[i*3+1]}mx/=M*M;my/=M*M;
  const o=Buffer.alloc(N*N*3),g=(x,y,c)=>a[(y*M+x)*3+c]-(c?my:mx);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const u=x<O?x/O:1,v=y<O?y/O:1,q=[0,0];
   for(const c of [0,1])q[c]=(g(x,y,c)*u+(x<O?g(x+N,y,c)*(1-u):0))*v+(y<O?(g(x,y+N,c)*u+(x<O?g(x+N,y+N,c)*(1-u):0))*(1-v):0);
   const i=(y*N+x)*3;o[i]=128+q[0];o[i+1]=128+q[1];o[i+2]=Math.max(0,255-2.2*Math.hypot(q[0],q[1]))
  }
  await sharp(o,{raw:{width:N,height:N,channels:3}}).webp({quality:78,smartSubsample:true}).toFile(`assets/tex/sled/${name}.webp`);
  console.log(name,fs.statSync(`assets/tex/sled/${name}.webp`).size)
 }
 await sharp('tools/sled/atlas.png').flip().removeAlpha().webp({quality:90,smartSubsample:true}).toFile('assets/tex/sled/atlas.webp');
 console.log('atlas',fs.statSync('assets/tex/sled/atlas.webp').size)
})()
