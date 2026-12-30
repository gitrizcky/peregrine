// Renders every clip into video/out/: 01 as ProRes 4444 with alpha, the rest as H.264 MP4.
// Usage: npm run render:all            (all clips)
//        npm run render:all -- 05 09   (only clips whose id starts with 05 or 09)
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {CLIPS} from './clips.mjs';
import {bundle, bundleDir, pick, remotion, videoDir} from './lib.mjs';

const outDir = path.join(videoDir, 'out');
mkdirSync(outDir, {recursive: true});
bundle();
for (const clip of pick(CLIPS, process.argv.slice(2))) {
  const args = clip.alpha
    ? ['render', bundleDir, clip.id, path.join(outDir, `${clip.id}.mov`), '--codec=prores', '--prores-profile=4444', '--pixel-format=yuva444p10le', '--image-format=png']
    : ['render', bundleDir, clip.id, path.join(outDir, `${clip.id}.mp4`), '--codec=h264', '--pixel-format=yuv420p', '--crf=16'];
  console.log(`\n▶ ${clip.id}`);
  remotion(args);
}
console.log(`\nDone. Files are in ${outDir}`);
