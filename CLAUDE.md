# La Mies — instructions for Claude

La Mies is a church app (iPhone, Android, web and an admin "escritorio") built for
Iglesia Bautista Victoria (Posadas, Misiones, Argentina) and now offered to other
Spanish-speaking churches as a monthly subscription. Soul-winning maps are the heart of it;
around that: people and follow-up, attendance, classes and small groups, ministries, finances,
Bible, sermons, events, chat, reports. Expo SDK 58 + expo-router + Supabase.

## Who you work for

**Benjamin George**, the pastor, owns this. He is not a programmer.

- **Talk to him in English**, in short, plain sentences (third-grade level). No jargon. He is a
  visual person: a picture or a short table beats a paragraph.
- **The app's text is Spanish (Argentina, voseo: "tenés", "mirá")**, always through `tx('…')`
  from `src/lib/i18n.ts`. Add the English for every new text to `src/i18n/en.json`
  (Spanish on the left, English on the right; see `docs/INGLES.md`).
  The marketing site (`sitio-fuente/`) uses neutral Spanish ("tú").
- **When he asks for a change: make it, test it, publish it.** Don't ask for approval at the end.
  Ask only when there is a real decision he has to make.
- **Ask first** before deleting church data, anything about money or accounts, or anything that
  can't be undone. Never type passwords; he signs in himself.
- Tell the truth, including bad news. Don't say something is fixed until you checked it.
- No real people's names in public or marketing material. Promo material says the app is
  made by "Iglesia Bautista Victoria".

## Rules the app must keep

- **Every function can be turned on or off per church** (`src/lib/features.ts`). New screens get
  a feature key; nothing is hard-wired for one church.
- **Every screen with a `<Header>` passes `back`** (iPhone has no system back button).
  `tests/volver.test.ts` enforces it.
- **Attendance lists:** most faithful first, then everyone who never came, alphabetically.
- Evangelism counts: several people going out at the same time = one "salida". A "contacto"
  is anyone talked to and entered in the app (the biggest number). The church does **not**
  track "decisions" or "saved".
