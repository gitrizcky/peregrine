#!/usr/bin/env python3
"""Single-writer production checkpoints and fail-closed artifact gates (Python 3.10+)."""
import argparse
import contextlib
import hashlib
import json
import os
from pathlib import Path
import sys
import time

PHASES = ['discovery', 'product', 'creative', 'storyboard', 'implementation', 'motion', 'render', 'qa', 'delivery']
ARTIFACTS = {
    'discovery': ['docs/DISCOVERY.json'],
    'product': ['docs/PRODUCT_ANALYSIS.md', 'docs/UI_ASSET_MANIFEST.md', 'docs/assets.json'],
    'creative': ['docs/CREATIVE_DIRECTION.md', 'docs/STORYBOARD.md', 'docs/COPYWRITING.md', 'docs/ANIMATION_SPEC.md', 'docs/storyboard.json'],
    'storyboard': ['docs/storyboard.json'],
    'implementation': ['project/package.json', 'project/package-lock.json', 'project/tsconfig.json', 'project/src', 'docs/BUILD_REPORT.json', 'renders/preview.mp4'],
    'motion': ['project/src', 'docs/MOTION_REFINEMENT.md', 'docs/BUILD_REPORT.json'],
    'render': ['renders/final-promo-30s.mp4', 'renders/technical-report.json', 'logs/render.log', 'logs/ffprobe.log', 'logs/decode.log'],
    'qa': ['docs/VISUAL_QA_REPORT.md', 'docs/visual-qa.json', 'frames/manifest.json'],
    'delivery': ['README.md', 'docs/DELIVERY_REPORT.md'],
}


class ValidationError(ValueError):
    pass


def require(condition, message):
    if not condition:
        raise ValidationError(message)


def contained(root, relative):
    require(not Path(relative).is_absolute(), f'Absolute artifact path prohibited: {relative}')
    p = (root / relative).resolve()
    require(p != root and root in p.parents, f'Artifact escapes production root: {relative}')
    return p


def sha(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def read_json(path):
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError) as exc:
        raise ValidationError(f'Cannot read JSON {path}: {exc}') from exc


def atomic_json(path, data):
    temp = path.with_name(path.name + f'.{os.getpid()}.tmp')
    try:
        with temp.open('x', encoding='utf-8') as f:
            json.dump(data, f, indent=2)
            f.write('\n')
            f.flush()
            os.fsync(f.fileno())
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


@contextlib.contextmanager
def locked(root):
    lock = root / '.workflow.lock'
    try:
        fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError as exc:
        raise ValidationError(f'Workflow locked: {lock}. Verify the recorded owner stopped before manually removing the lock.') from exc
    try:
        os.write(fd, json.dumps({'pid': os.getpid(), 'time': time.time()}).encode())
        os.close(fd)
        yield
    finally:
        lock.unlink(missing_ok=True)


def storyboard(root, state):
    data = read_json(contained(root, 'docs/storyboard.json'))
    scenes = data.get('scenes')
    require(isinstance(scenes, list) and scenes, 'Storyboard must contain scenes')
    cursor, ids = 0, set()
    for s in scenes:
        require(isinstance(s, dict), 'Scene must be an object')
        require(isinstance(s.get('id'), str) and s['id'] and s['id'] not in ids, 'Scene IDs must be nonempty and unique')
        ids.add(s['id'])
        require(type(s.get('start')) is int and type(s.get('end')) is int, 'Frame bounds must be integers')
        require(s['start'] == cursor and s['end'] > cursor, 'Scenes must cover half-open intervals without gaps or overlaps')
        for field in ['feature', 'copy', 'composition', 'camera', 'animation', 'transition', 'audio']:
            require(isinstance(s.get(field), str) and s[field].strip(), f'Scene {s["id"]} missing {field}; use explicit none when inapplicable')
        require(isinstance(s.get('assets'), list), 'Scene assets must be a list')
        for asset in s['assets']:
            require(isinstance(asset, str) and contained(root, asset).is_file(), f'Missing storyboard asset: {asset}')
        cursor = s['end']
    require(cursor == state['video']['frames'], f'Storyboard covers {cursor}, expected {state["video"]["frames"]} frames')
    return data


