import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';

// All graphics are local HTML/CSS/SVG. Music is an original synthesized score.
const here = path.dirname(fileURLToPath(import.meta.url));
const output = path.resolve(here, '..');
const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const previewOnly = process.argv.includes('--preview');
const FPS = 30, DURATION = 30;
const video = path.join(output, 'moovit-enterprise-sdlc-30s.mp4');
const markers = [
  [1.9, '00–03 · Hook'], [4.7, '03–06 · Product'], [9.7, '06–11 · New template'],
  [14.6, '11–17 · Enterprise SDLC'], [20.9, '17–22 · Documents'],
  [25.5, '22–26 · Overview'], [29, '26–30 · CTA'],
];

async function makeMusic(filename) {
  const sr = 44100, samples = sr * DURATION;
  const data = Buffer.alloc(44 + samples * 4);
  data.write('RIFF', 0); data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22); data.writeUInt32LE(sr, 24); data.writeUInt32LE(sr * 4, 28);
  data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34);
  data.write('data', 36); data.writeUInt32LE(samples * 4, 40);
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  const chords = [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]];
  const transitions = [3, 6, 11, 17, 22, 26];
  let seed = 417, filteredNoise = 0;
  for (let i = 0; i < samples; i++) {
    const t = i / sr, beat = Math.floor(t * 2), bt = t % .5, hat = t % .25;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    filteredNoise = .85 * filteredNoise + .15 * noise;
    const highNoise = noise - filteredNoise;
    const chord = chords[Math.floor(t / 4) % chords.length];
    const beatGain = t < 3 ? .55 : t >= 26 ? .8 : 1;
    const kick = .24 * Math.exp(-bt * 22) * Math.sin(2 * Math.PI * (48 * bt + 3.4 * (1 - Math.exp(-bt * 35))));
    const snare = beat % 2 ? .095 * highNoise * Math.exp(-bt * 23) : 0;
    const hihat = .026 * highNoise * Math.exp(-hat * 70);
    const bass = .09 * Math.sin(2 * Math.PI * hz(chord[0] - 12) * t) * (1 - Math.exp(-bt * 100)) * Math.exp(-bt * 5);
    let left = beatGain * (kick + snare + hihat + bass), right = left;
    chord.forEach((n, j) => {
      const pad = .027 * Math.sin(2 * Math.PI * hz(n) * t + Math.sin(t * .7 + j) * .08);
      left += pad; right += .027 * Math.sin(2 * Math.PI * hz(n) * 1.001 * t);
    });
    const step = Math.floor(t / .25), note = chord[[0, 1, 2, 1, 0, 2, 1, 2][step % 8]] + 12;
    const env = (1 - Math.exp(-hat * 300)) * Math.exp(-hat * 12);
    const pluck = .047 * env * (Math.sin(2 * Math.PI * hz(note) * t) + .2 * Math.sin(2 * Math.PI * hz(note) * 2 * t));
    left += pluck * (step % 2 ? .65 : 1); right += pluck * (step % 2 ? 1 : .65);
    for (const at of transitions) {
      const distance = t - at;
      if (distance > -.22 && distance < .25) {
        const swoosh = .035 * highNoise * Math.exp(-Math.abs(distance) * 16);
        left += swoosh; right += swoosh;
      }
    }
    const fade = Math.min(1, t / .2, (DURATION - t) / 1.2);
    data.writeInt16LE(Math.round(Math.tanh(left * 2.2) * .79 * fade * 32767), 44 + i * 4);
    data.writeInt16LE(Math.round(Math.tanh(right * 2.2) * .79 * fade * 32767), 46 + i * 4);
  }
  await writeFile(filename, data);
}

