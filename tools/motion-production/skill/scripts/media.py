#!/usr/bin/env python3
"""Fail-closed technical validation and reproducible rendered-frame sampling."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from fractions import Fraction


def digest(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8')
    temp.replace(path)


def inside(root, rel):
    p = (root / rel).resolve()
    if not p.is_relative_to(root.resolve()):
        raise ValueError('Path escapes production root: ' + str(rel))
    return p


def run(args, *, cwd=None, log=None):
    result = subprocess.run([str(a) for a in args], cwd=cwd, capture_output=True, text=True, shell=False)
    if log:
        log.parent.mkdir(parents=True, exist_ok=True)
        log.write_text(result.stdout + '\n' + result.stderr, encoding='utf-8')
    if result.returncode:
        raise RuntimeError('Command failed: ' + str(args[0]) + '\n' + result.stderr[-3000:])
    return result


def require(name):
    p = shutil.which(name)
    if not p:
        raise RuntimeError('Missing dependency: ' + name)
    return p


def config(root):
    p = root / 'workflow-state.json'
    data = json.loads(p.read_text()) if p.exists() else {}
    return {'width': 1080, 'height': 1920, 'fps': 30, 'frames': 900, **data.get('video', {})}


def inspect_probe(probe, expected):
    errors = []
    videos = [s for s in probe.get('streams', []) if s.get('codec_type') == 'video']
    if len(videos) != 1:
        return {}, ['Expected exactly one video stream']
    s = videos[0]
    fmt = probe.get('format', {})
    try:
        metadata = {'width': int(s['width']), 'height': int(s['height']),
                    'fps': float(Fraction(s['avg_frame_rate'])),
                    'duration': float(fmt['duration']), 'frames': int(s['nb_read_frames']),
                    'codec': s['codec_name'], 'container': fmt['format_name']}
    except (KeyError, ValueError, ZeroDivisionError) as e:
        return {}, ['Missing or invalid probe metadata: ' + str(e)]
    for key in ('width', 'height', 'frames'):
        if metadata[key] != expected[key]: errors.append(key + ' mismatch')
    if not math.isfinite(metadata['fps']) or abs(metadata['fps'] - expected['fps']) > 0.0001:
        errors.append('fps mismatch')
    # One frame plus 1 ms allows muxer/timestamp rounding, not a missing frame.
    if not math.isfinite(metadata['duration']) or abs(metadata['duration'] - expected['frames'] / expected['fps']) > 1 / expected['fps'] + 0.001:
        errors.append('duration mismatch')
    if metadata['codec'] != 'h264': errors.append('codec must be h264')
    if 'mp4' not in metadata['container'].split(','): errors.append('container must be MP4')
    if fmt.get('tags', {}).get('major_brand') == 'qt  ': errors.append('QuickTime container is not MP4')
    return metadata, errors


def validate(root, video='renders/final-promo-30s.mp4'):
    path = inside(root, video)
    report = {'status': 'fail', 'video_sha256': None, 'metadata': {}, 'errors': [], 'black_intervals': [],
              'duration_tolerance': '1/fps + 0.001 seconds; exact decoded frame count required'}
    report_path = inside(root, 'renders/technical-report.json')
    try:
        if not path.is_file() or path.stat().st_size == 0: raise ValueError('Missing or empty video')
        report['video_sha256'] = digest(path)
        probe = run([require('ffprobe'), '-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', path], log=inside(root, 'logs/ffprobe.log'))
        report['metadata'], report['errors'] = inspect_probe(json.loads(probe.stdout), config(root))
        decode = run([require('ffmpeg'), '-hide_banner', '-v', 'info', '-xerror', '-i', path,
                      '-map', '0:v:0', '-vf', 'blackdetect=d=0:pix_th=0.10:pic_th=0.98', '-f', 'null', '-'], log=inside(root, 'logs/decode.log'))
        for start, end in re.findall(r'black_start:([\d.]+) black_end:([\d.]+)', decode.stderr):
            report['black_intervals'].append({'start_seconds': float(start), 'end_seconds': float(end)})
        if report['black_intervals']:
            report['errors'].append('Black frames detected; revise render before delivery')
        report['decode_success'] = True
        report['status'] = 'pass' if not report['errors'] else 'fail'
    except (OSError, ValueError, RuntimeError) as e:
        report['errors'].append(str(e))
    save(report_path, report)
    return report


def sample_indices(board, total):
    frames = {0, 1, min(15, total - 1), total - 1, max(0, total - 15)}
    for s in board['scenes']:
        start, end = int(s['start']), int(s['end'])
        frames.add((start + end - 1) // 2)
        for boundary in (start, end):
            frames.update(boundary + d for d in (-15, -8, -1, 0, 1, 8, 15))
    return sorted(f for f in frames if 0 <= f < total)


def sample(root, video='renders/final-promo-30s.mp4', extra=()):
    path = inside(root, video)
    cfg = config(root)
    board = json.loads(inside(root, 'docs/storyboard.json').read_text())
    indices = sorted(set(sample_indices(board, cfg['frames'])) | set(extra))
    if any(i < 0 or i >= cfg['frames'] for i in indices): raise ValueError('Sample frame outside video')
    manifest = {'video_sha256': digest(path), 'strategy': 'opening, midpoints, boundaries +/- 1/8/15, final CTA, explicit extras', 'frames': []}
    for i in indices:
        rel = 'frames/frame-%06d.png' % i
        target = inside(root, rel)
        target.parent.mkdir(parents=True, exist_ok=True)
        # Decode by frame index rather than approximate keyframe seeking.
        run([require('ffmpeg'), '-v', 'error', '-y', '-i', path, '-vf', 'select=eq(n\\,%d)' % i,
             '-fps_mode', 'passthrough', '-frames:v', '1', target])
        if not target.is_file() or not target.stat().st_size: raise RuntimeError('Frame extraction failed')
        manifest['frames'].append({'frame': i, 'path': rel, 'sha256': digest(target)})
    save(inside(root, 'frames/manifest.json'), manifest)
    return manifest


def render(root, preview=False):
    project = inside(root, 'project')
    node = require('node')
    cli = project / 'node_modules/@remotion/cli/remotion-cli.js'
    if not cli.is_file(): raise RuntimeError('Install project dependencies first (npm install, then preserve package-lock.json)')
    output = inside(root, 'renders/preview.mp4' if preview else 'renders/final-promo-30s.mp4')
    output.parent.mkdir(parents=True, exist_ok=True)
    args = [node, cli, 'render', 'src/index.tsx', 'Promo', output, '--codec=h264', '--pixel-format=yuv420p']
    if preview: args += ['--scale=0.5', '--crf=28']
    run(args, cwd=project, log=inside(root, 'logs/preview.log' if preview else 'logs/render.log'))
    return {'output': str(output), 'sha256': digest(output)}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('command', choices=['doctor', 'validate', 'sample', 'render'])
    p.add_argument('--root', type=Path, default=Path('motion-graphics'))
    p.add_argument('--video', default='renders/final-promo-30s.mp4')
    p.add_argument('--extra-frame', type=int, action='append', default=[])
    p.add_argument('--preview', action='store_true')
    a = p.parse_args()
    try:
        if a.command == 'doctor':
            result = {name: shutil.which(name) for name in ['node', 'npm', 'ffmpeg', 'ffprobe']}
            print(json.dumps(result, indent=2)); return 0 if all(result.values()) else 1
        root = a.root.resolve()
        if a.command == 'validate':
            result = validate(root, a.video); print(json.dumps(result, indent=2)); return 0 if result['status'] == 'pass' else 1
        result = sample(root, a.video, a.extra_frame) if a.command == 'sample' else render(root, a.preview)
        print(json.dumps(result, indent=2)); return 0
    except (OSError, ValueError, RuntimeError) as e:
        print(str(e), file=sys.stderr); return 1

if __name__ == '__main__': sys.exit(main())
