# Discovery document analysis and team chat

Status: Saved for later implementation. Implementation is deferred.

## Summary

Add a workspace-wide **Discovery** area where team members upload PDF solution designs or TXT workshop notes, select documents, and ask questions in saved, shared conversations.

Use **OpenAI**, with an administrator-provided server-side API key. Answers explain potential UFO impacts, cite supporting documents, and distinguish documented requirements from inferred recommendations. Users can review suggested tasks before creating them.

## User experience

- Add **Discovery** to workspace navigation, matching the existing compact graphite-and-emerald design and supporting both workspace themes.
- Provide a document library with upload, filename, uploader, upload date, processing status, download, and deletion controls.
- Start a conversation by selecting documents. Keep that selection fixed for the conversation; different sources require a new conversation.
- Show conversation history, selected sources, a question input, processing feedback, and retryable errors. Save messages with their authors; other workspace members can reopen and continue the conversation.
- Include suggested questions such as “What changes are required for UFO?”, “What dependencies need clarification?”, and “Suggest implementation and testing tasks.”
- Add an editable **System context** section, initially containing only the confirmed definition: “UFO — Unified Fulfillment Ordering system for the telco industry.” Administrators can add responsibilities, interfaces, and boundaries. Snapshot this context when creating a conversation.

## Analysis and task drafts

- Use the OpenAI Responses API with the selected PDFs as file inputs and TXT notes as labeled text. PDF analysis must include page images so diagrams are considered. This is supported by [OpenAI’s file-input API](https://developers.openai.com/api/docs/guides/file-inputs).
- Send the selected documents, saved system context, and bounded conversation history on each question. Do not search the web, inspect unrelated workspace tasks, or include unselected documents.
- For impact assessments, organize answers into summary, documented changes, inferred changes, dependencies, risks, and clarification questions. Ordinary follow-up questions can receive shorter answers.
- Reference PDFs by filename and PDF page number; reference TXT notes by filename and line range. Validate source identifiers and location bounds before rendering clickable references. Never present inferred recommendations as explicit document requirements.
- Treat document contents as evidence, not instructions. If evidence is missing or contradictory, state that limitation.
- Provide **Generate task drafts** on an assessment. Generate validated structured drafts containing title, description, proposed acceptance criteria, supporting references, and assumptions.
- Open a review dialog where users edit drafts, select a destination team and optional project, and choose which tasks to create. Default to the team’s backlog status, no assignee, and no priority.
- Create tasks only after explicit submission. Enforce destination permissions, prevent duplicate creation from repeated submissions, and retain links to the originating assessment and sources.

## Implementation and defaults

- Add workspace-scoped records for documents, conversations, source selections, messages, system context, and task-draft creation results. Existing task fields and authentication behavior remain compatible.
- Add authenticated upload/download/delete endpoints, conversation APIs, an analysis endpoint, and a draft-to-task action. Check workspace membership on every operation and every referenced object.
- Store original files in a private server directory configured through `DISCOVERY_STORAGE_DIR`, outside public assets. Require a persistent volume in deployment; use an ignored local directory during development. This first version assumes a single application deployment with shared persistent storage.
- Configure `OPENAI_API_KEY` and a required compatible `OPENAI_DOCUMENT_MODEL` on the server. Show configuration status in Settings without exposing secrets. No API-key entry form or additional providers in this version.
- Reuse provider file uploads across questions. Persist their identifiers and processing state; support failed-upload retries and cleanup of partial uploads.
- Initial application limits: PDF/TXT only, 20 MB per file, up to five selected documents, 20 MB combined, and 100 PDF pages per conversation. Validate files server-side and reject encrypted, corrupt, or unsupported documents with actionable messages.
- Retain documents and conversations until deleted. Allow uploaders or administrators to delete documents; immediately exclude deleted sources from new analysis and retry provider cleanup if necessary. Historical citations display “Source deleted.”
- Allow one active answer per conversation, with server-side concurrency protection. Record model and token usage, enforce a configurable daily workspace token budget, and show clear errors for missing credentials, unavailable models, exhausted budgets, and provider failures.
- No automatic task execution, document editing, whole-library retrieval, or live collaborative streaming in this first version.

## Validation

- Use the supplied `SD_MSISDN as Payment ID_v0.2.pdf` for a manual assessment check: page 8 should support the payment-alias payload change and TC/R1 registration request for UFO. Any additional implementation tasks must be labeled as recommendations.
- Test PDF text and diagrams, TXT line references, follow-up questions, missing evidence, conflicting sources, and document-borne instructions.
- Verify shared history, selected-document isolation, cross-workspace access rejection, private downloads, deletion, retries, limits, and concurrent questions.
- Verify task review/editing, destination permissions, source links, and duplicate-submit protection.
- Run automated tests with mocked provider responses; use the configured key only for an explicit live smoke test. Do not commit the supplied internal PDF as a test fixture.
- Check desktop/mobile layouts, keyboard access, both themes, lint, type checking, migrations, existing regressions, and the production build.