def sample_frames(scenes, frame_count):
    frames = {0, 1, min(15, frame_count-1), frame_count-1, max(0, frame_count-15)}
    for s in scenes:
        frames.add((s['start'] + s['end'] - 1) // 2)
        for boundary in [s['start'], s['end']]:
            frames.update(boundary + delta for delta in [-15, -8, -1, 0, 1, 8, 15])
    return sorted(f for f in frames if 0 <= f < frame_count)


def artifact_files(root, phase):
    files = []
    for relative in ARTIFACTS[phase]:
        path = contained(root, relative)
        require(path.exists(), f'{phase}: missing {relative}')
        candidates = sorted(path.rglob('*')) if path.is_dir() else [path]
        candidates = [p for p in candidates if p.is_file()]
        require(candidates, f'{phase}: empty artifact directory {relative}')
        for p in candidates:
            p = contained(root, str(p.relative_to(root)))
            require(p.stat().st_size > 0, f'{phase}: empty artifact {p}')
            files.append(p)
    return files


def gate(root, state, phase):
    files = artifact_files(root, phase)
    if phase == 'discovery':
        report = read_json(root/'docs/DISCOVERY.json')
        require(report.get('repository') == state['repository'], 'Discovery repository mismatch')
        require(report.get('stack') and report.get('routes') and report.get('dependencies'), 'Discovery requires stack, routes, dependencies')
    if phase == 'product':
        manifest = read_json(root/'docs/assets.json')
        require(isinstance(manifest.get('assets'), list) and manifest['assets'], 'Require authentic assets')
        for a in manifest['assets']:
            require(a.get('source') and a.get('authentic') is True, 'Asset needs source and authenticity assertion')
            path = contained(root, a['path'])
            require(path.is_file() and sha(path) == a.get('sha256'), 'Asset missing or checksum mismatch')
            files.append(path)
        require(manifest.get('claims') and all(c.get('claim') and c.get('source') for c in manifest['claims']), 'Claims require evidence sources')
    if phase in ('creative', 'storyboard'):
        storyboard(root, state)
    if phase in ('implementation', 'motion'):
        require(not (root/'project/SMOKE_FIXTURE_ONLY.txt').exists(), 'Smoke fixture has not been replaced with production scenes')
        report = read_json(root/'docs/BUILD_REPORT.json')
        require(report.get('status') == 'pass' and report.get('command') and report.get('exit_code') == 0, 'Compile evidence must pass')
        source = {str(p.relative_to(root)): sha(p) for p in (root/'project/src').rglob('*') if p.is_file()}
        require(report.get('source_sha256') == source, 'Compile report does not match current source')
    if phase == 'render':
        report = read_json(root/'renders/technical-report.json')
        require(report.get('status') == 'pass' and report.get('decode_success') is True and not report.get('errors'), 'Technical validation did not pass')
        require(report.get('video_sha256') == sha(root/'renders/final-promo-30s.mp4'), 'Technical validation belongs to another render')
        require(isinstance(report.get('metadata'), dict) and report['metadata'], 'Technical metadata missing')
    if phase == 'qa':
        report = read_json(root/'docs/visual-qa.json')
        technical = read_json(root/'renders/technical-report.json')
        require(technical.get('status') == 'pass' and technical.get('video_sha256') == sha(root/'renders/final-promo-30s.mp4'), 'Visual QA requires technical validation of current render')
        require(report.get('status') == 'pass', 'Visual QA did not pass')
        require(report.get('video_sha256') == sha(root/'renders/final-promo-30s.mp4'), 'Visual QA belongs to another render')
        require(report.get('inspection_method') in ('vision', 'human') and report.get('inspector') and report.get('inspected_at') and report.get('inspection_notes'), 'Actual inspection evidence required')
        samples = read_json(root/'frames/manifest.json')
        expected = set(sample_frames(storyboard(root, state)['scenes'], state['video']['frames']))
        require(samples.get('video_sha256') == report['video_sha256'], 'Samples belong to another render')
        require(isinstance(samples.get('frames'), list) and all(isinstance(sample, dict) and type(sample.get('frame')) is int for sample in samples['frames']), 'Invalid sample manifest')
        sampled = {sample['frame'] for sample in samples['frames']}
        require(expected.issubset(sampled), 'Sampling omits required scene/transition frames')
        inspected = report.get('inspected_frames')
        require(isinstance(inspected, list) and all(type(frame) is int for frame in inspected) and sampled.issubset(set(inspected)), 'Not all extracted samples inspected')
        for sample in samples['frames']:
            p = contained(root, sample['path'])
            require(p.is_file() and sha(p) == sample.get('sha256'), 'Extracted frame missing or changed')
            files.append(p)
        require(isinstance(report.get('findings'), list), 'QA findings must be an explicit list')
        for f in report['findings']:
            require(f.get('severity') in ('critical', 'major', 'minor', 'informational'), 'Unknown QA severity')
            require(f.get('severity') not in ('critical', 'major') or f.get('status') == 'resolved', 'Unresolved critical/major finding')
    return {str(p.relative_to(root)): sha(p) for p in files}


def stale(root, state):
    problems = []
    # Later accepted phases may intentionally refine files from earlier phases.
    latest = {}
    for phase in PHASES:
        if state['phases'][phase]['status'] == 'complete':
            latest.update(state['phases'][phase]['evidence'])
    for rel, digest in latest.items():
        p = contained(root, rel)
        if not p.is_file() or sha(p) != digest:
            problems.append(rel)
    return problems


def init(root, repo, video):
    require(repo.is_dir(), 'Repository must exist')
    require(root != repo and root not in repo.parents, 'Production root must not equal or contain source repository')
    require(all(type(n) is int and n > 0 for n in video.values()), 'Video settings must be positive integers')
    root.mkdir(parents=True, exist_ok=True)
    with locked(root):
        path = root/'workflow-state.json'
        if path.exists():
            state = read_json(path)
            require(state['repository'] == str(repo) and state['video'] == video, 'Existing workflow settings differ; choose another output directory')
            return state
        for directory in ('docs', 'assets', 'renders', 'logs'):
            contained(root, directory).mkdir(exist_ok=True)
        state = {'schema_version': 1, 'repository': str(repo), 'video': video, 'phases': {p: {'status': 'pending', 'retries': 0, 'evidence': {}} for p in PHASES}, 'events': []}
        atomic_json(path, state)
        return state


def advance(root, phase):
    with locked(root):
        path = root/'workflow-state.json'
        state = read_json(path)
        index = PHASES.index(phase)
        require(all(state['phases'][p]['status'] == 'complete' for p in PHASES[:index]), 'Earlier phases incomplete')
        require(state['phases'][phase]['status'] != 'complete', 'Phase already complete; reset before rerunning')
        changed = stale(root, state)
        # A phase may legitimately change only files it owns (e.g. motion edits src).
        owned = ARTIFACTS[phase]
        unexpected = [p for p in changed if not any(p == a or p.startswith(a+'/') for a in owned)]
        require(not unexpected, f'Stale upstream evidence: {unexpected}; reset earliest affected phase')
        evidence = gate(root, state, phase)
        state['phases'][phase].update(status='complete', evidence=evidence)
        state['events'].append({'action': 'advance', 'phase': phase, 'time': time.time()})
        atomic_json(path, state)
        return state


def reset(root, phase, reason):
    require(bool(reason.strip()), 'Retry requires a reason')
    with locked(root):
        path = root/'workflow-state.json'
        state = read_json(path)
        entry = state['phases'][phase]
        require(entry['retries'] < 2, 'Two recovery attempts exhausted; report blocker or initialize a new production')
        entry['retries'] += 1
        for p in PHASES[PHASES.index(phase):]:
            state['phases'][p].update(status='pending', evidence={})
        state['events'].append({'action': 'reset', 'phase': phase, 'reason': reason, 'time': time.time()})
        atomic_json(path, state)
        return state


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['init', 'status', 'validate-storyboard', 'advance', 'retry', 'reset', 'samples'])
    parser.add_argument('--root', required=True, type=Path)
    parser.add_argument('--repo', type=Path)
    parser.add_argument('--phase', choices=PHASES)
    parser.add_argument('--reason', default='')
    for name, default in [('fps',30), ('frames',900), ('width',1080), ('height',1920)]:
        parser.add_argument('--'+name, type=int, default=default)
    args = parser.parse_args()
    root = args.root.resolve()
    try:
        if args.command == 'init':
            require(args.repo is not None, '--repo is required for init')
            result = init(root, args.repo.resolve(), {k:getattr(args,k) for k in ('fps','frames','width','height')})
        elif args.command in ('advance','retry','reset'):
            require(args.phase is not None, '--phase required')
            result = advance(root,args.phase) if args.command == 'advance' else reset(root,args.phase,args.reason)
        else:
            state = read_json(root/'workflow-state.json')
            if args.command == 'status':
                result = {'state': state, 'stale_artifacts': stale(root,state)}
            elif args.command == 'samples':
                result = {'frames': sample_frames(storyboard(root,state)['scenes'], state['video']['frames'])}
            else:
                storyboard(root,state)
                result = {'status':'pass','frames':state['video']['frames']}
        print(json.dumps(result, indent=2))
    except (ValidationError, OSError, KeyError, TypeError) as exc:
        print(f'ERROR: {exc}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
