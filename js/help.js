// help.js — the "?" modal in the top bar. Usage instructions plus the complete
// setup guide for the data repository (GitHub-hosted or worked on locally).
// Keep in sync with README.md when features move.

import { openModal } from './ui.js';
import { lang, t } from './i18n.js';
import { APP_VERSION, CHANGELOG_URL } from './version.js';
import { LIMITS, PHOTO } from './files.js';

// the limits as the texts below quote them
const MB = 1048576;
const FILE_MAX = `${LIMITS.fileBytes / MB}&nbsp;MB`;
const PHOTO_MIN = `${PHOTO.leaveBelow / 1024}&nbsp;KB`;
const REPO_WARN = `${LIMITS.repoWarnBytes / MB}&nbsp;MB`;
const REPO_MAX = `${LIMITS.repoBytes / MB / 1024}&nbsp;GB`;

const EN = `
<section>
  <h3>What is this?</h3>
  <p>A kanban board whose cards are plain Markdown files in <b>your own git
  repository</b>. There is no server and no database: the page you are looking
  at is static, it talks to GitHub directly, and every <b>Save</b> is one commit
  in your data repository. The complete history of the board is therefore in
  <code>git log</code>, and you can read or edit the files without this app.</p>
  <p>One data repository = one board. The board button in the top bar switches
  between the boards you have connected.</p>
</section>

<section>
  <h3>The three pages</h3>
  <ul>
    <li><b>Lists</b> — the main view. The seven weekday columns are built in:
      a card with a delivery date automatically sits in the column of that
      weekday, whatever week the date is in. The columns to the right are your
      own lists and hold the cards <i>without</i> a date.</li>
    <li><b>Calendar</b> — switchable between <b>month</b>, <b>week</b> and
      <b>day</b>. The month grid has seven weekday columns and one row per
      calendar week (the ISO week number is in the left gutter); week and day
      give each date a tall column with room for the client name. ‹ and ›
      move by one month, week or day accordingly. By default only
      <i>appointments</i> appear here; the Filter menu can add info and to-do
      cards. Repeating cards show up on every occurrence. Double-click a day to
      create a card on it.</li>
    <li><b>Archive</b> — cards you have put aside and appointments that are
      done. See below.</li>
  </ul>
</section>

<section>
  <h3>Colour codes</h3>
  <ul>
    <li><b>Overdue to-dos are red, to-dos due today are yellow</b> — automatic,
      nothing to set, and judged per iteration of a repeating to-do. Completed to-dos are never coloured, and appointments are
      not either (their date is a fact, not a deadline).</li>
    <li><b>Every list can have a colour</b>: the ⋯ menu on a column header
      offers eight preset colours, a free colour picker, and "No colour". The
      colour appears as a bar above the heading and as a light wash behind the
      column, so a colour-coded board stays readable. The seven weekday columns
      can be coloured too.</li>
    <li>The <b>client colour</b> stays where it was: a stripe on the left edge
      of the card and a dot in the calendar. A card for several clients gets a
      stripe in bands of their colours and one dot each.</li>
  </ul>
</section>

<section>
  <h3>Cards</h3>
  <ul>
    <li><b>＋ Card</b> at the bottom of a column creates one. Because a board is
      usually shared, the app first asks <i>who you are</i> — that name is
      stored on the card and shown on it.</li>
    <li><b>Delivery date</b> is mandatory unless you tick <b>No date</b>. Only
      then can you pick one of your own lists from the dropdown.</li>
    <li>A dated card can also carry a <b>time</b> — a start, and optionally an
      end (<i>from 09:30 to 10:15</i>) — and a <b>repetition</b> (daily,
      weekdays, weekly, every two weeks, monthly, yearly), optionally with an
      end date. The calendar's week and day views show the full span, the
      month grid only the start. Within a day, cards without a time come first.
      The time picker starts at 00:00; for midnight itself, type it, or pick
      another time first and then go back.</li>
    <li><b>Notes</b> can be formatted with the bar above them: headings, bold,
      italic, underline, strikethrough, text colours, bulleted and numbered
      lists, quotes, links and dividing lines. <i>Default colour</i> removes a
      colour, the last button removes all formatting from the selection.
      Shortcuts: Ctrl/⌘+B, I, U and K (link). Pasted text keeps its basic
      formatting; fonts, sizes and foreign colours are left out.</li>
    <li>Three labels: the <b>category</b> (appointment / info / to-do — only
      appointments appear in the calendar), the <b>urgency</b> (must be today /
      can wait until tomorrow / no rush) and the <b>clients</b> — click as many
      as the card concerns. Clients are defined in the settings and each has a
      color; that color is what you see next to the card title in the
      calendar.</li>
    <li><b>Duplicate</b> in a card's editor makes a copy with " (Copy)" after
      the title: same category, dates, repetition, labels, list, notes and
      files. The comments stay with the original, ticks start open, and a copy made from
      the archive lands on the board. Like a new card it asks who you are, then
      opens the copy so you can adjust it. Edits made in the editor before
      clicking Duplicate are saved to the original first.</li>
    <li><b>Info cards are notes</b>: they have no date and no urgency at all.
      They live in one of your own lists and can be <b>pinned</b>, which keeps
      them at the top of that list no matter how the board is sorted. Switching
      a card to Info therefore removes its date; switching it back lets you set
      one again.</li>
    <li><b>To-dos and appointments</b> are ticked off with the <b>☐</b> right on
      the card — or in the editor. A ticked to-do stays where it is, struck
      through and sorted last; the Filter menu can hide it. A ticked
      appointment moves to the <b>archive</b>. The message that says so has an
      <i>Undo</i> button; later, <i>Reactivate</i> in the archive does the
      same.</li>
    <li>Drag a card to another column to move it. Dropping it on a weekday keeps
      it in its own week and only changes the weekday; dropping it on one of
      your own lists removes the date. A weekly or fortnightly series moves as a
      whole; other repetitions are changed in the card.</li>
    <li>Drag a column header sideways to reorder the columns.</li>
  </ul>
</section>

<section>
  <h3>Repeating cards</h3>
  <p>A repeating card is <b>one card</b> — one title, one set of notes, one
  comment thread for the whole series — with many <b>iterations</b>, each with
  its own date and its own tick.</p>
  <ul>
    <li>The weekday columns show the iterations of <b>the current week</b>: a
      daily to-do appears in all seven columns, each chip dated with its own day.
      A ticked to-do stays visible, struck through, until Sunday; a missed
      one stays red until Sunday. On Monday the new week starts fresh.</li>
    <li>A series with no iteration this week (every two weeks, monthly, not
      started yet) shows its next one; a series that has ended shows its last.</li>
    <li><b>Ticking an iteration ticks only that one.</b> Next week's iteration is
      open again, and so is yesterday's if nobody ticked it. Of a repeating
      <b>appointment</b>, only the ticked date moves to the archive; the series
      goes on, and its next date is on the board when its week begins.</li>
    <li>Opening a chip or a calendar entry opens the card <i>at that
      iteration</i>: a note at the top says which one, and the box reads
      <i>Done on …</i>. The date field there is the <b>first date of the
      series</b> — changing it moves the whole series.</li>
    <li>Comments, notes and files belong to the series: whatever iteration you
      open, you see the same ones.</li>
  </ul>
</section>

<section>
  <h3>Archive</h3>
  <p>Every card has an <b>Archive</b> button in its editor. Archiving takes the
  card off the board and out of the calendar without deleting anything — the
  file stays in the repository exactly as it was. For a repeating card the
  button reads <b>Archive series</b> and takes away all of its dates.
  Appointments get here by themselves when they are ticked off.</p>
  <ul>
    <li>The <b>Archive</b> page lists everything by the month it was due, newest
      first; cards without a date come last. A ticked date of an appointment
      series that is still running is an entry of its own.</li>
    <li><b>Reactivate</b> puts a card back exactly as it was — same date, same
      labels, same comments. Nothing has to be typed again because something was
      archived by mistake. A ticked date of a series becomes open again.</li>
    <li><b>Delete permanently</b> removes a single entry — of a running series
      only that one date. <b>Empty the archive</b> removes all of them at once,
      cards together with their comments and files; running series stay on the
      board. Both ask first. What they remove is still in the git history.</li>
    <li>The search box also searches the archive while you are on that page.</li>
  </ul>
</section>

<section>
  <h3>Comments</h3>
  <p>Open a card and write at the bottom. As with new cards the app asks who you
  are, and the name plus the time is shown on the comment. Every comment is its
  own small file, so two people commenting at the same time never conflict.</p>
  <ul>
    <li>Every card shows its number of comments on the board — <b>💬 3</b> —
      so you can see without opening it that something was written.</li>
    <li>On an <b>info card</b> a new comment is <b>unread</b>: the number turns
      red until someone marks the comment as read. Open the card, click
      <i>Mark as read</i> under the comment (or <i>Mark all as read</i> above
      them) and pick your name. That counts for the whole team; the comment then
      shows who marked it read and when. <i>Mark as unread</i> undoes it.</li>
  </ul>
</section>

<section>
  <h3>Files</h3>
  <p>Every card can hold files: open it and click <b>＋ Attach file</b>, or drop
  files onto the open card. <b>📎 2</b> on a card says how many it has.</p>
  <ul>
    <li>A file is uploaded as soon as you pick it. The others see it after the
      next <b>Save</b>, like every other change.</li>
    <li>Images and PDFs open in the browser, everything else is downloaded.</li>
    <li><b>Limits:</b> ${FILE_MAX} per file, ${LIMITS.perCard} files per card,
      ${LIMITS.perBoard.toLocaleString('en')} per board. Photos over ${PHOTO_MIN}
      are scaled down to at most ${PHOTO.maxEdge} pixels first — a photographed
      letter stays legible and usually takes well under 1&nbsp;MB. The original is
      not kept, so store it elsewhere if you need it in full size.</li>
    <li>Files do not slow the board down: it loads only the list of them, and a
      file itself when you open it.</li>
    <li>Whoever can open the board can open its files. And git keeps every
      version: a file you remove is gone from the card, but not from the history
      of the data repository.</li>
  </ul>
  <h4>When the data repository is full</h4>
  <p>Because of that history the data repository only ever grows. Attaching
  stops at <b>${REPO_MAX}</b>, room for some 2,000 photos; a warning appears from
  ${REPO_WARN}, and the settings show the current size. Everything else keeps
  working. To make room, move the board to a fresh repository, which leaves the
  old history behind:</p>
  <ol>
    <li>Ask everyone to save, then create a new, empty, <b>private</b> repository
      and copy the current state into it:
      <pre><code>git clone git@github.com:&lt;you&gt;/kanban_data.git
git clone git@github.com:&lt;you&gt;/kanban_data_2.git
cp -R kanban_data/data kanban_data_2/
cd kanban_data_2
git add -A &amp;&amp; git commit -m "Fresh start" &amp;&amp; git push origin HEAD:main</code></pre></li>
    <li>Create a token for it, add it as a board (see <i>Your data</i> below) and
      send everyone the new invite link. Keep the old repository as long as you
      may still need its history, or delete it.</li>
  </ol>
</section>

<section>
  <h3>Filter, Sort, Search</h3>
  <ul>
    <li><b>Filter</b> — show only certain categories, urgencies, clients (a card
      for several clients shows up under each of them) or
      authors, or only cards in a date range (today, this week, the next seven
      days, this month, overdue, without a date). Also hides completed to-dos
      and adds non-appointments to the calendar.</li>
    <li><b>Sort</b> — how the cards inside every column are ordered (by date,
      urgency, category, client, title or creation date). Sorting is automatic:
      cards cannot be dragged into a hand-made order.</li>
    <li><b>Search</b> — matches the title and the free text of a card; several
      words all have to appear.</li>
  </ul>
</section>

<section>
  <h3>Saving</h3>
  <p>Edits are kept in this browser as a draft — they survive reloads and closed
  tabs. <b>Save</b> writes all of them as one commit into the data repository.
  Before committing, the app pulls the newest state and merges it field by
  field, so two people (or two devices) working at the same time never overwrite
  each other. If both sides changed the same field, your version wins and a
  notice tells you which fields collided; the other value is still in the git
  history.</p>
</section>

<section>
  <h3 id="data">Your data — setting up the repository</h3>
  <p>The board needs a git repository it can reach over the network. A static
  web page cannot read a folder on your hard disk, so the repository has to be
  hosted — GitHub is what the app speaks.</p>
  <ol>
    <li>Create a repository for the data, e.g. <code>kanban_data</code>, and make
      it <b>private</b>. It may be completely empty — the first save initialises
      it.</li>
    <li>Create a <b>fine-grained personal access token</b>
      (GitHub → Settings → Developer settings → Personal access tokens →
      Fine-grained tokens): <i>Repository access</i> = only that one repository,
      <i>Permissions → Contents: Read and write</i>. Give it an expiry you are
      happy with; when it expires, paste a new one in the settings.</li>
    <li>In this app: board button → <b>＋ Add board…</b>, enter owner,
      repository and token. The connection is verified before it is added.</li>
  </ol>
  <p>The token is the login. Anyone who has it can read and write the whole
  board, so treat the <b>invite link</b> (settings → copy invite link, it
  contains the token) exactly like a password.</p>

  <h4>Working on the data locally as well</h4>
  <p>Nothing stops you from cloning the same repository onto your machine:</p>
  <pre><code>git clone git@github.com:&lt;you&gt;/kanban_data.git
cd kanban_data
# edit the Markdown files, then
git add -A &amp;&amp; git commit -m "notes" &amp;&amp; git push</code></pre>
  <p>The app pulls before every save and merges three-way, so hand-edits and app
  edits live together. The layout is <code>data/config.yml</code>,
  <code>data/cards/&lt;id&gt;.md</code>,
  <code>data/comments/&lt;card-id&gt;/&lt;id&gt;.md</code> and
  <code>data/files/&lt;card-id&gt;/&lt;name&gt;</code>; the data repository's
  own README documents every field.</p>

  <h4>Keeping the data entirely off GitHub</h4>
  <p>If the board must never leave your machines, you have two honest options:</p>
  <ul>
    <li>Host the repository on a server you control and teach the app to reach
      it. Today it speaks only <code>api.github.com</code>: a <b>GitHub
      Enterprise</b> instance needs one line changed (the API base URL in
      <code>js/github.js</code>), GitLab or Gitea need a small adapter.</li>
    <li>Use the repository purely by hand: keep it local (or on a NAS / a USB
      stick / your own git server), edit the Markdown files in an editor and
      synchronise with <code>git pull</code> / <code>git push</code>. You lose
      this interface, but the data format is designed to be read and written
      without it.</li>
  </ul>
  <p>A private GitHub repository is not public: only your token (and whoever you
  invite to the repository) can read it.</p>
</section>

<section>
  <h3>Several boards, several people</h3>
  <ul>
    <li>Add as many boards as you like — each is one data repository with its
      own token. Unsaved drafts are kept separately per board.</li>
    <li>To bring a colleague in, either add them as a collaborator on the data
      repository (they then make their own token), or send them the
      <b>invite link</b> from the settings, which sets everything up in their
      browser with one click.</li>
    <li>Everybody who may create cards must be listed under
      <b>Employees</b> in the settings — that is the list the "who are you?"
      popup offers.</li>
  </ul>
</section>
`;

