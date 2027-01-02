// Bundle a self-contained tutorial using the original game as read-only input.
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'../colour-bell');
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
const local=f=>read(path.join(__dirname,'src',f));
const base=f=>read(path.join(root,'src',f));
function build(){
  // Mirror the original release's picture declarations so the iframe can
  // reconstruct the exact channel HTML without storing two sets of assets.
  const pictures=['concrete','crypt','then'].map(key=>{
    const bytes=fs.readFileSync(path.join(root,'pictures',key+'.webp'));
    return key+":'data:image/webp;base64,"+bytes.toString('base64')+"'";
  });
  const images='const PICS={'+pictures.join(',')+'};for(const k in PICS)loadImg(k,PICS[k]);';
  const shared=[base('engine.js'),images,...['figure.js','rules.js','bot.js','draw.js','wall.js'].map(base)].join('\n');
  const tutorial=['course.js','chapel.js','main.js'].map(local).join('\n');
  const channel=JSON.stringify([base('shell.html'),base('main.js')]).replace(/</g,'\\u003c');
  return local('shell.html').replace('/*STYLE*/',()=>local('screen.css'))
    .replace('/*SHARED*/',()=>shared).replace('/*CHANNEL*/',()=>channel)
    .replace('/*TUTORIAL*/',()=>tutorial);
}
if(require.main===module){
  const html=build();
  fs.writeFileSync(path.join(__dirname,'first-toll.html'),html);
  console.log('first-toll.html · '+Buffer.byteLength(html)+' bytes');
}
module.exports=build;
