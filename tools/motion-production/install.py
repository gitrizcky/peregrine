#!/usr/bin/env python3
"""Install new global files only; never modify existing user configuration."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
try:
    import tomllib
except ImportError:
    try:
        import tomli as tomllib
    except ImportError:
        from pip._vendor import tomli as tomllib


def plan(source, user_home, codex_home):
    pairs = [(p, user_home / '.agents/skills/produce-motion-video' / p.relative_to(source / 'skill'))
             for p in sorted((source / 'skill').rglob('*')) if p.is_file() and '__pycache__' not in p.parts]
    pairs += [(p, codex_home / 'agents' / p.name) for p in sorted((source / 'agents').glob('*.toml'))]
    if len(list((source / 'agents').glob('*.toml'))) != 8:
        raise ValueError('Expected eight custom agent definitions')
    for src, dst in pairs:
        if dst.is_symlink() or any(p.is_symlink() for p in dst.parents):
            raise ValueError('Refusing symlink destination: ' + str(dst))
        if dst.exists() and (not dst.is_file() or src.read_bytes() != dst.read_bytes()):
            raise ValueError('Existing file differs; explicit approval required before replacement: ' + str(dst))
        if src.suffix == '.toml':
            data = tomllib.loads(src.read_text())
            required = {'name', 'description', 'developer_instructions', 'model', 'model_reasoning_effort'}
            if set(data) != required or not all(isinstance(v, str) and v for v in data.values()):
                raise ValueError('Invalid custom-agent schema: ' + str(src))
    config = codex_home / 'config.toml'
    if config.exists():
        tomllib.loads(config.read_text())
    return pairs


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--home', type=Path, default=Path.home(), help='User home; supports isolated install tests')
    p.add_argument('--codex-home', type=Path, default=None)
    p.add_argument('--apply', action='store_true', help='Copy new files after full collision preflight')
    args = p.parse_args()
    source = Path(__file__).resolve().parent
    user_home = args.home.expanduser().resolve()
    codex_home = (args.codex_home or Path(os.environ.get('CODEX_HOME', str(user_home / '.codex')))).expanduser().resolve()
    pairs = plan(source, user_home, codex_home)
    created = []
    try:
        if args.apply:
            for src, dst in pairs:
                if dst.exists():
                    continue
                dst.parent.mkdir(parents=True, exist_ok=True)
                # Exclusive creation also protects against a race after preflight.
                with dst.open('xb') as out:
                    created.append(dst)
                    out.write(src.read_bytes())
                shutil.copymode(src, dst)
    except BaseException:
        for dst in reversed(created):
            dst.unlink(missing_ok=True)
        raise
    print(json.dumps({'mode': 'installed' if args.apply else 'dry-run', 'skill': str(user_home / '.agents/skills/produce-motion-video'),
        'agents': str(codex_home / 'agents'), 'config_modified': False, 'created': len(created),
        'files': [{'path': str(dst), 'sha256': hashlib.sha256(src.read_bytes()).hexdigest()} for src, dst in pairs]}, indent=2))

if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError) as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(1)
