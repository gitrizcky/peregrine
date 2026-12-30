import {loadFont} from '@remotion/fonts';
import {staticFile} from 'remotion';

// Geist (the app's font), loaded from local files so renders never depend on the network.
// Family names match the app's --font-sans / --font-mono, so the real components pick them up too.
const range = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
loadFont({family: 'Geist', url: staticFile('geist-latin.woff2'), weight: '100 900', unicodeRange: range});
loadFont({family: 'Geist', url: staticFile('geist-latin-ext.woff2'), weight: '100 900'});
loadFont({family: 'Geist Mono', url: staticFile('geist-mono-latin.woff2'), weight: '100 900'});

export const SANS = 'Geist, system-ui, sans-serif';
export const MONO = '"Geist Mono", ui-monospace, monospace';
