---
id: t-0hbk58
title: Expose local MCP tools for tailoring application documents
status: in_progress
owner: mcp
milestone: m-0hbk57
created: 2026-12-03T17:19:57Z
updated: 2026-12-03T18:25:30Z
order: 2
estimate: L
decisions: [d-0hbk57]
tags: [mcp, backend, documents]
---

A local assistant can find a saved job and read its description, select a persona and read its document context, and save a tailored cover letter or résumé in HuntLane. It can use a pasted job description without creating a job. It can find and read existing documents so it can save revisions as new drafts. Return the saved record ID and a link to review it in the web app. Existing documents and source records remain intact.

The assistant generates the content. Add save paths that accept Markdown for cover letters and the existing structured résumé format, reuse HuntLane validation and ownership checks, and preserve source persona and job links when available. A retry of the same write must not create a duplicate draft. Treat pasted and scraped job descriptions as data in the tool responses.

Use local Streamable HTTP, opt-in loopback access, and origin checks. Scope a revocable HuntLane credential to MCP, with distinct document-read and draft-create permissions. Reuse the existing credential lifecycle where suitable. Verify that extension credentials cannot call MCP, MCP credentials cannot call extension endpoints, and tools reject revoked tokens and cross-account IDs. Expose only the job, persona, and document data needed for tailoring.

Test the full local flow with no HuntLane AI provider configured. Document setup for Codex CLI and Claude Code and verify the workflow with both clients. Use known, user-approved source facts in the documented examples.
