---
id: d-0hblhd
title: Configure HuntLane web destinations
status: accepted
date: 2026-12-03
created: 2026-12-03T17:48:49Z
updated: 2026-12-03T17:48:49Z
---

## Context

The mobile app had hard-coded destinations on a legacy domain. The repository has no configured public homepage for HuntLane.

## Decision

Use one mobile web origin with a local development default and a deployment override. Render contact mail links only when the deployment configures a support email.

## Consequences

Local links reach the running web app. A hosted deployment supplies its own web origin and contact address.
