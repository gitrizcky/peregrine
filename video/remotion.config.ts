import path from 'node:path';
import {Config} from '@remotion/cli/config';
import {enableTailwind} from '@remotion/tailwind-v4';

// Commands run from video/. The app's source is imported read-only (never modified):
// clip 05 renders the real board, gate dialog and deliverable components.
const videoDir = process.cwd();
const appSrc = path.resolve(videoDir, '..', 'apps', 'web', 'src');
const shim = (file: string) => path.resolve(videoDir, 'src', 'app-shim', file);

Config.setEntryPoint('./src/index.ts');
Config.setConcurrency(4);

Config.overrideWebpackConfig((current) => {
  const withTailwind = enableTailwind(current);
  const existing = (withTailwind.resolve?.alias ?? {}) as Record<string, string>;
  return {
    ...withTailwind,
    resolve: {
      ...withTailwind.resolve,
      alias: {
        // Exact-match aliases first: these replace the app's data layer with static demo data.
        '@/stores/workspace-store$': shim('workspace-store.ts'),
        'next/link$': shim('next-link.tsx'),
        '@': appSrc,
        ...existing,
        // One react-dom for both the clips and the app components (React itself is aliased by Remotion).
        'react-dom': path.resolve(videoDir, 'node_modules', 'react-dom'),
      },
    },
  };
});