await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
let encoder, temporary;
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(path.join(here, 'enterprise.html')).href + '?render');
  await page.evaluate(() => window.ready);
  const thumbs = [];
  for (const [time, label] of markers) {
    await page.evaluate(t => window.render(t), time);
    const image = await page.screenshot({ type: 'jpeg', quality: 92 });
    thumbs.push({ label, image: image.toString('base64') });
    if (time === 9.7) await writeFile(path.join(output, 'moovit-enterprise-sdlc-poster.jpg'), image);
  }
  // Catch clipped marketing titles and document labels before spending time rendering.
  const overflow = await page.evaluate(() => {
    const issues = [];
    for (const time of [1.9, 4.7, 9.7, 14.6, 20.9, 25.5, 29]) {
      window.render(time);
      for (const node of document.querySelectorAll('.scene .title > div, .template-choice h3, .doc-row, .brand, .cta-button')) {
        if (getComputedStyle(node.closest('.scene')).visibility !== 'visible') continue;
        const rect = node.getBoundingClientRect();
        if (node.scrollWidth > node.clientWidth + 2 || rect.right > 1080) issues.push({ time, text: node.textContent, width: node.scrollWidth, available: node.clientWidth });
      }
    }
    return issues;
  });
  if (overflow.length) throw new Error('Text overflow: ' + JSON.stringify(overflow));
  if (errors.length) throw new Error(errors.join('\n'));
  const sheet = await browser.newPage({ viewport: { width: 1400, height: 1530 }, deviceScaleFactor: 1 });
  await sheet.setContent(`<html><body style="margin:0;padding:38px;background:#0b1913;color:#e5efca;font-family:Arial"><h1 style="margin:0 0 8px;font-size:31px">MOOVIT · ENTERPRISE SDLC</h1><p style="margin:0 0 26px;color:#a9bcab;font-size:19px">30 seconds · 1080 × 1920 · 30 fps · original instrumental</p><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:22px">${thumbs.map(x=>`<div><img style="width:100%;border-radius:13px;border:1px solid #456044" src="data:image/jpeg;base64,${x.image}"><p style="font-size:18px">${x.label}</p></div>`).join('')}</div></body></html>`);
  await sheet.locator('img').last().waitFor();
  await sheet.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
  await sheet.screenshot({ path: path.join(output, 'moovit-enterprise-sdlc-storyboard.jpg'), type: 'jpeg', quality: 94 });
  await sheet.close();
  console.log('Preview and layout checks passed.');
  if (!previewOnly) {
    temporary = path.join(os.tmpdir(), `moovit-promo-${process.pid}`);
    await mkdir(temporary, { recursive: true });
    const music = path.join(temporary, 'original-score.wav');
    await makeMusic(music);
    encoder = spawn(ffmpeg, [
      '-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-i', music, '-map', '0:v:0', '-map', '1:a:0', '-t', String(DURATION),
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
      '-metadata', 'title=Moovit — Enterprise SDLC', '-metadata', 'comment=Original procedural animation and instrumental score; Indonesian promotional reel.', video,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });
    const completed = new Promise((resolve, reject) => {
      encoder.once('error', reject);
      encoder.once('close', code => code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`)));
    });
    // Keep failures observed while frames are being rendered.
    completed.catch(() => {});
    encoder.stdin.on('error', () => {});
    for (let frame = 0; frame < FPS * DURATION; frame++) {
      if (encoder.exitCode !== null) throw new Error(`Encoder stopped at frame ${frame}`);
      await page.evaluate(t => window.render(t), frame / FPS);
      const image = await page.screenshot({ type: 'jpeg', quality: 94 });
      if (!encoder.stdin.write(image)) await once(encoder.stdin, 'drain');
      if (frame % 90 === 0) console.log(`Rendered ${frame}/${FPS * DURATION} frames (${(frame / FPS).toFixed(0)}s)`);
    }
    encoder.stdin.end();
    await completed;
    if (errors.length) throw new Error(errors.join('\n'));
    console.log('Saved ' + video);
  }
} finally {
  await browser.close();
  if (encoder && encoder.exitCode === null) encoder.kill();
  if (temporary) await rm(temporary, { recursive: true, force: true });
}