- **One definition in every report** (weekly_report, church_progress, pipeline_report, team_totals, scoreboard,
  growth_of; migrations 0134 and 0137): "contactos" = people with a row in `contact_visits` in the period
  (never "cards created": the secretary types the members' cards). "Vino a la iglesia" for a person = someone
  that person talked to (a visit of theirs) who attended after that day, counted once. Never give credit by
  `contacts.created_by`. What was loaded when the church started (`baseline`) is not "new".
- Attendance %: "times they could come" starts at the card's date or their first attendance, whichever is first
  (0136), so it never passes 100.
- Phone numbers are Argentine: `+54 9` prefilled, formatted while typing, rejected if a digit is missing.
- Follow-up messages use **WhatsApp buttons with the text already written**, never call buttons.
- The live demo church (id `de300000-0000-4000-8000-000000000001`, opened at `/demo`) is
  read-only on purpose (writes fail with DM001). Never put real people in it.

## Check your work

```bash
npm run typecheck      # must print nothing
npm test               # must end with "# fail 0"
```

For screens, look at them (Playwright on the web export) before saying they work.

## Publish

1. **Commit to `main` and push.** `web.yml` publishes the web app to
   https://10xchurch-coder.github.io/la-mies (about 3 minutes).
   In a Claude Code cloud session you work on a branch: merge it into `main`
   (or push to `main` directly when Benjamin asked for the change), or nothing goes live.
2. **Send it to the phones:** run the workflow **"Actualizar app"** (`update.yml`, input
   `mensaje` = what changed). Phones download it on the next open and use it on the open after.
   `gh workflow run update.yml -f mensaje="…"` or
   `gh api -X POST repos/10xchurch-coder/la-mies/actions/workflows/update.yml/dispatches -f ref=main -f 'inputs[mensaje]=…'`.
   Then tell Benjamin: "close the app fully and open it twice".
3. **Only if something native changed** (new native module, permission, plugin in
   `app.config.js`, version bump): build again with **"App iPhone"** (`ios.yml`) or
   **"App Android"** (`android.yml`) and send to the stores. That needs store review, so say so.

App id on both stores: `com.hopeforargentina.lamies`. Store version `0.7.2` (Dec 12: links the app to lamies.app
for saved passwords and verification codes; Associated Domains is on for the App ID; sent to review with the new screenshots), but `runtimeVersion` is pinned to `"0.7.0"` in app.json so
over-the-air updates keep reaching 0.7.0, 0.7.1 and 0.7.2 phones.
`.github/workflows/ios.yml` passes `EXPO_APPLE_TEAM_ID` (8VK7D3J6QX) so EAS can renew the signing profile by itself when a capability changes. Dec 22: version 0.7.3 adds Apple PencilKit (react-native-pencil-kit) for iPad notes, so `ios.runtimeVersion` is "0.7.3"
(iPhones/iPads on 0.7.0–0.7.2 would stop getting updates, so since Dec 23 `update.yml` with `plataforma=all` also publishes the same update for iOS runtime "0.7.0"; the JS only uses PencilKit when the native module is there); Android stays on "0.7.0". Dec 24: version 0.7.4 (iOS only) patches react-native-pencil-kit (`patches/`, applied by `postinstall: patch-package`): one shared Apple tool bar for all
canvases, canvases don't scroll, and scroll views around a canvas ignore the Apple Pencil (pencil writes, finger scrolls) — used by the Bible "Cuaderno"
(`app/biblia/cuaderno.tsx`). Its JS is the same as 0.7.3, so `ios.runtimeVersion` stays "0.7.3". Change `runtimeVersion` only when something
native changes (new native module, permission or plugin), and then build both stores again.

## Database (Supabase)

- Project id `kntylzdronpglqqgroqv`. Host church (Iglesia Bautista Victoria):
  `2c35b2a1-494d-475d-8a87-b7df18974838`.
- Every change is a new numbered file in `supabase/migrations/` (`0095_short_name.sql`, next
  number after the last one). Apply it with the Supabase connector (`apply_migration`) or the
  workflow **"Actualizar base de datos"** (`database.yml`, input `archivo`).
- Security is in the database (row-level security and `security definer` functions such as
  `can_see_class`, `can_teach_class`, `finance_level`). Change the rule there, not only the screen.
  Test a rule as a real user inside `begin; … rollback;` with
  `set_config('request.jwt.claims', …)` + `set local role authenticated`.
- **In a policy, wrap what does not depend on the row:** `(select auth.uid())`, `(select public.current_church_id())`,
  `(select public.has_perm('…'))`. Bare calls run once per row and made the People list take 270 ms (migration 0135 fixed all 238).
- Any table with `contact_id` + `church_id` gets the trigger `zzz_same_church_contact` (0133): the person must be of that church.
- Edge function `supabase/functions/leer-recibo` reads receipt and bank photos; it needs the
  secret `ANTHROPIC_API_KEY` (and optional `RECEIPT_MODEL`). When it fails it now logs
  `leer-recibo: la IA respondió <status> <detail>` in the function logs.
- Never print keys or passwords. Secrets live in GitHub (`EXPO_TOKEN`, `SUPABASE_DB_URL`,
  `SUPABASE_DB_PASSWORD`) and in Supabase function secrets.

## Marketing site (lamies.app)

- Source: `sitio-fuente/src/` (one HTML part per section, `estilo.css`, `pagina.js`).
  Build with `python3 sitio-fuente/build.py`: it writes `public/sitio/`, ships only the files
  the page uses, and adds a version number to each one. Photos, videos and fonts already live in
  `public/sitio/`; to replace one, drop a file with the same name in `sitio-fuente/nuevas/img|v|f`.
- Every map picture must be a realistic outing (whole blocks walked, one or both sides of the
  street, flyers in orange then door-knocking in green, teammates on the map). Never the old map
  with random dashes.
- `public/sitio/` is served by GitHub Pages at `/la-mies/sitio/`. **lamies.app itself is a
  Cloudflare Pages project (`la-mies`) updated by hand** from the Cloudflare dashboard (Benjamin's
  account, he signs in). A cloud session can't publish there: say that the site changed and ask
  for it to be uploaded.
- `_redirects` sends `/empezar`, `/entrar`, `/demo`, `/demo-hermano` and `/privacidad` to the app.

## Where things stand (Nov 29, 2026)

- iPhone 0.7.0: approved by Apple on Dec 7, 2026 and live on the App Store. Updates now go to all phones (`plataforma=all`).
- Android: public on Google Play (checked Dec 17, 2026): https://play.google.com/store/apps/details?id=com.hopeforargentina.lamies
- iPhone: https://apps.apple.com/app/id6831673724
- Pricing: $29/100 people, $59/300, $99/600, $150/1,000, $300/3,000 (USD a month), custom above;
  20% off paying yearly; 4 months free for new churches.
- Waiting list (Dec 1, 2026, migration 0097): new churches sign up at lamies.app (#lista) or /empezar into
  `lista_espera`; the team sees them in Central → "Lista de espera" with WhatsApp buttons. Only an invited email
  (estado `invitado`) can create its church (`alta_selfserve_create` wraps `alta_selfserve_create_core`), unless the
  owner opens sign-up (`lista_espera_config.alta_abierta`). The invite link is `/empezar?invitado=1`.
- Linked calendars (Dec 12, migrations 0123–0124): Ajustes → "Vincular un calendario" (`/calendario-vinculado`).
  A church pastes its Google/iCloud iCal link; edge function `sincronizar-calendario` (+ `ics.ts`, a copy of
  `src/lib/ics.ts`, a test checks they match) runs hourly from cron `lamies-calendarios`. Events get
  `source_id = feed:<feed>:<uid>`; existing app events that match (same day, similar name) are adopted, not doubled;
  `feed_hash` keeps app edits until the calendar changes. Skips titles with "potencial/potential/tentativo".
  The host church is linked to Benjamin's iCloud "Church" calendar.
- Desktop/tablet calendar (`src/components/MonthCalendar.tsx`, `src/lib/calSpans.ts`): Apple-style month grid with names in each day and multi-day bars.
- AI connector (Dec 15): MCP server = edge function `mcp` (verify_jwt off; https://kntylzdronpglqqgroqv.supabase.co/functions/v1/mcp).
  Sign-in is Supabase's OAuth 2.1 server (beta; on, dynamic client registration on, authorization path `/autorizar`).
  Consent page `app/autorizar.tsx`; settings `app/conectar-ia.tsx` (link, steps, connected AIs, disconnect).
  Staff only (is_staff) for now. Tools act with the user's own token, so row-level security applies.
- Evangelism (Dec 14, migration 0126): contacts can be added "en la calle" (no map pin) or outside an outing
  ("Anotar a alguien que conocí"); `invited` on contacts and contact_visits; weekly report counts `invited`.
- Full audit (Dec 17, migrations 0133–0135): cross-church guards; a profile's `title` only by the pastor/admin (`profiles_guard`);
  chat "online / typing" moved to a private Realtime channel `chat:<church>:<room>` checked by `chat_topic_ok()`;
  "Mi progreso" counts only people the user has a visit with; the demo church can't call `leer-recibo` or `sincronizar-calendario`.
- Second pass (Dec 18, migrations 0136–0138): attendance % fixed; evangelism board, "Contactos" and the monthly
  path use the definitions above; weekly report "faltaron" per class = enrolled who did not come that week.
  Cuentas shows new accounts (14 days) first. To know "who am I" use `localUser()` (`src/lib/supabase.ts`), not
  `supabase.auth.getUser()` (that one goes to the server every time). The Iglesia tab and its cards skip the slow
  requests when coming from another tab (`src/lib/navTrail.ts`), never when coming back from a screen.
- Polling goes through `useFocusedInterval` (`src/lib/useFocusedInterval.ts`): it runs only while the screen is on view. Don't add a bare
  `setInterval` that asks the server. The Iglesia tab asks for the slow things at most every 20 seconds.
- Joining a church (Dec 24, migration 0154): the church link/QR (`/registro?invitacion=CODE`, made by `joinLink`) shows "Te vas a unir a …" (`church_preview`) and hides the code. Codes are forgiving (`church_for_code`: ignores spaces/dashes/case, accepts 1 wrong letter if only one church matches). Email typos are caught (`src/lib/emailTypo.ts`). On the web, after joining the person lands on `/listo` (download buttons). Admin: `/admin/cartel` (QR, big screen, WhatsApp, copy link); Cuentas lists `altas_trabadas()` (started, not finished) with WhatsApp help. Same for every church. Without a link (Dec 26, migrations 0156–0157): sign-up offers "Escanear el QR de la iglesia" (joins at once) or "Buscá tu iglesia por nombre" (`church_search`) → `request_join` → `/esperando` until the secretary/pastor accepts in Cuentas (`join_requests_pending`, `decide_join_request`, which also makes the contact card). A code that matches no church (old link) is stopped before the account is created.
- Presentation mode (Dec 25, migration 0155): only devices activated as control devices (`present_controllers`, `src/lib/presentControl.ts`, device id in AsyncStorage) can change the screen; any number can be activated. Everyone else only watches and picks main screen (`/presentar/salida`) or stage view. With several controllers, the last one that changed a slide leads and the others stop the 5-second heartbeat. The center shows the whole service with a divider bar per part, follows the live slide smoothly (live row kept at 25% from the top), and every song ends with a blank slide.
- Live bus (Dec 26, migration 0158): `churches.lat/lng` (set from Colectivo with "Estoy en la iglesia: guardar este lugar"; `church_location`, `set_church_location`). The bus task (`src/lib/busTask.ts`, `src/lib/busHome.ts`) turns itself off and ends the run when the bus comes back within 120 m of the church after having gone 500 m away (falls back to the start point if the church place isn't saved), and shows a local notification.
- Announcement groups (Dec 27, migration 0159): `present_groups` (name, secs, slides jsonb of image/text) reused across services as item type `group` (copy kept in the set, refreshed on open). They loop every `secs`; "▶ Pasar solas" starts the loop, tapping one tile holds it (`show(id, i, hold)` → paused) until ▶.
- Reading countdown (Dec 28, migration 0160, version 0.7.5, runtime "0.7.5" on both stores): the reading plan shows a countdown to midnight on the lock screen when today's reading is not done, at the hour each person picks (20–23 h, `bible_plans.remind_hour`, default 21). Android: local module `modules/plan-countdown` (AlarmManager + chronometer notification, works offline). iPhone: `expo-live-activity` patched in `patches/` (our lock-screen design, `endAt`, `endAll`, `pushToStartToken`); the app starts it when opened in that window; the server starts it at the hour with edge function `plan-aviso-vivo` (cron `lamies-plan-vivo` every 5 min, push-to-start + one broadcast channel per time zone to end it at midnight) only once the Supabase secrets `APNS_KEY_P8` and `APNS_KEY_ID` exist (and "Broadcast" is on for the App ID). JS in `src/lib/planLive.ts`, `planReminder.ts`, `planUpcoming.ts`. `update.yml` also publishes for runtimes "0.7.0" and iOS "0.7.3".
- Calendar (Dec 28): same color for the same activity (`colorKey` in MonthCalendar: title before ":" or " - ", no parentheses); holidays in gray from `src/lib/holidays.ts` (Argentina national + city locals; add 2027 bridge days and the Nov 20 move when the decree comes out).
- The error screen has "Volver al inicio" (reopens the app at home) next to "Reintentar".
- Color-coded study Bible (Dec 10, 2026): built, but **in preview, only Benjamin (network owner) sees it**. 16 topics, 848 passages with notes.
  How to edit it and how to open it to everyone: `docs/BIBLIA_ESTUDIO.md`. Don't open it to everyone until he says so.
- More notes for each area are in `docs/` (Spanish).
