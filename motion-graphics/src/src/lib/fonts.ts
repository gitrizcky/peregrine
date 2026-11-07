import {loadFont as loadGeist} from '@remotion/google-fonts/Geist';
import {loadFont as loadGeistMono} from '@remotion/google-fonts/GeistMono';

const sans = loadGeist('normal', {weights: ['400', '500', '600'], subsets: ['latin']});
const mono = loadGeistMono('normal', {weights: ['500'], subsets: ['latin']});

export const SANS = `${sans.fontFamily}, system-ui, sans-serif`;
export const MONO = `${mono.fontFamily}, ui-monospace, monospace`;
