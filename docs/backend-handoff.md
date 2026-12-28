# The service behind the site

`service/` answers everything under `/v1` and keeps it in PostgreSQL. This is what it has to do and how it does it. Where this file and the contract disagree, the contract is right.

## How it is put together

| Place                | Holds                                                                                        |
| -------------------- | -------------------------------------------------------------------------------------------- |
| `src/api/contract`   | A Zod schema for everything that crosses the wire. `endpoints.ts` lists every operation      |
| `src/rules`          | Rules that the service and the practice service share: figures, screening, wording of faults |
| `service/router.ts`  | One request: who is asking, what was sent, the handler, the reply. All in one transaction    |
| `service/routes`     | A handler for each operation                                                                 |
| `service/migrations` | The database. Files are applied in order, once each, when the service starts                 |
| `service/jobs.ts`    | What happens every night, every hour and on Mondays                                          |
| `service/admin.ts`   | Commands for whoever runs the server                                                         |
| `service/testing`    | A test database, a stand-in for the mail server, and the sample people. Never released       |

The site's own server passes `/v1/*` through when `API_MODE=real`, so the browser only ever talks to one address and cookies stay first-party. It sends the visitor's address in `X-Forwarded-For`, and the address they typed in `X-Forwarded-Host` and `X-Forwarded-Proto`. The service trusts these, so **nothing but the site may be able to reach it**.

The browser checks every answer against the contract, and so does the service before it stores anything. After a change to the contract, `npm run openapi` writes `docs/openapi.json` and the table below.

### Run it on your own computer

You need PostgreSQL 16 or newer, with an empty database called `homelab`. Set these, in the way your terminal does it, and then use the two commands in two windows:

- For the service: `DATABASE_URL=postgres://user:password@localhost:5432/homelab` and `SITE_ORIGIN=http://localhost:3000`
- For the site: `API_MODE=real` and `API_ORIGIN=http://localhost:4000`

```bash
npm run start:service
```

```bash
npm start
```

### Settings

| Setting                                                              |                                                                                                                                   |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `SITE_ORIGIN`                                                        | Needed. The address people type to reach the site. Several are possible, with commas between them. Links in e-mails use the first |
| `DATABASE_URL`, or `PGHOST`, `PGUSER`, `PGPASSWORD` and `PGDATABASE` | Needed. Where the database is                                                                                                     |
| `SMTP_URL` and `MAIL_FROM`                                           | A mail server and the sender. Without them no e-mail is sent, and the site says so when somebody asks for a link                  |
| `PORT`                                                               | 4000 unless you say otherwise                                                                                                     |
| `TZ`                                                                 | The clock that Monday morning follows                                                                                             |

### Commands

`node build/service/admin.js` followed by one of these:

| Command                                    | What it does                                                                                               |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `link <e-mail address>`                    | Prints a sign-in link, for when there is no mail server. To join, fill in the sign-up form first           |
| `moderator <handle>` and `member <handle>` | Lets somebody work through the reports, or takes that away                                                 |
| `sign-out <handle>`                        | Ends every session somebody has and removes their passkeys, for an account that somebody else has got into |
| `unhide <handle>`                          | Shows a rack that a moderator has hidden                                                                   |

### Its tests

`npm run test:service` runs them against a real PostgreSQL named in `TEST_DATABASE_URL`, such as `postgres://postgres:postgres@localhost:5432`. Each file makes a database of its own and removes it. The cases in `tests/service` are run against the practice service as well, so the two cannot drift apart.

The browser tests run on it too. Set `E2E_DATABASE_URL` to a database with `test` in its name, **which is emptied**:

```bash
npx vite build -c vite.service.config.ts --mode trial
```

```bash
npm run test:e2e
```

## Rules every endpoint follows

