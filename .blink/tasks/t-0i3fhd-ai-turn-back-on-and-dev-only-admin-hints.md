---
id: t-0i3fhd
title: Let users turn server AI back on; show admin hints in development only
status: done
milestone: m-0hbk57
created: 2026-12-18T18:32:01Z
updated: 2026-12-18T18:38:34Z
estimate: S
tags: [ai, settings, backend, frontend]
---

"Disable AI" writes an empty provider row that opts the user out of the
server Gemini key, and nothing reverses it: without personal keys enabled the
user has no way back. Add an endpoint that clears the opt-out and a "Turn AI
back on" action in settings. The "For administrators" env-var hints in
settings are shown in every environment; restrict them to development.
