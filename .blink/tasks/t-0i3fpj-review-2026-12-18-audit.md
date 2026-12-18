---
id: t-0i3fpj
title: Review the 2026-12-18 site audit and plan the fixes
status: backlog
created: 2026-12-18T18:36:55Z
updated: 2026-12-18T18:36:55Z
estimate: S
tags: [audit, backend, frontend, landing, extension]
---

A read-only audit on 2026-12-18 covered the backend (security and logic),
the app frontend, the landing page (against the portfolio) and the Chrome
extension. Findings, evidence and a fix order per area are in
`docs/audits/2026-12-18/` (`backend.md`, `app-frontend.md`, `landing.md`,
`extension.md`).

Go through each file, confirm or drop findings, settle the open product
questions (ghost alerts on REJECTED/OFFER jobs, delete-cascade consistency,
how closely the landing follows the portfolio's look), then turn the agreed
items into grouped tasks. The "Disable AI is one-way" finding is already
`t-0i3fhd`.
