// QA stills: the middle frame and the last frame of each clip (plus any extra frames given with --frames=a,b,c).
// Usage: npm run stills            (all clips)
//        npm run stills -- 05 --frames=75,105,230
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {CLIPS} from './clips.mjs';
import {bundle, bundleDir, pick, remotion, videoDir} from './lib.mjs';

const argv = process.argv.slice(2);
const extra = (argv.find((a) => a.startsWith('--frames=')) ?? '--frames=').slice(9).split(',').filter(Boolean).map(Number);
const outDir = path.join(videoDir, 'stills');
mkdirSync(outDir, {recursive: true});
if (!argv.includes('--no-bundle')) bundle();

const listing = spawnSync('npx', ['--no-install', 'remotion', 'compositions', bundleDir], {cwd: videoDir, encoding: 'utf8'}).stdout;
const durationOf = (id) => {
  const line = listing.split('\n').find((l) => l.trim().startsWith(id + ' '));
  const m = line?.match(/(\d+) \(/);
  return m ? Number(m[1]) : null;
};

for (const clip of pick(CLIPS, argv)) {
  const frames = Number(durationOf(clip.id));
  const list = frames ? [Math.floor(frames / 2), frames - 1, ...extra.filter((x) => x < frames)] : extra;
  for (const fr of list) {
    remotion(['still', bundleDir, clip.id, path.join(outDir, `${clip.id}-f${String(fr).padStart(3, '0')}.png`), `--frame=${fr}`, '--log=error']);
  }
}