| Rule             | Detail                                                                                                                                                                                                                                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sessions         | Cookie `__Host-hl_session`, or `hl_session` on a plain http address: random, opaque, `HttpOnly`, `Secure`, `SameSite=Lax`, new on every sign-in. Store only its hash.                                                                                                                                                                 |
| Changes          | Refuse anything that is not `GET` unless `Origin` is this site and `Sec-Fetch-Site` is `same-origin`. Signed-in changes also need `X-CSRF-Token` from `GET /session`. A wrong one answers 403.                                                                                                                                        |
| Who is asking    | Comes from the session, never from the address or the body.                                                                                                                                                                                                                                                                           |
| Hidden things    | A private, hidden, blocked or unknown rack answers exactly the same 404, in about the same time. The same goes for its picture, badge, comparison and follow.                                                                                                                                                                         |
| Errors           | `application/problem+json` with `type`, `title`, `status` and a `reference` that also appears in the server's log. The types the app reacts to are in `src/api/errors.ts`.                                                                                                                                                            |
| Editing the rack | `GET /me/rack` and every edit return an `ETag`. Edits need it in `If-Match`. Missing answers 428, out of date answers 412.                                                                                                                                                                                                            |
| Repeats          | Operations marked in OpenAPI need `Idempotency-Key`. Remember the key for 24 hours and answer the same for the same key and content, with the rack as it is now and not a stored copy. Look it up before checking `If-Match`: the repeat of a successful edit always carries an old tag. A reused key with other content answers 422. |
| Lists            | Cursor pages: `nextCursor` is opaque, and null at the end. Want to try, following, and hidden people are the exception: they come whole.                                                                                                                                                                                              |
| Private text     | Run `src/privacy/guard.ts` on every free-text field again. Warnings answer 422 `looks-private` unless `acceptPrivacyWarning` is true. Likely keys and passwords always answer 422 `looks-secret`. Never log the text, nor what people search for or which handles they try: the privacy page says it isn’t kept.                      |
| Personal answers | `Cache-Control: private, no-store` unless you have thought about it.                                                                                                                                                                                                                                                                  |
| Cookie answers   | Anything that depends on the session cookie also sends `Vary: Cookie`, so that the Back button cannot show it after signing out.                                                                                                                                                                                                      |
| Large bodies     | Refuse more than 1 MB with 413. Count while reading, not from `Content-Length` alone, and stop there.                                                                                                                                                                                                                                 |
| Faults           | Never send a stack trace or a file path, whatever the environment says. A request that cannot be parsed gets a bare 400.                                                                                                                                                                                                              |

## Who may do what

The server checks this on every request. The screens hide what someone cannot do, but that is a courtesy and not a defence.

### Who may be named

You only see a person's name while you could open their public rack: it is public, not hidden by a moderator, and they have not blocked you. Your own name is always yours to see. This holds for every answer that names somebody: your following list, notifications, the roundup, the data export, credits ("Idea from"), where a saved idea came from, notes on app pages, explore and comparisons.

- Keep what is stored (follows, credits, notification entries), so the name comes back if the rack does.
- Leave the person out altogether, and out of counts such as "and 2 others" and the unread count. An entry with nobody left to name is not sent.
- Blocked and muted lists keep everyone, so that a block can always be undone. Someone whose rack cannot be opened is sent with their handle as their display name, and `sample: false`.
- Exceptions: the holder of a private link sees that rack and its owner's name; an invite code names its sender to whoever holds it, except someone the sender has blocked; moderators see everybody, but not the text of a rack that has since been made private.

<!-- access:start -->

