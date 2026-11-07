# Codex motion video production system

This repository holds the source for the user-level `$produce-motion-video` skill and eight custom Codex agents. It installs once for this user and then applies across application repositories. The skill creates project output under the active repository's `motion-graphics/` directory. The scaffold is deliberately marked as a smoke fixture; a final video requires real product research, implemented scenes, render validation, and inspection of sampled rendered frames.

## Installation

Requires Codex 0.163.0 or a compatible release, Python 3.10+, Node/npm, and FFmpeg/FFprobe for validation. Run `python3 tools/motion-production/install.py` to preflight, then `python3 tools/motion-production/install.py --apply` to install. The installer honors `CODEX_HOME` for agent placement, puts the skill in `~/.agents/skills/`, refuses conflicting files and symlink destinations, validates TOML, and never edits `config.toml`. If changing an installed file later, review the new source and existing file first; the installer intentionally will not overwrite it.

Restart Codex or open a new chat after installation so skill and agent discovery refresh. Invoke `$produce-motion-video` in the target application repository, optionally followed by a language, audience, or duration brief.

## Implementation contract

The orchestrating Codex thread owns checkpoints and delegates product, creative, engineering, motion, render, QA, and delivery work sequentially at phase boundaries. The production state stores SHA-256 evidence and limits recovery attempts. The helpers check exact storyboard frame coverage, required artifacts, source compilation evidence, rendered MP4 metadata, full decode, black frames, extracted frame hashes, and QA evidence tied to the current video hash.

Use `python3 <installed-skill>/scripts/workflow.py --help`, `python3 <installed-skill>/scripts/scaffold.py --help`, and `python3 <installed-skill>/scripts/media.py --help` for the current CLI. The default final location is `<repo>/motion-graphics/renders/final-promo-30s.mp4`. The exact dependency lockfile and full render logs belong in that output directory.

## Validation performed here

The local Codex CLI is 0.163.0 and VS Code extension is 26.1021.22027. Official Codex documentation confirms user skills under `~/.agents/skills/`, global custom agents under `~/.codex/agents/`, and the TOML fields used here. The local model cache lists `gpt-6.1-sol`, `gpt-6-astra`, and `gpt-6-luna` with the configured reasoning levels. The cache establishes selectable identifiers, not live account access or actual agent routing. `codex features list` reported `multi_agent` enabled. CLI doctor loaded existing config successfully, but provider endpoint reachability failed in this sandbox. The app-server skill discovery probe timed out, and a real named custom-agent spawn/model routing could not be verified here. The skill records fallback and routing uncertainty rather than asserting that a role was executed.

The runtime includes no FFmpeg/FFprobe on the host PATH, so a production invocation must install or provide them before technical validation. The helper fails closed when they are missing. A temporary isolated smoke render may be used for tooling validation, but it cannot satisfy the final deliverable gate because the scaffold marker remains until real scenes replace it.

Official references: [Codex subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents), [Build skills](https://learn.chatgpt.com/docs/build-skills), [Configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference).
