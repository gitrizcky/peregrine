---
name: produce-motion-video
description: Produce promotional motion graphics from a software repository through native Codex subagents, authentic UI research, Remotion rendering, and rendered-frame QA. Use for end-to-end product video production or resuming that production.
---

# Produce motion video

Interpret the request as permission to coordinate the complete production pipeline, including native subagent delegation. Resolve the active repository and its applicable instructions. Default to a 30-second, 30 FPS, 1080 × 1920 H.264 MP4, with 900 frames numbered `[0,900)`. Respect requested language, format, audience, and duration; infer unspecified creative details from verified product evidence. Do not assume the example Indonesian request applies to every invocation.

Read [production.md](references/production.md) before starting. Use the bundled `scripts/workflow.py`, `scripts/scaffold.py`, and `scripts/media.py` from this installed skill directory; call their `--help` for syntax. Never assume the skill lives inside the active repository. The helper scripts require Python 3.10+ and FFmpeg/FFprobe on PATH for render checks. Python 3.10+ is required for the helpers.

The primary agent acts as production orchestrator and keeps exclusive ownership of workflow state. Read the installed `video-production-orchestrator.toml` instructions if available; do not add an extra orchestration layer that exhausts agent depth. Delegate specialist work to the named native custom agents when the exposed tool supports selecting them. If it does not, read the role's TOML instructions, then spawn a native generic subagent with those instructions and the supported explicit model/effort settings. Record this fallback; passing a role name as a task label alone does not load a custom agent. Native role definitions are under `${CODEX_HOME:-~/.codex}/agents` (resolve paths using the environment's path utilities).

Use only models and reasoning efforts available in this session. Configured preferences are not proof of runtime routing. If selection cannot be verified, record `routing_unverified`; inherit a working model rather than inventing access. When no native delegation exists, execute sequential specialist passes in the primary session and document `single_agent_fallback`. Do not claim delegated execution in that mode.

All production writes belong in `<repository>/motion-graphics/`. Preserve the application source, dependencies, configuration, and existing unrelated files. Do not read or copy secrets from `.env` files. Initialize or resume the state with the helper; never silently replace an existing production. On resume, verify saved artifact hashes and rerun invalidated downstream work.

Execute these stages in order, accepting each only after deterministic validation: discovery → product → creative → storyboard → implementation → motion → render → qa → delivery. Delegate product research, creative direction, Remotion implementation, motion refinement, rendering, visual QA, and delivery to their respective specialists. Wait for actual completion and inspect artifacts after every delegation. Tasks with overlapping outputs execute sequentially; only independent read-only work may run concurrently.

Use at most two recovery attempts per failing stage. Remediation invalidates affected downstream checkpoints and requires another render and QA pass. Missing credentials, tool permissions, runtime dependencies, or inspectable frames are explicit blockers, not successful outputs. Keep useful work and state, then report the exact blocker and recovery command.

Deliver `motion-graphics/renders/final-promo-30s.mp4` for the default configuration, source project, asset manifest, technical report, visual QA report, reproduction instructions, and workflow state. A production is complete only when technical checks pass and actual rendered frames have been inspected with no unresolved Critical or Major defects. A smoke fixture validates tooling; it is never a finished promotional video.
