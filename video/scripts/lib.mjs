import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const videoDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const bundleDir = path.join(videoDir, 'build');

export const remotion = (args) => {
  const r = spawnSync('npx', ['--no-install', 'remotion', ...args], {cwd: videoDir, stdio: 'inherit'});
  if (r.status !== 0) {
    console.error(`\nFailed: remotion ${args.join(' ')}`);
    process.exit(r.status ?? 1);
  }
};

/** Bundle once; every render then reuses build/. */
export const bundle = () => remotion(['bundle', '--out-dir', bundleDir]);

/** Pick clips by id prefix from argv, e.g. `npm run stills -- 05 06`. */
export const pick = (clips, argv) => {
  const want = argv.filter((a) => !a.startsWith('-'));
  return want.length ? clips.filter((c) => want.some((w) => c.id.startsWith(w))) : clips;
};
