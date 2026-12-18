---
id: d-0hblt6
title: Use HuntLane identifiers for new mobile builds
status: accepted
date: 2026-12-03
created: 2026-12-03T17:55:54Z
updated: 2026-12-03T17:55:54Z
supersedes: [d-0hbkou]
---

## Context

The rename includes the native app identity, deep links, and local storage keys.

## Decision

Use the HuntLane package, bundle identifier, URL scheme, and storage keys for future builds.

## Consequences

The new build has a separate native app identity. Users sign in again and can access their existing server data. Device-local settings start fresh. Provision push and app-store credentials for the new identifier before distributing a new build.
