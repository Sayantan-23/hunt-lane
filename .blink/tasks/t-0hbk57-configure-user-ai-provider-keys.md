---
id: t-0hbk57
title: Configure user-owned AI provider keys
status: in_progress
owner: providers
milestone: m-0hbk57
created: 2026-12-03T17:19:57Z
updated: 2026-12-03T18:25:30Z
order: 1
estimate: L
decisions: [d-0hbk57]
tags: [ai, backend, web]
---

Add web settings for OpenRouter, OpenAI, Gemini, and Anthropic. Users choose one active provider, enter its API key, check the connection with a disclosed test request, and disconnect. Use a compatible default model, with an optional model override after connecting. Test the default or current override and explain when the key lacks access to it. Return connection status without returning secrets. Use server-side encryption with key material kept outside the database. Keep credentials and raw résumé data out of logs.

Move all current AI entry points behind the selected user connection, including cover-letter generation and refinement, résumé generation, persona résumé import, saved answer generation, scrape fallback, and the AI status endpoint. Reuse application schemas, output validation, rate limits, and provider error handling. Keep the existing environment-configured Gemini path usable for local installs. After a user selects a personal connection, failures or disconnection must never silently switch billing to an instance key.

Verify each adapter with mocked responses, including invalid credentials, quota exhaustion, and malformed structured output. Exercise text and structured output through the web app and verify that two accounts cannot read or use each other's provider credentials. Document local setup and the existing Gemini environment path.
