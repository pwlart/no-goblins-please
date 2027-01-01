// node build.cjs -> echo-sampler-2.html (one file, opens by double click)
const fs=require('node:fs'),p=require('node:path'),rd=f=>fs.readFileSync(p.join(__dirname,'src',f),'utf8').replace(/\r\n/g,'\n');
const code=['engine.js','figure.js','rules.js','bot.js','draw.js','main.js'].map(rd).join('\n');
fs.writeFileSync(p.join(__dirname,'echo-sampler-2.html'),rd('shell.html').replace('/*CODE*/',()=>code));console.log('ok',code.length);
