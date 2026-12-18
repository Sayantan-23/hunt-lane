---
id: d-0hbl5e
title: Copy the local PostgreSQL database to HuntLane
status: accepted
date: 2026-12-03
created: 2026-12-03T17:41:38Z
updated: 2026-12-03T17:41:38Z
---

## Context

The existing local database contains user data. Fresh installs should use the HuntLane database name.

## Decision

Back up the source before cloning it in the same PostgreSQL cluster. Pause application writes during the copy and verify the destination before switching the app.

## Consequences

The original database remains a rollback point at cutover. New writes go to the HuntLane database.
