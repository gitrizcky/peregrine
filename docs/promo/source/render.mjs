import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
const [S, FF, OUT] = process.argv.slice(2);
const ff = spawn(FF, ['-y','-loglevel','error','-f','image2pipe','-framerate','30','-c:v','mjpeg','-i','-',
  '-f','lavfi','-i','anullsrc=r=44100:cl=stereo',
  '-map','0:v','-map','1:a','-c:v','libx264','-preset','slow','-crf','16','-profile:v','high','-pix_fmt','yuv420p',
  '-c:a','aac','-b:a','128k','-shortest','-movflags','+faststart', OUT], { stdio: ['pipe','inherit','inherit'] });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto('file://' + S + '/promo.html?render');
await p.evaluate(() => window.ready);
const N = 900;
for (let f = 0; f < N; f++) {
  await p.evaluate(t => window.render(t), f / 30);
  const buf = await p.screenshot({ type: 'jpeg', quality: 96 });
  if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  if (f % 150 === 0) console.log('frame', f);
}
ff.stdin.end();
await new Promise(r => ff.on('close', r));
await b.close();
console.log('done');