| Endpoint                                | Who       | What they may see or change                                                                                                                                                                                                                        |
| --------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /session`                          | anyone    | The caller’s own session.                                                                                                                                                                                                                          |
| `DELETE /session`                       | member    | Ends the caller’s current session only.                                                                                                                                                                                                            |
| `GET /handles/:handle`                  | anyone    | Says only yes or no. Rate limited, so that it cannot be used to list people.                                                                                                                                                                       |
| `POST /auth/passkeys/register/options`  | anyone    | Creates a single-use challenge that lasts five minutes.                                                                                                                                                                                            |
| `POST /auth/passkeys/register`          | anyone    | Creates a new account. The server verifies challenge, origin and signature.                                                                                                                                                                        |
| `POST /auth/passkeys/sign-in/options`   | anyone    | Creates a single-use challenge. Never says which accounts exist.                                                                                                                                                                                   |
| `POST /auth/passkeys/sign-in`           | anyone    | Starts a session for the account the verified passkey belongs to.                                                                                                                                                                                  |
| `POST /auth/email-links`                | anyone    | Answers the same whether or not the address has an account.                                                                                                                                                                                        |
| `POST /auth/email-links/look`           | anyone    | Only for whoever holds the link, and leaves it unused.                                                                                                                                                                                             |
| `POST /auth/email-links/use`            | anyone    | Works once, for fifteen minutes. `next` is reduced to a path on this site.                                                                                                                                                                         |
| `GET /apps`                             | anyone    | Public catalogue data.                                                                                                                                                                                                                             |
| `GET /apps/:slug`                       | anyone    | Figures count public racks only and are withheld below the minimum group size. `viewer` describes the caller.                                                                                                                                      |
| `GET /racks`                            | anyone    | Public racks only, minus people the caller blocked or muted and people who blocked the caller.                                                                                                                                                     |
| `GET /racks/:handle`                    | anyone    | Public racks, the caller’s own, and link-only racks when the right key is given. A private, hidden, blocked or unknown rack answers the same 404, so nobody can tell which it was.                                                                 |
| `GET /racks/:handle/compare/:other`     | anyone    | Both racks must be visible to the caller. Public racks, the caller’s own, and link-only racks when the right key is given. A private, hidden, blocked or unknown rack answers the same 404, so nobody can tell which it was.                       |
| `GET /me/rack`                          | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `PATCH /me/rack`                        | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. The locked finishes need an invite to have been used.                                                                                             |
| `POST /me/rack/link-key`                | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. The old link stops working at once.                                                                                                               |
| `POST /me/rack/items`                   | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. `creditedTo` must be a visible rack that has the app.                                                                                             |
| `POST /me/rack/imports`                 | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. Apps already in the rack are skipped.                                                                                                             |
| `PATCH /me/rack/items/:id`              | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `DELETE /me/rack/items/:id`             | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `PUT /me/rack/order`                    | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. The list must hold exactly the current items.                                                                                                     |
| `PATCH /me/rack/places`                 | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. Each `hostId` must be one of your machines, or null for none.                                                                                     |
| `PATCH /me/rack/stopped/:id`            | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `POST /me/rack/stopped/:id/restore`     | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `DELETE /me/rack/stopped/:id`           | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `GET /me/wants`                         | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `POST /me/wants`                        | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. `from` must be a visible rack.                                                                                                                    |
| `DELETE /me/wants/:id`                  | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `POST /me/wants/:id/install`            | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. Credits the person the idea came from and tells them.                                                                                             |
| `GET /me/following`                     | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `PUT /me/following/people/:handle`      | member    | Changes the caller’s list. The person must be visible to the caller.                                                                                                                                                                               |
| `DELETE /me/following/people/:handle`   | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `PUT /me/following/apps/:slug`          | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `DELETE /me/following/apps/:slug`       | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `GET /me/roundup`                       | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. Trends count public racks only and are withheld below the minimum group size.                                                                     |
| `GET /me/notifications`                 | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `POST /me/notifications/read`           | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `GET /me/settings`                      | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. The email address is never part of any other answer.                                                                                              |
| `PATCH /me/settings`                    | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `GET /me/hidden`                        | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. The other person is never told.                                                                                                                   |
| `PUT /me/hidden/blocked/:handle`        | member    | Changes the caller’s list and removes follows in both directions.                                                                                                                                                                                  |
| `DELETE /me/hidden/blocked/:handle`     | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `PUT /me/hidden/muted/:handle`          | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `DELETE /me/hidden/muted/:handle`       | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `GET /me/export`                        | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `POST /me/sign-out-elsewhere`           | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. Ends every other session, unused links, and passkeys other than the one in use. Without an email address, the passkey they joined with stays too. |
| `DELETE /me`                            | member    | Only the signed-in person’s own data. The person comes from the session, never from the request. `confirmHandle` must match. Removes the person everywhere.                                                                                        |
| `GET /me/invite`                        | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `GET /invites/:code`                    | anyone    | Name and handle of the sender, nothing else.                                                                                                                                                                                                       |
| `GET /push/key`                         | anyone    | Public by design.                                                                                                                                                                                                                                  |
| `POST /me/push-subscriptions`           | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `DELETE /me/push-subscriptions/:id`     | member    | Only the signed-in person’s own data. The person comes from the session, never from the request.                                                                                                                                                   |
| `POST /reports`                         | member    | Any rack the caller can see. The person reported is never told who did it.                                                                                                                                                                         |
| `GET /moderation/reports`               | moderator | All reports, without the name of whoever sent them.                                                                                                                                                                                                |
| `POST /moderation/reports/:id/decision` | moderator | Dismiss it, clear the text, or hide the rack. Every decision is written to an audit log.                                                                                                                                                           |

<!-- access:end -->

Any endpoint can also answer 400, 422, 429 and 500.

## Data

The tables are in [`service/migrations`](../service/migrations). To change them, add a file with the next number. Never edit one that has been released, because it has already run. Points worth knowing:

- A person and their rack are one row of `people`. Changing anything locks that row first, so two changes by one person happen one after the other.
- `people.version` is the ETag. It goes up in the same transaction as the edit.
- Reordering rewrites positions in one transaction, which the deferred unique constraint allows.
- The database function `may_see` is the only place that says whose rack and name somebody may see.
- Explore leaves out racks with no apps, from the list and from every count made from it.
- The roundup never counts the reader’s own rack, so a screen says “other racks” for a figure about an app the reader runs.
- A moderator hiding a rack sets `hidden_at` and raises `people.version`. The owner’s own answers (`GET /me/rack`, and `GET /racks/:handle` as the owner) carry `hidden: true`. No other answer says anything about it.
- `rack_items.host_id` is an id from `people.hardware`, which is a list in one column, so nothing in the database ties the two together. Read one that is not in the list as none: the machine was taken off, and undoing that puts the app back on it. A machine sent without an id comes from a tab older than machine names, and is matched to one that says the same.
- An app somebody typed in (`slug` null) is theirs alone. `POST /me/rack/items`, `POST /me/wants` and `movedToAppId` accept catalogue apps and the caller’s own, and answer 422 for anyone else’s, as for an unknown id. Imports and copies from another rack send a typed-in app as `custom`, which makes the caller their own.
- Restoring a stopped app puts the item back under the id it had (`stopped_items.old_id`). Edits still waiting on a device point at that id, and so do reports.
- Keep any time the browser sends back to the millisecond (`timestamptz(3)`). That is `at` on a notification, returned as `upTo`: with microseconds the newest one would never count as read.
- A link-only rack opens with its key and nothing more: it is never listed, counted, followed or compared.
- Adding an app removes it from "stopped using", and taking one out remembers its position, note and credit for undo.

## Figures

One rule covers every number made from many racks:

1. Count only racks that everyone may see, and count each person once.
2. The basis is how many racks, or people, the figure is about.
3. If the basis is below **20** (`minimumRacksForFigures`), send `{ "status": "not-enough-data", "minimum": 20 }` and no number at all. Not a rounded one, not "fewer than 20".
4. Otherwise send the number with its basis, and the screen shows both.

| Figure                     | Basis                                        | Value                                                   |
| -------------------------- | -------------------------------------------- | ------------------------------------------------------- |
| Racks running an app       | All listed racks                             | Racks with the app                                      |
| Often run with             | Racks with the app                           | Of those, racks with the other app                      |
| Moved from, moved to       | People who said what they moved from or to   | People per app                                          |
| Why people stop            | People who stopped, with or without a reason | People per reason                                       |
| Similar setups             | The number itself                            | At least two apps in common, and at most one size apart |
| Added or leaving this week | Similar setups                               | Of those, how many added or stopped it                  |

Two more protections for a small community. Racks are counted once a night and not live, so nobody can watch a number move and connect it to one person. And a list that has passed the minimum still leaves out entries with fewer than three people behind them if its basis is under 50. The practice service does neither.

`src/rules/figures.ts` holds the rule in code.

## Background jobs

| Job            | When                            | What                                                                                                                            |
| -------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Figures        | Nightly, and at the first start | Copy who runs what into `counted_racks`, `counted_items` and `counted_stops` in one transaction                                 |
| Weekly roundup | Monday from 06:00 local time    | The e-mail, only for those who asked for it. The page works it out when it is opened                                            |
| Push           | On a notification               | Only the kinds the person left on. Send the kind and a path, never a note. Delete the subscription on 404 or 410                |
| Grouping       | When reading                    | Same kind and app within a week become one entry: the newest three people, and a count for the rest                             |
| Cleaning       | Hourly                          | Expired sessions, links and challenges, replies older than 24 hours, old report details, and typed-in apps nobody uses any more |
| Rack pictures  | On request, by this app         | `/og` and `/badge` read `GET /racks/:handle` without a session. Nothing to build                                                |

## Keeping and deleting

- **Deleting an account** removes the person and, through the foreign keys, their rack, lists, follows, notifications, sessions and push subscriptions. Credits to them become empty. The handle goes to `retired_handles` for good: `GET /handles/:handle` says it is not available, and signing up with it answers 409, as for a handle in use. The settings page says so. Do it at once, not after a grace period: the screen promises that.
- **Backups:** the privacy page says how long deleted data can remain in them. Keep to 30 days, or change the page.
- **Logs:** the name of the operation, status, time taken and reference. No bodies, notes, e-mail addresses, tokens or link keys. Keep them 14 days.
- **Export** returns everything in `AccountExport`, for the signed-in person only.
- **Stopped apps and changes** stay until the person removes them. The rack shows the newest twelve changes.
- **Reports:** delete the detail 90 days after the decision.

## Rate limits

Everything in one IPv6 network (/64) counts as one IP. Answers 429 with `Retry-After` and `retryAfterSeconds`. The figures are in `service/limits.ts`. They are counted in memory, which is enough for one service.

| What                        | Limit                                                     |
| --------------------------- | --------------------------------------------------------- |
| Sign-in links               | 5 an hour per address, 20 an hour per IP                  |
| Joining by e-mail           | 100 links an hour for everybody together                  |
| Passkey attempts            | 30 in 10 minutes per IP                                   |
| New accounts                | 20 an hour per IP                                         |
| Handle checks               | 60 a minute per IP                                        |
| Reports                     | 5 an hour per person (the practice service does this one) |
| Rack edits                  | 120 a minute per person                                   |
| Imports                     | 10 an hour per person                                     |
| Follows                     | 60 an hour per person                                     |
| Reading, signed out         | 300 a minute per IP                                       |
| Reading, signed in          | 600 a minute per person and IP                            |
| Signing out everywhere else | 10 a minute per session, and not counted as a change      |

What one person can store has an end as well: 500 apps in a rack, 500 to try, the last 200 they stopped using, and the 20 devices they last turned messages on for.

## Before opening it to people

- [ ] The privacy page and terms have been read by a lawyer, and match what the service does
- [ ] Restoring a backup has been tried on the real server, and not only by the checks on GitHub
- [ ] The database is backed up every day, to another disk
- [ ] `TRUST_PROXY=1` is set only if there really is one proxy in front, and nothing can reach the site round it
- [ ] A mail server is set, so that people can sign in without asking you
- [ ] Something keeps robots off the sign-up form, such as Cloudflare Turnstile, or only invited people can join. Until then a stranger could use up the 100 joining links an hour, and passkey accounts are only slowed down
