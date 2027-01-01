# Releasing

Two channels come out of one workflow (`.github/workflows/pages.yml`):

```
main branch  ->  https://<host>/kanban_app/          production
beta branch  ->  https://<host>/kanban_app/beta/     test channel
```

Both redeploy on every push to either branch, always from the current branch
heads.

## One-time setup

1. *Settings → Pages → Source* = **GitHub Actions** (not "Deploy from a
   branch"), otherwise the deploy step fails while the legacy branch deploy
   keeps running.
2. Create the `beta` branch, then *Settings → Environments → github-pages →
   Deployment branches and tags* → add **`beta`**. The auto-created environment
   only permits the default branch; beta-triggered runs otherwise fail with a
   deploy job that has no steps at all.
3. Ordering trap until (2) is done: pushing `beta` right after `main` cancels
   the main-triggered run (concurrency) and then fails itself, so nothing
   deploys. Recover with an empty commit on `main`.

## Flow

1. Develop on a feature branch, or on `beta` directly for small things.
2. Run `npm test`, push to `beta`, test at `/beta/` against a real board, run
   the smoke checklist below.
3. Bump `APP_VERSION` in `js/version.js` and add a `CHANGELOG.md` section.
4. Push to `main` and `beta` in one command
   (`git push --atomic origin HEAD:main HEAD:beta`) and tag `vX.Y.Z`. A commit
   that is already live on beta needs a new commit on top first — see below.
   `--atomic` moves both branches or neither, so a rejected push cannot leave
   one channel behind.
5. Hotfixes: fix on `main`, then
   - if `beta` has nothing of its own under test:
     `git push --atomic origin main main:beta`;
   - if it has (the push above is then rejected as non-fast-forward): push
     `main` alone, then merge `main` into `beta` and push `beta`. The merge is
     a new commit, so it deploys normally; never force-push `beta` onto
     `main`'s commit.

   Mind the ordering trap above.

GitHub runs the pushed branch's copy of `pages.yml`, and every run builds both
channels. A push to a `beta` that predates a workflow change therefore
redeploys production with the old workflow — keep beta in step with main.

A commit deploys only once. The deploy action names each deployment after the
commit that triggered the run, and Pages answers a second deployment of the
same commit with "success" but keeps serving the first one's files. Pushing a
commit to `beta` after it went out from `main` (or the other way round) thus
changes nothing — the reason for the single `git push` above: the run that
survives the concurrency group builds both channels from the new heads. To
release a commit that is already live on beta, give `main` a commit of its own
(a `--no-ff` merge, the version bump, or `git commit --allow-empty`).

If a channel is stuck anyway (its deploy said "success" but the old version is
still served), push an empty commit to the branch that should change:
`git commit --allow-empty -m "Redeploy" && git push --atomic origin HEAD:main HEAD:beta`
for both, or just `HEAD:beta` when beta alone is behind.

## Cache busting

Pages serves every file with `Cache-Control: max-age=600`, and its CDN ignores
query strings (`app.js?v=2` gets whatever it has cached for `app.js`). With
fixed URLs, a browser could combine freshly fetched modules with cached ones of
the previous release for up to ten minutes after a deploy. When the release
changed what one module imports from another (0.3.0 did), the import fails and
the page stays blank — and reloading does not help while the cached module
counts as fresh.

So every deploy gets its own URLs (`pin_assets` in `pages.yml`): the workflow
copies the channel's `js/` and `css/` to `v/<commit>/` — the first 12
characters of that branch's commit hash — and points the two references in
`index.html` there:

```
<link rel="stylesheet" href="v/97093744e592/css/style.css">
<script type="module" src="v/97093744e592/js/app.js"></script>
```

The modules import each other by relative path, so they all load from that
folder, byte-identical to the repository. No browser and no CDN node has seen
those URLs before, so a new release always loads in one piece. Only
`index.html` keeps its URL; it decides which release a tab runs. Local
development is unaffected — the repository's `index.html` loads `js/app.js` and
`css/style.css` directly.

`tests/deploy.test.js` guards what this relies on:

- `index.html` loads the app as `src="js/app.js"` and `href="css/style.css"`.
  If it does not, the workflow fails instead of deploying an unpinned page.
- Modules import each other only by relative path, and all of them are reached
  from `js/app.js`. A file loaded by a page-relative URL (a worker, a `fetch` of
  a local file) would not be pinned.
- The stylesheet refers to nothing outside `css/`. A new asset folder has to be
  added to the `cp` in `pin_assets`.

The unpinned `js/` and `css/` are deployed as well, for tabs that still hold an
`index.html` from before pinning.

One gap remains. GitHub purges its CDN on every deploy, but a browser may keep
the previous release's `index.html` for up to ten minutes. That release's
folder is gone, so if some of its files have also dropped out of the browser
cache, the page stays blank until it is reloaded — a reload always fetches the
new `index.html`. Keeping earlier releases' folders would close the gap, but it
takes a deploy, a cached `index.html` and a partly expired cache at the same
moment, so that has not seemed worth it.

## Versioning

`js/version.js` holds both numbers:

- `APP_VERSION` — bump every release. At boot the app compares it with
  `kb:version` in localStorage and shows a one-time "what's new" toast linking
  to the changelog. No toast on a first-ever visit.
- `FORMAT_VERSION` — the on-disk data format, mirrored into `config.yml` as
  `format:`. Bump **only** on a breaking change to how files are read or
  written. An app that meets a board with a newer format shows a banner and
  refuses to save, so a stale cached client can never downgrade newer data.
  Keep it at 1 as long as humanly possible — additive changes do not need a
  bump.

## Compatibility contract

The files in user repositories are the public API.

- Only add **optional** keys; ignore unknown keys when parsing.
- Keep `serialize(parse(file))` byte-identical for files older versions wrote,
  otherwise every file looks modified and commits get noisy.
- Teach the three-way merge (`_mergeIntoDraft` in `js/store.js`) every new field
  the moment it is introduced, and add it to the `FIELDS` list. A field that
  holds a set (like `done_on`) must merge as a set — see `mergeSet` — or two
  people adding to it at once will overwrite each other.
- Never rename a card file: the filename is the card's stable id.

## Shared-origin caveat

`/kanban_app/` and `/kanban_app/beta/` share one origin and therefore one
`localStorage`. That is a feature — testers run beta against their real boards —
but every storage-shape change ships with a migration, and production must
tolerate whatever beta wrote. Additive only, validate on read.

The prefix `kb:` must stay unique among all apps served from the same Pages
domain (the planning tool uses `pt:`); two apps sharing a prefix corrupt each
other's state.

## Smoke checklist

Run against a real board (not only `?demo=1`):

- [ ] Lists view: cards appear in the right weekday columns; a repeating
      weekly card appears once, a daily one in all seven.
- [ ] Create a card from a weekday column and from a custom list — the
      "who are you?" popup appears both times and the author is stored.
- [ ] Date required: saving a card without a date and without "no date" is
      refused; ticking "no date" enables the list dropdown.
- [ ] Drag a card between two weekday columns (date shifts within its week) and
      onto a custom list (date is removed).
- [ ] Drag a column header — the new order survives a reload after saving.
- [ ] Tick a to-do as completed: struck through, sorted last, hidden by the
      filter switch.
- [ ] Tick a one-off appointment: it leaves board and calendar and is in the
      archive; *Undo* in the message and *Reactivate* in the archive each bring
      it back.
- [ ] Tick one date of a weekly appointment: only that date is in the archive,
      the calendar still shows all others. Delete it there: it does not come
      back as an open date. Empty the archive: the series is still there.
- [ ] Within a day, cards without a time come before those with one.
- [ ] Time picker, on a computer, an iPhone and an Android phone: an empty field
      opens at 00:00; closing it without choosing leaves the card without a
      time.
- [ ] Add a comment (popup appears), delete a comment.
- [ ] Calendar: month navigation, today highlight, ISO week numbers, client
      colors, only appointments unless the filter says otherwise.
- [ ] Filter / sort / search each change the board, and survive a reload
      (except the search term, which is intentionally not restored).
- [ ] Language switch relabels both views and the menus.
- [ ] Save: one commit, correct message; edit the same card from a second
      browser and save both — the merge notice appears and nothing is lost.
- [ ] Reload with unsaved changes: the draft is still there.
- [ ] Settings: rename an employee/client (references on cards follow), delete
      a list (its cards move to the first remaining one).
- [ ] Welcome screen with no board configured; invite link adds a board.
- [ ] Archive: archive a card from its editor (it leaves board *and* calendar),
      reactivate it from the Archive page (date, labels and comments intact),
      delete one permanently, empty the archive — the deletions show up as
      pending changes and commit correctly.
- [ ] Calendar: month / week / day switch, ‹ › steps by the right unit in each
      mode, "Today" returns, ISO week numbers stay correct across a year
      boundary.
- [ ] List colours: pick a swatch and a custom colour on both a weekday column
      and a custom list, clear it again; the colour survives save + reload.
- [ ] An overdue to-do is red, one due today is yellow; a completed one and an
      appointment are neither.
- [ ] Info card: date, time, repetition and urgency are gone, the list dropdown
      and *Pin to the top* are there; a pinned card sorts first in both sort
      directions. Switching a dated card to Info drops the date and shows the
      list dropdown; switching back offers the date fields again.
- [ ] End time: a card with *from 09:30 to 10:15* shows the span on the board
      and in week/day view, only the start in the month grid; an end before
      the start is refused; clearing the start clears the end.
- [ ] Repeating to-do: a daily one shows seven chips with seven different
      dates; ticking one ☐ ticks only that day (the editor does not open);
      next week's iterations start open. Open an iteration from the calendar —
      the note names that date and "Done on …" refers to it.
- [ ] Comments added from one iteration appear on every other iteration.
- [ ] Two browsers tick different days of the same series and both save —
      both ticks survive, no conflict notice.
- [ ] Dragging a weekly series to another weekday moves the series; dropping
      any series on a custom list is refused with a message.
- [ ] Notes: bold / italic / underline / strike / colour / heading / lists /
      quote / link / line via the bar (with the mouse — the selection must
      survive the click); "default colour" removes a colour; "clear formatting"
      removes bold & co. Save, reopen: identical. Open and save a card without
      touching the notes: no change to save.
- [ ] Paste from a web page and from Google Docs: lists and bold survive,
      fonts/sizes/foreign colours do not; pasted `**` and `<b>` stay text.
- [ ] Network tab: the stylesheet and every module load from the same
      `v/<commit>/` folder, named after the commit just pushed.
- [ ] Comment counts: a card with comments shows 💬 N on the board, in the
      calendar (all three modes) and in the archive.
- [ ] Info card: a new comment turns its count red; *Mark as read* asks who,
      shows "read by … · time", and the count turns neutral; *Mark all as read*
      appears with two or more unread; *Mark as unread* brings red back. A new
      comment on a to-do or an appointment never turns red.
- [ ] Clients: pick two in the editor, save — both chips on the card, banded
      left edge, two dots in the calendar, found under either one in the filter.
      Rename a client in the settings: every card follows. Open and save a card
      without touching it: nothing to save.
- [ ] Duplicate: asks who, opens "… (Copy)" with the same fields and files, no
      comments, open ticks; from the archive the copy is on the board.
- [ ] Files: attach a phone photo, a PDF and a text file, save, reload. 📎 3 on
      the card; the photo is upright and under about 1 MB; photo and PDF open,
      the text file is downloaded. Attach one while creating a card, too.
- [ ] Files: one over 10 MB is refused with a message. Remove a file, save: it
      is gone from `data/files/<card-id>/`; deleting the card removes the folder.
- [ ] Console clean.
