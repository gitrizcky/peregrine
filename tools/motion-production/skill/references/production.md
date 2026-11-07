# Production contract

## Discovery and defaults

Resolve the repository using its Git root when available, otherwise the active application directory. Record repository identity, requested language/audience/message, authorized demo URL, chosen output directory, and configuration in `docs/DISCOVERY.json`. Check Node, npm, Python, Chromium/Remotion browser support, FFmpeg and FFprobe with the helper's doctor command. Use supported available browser tooling; do not install a new orchestration framework. Dependency installation belongs in the standalone production project. Preserve the exact resolved dependency versions and lockfile. On Windows use Python path utilities and helper subprocess commands instead of POSIX-only shell recipes.

Default duration is 900 frames at 30 FPS, width 1080, height 1920. Nondefault requests must propagate consistently through state, storyboard, composition, rendering, validation, and delivery naming. The default final filename is `renders/final-promo-30s.mp4`.

A production state checkpoint records validated artifacts and hashes. Only the orchestrator advances or resets it. Use the helper CLI rather than hand editing state. If a completed input changes, invalidate its stage and all dependents. Preserve render logs and record failure cause and attempts. Retry transient render failures at most twice; do not repeatedly retry absent credentials or denied permissions.

## Delegation contract

Every task message must include these seven fields:

1. Assigned agent: exact native custom role, or generic fallback plus role-instruction source.
2. Objective: one phase with its production-specific outcome.
3. Required inputs: absolute production root, accepted documents, assets, state configuration, and relevant source references.
4. Permitted output paths: explicit files/directories under the production root; application source is read-only.
5. Expected deliverables: exact artifact names and structured reports.
6. Acceptance criteria: phase gates, relevant compile/render commands, and evidence required.
7. Execution constraints: ownership, deterministic animation, confidentiality, retry bound, and any unavailable tools.

Require a structured completion response listing status (`complete`, `failed`, `blocked`), actual files, commands with exit status, evidence, defects, and blockers. Record actual agent ID, role, requested model/effort, whether routing is verified, and completion status in `docs/DELEGATIONS.json`. Do not infer execution from a proposed delegation. Wait for the agent to finish, inspect the returned status and actual artifacts, run validators, then advance state. A subagent's claim alone is not acceptance.

## Phase ownership and outputs

All paths below are relative to `motion-graphics/`. Subagents never edit workflow state.

| Phase | Owner | Deliverables and acceptance |
|---|---|---|
| discovery | orchestrator | `docs/DISCOVERY.json`; configuration and dependency report; source application remains unchanged |
| product | product-researcher | `docs/PRODUCT_ANALYSIS.md`, `docs/UI_ASSET_MANIFEST.md`, authentic UI assets in `assets/`; sourced claims and asset provenance |
| creative | creative-director | `docs/CREATIVE_DIRECTION.md`, `docs/STORYBOARD.md`, `docs/COPYWRITING.md`, `docs/ANIMATION_SPEC.md`, `docs/storyboard.json`; accurate claims and intentional motion |
| storyboard | orchestrator | helper validation of every scene, references, and exact continuous frame coverage |
| implementation | remotion-engineer | standalone source project, compile evidence and initial preview; composition matches configuration |
| motion | motion-specialist | refined components, `docs/MOTION_REFINEMENT.md`; compile again after changes |
| render | render-engineer | final MP4, preview, logs, `renders/technical-report.json`; metadata, full decode and black-frame checks |
| qa | visual-qa | sampled rendered frames and manifest, `docs/visual-qa.json`, `docs/VISUAL_QA_REPORT.md`; actual inspection and no unresolved Critical/Major findings |
| delivery | delivery-manager | `README.md`, `docs/DELIVERY_REPORT.md`; reproduced commands, metadata, all approved deliverables |

Use the scripts' phase artifact checks as the authoritative exact project/report filenames; inspect `--help` and validation errors before delegating if the installed helper version differs from this reference. Do not generate empty placeholder files merely to satisfy an existence check.

## Product research and authentic UI

