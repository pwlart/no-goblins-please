// node build.cjs -> colour-bell.html (one file with its pictures, opens by double click)
const fs=require('node:fs'),p=require('node:path'),rd=f=>fs.readFileSync(p.join(__dirname,'src',f),'utf8').replace(/\r\n/g,'\n');
const pics='const PICS={'+['concrete','crypt','then'].map(n=>`${n}:'data:image/webp;base64,${fs.readFileSync(p.join(__dirname,'pictures',n+'.webp')).toString('base64')}'`).join(',')+'};for(const k in PICS)loadImg(k,PICS[k]);';
const code=['engine.js','figure.js','rules.js','bot.js','draw.js','wall.js','main.js'].map(f=>rd(f)+(f==='engine.js'?'\n'+pics:'')).join('\n');
fs.writeFileSync(p.join(__dirname,'colour-bell.html'),rd('shell.html').replace('/*CODE*/',()=>code));console.log('ok',code.length);
