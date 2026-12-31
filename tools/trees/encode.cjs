const s=require('sharp'),fs=require('fs');(async()=>{const q=+process.argv[2]||80;fs.mkdirSync('assets/tex/trees',{recursive:true});
await s('raw/albedo.png').webp({quality:q,alphaQuality:+process.argv[3]||70,effort:6,smartSubsample:true}).toFile('assets/winter.webp');
await s('raw/data.png').removeAlpha().resize(1536,1536,{kernel:'lanczos2'}).webp({quality:+process.argv[4]||78,effort:6,smartSubsample:true}).toFile('assets/tex/trees/form.webp');
for(const f of ['assets/winter.webp','assets/tex/trees/form.webp'])console.log(f,fs.statSync(f).size)})()
