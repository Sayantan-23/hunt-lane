---
id: t-0hbm34
title: Preview AI provider and MCP settings
status: done
owner: codex
milestone: m-0hbk57
created: 2026-12-03T18:01:52Z
updated: 2026-12-03T18:23:34Z
estimate: S
order: 0
docs: [app-redesign-spec]
decisions: [d-0hbk57]
tags: [design, ai, mcp]
---

Use a plain HTML page to prototype adding and testing a provider key. Show the default model and optional model change after connecting. Show the local MCP token reveal, client setup, and revocation. Use fictional credentials and make both states reviewable in one browser mockup, including at narrow widths. Review both flows with the user before the production UI is built.

Show separate local commands for Claude Code and Codex CLI. Include a clearly labeled deployed-connection example so users can see how clients differ. The ChatGPT web example is informational and uses a reachable HTTPS endpoint with OAuth. It must not imply that ChatGPT web can use the local token or reach localhost directly.

The user approved the revised HTML mockup in `docs/mocks/huntlane-ai-settings.html`. Chromium checks passed for the provider and MCP flows at desktop and narrow widths.
