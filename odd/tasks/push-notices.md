# Notices and Web Push (phase 1)

Everyone is told of what changes in her classes and payments, in the app and on the phone. Docs ADR-0039, ADR-0010, ADR-0012, ADR-0028 and ADR-0036, log L77, brief §3.4 and §8, and the "notificaciones", "instalar", "recordatorios", "configuracion" and "mi cuenta" artboards.

## Specs

- N1 — Notices: cancelled, restored and made-up classes, personalized classes, payments and receipts, written with the change itself.
- N2 — Reminders: classes a while before, and overdue payments every few days at one hour, until the receipt is uploaded.
- N3 — "Notificaciones" for the three roles, with the unread count in the bell.
- N4 — The phone: on and off per device, how to install the app on an iPhone, and the optional last step of the first login.
- N5 — Admin: when the reminders go out, and how far each one got.
- N6 — A document that is requested, and the new days or hours of a group (docs L91).
- N7 — A new price that changes the total of her next month: the monthly package, a personalized class or a bundle (docs L98).
- N8 — The open app hears of each notice at once, with the notices of the phone on or off, and says it over any screen (docs L108).

## Where the rules live

| Rule | Where |
| --- | --- |
| Who is told of what, once each | Triggers of `20270103100000_notices.sql`; `notify_person()` skips who made the change |
| Who is told of a document or of a timetable, and what joins in one notice | Triggers of `20270112100000_document_timetable_notices.sql`; `notice_settle_time()` is the wait |
| Who pays another total, from when, and what joins in one notice | `tell_plan_prices()` and the triggers of `20270122100000_price_change_notice.sql`, tests `41_price_change_notice` |
| Which reminders are due | `queue_class_reminders()`, `queue_payment_reminders()` |
| When something is sent | Job `run-notices`, every minute: `run_notices()` calls `/api/avisos` only when something waits |
| Handing over and results | `claim_notices()` and `settle_notices()`; `lib/notices/sender` |
| What it says, on the phone and in the center | `pushText()` and `noticeText()` in `lib/notices/notice` |
| Which addresses the server may call | `isPushEndpoint()` in `lib/notices/devices` |
| Whose notices a phone takes | `lib/notices/device`, a store outside React; the login screen silences it |
| When the open app is told | `notices_signal()` of `20270131100000_live_notices.sql`, tests `50_live_notices`: an empty signal on `notices:<profile id>` |
| Who listens to a channel | Policy `notices_signal_own` on `realtime.messages`: an active person, hers |
| When it connects, lets go and brings the screen again | `keepLive()` in `lib/notices/live`; the channel itself in `lib/notices/line`, loaded apart |
| Which one is a message, and up to which one this device told her | `isNews()` in `lib/notices/notice`, `lib/notices/told` (`latinpro-notices-told-v1`) |
| Who reads them | RLS of `notices`: her own. `push_subscriptions` has no access from a browser |

## Keys

`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` and `CRON_SECRET`, only in Vercel production. The first device that turns its notices on gives the database the address of the app and the secret (`connect_notice_sender()`, Vault): until then nothing is sent, and there is nobody to send it to. A new `CRON_SECRET` arrives the same way, on the next visit of any device that has them on.

## Decisions where the docs were silent

| Case | Built |
| --- | --- |
| Text on a locked screen (L78, L79) | Group, day, hour, make-up, coach, month and a reason of the list. Never the name of an athlete, an amount, the reason of a rejected receipt or anything written by hand: `isPredefinedReason()` in `lib/hours/reasons` |
| Closing several days | One notice with all the classes |
| Shared phone | Signing out silences it; only who turned it on gets it back by signing in |
| Class cancelled between its reminder and the sending | The reminder is not sent |
| Rejected receipt | Counts as the last payment reminder: the next one is `payment_reminder_every_days` later |
| Several documents, or a timetable saved twice | One notice, 5 minutes after the last change; undone in that time, none |
| Name of a requested document | Only in the app: it is written by hand |
| Who left the group before the notice went out | Not told |
| Amounts of a new price | Only in the app: new total and the one before. The phone says from which day |
| She changes her plan before the notice of a price goes out | It is taken away: "Mi plan" shows her the total when she saves it |
| Next month already has its charge, made by hand | The notice says the month after |
| Putting the message away | Marks as read the one it showed; the others stay in the bell |
| The same message on two devices | Shows on both until one of them reads it |
| No answer of the push service | Three tries; after 12 hours it stays only in the app |

## Design vs ADR

| Artboard | Shows | Built | Why |
| --- | --- | --- | --- |
| Notificaciones | No way to open it | Bell beside the avatar | It needs one |
| Notificaciones | Documents, tournaments, attendance to sync | Not shown | They do not exist yet, or have their own place |
| Recordatorios | "Entregado", "Sin entregar" | "Enviado", "Solo en la app", "No salió" | A push service does not tell what the phone did |
| Configuración | A switch per reminder, 3 days before paying | Frequency, hour and time before class | ADR-0012, ADR-0036 |
| Instalar | "Paso 5 de 5" | No step number | The other steps are not numbered in five |
| Instalar · Android | Before the permission | After it | Android takes notices in the browser too |

## Log

- L1 — One migration, `20270103100000_notices.sql`, applied only to the local stack.
- L2 — New library: `web-push` 4 (named exports only; its types still describe 3).
- L3 — App icons made from the letters of the logo: the existing icon cuts the P.
- L4 — Tried from end to end on the local stack with a stand-in for the push service: no notice left the machine. The agent's environment has no browser: `e2e/notices.spec.ts` runs only in CI, and a real phone can be tried only in production.
- L5 — The first real notice arrived on Dec 30. The owner asked for more in the notice itself (L78 of the docs): `pushText()` now reads as `noticeText()` without what a locked screen must not show.
- L6 — The owner asked for predefined texts (L79 of the docs): the reasons are a list, `CLASS_REASONS` in `lib/hours/reasons`, in one `ReasonField` for closures, group classes and personalized classes. No migration: it is saved as text, and reasons from before stay as they are.
- L7 — The owner asked for two more notices (L91 of the docs). Tried on the local stack with the real functions of the admin and a stand-in for the push service. `documents.spec.ts` now runs after the other specs, because asking for a document tells everybody. Neither spec was run here (no browser): CI runs them.
- L8 — The owner asked for the notice of a new price (L98 of the docs). It tells the total that `create_plan_charge()` will freeze: a test creates the charge and compares them.
- L9 — The owner confirmed a payment and the athlete did not find out (L108 of the docs). Seen again with the built app: the notice was written, but the open app only looked again when the phone showed a notice, so without them the bell stayed the same even when she changed screen, because it lives in the layout. Shell files touched: `app-shell.tsx` (the bell reads `loadBell()`, `LiveNotices` before `Offline`), `notice-bell.tsx` (an id) and `globals.css` (`scroll-padding-top`). CI now starts Realtime. Tried with the built app inside jsdom and the local Realtime; `e2e/notices.spec.ts` runs in CI.
