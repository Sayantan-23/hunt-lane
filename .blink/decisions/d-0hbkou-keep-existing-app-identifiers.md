---
id: d-0hbkou
title: Preserve existing app identifiers when adopting HuntLane
status: superseded
date: 2026-12-03
created: 2026-12-03T17:31:42Z
updated: 2026-12-03T17:55:54Z
---

## Context

The project is adopting HuntLane as its display name. Existing installations and development environments use identifiers based on the previous name.

## Decision

Update display names while preserving domains, deep links, app IDs, storage keys, and infrastructure identifiers.

## Consequences

Existing installations can retain their data and continue using configured links.
