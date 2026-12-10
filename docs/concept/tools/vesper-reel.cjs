// Export one scored, frame-accurate loop from the WebGL renderer. Requires Playwright and FFmpeg.
const { createRequire } = require('node:module');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve, dirname, join } = require('node:path');
const { mkdir, mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { scenePlan, renderMix } = require('./vesper-mix.cjs');
const { pathToFileURL } = require('node:url');
const { chromium } = createRequire(resolve(__dirname,'../../../prototypes/first-level/package.json'))('playwright');

async function exportReel(input, output) {
  const fps=24, width=960, height=420;
  await mkdir(dirname(output),{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
    args:['--use-gl=angle','--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader']});
  let encoder, scratch;
  try {
    const page=await browser.newPage({offline:true,reducedMotion:'reduce'});
    await page.goto(pathToFileURL(input).href);
    scratch=await mkdtemp(join(tmpdir(),'vesper-reel-'));
    const audio=join(scratch,'mix.wav');
    renderMix(await page.evaluate(scenePlan,'action'),audio);
    const duration=await page.evaluate(({width,height})=>{
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
      const gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:false,stencil:false,preserveDrawingBuffer:true});
      if(!gl)throw Error('WebGL is required to record the scene');
      const render=makeVesperRenderer(gl);
      window.captureVesper=t=>{
        render(VesperScene.viewAt(t,{mode:'action'}));
        return canvas.toDataURL('image/png').split(',')[1];
      };
      return VesperScene.duration;
    },{width,height});
    encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),
      '-vcodec','png','-i','pipe:0','-i',audio,'-map','0:v:0','-map','1:a:0','-c:a','aac','-b:a','192k','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p',
      '-movflags','+faststart',output],{stdio:['pipe','ignore','inherit']});
    const finished=once(encoder,'close');
    // Listen immediately, including when FFmpeg is missing.
    finished.catch(()=>{});
    let writeError;encoder.stdin.on('error',e=>{writeError=e;});
    for(let i=0;i<duration*fps;i++){
      const png=await page.evaluate(t=>window.captureVesper(t),i/fps);
      if(writeError)throw writeError;
      await new Promise((ok,fail)=>encoder.stdin.write(Buffer.from(png,'base64'),e=>e?fail(e):ok()));
    }
    encoder.stdin.end();
    if((await finished)[0]!==0)throw Error('FFmpeg could not finish the reel');
    console.log(output);
  } catch(e) {
    if(encoder)encoder.kill();await rm(output,{force:true});throw e;
  } finally {
    if(scratch)await rm(scratch,{recursive:true,force:true});
    await browser.close();
  }
}
if(process.argv.length!==4)throw Error('Usage: node vesper-reel.cjs INPUT.html OUTPUT.mp4');
exportReel(resolve(process.argv[2]),resolve(process.argv[3])).catch(e=>{console.error(e);process.exitCode=1;});