const DE = `
<section>
  <h3>Was ist das?</h3>
  <p>Ein Kanban-Board, dessen Karten schlichte Markdown-Dateien in <b>deinem
  eigenen Git-Repository</b> sind. Es gibt keinen Server und keine Datenbank:
  diese Seite ist statisch, sie spricht direkt mit GitHub, und jedes
  <b>Speichern</b> ist ein Commit in deinem Daten-Repository. Die vollständige
  Historie des Boards steht damit im <code>git log</code>, und du kannst die
  Dateien auch ohne diese App lesen und bearbeiten.</p>
  <p>Ein Daten-Repository = ein Board. Über die Schaltfläche oben links
  wechselst du zwischen den verbundenen Boards.</p>
</section>

<section>
  <h3>Die drei Seiten</h3>
  <ul>
    <li><b>Listen</b> — die Hauptansicht. Die sieben Wochentagsspalten sind fest
      eingebaut: eine Karte mit Termindatum landet automatisch in der Spalte
      ihres Wochentags, egal in welcher Woche das Datum liegt. Die Spalten
      rechts davon sind deine eigenen Listen und enthalten die Karten
      <i>ohne</i> Datum.</li>
    <li><b>Kalender</b> — umschaltbar zwischen <b>Monat</b>, <b>Woche</b> und
      <b>Tag</b>. Das Monatsraster hat sieben Wochentagsspalten und eine Zeile
      pro Kalenderwoche (die KW steht links); Woche und Tag geben jedem Datum
      eine hohe Spalte mit Platz für die Namen der Klienten. ‹ und › springen
      entsprechend um einen Monat, eine Woche oder einen Tag. Standardmäßig
      werden hier nur <i>Termine</i> angezeigt; im Filter kannst du Info- und
      To-do-Karten dazunehmen. Wiederkehrende Karten erscheinen an jedem ihrer
      Termine. Doppelklick auf einen Tag legt dort eine Karte an.</li>
    <li><b>Archiv</b> — beiseitegelegte Karten und erledigte Termine. Siehe
      unten.</li>
  </ul>
</section>

<section>
  <h3>Farbcodes</h3>
  <ul>
    <li><b>Überfällige To-dos sind rot, heute fällige gelb</b> — automatisch,
      da ist nichts einzustellen, und bei wiederkehrenden To-dos für jede
      Wiederholung einzeln. Erledigte To-dos werden nie eingefärbt,
      Termine ebenfalls nicht (ihr Datum ist eine Tatsache, keine Frist).</li>
    <li><b>Jede Liste kann eine Farbe bekommen</b>: das ⋯-Menü an der
      Spaltenüberschrift bietet acht Farben, einen freien Farbwähler und
      „Keine Farbe“. Die Farbe erscheint als Balken über der Überschrift und
      als heller Hauch hinter der Spalte, damit ein farbcodiertes Board lesbar
      bleibt. Auch die sieben Wochentagsspalten lassen sich einfärben.</li>
    <li>Die <b>Farbe der Klienten</b> bleibt, wo sie war: als Streifen am
      linken Kartenrand und als Punkt im Kalender. Eine Karte für mehrere
      Klienten bekommt einen Streifen in den Farben aller und je einen
      Punkt.</li>
  </ul>
</section>

<section>
  <h3>Karten</h3>
  <ul>
    <li><b>＋ Karte</b> unten in einer Spalte legt eine an. Weil ein Board
      meistens geteilt wird, fragt die App zuerst, <i>wer du bist</i> — dieser
      Name wird auf der Karte gespeichert und dort angezeigt.</li>
    <li>Das <b>Termindatum</b> ist Pflicht, außer du kreuzt <b>Kein Datum</b>
      an. Nur dann kannst du im Auswahlmenü eine deiner eigenen Listen
      wählen.</li>
    <li>Eine Karte mit Datum kann zusätzlich eine <b>Uhrzeit</b> haben — einen
      Beginn und wahlweise ein Ende (<i>von 09:30 bis 10:15</i>) — sowie eine
      <b>Wiederholung</b> (täglich, werktags, wöchentlich, alle zwei Wochen,
      monatlich, jährlich), wahlweise mit Enddatum. Wochen- und Tagesansicht im
      Kalender zeigen die ganze Spanne, das Monatsraster nur den Beginn.
      Innerhalb eines Tages stehen Karten ohne Uhrzeit zuerst. Die Zeitauswahl
      beginnt bei 00:00; für Mitternacht selbst tippst du die Zeit ein oder
      wählst erst eine andere und gehst dann zurück.</li>
    <li><b>Notizen</b> lassen sich über die Leiste darüber formatieren:
      Überschriften, fett, kursiv, unterstrichen, durchgestrichen, Textfarben,
      Aufzählungen und nummerierte Listen, Zitate, Links und Trennlinien.
      <i>Standardfarbe</i> entfernt eine Farbe, die letzte Schaltfläche alle
      Formatierungen der Auswahl. Tastenkürzel: Strg/⌘+B, I, U und K (Link).
      Eingefügter Text behält seine Grundformatierung; Schriftarten, -größen und
      fremde Farben bleiben weg.</li>
    <li>Drei Labels: die <b>Kategorie</b> (Termin / Info / To-do — nur Termine
      erscheinen im Kalender), die <b>Dringlichkeit</b> (unbedingt heute /
      notfalls morgen / kein Stress) und die <b>Klienten</b> — klicke so viele
      an, wie die Karte betrifft. Klienten werden in den Einstellungen angelegt
      und haben je eine Farbe; genau diese Farbe steht im Kalender neben dem
      Kartentitel.</li>
    <li><b>Duplizieren</b> im Editor einer Karte legt eine Kopie an, deren Titel
      ein „ (Copy)“ angehängt bekommt: gleiche Kategorie, Termine, Wiederholung,
      Labels, Liste, Notizen und Dateien. Die Kommentare bleiben beim Original, Häkchen
      beginnen offen, und eine Kopie aus dem Archiv landet im Board. Wie bei
      einer neuen Karte fragt die App, wer du bist, und öffnet dann die Kopie,
      damit du sie anpassen kannst. Was du vor dem Duplizieren im Editor
      geändert hast, wird zuerst beim Original gespeichert.</li>
    <li><b>Info-Karten sind Notizen</b>: sie haben weder Datum noch
      Dringlichkeit. Sie liegen in einer deiner eigenen Listen und lassen sich
      <b>fixieren</b> — dann stehen sie immer oben in dieser Liste, egal wie
      sortiert wird. Eine Karte auf Info umzustellen entfernt deshalb ihr
      Datum; stellst du sie zurück, kannst du wieder eines setzen.</li>
    <li><b>To-dos und Termine</b> hakst du mit dem <b>☐</b> direkt auf der Karte
      ab — oder im Editor. Ein abgehaktes To-do bleibt, wo es ist, wird
      durchgestrichen und nach hinten sortiert; im Filter kannst du es
      ausblenden. Ein abgehakter Termin kommt ins <b>Archiv</b>. Die Meldung
      dazu hat eine Schaltfläche <i>Rückgängig</i>; später geht dasselbe im
      Archiv mit <i>Reaktivieren</i>.</li>
    <li>Ziehe eine Karte in eine andere Spalte, um sie zu verschieben. Auf einem
      Wochentag abgelegt bleibt sie in ihrer Woche und wechselt nur den Tag; auf
      einer deiner eigenen Listen abgelegt verliert sie das Datum. Eine
      wöchentliche oder 14-tägige Serie zieht als Ganzes um; andere
      Wiederholungen änderst du in der Karte.</li>
    <li>Ziehe eine Spaltenüberschrift zur Seite, um die Spalten umzuordnen.</li>
  </ul>
</section>

<section>
  <h3>Wiederkehrende Karten</h3>
  <p>Eine wiederkehrende Karte ist <b>eine Karte</b> — ein Titel, eine Notiz,
  ein Kommentarverlauf für die ganze Serie — mit vielen <b>Wiederholungen</b>,
  jede mit eigenem Datum und eigenem Häkchen.</p>
  <ul>
    <li>Die Wochentagsspalten zeigen die Wiederholungen der <b>aktuellen
      Woche</b>: ein tägliches To-do steht in allen sieben Spalten, jede Karte
      mit ihrem eigenen Datum. Ein abgehaktes To-do bleibt bis Sonntag
      durchgestrichen sichtbar, ein verpasstes bleibt bis Sonntag rot. Am
      Montag beginnt die neue Woche frisch.</li>
    <li>Eine Serie ohne Termin in dieser Woche (14-tägig, monatlich, noch nicht
      begonnen) zeigt ihren nächsten; eine beendete Serie ihren letzten.</li>
    <li><b>Abhaken gilt nur für diese eine Wiederholung.</b> Die der nächsten
      Woche ist wieder offen — und die von gestern auch, falls niemand sie
      abgehakt hat. Bei einem wiederkehrenden <b>Termin</b> kommt nur das
      abgehakte Datum ins Archiv; die Serie läuft weiter, und ihr nächster
      Termin steht im Board, sobald seine Woche beginnt.</li>
    <li>Ein Klick auf eine Karte oder einen Kalendereintrag öffnet die Karte
      <i>bei dieser Wiederholung</i>: oben steht, welche es ist, und das
      Kästchen heißt <i>Erledigt am …</i>. Das Datumsfeld ist dort der
      <b>erste Termin der Serie</b> — wer es ändert, verschiebt die ganze
      Serie.</li>
    <li>Kommentare, Notizen und Dateien gehören zur Serie: egal welche
      Wiederholung du öffnest, du siehst dieselben.</li>
  </ul>
</section>

<section>
  <h3>Archiv</h3>
  <p>Jede Karte hat in ihrem Editor eine Schaltfläche <b>Archivieren</b>. Damit
  verschwindet sie aus dem Board und aus dem Kalender, ohne dass etwas gelöscht
  wird — die Datei bleibt unverändert im Repository. Bei einer wiederkehrenden
  Karte heißt die Schaltfläche <b>Serie archivieren</b> und nimmt alle ihre
  Termine mit. Abgehakte Termine kommen von selbst hierher.</p>
  <ul>
    <li>Die Seite <b>Archiv</b> zeigt alles nach dem Monat, in dem es fällig war,
      neueste zuerst; Karten ohne Datum stehen am Ende. Ein abgehaktes Datum
      einer Terminserie, die noch läuft, ist ein eigener Eintrag.</li>
    <li><b>Reaktivieren</b> holt eine Karte genau so zurück, wie sie war —
      gleiches Datum, gleiche Labels, gleiche Kommentare. Nichts muss neu
      getippt werden, nur weil versehentlich archiviert wurde. Ein abgehaktes
      Datum einer Serie ist danach wieder offen.</li>
    <li><b>Endgültig löschen</b> entfernt einen einzelnen Eintrag — von einer
      laufenden Serie nur dieses eine Datum. <b>Archiv leeren</b> entfernt alle
      auf einmal, Karten samt Kommentaren und Dateien; laufende Serien bleiben
      im Board. Beide fragen vorher nach. Was sie entfernen, steht weiterhin in
      der Git-Historie.</li>
    <li>Die Suche durchsucht auch das Archiv, solange du auf dieser Seite
      bist.</li>
  </ul>
</section>

<section>
  <h3>Kommentare</h3>
  <p>Öffne eine Karte und schreibe unten. Wie beim Anlegen fragt die App, wer du
  bist; Name und Zeitpunkt stehen dann am Kommentar. Jeder Kommentar ist eine
  eigene kleine Datei — zwei Leute können also gleichzeitig kommentieren, ohne
  sich in die Quere zu kommen.</p>
  <ul>
    <li>Jede Karte zeigt im Board, wie viele Kommentare sie hat — <b>💬 3</b> —,
      ohne dass man sie öffnen muss.</li>
    <li>Auf einer <b>Info-Karte</b> ist ein neuer Kommentar <b>ungelesen</b>:
      die Zahl ist rot, bis jemand den Kommentar als gelesen markiert. Karte
      öffnen, unter dem Kommentar <i>Als gelesen markieren</i> klicken (oder
      oben <i>Alle als gelesen markieren</i>) und den eigenen Namen wählen. Das
      gilt für das ganze Team; am Kommentar steht dann, wer ihn wann als
      gelesen markiert hat. <i>Als ungelesen markieren</i> macht es
      rückgängig.</li>
  </ul>
</section>

<section>
  <h3>Dateien</h3>
  <p>Jede Karte kann Dateien aufnehmen: Karte öffnen und <b>＋ Datei anhängen</b>
  klicken, oder Dateien auf die geöffnete Karte ziehen. <b>📎 2</b> auf einer
  Karte zeigt, wie viele es sind.</p>
  <ul>
    <li>Eine Datei wird hochgeladen, sobald du sie auswählst. Die anderen sehen
      sie nach dem nächsten <b>Speichern</b>, wie jede andere Änderung.</li>
    <li>Bilder und PDFs öffnen sich im Browser, alles andere wird
      heruntergeladen.</li>
    <li><b>Grenzen:</b> ${FILE_MAX} pro Datei, ${LIMITS.perCard} Dateien pro
      Karte, ${LIMITS.perBoard.toLocaleString('de')} pro Board. Fotos über
      ${PHOTO_MIN} werden vorher auf höchstens ${PHOTO.maxEdge} Pixel verkleinert —
      ein abfotografierter Brief bleibt lesbar und braucht meist deutlich unter
      1&nbsp;MB. Das Original wird nicht aufbewahrt; brauchst du es in voller Größe,
      lege es woanders ab.</li>
    <li>Dateien machen das Board nicht langsamer: es lädt nur ihre Liste, die
      Datei selbst erst, wenn du sie öffnest.</li>
    <li>Wer das Board öffnen kann, kann auch seine Dateien öffnen. Und Git
      behält jede Fassung: eine entfernte Datei ist von der Karte verschwunden,
      aber nicht aus der Historie des Daten-Repositories.</li>
  </ul>
  <h4>Wenn das Daten-Repository voll ist</h4>
  <p>Wegen dieser Historie wächst das Daten-Repository immer nur. Bei
  <b>${REPO_MAX}</b> ist Schluss mit Anhängen, das reicht für etwa 2.000 Fotos; ab
  ${REPO_WARN} kommt eine Warnung, und die Einstellungen zeigen die aktuelle
  Größe. Alles andere funktioniert weiter. Platz schafft ein Umzug in ein
  frisches Repository, der die alte Historie zurücklässt:</p>
  <ol>
    <li>Alle speichern lassen, dann ein neues, leeres, <b>privates</b> Repository
      anlegen und den aktuellen Stand hineinkopieren:
      <pre><code>git clone git@github.com:&lt;du&gt;/kanban_data.git
git clone git@github.com:&lt;du&gt;/kanban_data_2.git
cp -R kanban_data/data kanban_data_2/
cd kanban_data_2
git add -A &amp;&amp; git commit -m "Neuanfang" &amp;&amp; git push origin HEAD:main</code></pre></li>
    <li>Ein Token dafür erstellen, es als Board hinzufügen (siehe unten <i>Deine
      Daten</i>) und allen den neuen Einladungslink schicken. Das alte Repository
      behältst du, solange du seine Historie noch brauchst, oder löschst es.</li>
  </ol>
</section>

<section>
  <h3>Filter, Sortierung, Suche</h3>
  <ul>
    <li><b>Filter</b> — nur bestimmte Kategorien, Dringlichkeiten, Klienten
      (eine Karte für mehrere Klienten erscheint bei jedem davon) oder
      Ersteller zeigen, oder nur Karten in einem Zeitraum (heute, diese Woche,
      nächste sieben Tage, dieser Monat, überfällig, ohne Datum). Blendet
      außerdem erledigte To-dos aus und nimmt Nicht-Termine in den Kalender
      auf.</li>
    <li><b>Sortierung</b> — wie die Karten innerhalb jeder Spalte geordnet sind
      (nach Datum, Dringlichkeit, Kategorie, Klient, Titel oder Erstelldatum).
      Die Sortierung ist automatisch: Karten lassen sich nicht in eine
      Wunschreihenfolge ziehen.</li>
    <li><b>Suche</b> — durchsucht Titel und Freitext einer Karte; mehrere Wörter
      müssen alle vorkommen.</li>
  </ul>
</section>

<section>
  <h3>Speichern</h3>
  <p>Änderungen liegen als Entwurf in diesem Browser — sie überleben Neuladen
  und geschlossene Tabs. <b>Speichern</b> schreibt sie alle als einen Commit ins
  Daten-Repository. Vorher holt die App den neuesten Stand und führt ihn Feld
  für Feld zusammen, damit zwei Personen (oder zwei Geräte) sich nicht
  gegenseitig überschreiben. Haben beide Seiten dasselbe Feld geändert, gewinnt
  deine Fassung, und ein Hinweis nennt die betroffenen Felder; der andere Wert
  steht weiterhin in der Git-Historie.</p>
</section>

<section>
  <h3 id="data">Deine Daten — das Repository einrichten</h3>
  <p>Das Board braucht ein Git-Repository, das es über das Netz erreichen kann.
  Eine statische Webseite kann keinen Ordner auf deiner Festplatte lesen, das
  Repository muss also gehostet sein — die App spricht GitHub.</p>
  <ol>
    <li>Ein Repository für die Daten anlegen, z. B. <code>kanban_data</code>, und
      auf <b>privat</b> stellen. Es darf völlig leer sein — der erste
      Speichervorgang richtet es ein.</li>
    <li>Ein <b>fine-grained Personal Access Token</b> erstellen
      (GitHub → Settings → Developer settings → Personal access tokens →
      Fine-grained tokens): <i>Repository access</i> = nur dieses eine
      Repository, <i>Permissions → Contents: Read and write</i>. Läuft es ab,
      trägst du in den Einstellungen einfach ein neues ein.</li>
    <li>In dieser App: Board-Schaltfläche → <b>＋ Board hinzufügen…</b>,
      Benutzer, Repository und Token eintragen. Die Verbindung wird geprüft,
      bevor sie gespeichert wird.</li>
  </ol>
  <p>Das Token ist die Anmeldung. Wer es hat, kann das ganze Board lesen und
  schreiben — behandle deshalb auch den <b>Einladungslink</b> (Einstellungen →
  Einladungslink kopieren, er enthält das Token) wie ein Passwort.</p>

  <h4>Zusätzlich lokal mit den Daten arbeiten</h4>
  <p>Nichts hindert dich daran, dasselbe Repository lokal zu klonen:</p>
  <pre><code>git clone git@github.com:&lt;du&gt;/kanban_data.git
cd kanban_data
# Markdown-Dateien bearbeiten, dann
git add -A &amp;&amp; git commit -m "Notizen" &amp;&amp; git push</code></pre>
  <p>Die App holt vor jedem Speichern den aktuellen Stand und führt ihn
  dreifach zusammen, Handarbeit und App-Änderungen vertragen sich also. Der
  Aufbau ist <code>data/config.yml</code>,
  <code>data/cards/&lt;id&gt;.md</code>,
  <code>data/comments/&lt;karten-id&gt;/&lt;id&gt;.md</code> und
  <code>data/files/&lt;karten-id&gt;/&lt;name&gt;</code>; die README des
  Daten-Repositories beschreibt jedes Feld.</p>

  <h4>Die Daten ganz von GitHub fernhalten</h4>
  <p>Wenn das Board deine Rechner nie verlassen soll, gibt es zwei ehrliche
  Möglichkeiten:</p>
  <ul>
    <li>Das Repository auf einem eigenen Server hosten und der App beibringen,
      ihn zu erreichen. Zurzeit spricht sie nur <code>api.github.com</code>:
      für eine <b>GitHub-Enterprise</b>-Instanz ist eine Zeile zu ändern (die
      API-Adresse in <code>js/github.js</code>), GitLab oder Gitea brauchen
      einen kleinen Adapter.</li>
    <li>Das Repository rein von Hand benutzen: lokal halten (oder auf einem NAS,
      einem USB-Stick, einem eigenen Git-Server), die Markdown-Dateien im Editor
      bearbeiten und mit <code>git pull</code> / <code>git push</code>
      abgleichen. Diese Oberfläche entfällt dann, aber das Datenformat ist
      genau dafür gemacht, auch ohne sie lesbar zu sein.</li>
  </ul>
  <p>Ein privates GitHub-Repository ist nicht öffentlich: nur dein Token (und
  wen du im Repository einlädst) kann es lesen.</p>
</section>

<section>
  <h3>Mehrere Boards, mehrere Personen</h3>
  <ul>
    <li>Du kannst beliebig viele Boards hinzufügen — jedes ist ein
      Daten-Repository mit eigenem Token. Ungespeicherte Entwürfe werden pro
      Board getrennt aufbewahrt.</li>
    <li>Um jemanden dazuzuholen: entweder als Collaborator im Daten-Repository
      eintragen (die Person erstellt dann ihr eigenes Token), oder ihr den
      <b>Einladungslink</b> aus den Einstellungen schicken, der alles mit einem
      Klick einrichtet.</li>
    <li>Alle, die Karten anlegen dürfen, müssen in den Einstellungen unter
      <b>Mitarbeiter</b> stehen — das ist die Liste, die das „Wer bist du?“-
      Fenster anbietet.</li>
  </ul>
</section>
`;

export function openHelp() {
  return openModal({
    title: t('help.title'),
    size: 'wide',
    body: `<div class="help">
      ${lang() === 'de' ? DE : EN}
      <p class="muted help-version">v${APP_VERSION} ·
        <a href="${CHANGELOG_URL}" target="_blank" rel="noopener">${t('settings.changelog')} ↗</a></p>
    </div>`,
  });
}

export function initHelp() {
  document.getElementById('help-btn').addEventListener('click', () => openHelp());
}
