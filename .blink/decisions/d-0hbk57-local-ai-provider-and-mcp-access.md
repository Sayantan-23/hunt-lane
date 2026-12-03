---
id: d-0hbk57
title: Start with user-owned AI keys and local MCP
status: accepted
date: 2026-12-03
created: 2026-12-03T17:19:57Z
updated: 2026-12-03T18:09:28Z
tags: [ai, mcp, auth]
---

## Context

Local HuntLane installations need provider choice for in-app AI and a way for a local assistant to tailor documents using HuntLane data.

## Options

Provider API keys support in-app generation with user-owned billing. MCP lets an assistant use its existing AI account to work with HuntLane data. Direct provider account sign-in requires a separate integration and provider-specific eligibility.

## Decision

Start with keys for OpenRouter, OpenAI, Gemini, and Anthropic. Ship the AI provider settings and a local MCP document workflow before considering direct provider account sign-in. The initial MCP workflow saves new documents. Users can review and edit drafts in HuntLane.

Connecting a provider requires the provider and its API key. HuntLane supplies a compatible default model. A connected user can change models separately when they need control over cost, speed, or output.

## Consequences

In-app AI uses the selected credential. MCP requires a revocable HuntLane credential and works independently of HuntLane's AI configuration. Local assistant clients retain their own inference settings and usage limits.