Inspect available source, public documentation, routes, brand assets, typography, workflows, and demo data. Each significant product claim must cite a source file/route, documentation passage, or observed UI interaction. Separate verified capability from assumption. Use authorized local/demo access to capture screenshots. The manifest records asset path, source URL or file, capture context, dimensions, timestamp, permission/provenance, and whether it is authentic, illustrative, or redacted. Exclude customer data, credentials, private account details, and unlicensed audio. If authentic UI cannot be captured, state the limitation and use verified existing screenshots when available; never pass an invented UI as real.

## Creative and storyboard contract

Build an opening hook, authentic feature demonstrations, and readable closing CTA around verified product value. Use purposeful camera choreography, layered UI, controlled depth, precise typography, and transitions that carry spatial continuity. Avoid generic slide sequences, arbitrary effects, noisy backgrounds, and unsupported marketing claims. Define mobile safe areas, type hierarchy, minimum reading time, color/contrast rules, and reduced visual complexity during copy holds. Note whether audio is included, silent, or unavailable.

`docs/storyboard.json` contains `{ "scenes": [...] }`. Each scene has `id`, integer `start`, integer exclusive `end`, `feature`, `copy`, `composition`, `assets` (array), `camera`, `animation`, `transition`, and `audio`. Duration equals `end-start`; present it in the human storyboard as frames and seconds. Scenes begin at zero, touch without gaps or overlaps, and end at the configured frame count. Assets resolve within production assets and must exist before implementation. Transition notes include the actual frame intervals so QA can inspect them. Validate coverage before implementation; do not repair missing coverage by silently extending a render.

## Remotion and refinement

Create a standalone project using the scaffold helper, then replace the smoke/demo content with the approved storyboard. Pin matching Remotion package versions and retain the lockfile. Use frame-based interpolation, springs, and sequences; avoid wall-clock timers, nondeterministic randomness, remote assets at render time, and browser-state-dependent layout. Copy approved local assets into the project's public asset directory as needed and preserve provenance links. Load fonts/assets deterministically. Compile and render a preview before motion refinement; compile again after refinement.

The motion specialist owns the same source only after the Remotion engineer finishes. Refine pacing, easing, kinetic type, camera movement, depth, rhythm, transition continuity, readability, and CTA hold. Record meaningful changes and validation in `docs/MOTION_REFINEMENT.md`.

## Render validation and QA loop

Use the media helper to render and validate. Preserve command, exit status, full logs, video hash and technical metadata. Require H.264 in an MP4 container, exact configured width/height/FPS, expected frame count when reliably available, successful full decoding, and duration within the helper's documented rounding tolerance. Black-frame candidates require investigation; a file's existence is never sufficient.

Sample the actual output, including opening frames, every scene midpoint, frames before/at/after boundaries, transition intervals, final CTA, and any defect neighborhood. Use the helper's frame manifest. Inspect every required sample with a vision-capable image tool or explicit human review. Sampled stills do not establish all motion quality: additionally review dense transition samples or video playback where supported. Never substitute source inspection for rendered-frame inspection. If vision and human inspection are unavailable, leave QA blocked.

`docs/visual-qa.json` includes `status`, `video_sha256`, `inspection_method` (`vision` or `human`), `inspected_frames` (integer array), and `findings`. Record the actual tool/reviewer and observations in the Markdown report. Findings identify severity (`critical`, `major`, `minor`, `informational`), status, scene/frame range, defect, likely cause, fix owner, and reinspection evidence. A `pass` requires the current video hash, every required sampled frame inspected, and no unresolved Critical/Major defect. For human review, require an actual review response; do not self-assert human inspection.

On a defect, send its evidence and affected frame range to the appropriate engineer, invalidate implementation or motion and all downstream stages, apply the correction, rerender, rerun technical validation, regenerate samples, and reinspect. QA approval applies only to that exact render hash. Stop after two unsuccessful recoveries and preserve an explicit blocked report.

## Final delivery

Verify source, local assets, provenance manifest, accepted documents, render logs, metadata, sample manifest, current-hash QA approval, and final MP4. README includes prerequisites, exact install/compile/render/validate/sample commands, composition ID, configuration, output locations, and resume steps. Delivery report describes creative choices, technical decisions, actual delegation/fallbacks, verified versus unverified model routing, remaining minor findings, and completed versus unavailable outputs. Advance delivery only after all gates pass. Report a linked final video and reproduction location; never label an incomplete or smoke production complete.
