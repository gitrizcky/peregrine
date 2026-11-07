#!/usr/bin/env python3
"""Create an isolated, exact-version Remotion smoke fixture; never a finished promo."""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import urllib.request
from media import config, inside, require, save


def registry_version(package):
    with urllib.request.urlopen('https://registry.npmjs.org/' + package.replace('/', '%2f') + '/latest', timeout=30) as response:
        return json.load(response)['version']


def exact(value):
    if not re.fullmatch(r'\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?', value):
        raise ValueError('An exact semantic version is required: ' + value)
    return value


def npm_install(project):
    # Avoid shell command construction, including npm.cmd on Windows.
    npm = Path(require('npm')).resolve()
    candidates = [npm, npm.parent / 'node_modules/npm/bin/npm-cli.js', npm.parent.parent / 'lib/node_modules/npm/bin/npm-cli.js']
    cli = next((p for p in candidates if p.is_file() and (p.name.endswith('.js') or p.name == 'npm' and p.read_text(errors='ignore').startswith('#!/usr/bin/env node'))), None)
    if cli is None: raise RuntimeError('Cannot resolve npm-cli.js; run npm install in the project directory')
    subprocess.run([require('node'), str(cli), 'install', '--no-audit', '--no-fund'], cwd=project, check=True)


def scaffold(root, version=None, install=False):
    root = root.resolve()
    project = inside(root, 'project')
    if project.exists(): raise ValueError('Refusing to overwrite existing project: ' + str(project))
    versions = {'remotion': exact(version or registry_version('remotion')),
                'react': exact(registry_version('react')), 'react-dom': exact(registry_version('react-dom')),
                'typescript': exact(registry_version('typescript')), '@types/react': exact(registry_version('@types/react')),
                '@types/react-dom': exact(registry_version('@types/react-dom'))}
    if versions['react'] != versions['react-dom']:
        raise ValueError('Registry React and React DOM versions differ; resolve a compatible pair before scaffolding')
    template = Path(__file__).resolve().parent.parent / 'templates/remotion'
    shutil.copytree(template, project)
    save(project / 'video-config.json', config(root))
    save(project / 'package.json', {'name': 'motion-production', 'version': '1.0.0', 'private': True,
         'scripts': {'typecheck': 'tsc --noEmit', 'studio': 'remotion studio src/index.tsx',
                     'render': 'remotion render src/index.tsx Promo ../renders/final-promo-30s.mp4 --codec=h264 --pixel-format=yuv420p'},
         'dependencies': {'remotion': versions['remotion'], '@remotion/cli': versions['remotion'], 'react': versions['react'], 'react-dom': versions['react-dom']},
         'devDependencies': {k: versions[k] for k in ('typescript', '@types/react', '@types/react-dom')}})
    (project / 'public').mkdir()
    (project / '.gitignore').write_text('node_modules/\n', encoding='utf-8')
    (project / 'SMOKE_FIXTURE_ONLY.txt').write_text('Replace the smoke component with authentic product scenes before creative or delivery acceptance. Remove this marker only after implementation.\n', encoding='utf-8')
    if install: npm_install(project)
    return project


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--root', type=Path, default=Path('motion-graphics'))
    p.add_argument('--remotion-version')
    p.add_argument('--install', action='store_true')
    a = p.parse_args()
    try: print(scaffold(a.root, a.remotion_version, a.install)); return 0
    except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError) as e:
        print(str(e), file=sys.stderr); return 1

if __name__ == '__main__': sys.exit(main())
