# App frontend audit — 2026-12-18

Read-only UI/UX audit of the authenticated app (`/app/*`): a code pass for divergent patterns, plus a browser pass at 1440 and 390 in light and dark (61 screenshots, kept outside the repo). Settings findings are against the redesign that was in progress at the time.

## Fix order

1. **Broken behaviour:** H1 drawer hangs on a missing job · H4 silent mutation failures · H6 board hydration errors (`useId` on `DndContext`) · H5 dark-mode destructive colour.
2. **H2 "Disable AI" is one-way:** already tracked and in progress as `t-0i3fhd`.
3. **H3 jobs can't be edited** after creation: a small feature, since `useUpdateJob` already exists.
4. **Consistency (CLAUDE.md "one pattern per concern"):** extract one empty state (M3), one destructive button (M4), one sheet header/footer (M5), one unsaved-changes guard (M6), one save-feedback pattern (M7), then migrate every page.
5. **The remaining MEDIUM items, then LOW.**

---

## HuntLane /app UI/UX audit (read-only)

Date: 2026-12-18. Scope: `frontend-next` authenticated app (`/app/*`).
Method: (A) code pass over list pages, sheets, drawers, editors and ui primitives; (B) browser pass with playwright-cli session `uiaudit` at 1440x900 and 390x844, light and dark, first on an empty account and then with data (6 jobs, 1 answer, 1 persona created through the app's own API).
Login note: `demo@huntlane.test / demo1234` returned 401 (the DB is not seeded). I registered a throwaway account (`uiaudit-*@example.test`) and did not touch the DB directly.
Screenshots were taken during the audit and are not kept in the repo.
Findings in `components/settings/*` and `ui/status-pill.tsx` are marked **[WIP]** where they come from the uncommitted settings redesign.

---

### HIGH (broken or wrong)

#### H1. Job drawer hangs on "Loading…" for a missing or invalid job, with no way to close it except Esc
- Page: `/app/jobs?job=<deleted-or-bad-id>`. Confirmed in the browser: the dialog stayed on "Loading…" for 8s and more, and it contained **zero buttons**.
- `components/jobs/job-drawer.tsx:18,30-33`: `isLoading || !job` renders "Loading…" forever when the query errors (404, or 400 for a non-uuid). `hideClose` removes the sheet's X, and the only close control lives in the loaded header.
- This hits every stale link to a deleted job: notifications, ⌘K results, a back-button press after a delete.
- Fix: branch on `isError`/404 to show a "Job not found" body with a close button (mirror `cover-letter-not-found.tsx`), and keep a close control in the loading state.

#### H2. "Disable AI" locks a user out of AI with no way back
- Page: `/app/settings`, AI provider. Committed code (`ai-provider-section.tsx:144,176` at HEAD), also present in the WIP.
- When `source='instance'` and `configurable=false`, every user sees a "Disable AI" button. `DELETE /api/ai/connection` sets that user to `source:'none'`, so `/api/ai/status` returns `enabled:false`. Verified on the throwaway account.
- After that, the section only says "This installation uses a shared server key. Adding your own key isn't enabled here." with status **Off**. There is no "Turn AI back on" control, and the copy contradicts the status.
- The Personas page notice then links to `/settings#ai-provider`, which is a dead end.
- Fix: offer a "Turn AI back on" action that clears the per-user opt-out when `source==='none' && !configurable && instanceKeyAvailable`, or hide Disable for instance keys.

#### H3. A job's title, company, location, salary and URL cannot be edited after creation
- Page: job drawer. `components/jobs/job-details.tsx:80-140` exposes only Status and Notes. `useUpdateJob` exists and the backend accepts the fields, but there is no UI for them.
- A typo made in Add job, or a wrong scrape, is permanent unless the user deletes the job, which also deletes its timeline, reminders and letters.
- Fix: add an "Edit details" mode to the drawer header reusing `manual-job-form.tsx` fields.

#### H4. Mutation failures in the job drawer are silent
- `job-details.tsx`: the status change and Save notes ignore `update.error`.
- `reminders-section.tsx:14-25` and `outreach-section.tsx:49-60` never render create, update or delete errors.
- `outreach-section.tsx:55-59` closes the edit form before the mutation settles, so a failed edit loses the user's input.
- `persona-card.tsx:27`: `del.error` is never shown.
- Fix: render `MutationErrorAlert` for these, and close outreach edit in `onSuccess`.

#### H5. Dark-mode destructive colour is darker than light mode, so contrast is too low
- `styles/app/theme.css:47`: dark `--destructive: oklch(0.5 0.2 25)`, against light `0.6`, on a `0.18` background. That gives roughly 3:1, below AA for the small text it is used on.
- Seen in the browser on the REJECTED chip in the job list and board, the "Disable AI" button, and `MutationErrorAlert` text (`bg-destructive/10 text-destructive`).
- Fix: raise dark `--destructive` to about `oklch(0.68 0.19 25)` (or add a `--destructive-text` token) and check for ≥4.5:1.

#### H6. Hydration mismatch on every Board load (console errors)
- `/app/jobs?view=board` logs 2× "A tree hydrated but some attributes … didn't match": `aria-describedby="DndDescribedBy-0"` on the server against `-5` on the client. The Next dev overlay shows "1–2 issues".
- `components/kanban/kanban-board.tsx:108`: `<DndContext>` has no stable `id`.
- Fix: `const id = useId()` and pass `<DndContext id={id} …>`.

---

### MEDIUM (inconsistent or confusing UX)

#### M1. Answers search with no matches says "No saved answers yet"
- `/app/answers`: typing "zzzz" with 1 saved answer shows "No saved answers yet…" (verified).
- `components/answers/answer-list.tsx:13-19,26` has no filtered variant; jobs has one (`job-list.tsx` `EmptyState filtered`).
- Fix: pass `filtered` and show "No answers match '…'" with a Clear action.

#### M2. Grammar bug: "generate a answer"
- `/app/answers` shows "Create a persona first, then come back to generate a answer."
- `no-personas-hint.tsx:8` hard-codes "a {noun}", and `answers-index.tsx:103` passes `noun="answer"`.
- Fix: take an article prop, or phrase it as "to generate answers".
- The hint is also misleading on Answers, because manual answers need no persona; only Generate does.

#### M3. Four empty-state styles for one concern (violates "one empty-state style")
- (a) A centred serif title plus a muted sub-line: `job-list.tsx:~100`, `persona-list.tsx:12-18`, `timeline-feed.tsx:35-50` (the timeline one also has a CTA link).
- (b) A single centred serif sentence: `answer-list.tsx:13-19`.
- (c) Left-aligned small muted text: `document-list.tsx:17-19` (cover letters, résumés).
- (d) "You're all caught up." in notifications.
- Jobs, the home page, has no CTA in its empty state while Timeline has one.
- Fix: extract `components/ui/empty-state.tsx` (title, body, optional action) and migrate all of them.

#### M4. Delete buttons come in five visual variants
- Solid `destructive`: `job-details.tsx:72`.
- `softDestructive`: `outreach-item.tsx:69`.
- `ghost` with a hand-copied `hover:bg-destructive/10 hover:text-destructive`: `document-list-row.tsx:73-77`, `answer-list-row.tsx:73-77`, `cover-letter-editor-view.tsx:65-69`.
- Plain `ghost`: `reminder-item.tsx:56`.
- A raw `<button>` with the same classes: `persona-card.tsx:45-61`.
- Fix: add a `ghostDestructive` Button variant (or an IconButton tone) and use it for every row-level delete.

#### M5. Sheet and drawer chrome differs on each surface
- Titles:
  - Serif `text-2xl`: `answer-drawer.tsx:44`.
  - Sans `text-lg font-semibold`: `new-cover-letter-sheet.tsx:40`, `create-persona-sheet.tsx:115`, `edit-persona-sheet.tsx:126`.
  - Sans bold in a bordered header: `job-drawer.tsx`.
- Footers:
  - Sticky Cancel/Save on personas.
  - An inline Save at the bottom of the answer sheet.
  - The Generate button inside a bordered card inside the sheet on the cover-letter sheet.
  - A sticky footer holding only "Delete job" on the job drawer.
- The cover-letter sheet's X sits at the extreme corner, unlike the others (`cl-new-light-1440.png`).
- Fix: a `SheetHeader/SheetFooter` pair in `ui/sheet.tsx`, with one title style and one sticky footer.

#### M6. Unsaved-changes protection is inconsistent
- The persona sheets guard dismiss (`create-persona-sheet.tsx:113` `guardDismiss`).
- The answer sheet does not: Esc or a backdrop click discards a typed answer (`answer-drawer.tsx:71`).
- The job notes textarea, the résumé editor (`resume-workspace.tsx:177`), the cover-letter editor (`cover-letter-editor-view.tsx:137`) and the profile do not warn on navigation either.
- Fix: one `useUnsavedGuard` hook, applied to all editors and sheets.

#### M7. Save feedback is inconsistent and sometimes stale
- Profile shows "Saved" (`profile-workspace.tsx:49`) and keeps showing it after further edits, because `isSuccess` stays true until the next mutate.
- Résumé and cover-letter "Save edits" give no success feedback at all, and are enabled even with no changes.
- Fix: a shared dirty-aware save button that shows "Saved" until the draft changes.

#### M8. The Kanban board hides half its columns at 1440px
- The board scroller is 1788px wide inside a 920px column (measured). Offer, Rejected and Archived are off-screen at desktop width while about 270px of viewport sits empty on the right. The only hint is a clipped "Of" column.
- `jobs-workspace.tsx:105` wraps the board in `jv-content-col`.
- Fix: let the board break out of the 1240px frame (full-bleed), or narrow the columns so 6 fit, plus an edge fade or scroll affordance.

#### M9. Timeline copy is stale and leaks raw enums
- It shows "Job added to vault" and "Added to REJECTED column" (`backend-express/src/modules/jobs/jobs.service.ts:63-64`).
- "vault" is the pre-rename JobVault wording. The raw enum shows up in the timeline page and the drawer timeline, while the drawer's Status select says "Rejected".
- Fix: "Job added to HuntLane" (or "Job added") and `STATUS label`, in sentence case.

#### M10. Page header action placement and size drift
- Cover letters uses `size="sm"` for its primary action (`cover-letters-index.tsx:203` and the editor's `:137`). Jobs, Answers, Personas and Profile use the default size.
- At 390px:
  - Answers puts its search and + on their own row.
  - Cover letters and Personas float the + to the right, centred on the description.
  - Profile's Save wraps onto a lone right-aligned row under the description (`empty-*-390.png`).
- Fix: one size for header primary actions, and a consistent mobile placement (for example always top-right next to the title).

#### M11. Search exists on Jobs and Answers but not on Cover letters, Résumés or Personas
- Library lists have no filter, and they are also unpaginated: `useAllCoverLetters`, `useResumes` and `useAnswers` load everything.
- Fix: reuse `SearchInput` in the `PageHeading` actions of every list page, and add `JobsPagination` (already shared with timeline) once lists grow.

#### M12. The "no persona" gate differs per page
- Answers and Résumés show `NoPersonasHint` above the list. Cover letters shows nothing on the page; the gate lives only inside the New sheet. Personas uses a hand-rolled identical callout (`personas-workspace.tsx:79-83`).
- Fix: one `Callout` ui component, used consistently.

#### M13. Drawer section headings use two styles
- "Outreach" and "Reminders" are `text-sm font-semibold` (`reminders-section.tsx:24`, `outreach-section.tsx:64`).
- "SNAPSHOT" and "TIMELINE" are uppercase tracking labels (`job-snapshot.tsx:8`, `timeline/timeline-section.tsx:12`).
- Fix: pick one style.

#### M14. Floating search and bell icons overlay scrolled content on desktop
- `/app/settings` scrolled: section text passes under the transparent top-right IconButtons (`settings-1440-lower.png`).
- Fix: give the cluster a background or blur, or reserve its gutter.

---

### LOW (polish)

- **L1.** `/favicon.ico` 404s on every page (console error). Add `app/icon.*` or a favicon.
- **L2.** A socket.io WebSocket warning ("closed before the connection is established") appears on every load. This is likely the dev StrictMode double-mount or the known WS-upgrade proxy gap (deferred task); check that real-time actually connects.
- **L3.** Raw `<button>`s without the focus ring that `Button` has (`focus-visible:ring-2`): `persona-card.tsx:45-61`, `search-input.tsx:83`, `chip-input.tsx`, `jobs-list-controls.tsx`, `notification-item.tsx`, `ui/icon-button.tsx` and others. There is no global focus style in `styles/app/theme.css`. Add `focus-visible:ring-2 ring-ring` to IconButton and use primitives.
- **L4.** Dark `--hairline` (0.30) is lighter than `--border` (0.27) at `theme.css:50-51`, so hairlines read stronger than borders in dark mode, the inverse of light. Swap them.
- **L5.** Profile validation alert is hand-rolled (`profile-workspace.tsx:57-71`, `px-4 py-3`) next to `MutationErrorAlert` (`px-3 py-2`). Reuse it.
- **L6.** `cover-letter-not-found.tsx:14` uses `h1 text-lg font-semibold` instead of `PageHeading`.
- **L7.** URL state for the "new" sheets is inconsistent: Answers `?new`, Cover letters `?new=1`, Personas uses local state (no deep link). `cover-letters-index.tsx:151-152` push and close drop any other params.
- **L8.** Personas description "1 / 5 role-focused backgrounds" reads awkwardly; "1 of 5 personas" is clearer.
- **L9.** Ghost meter shows a green "0d" on Offer and Rejected jobs (list and board), where it has no meaning for closed outcomes. Hide it for terminal statuses.
- **L10.** The reminder "When" field is an unstyled native `datetime-local` (shows mm/dd/yyyy) while the profile uses the custom `month-year-picker`.
- **L11.** The cover-letters description "For tracked jobs or pasted descriptions" has no full stop and is a fragment; the other pages use full sentences.
- **L12.** PDF link colours differ between documents: résumé `#0645AD` (`resume-document.tsx:16`), cover letter `#3b3f9c` (`cover-letter-document.tsx:10`).
- **L13.** **[WIP]** Settings: the "Notifications" group holds one card, now titled "In-app notifications", so the group label duplicates it. The Account card's copy says the name and email "come from your master profile", which is worth verifying, since the email is the login identity. Otherwise the WIP layout reads cleanly at both widths and its revoke actions all go through `useConfirm`.
- **L14.** The job drawer footer holds only a solid red "Delete job", the most prominent control in the drawer. A ghost or soft destructive style, or tucking it into an overflow menu, would de-emphasise it.

### What is consistent (no action)
- Every page uses `AppPage` + `PageHeading`. Header typography and column width match across all pages at 1440px.
- Every entity delete and revoke goes through `useConfirm`/`ConfirmDialog`. There are no `window.confirm` calls.
- There is one pagination component (`JobsPagination`, shared by Jobs and Timeline) and one `SearchInput`.
- No hard-coded Tailwind palette colours outside `ui/avatar.tsx` (which has dark variants) and the PDF documents.
- No horizontal page overflow on any page at 1440 or 390.
- ⌘K palette and notifications popover work; mobile speed-dial nav works.
