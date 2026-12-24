# The service worker

Source in `src/sw`, bundled to `build/client/sw.js` by `scripts/build-service-worker.ts`, which also
writes into it the list of files to save at install. It is registered in production builds only
(`src/features/pwa/registration.ts`). The server sends `sw.js` with `no-cache`.

## Switching off a bad worker

1. Build with `SW_OFF=1` (`SW_OFF=1 npm run build`; in PowerShell `$env:SW_OFF='1'; npm run build`).
2. Deploy and restart, with `SW_OFF=1` set for the server too. That leaves `share_target` out of the
   manifest, because only the worker can take shared text.
3. Browsers check `sw.js` on the next visit, and within a day at the latest. The new worker takes over
   at once, deletes every cache and unregisters itself. No page is reloaded.

Keep the switch-off build deployed for a while, so that people who visit rarely get it too. To switch
back on, build without `SW_OFF`.

## What is kept

| Request                                            | Strategy                               | Cache                |
| -------------------------------------------------- | -------------------------------------- | -------------------- |
| Scripts, styles, fonts, icons                      | Saved at install, cache first          | Workbox precache     |
| The empty `/offline` page                          | Fetched at install without cookies     | `shell-<release>`    |
| `/v1/apps…` for a signed-out visitor               | Stale while revalidate, sent no cookie | `catalogue`          |
| `/v1/apps…` for anyone else                        | Network, then saved copy               | `private-data`       |
| `/v1/session`, `/v1/me/…`, lists of racks, compare | Network, then saved copy               | `private-data`       |
| `/v1/racks/:handle`                                | Network, then saved copy               | `private-racks`      |
| Rack pages `/@handle`                              | Network, then saved copy               | `private-rack-pages` |
| Other pages                                        | Network, then saved copy, else offline | `private-pages`      |

"Network, then saved copy" waits four seconds before using the copy. An API answer that comes from the
copy carries `X-Saved-At`; a fresh one never does. The two rack caches hold `appConfig.offlineRacks`
entries each, oldest written dropped first. A 502, 503 or 504 counts as no answer when there is a copy.
A 401, 403, 404 or 410 deletes the copy, so a rack made private disappears from the device.

No saved copy holds the CSRF token: it is cut out of session answers and pages before they are stored.
Saving never gets in the way: if storage is full or broken, the network’s answer is passed on and the
older copy is removed.

After a successful change under `/v1/me`, the saved answers and pages it may have made stale are
deleted (the person’s rack for follow, block and mute; your own rack and its page for rack changes).
Other racks stay for offline use, but copies from before the change are not used merely because the
network is slow. A rack that is gone loses both its page and its data.

Never kept: errors, redirects, `no-store` answers, anything that is not a GET, `/v1/moderation`,
`/v1/me/export`, `/v1/mock`, `/v1/auth`, `/v1/push`, the pages `/auth/email`, `/join/…` and `/moderation`, and any
address with a `token` or `key` parameter. `/og` and `/badge` are not touched.

The worker also fetches on its own: your rack and `/my-rack` once you are signed in, and the data behind
a rack page it has just saved. A successful change to your rack replaces the saved `/v1/me/rack`.

A page opened at its address arrives as HTML only, and one reached by a link as data only. So two
seconds after a page is shown, when the browser is idle, the page asks the worker to keep whichever
half is missing (`src/sw/pages.ts` lists them: your own pages and rack pages). Each is fetched once,
under the same rules as any saved copy, and not at all when data saving is on. A visitor's own pages
are not asked for. After a change of yours deletes copies, they return when the page is next shown.

A page served from a saved copy has `<meta name="saved-at">` added to its head; the stylesheet shows the
"saved on this device" notice only then, so no device clock is involved.

A page that cannot be fetched or found is redirected to `/offline?from=…`. It is not served under the
asked-for address, because the page would not match the address bar.

## How one account never sees another’s copy

Pages and their data are sent with `Vary: Cookie`, for the browser's own cache: without it the Back
button can show a page made before signing out. It does nothing for the worker, which cannot see
cookies, so every cache lookup there ignores `Vary` and safety comes from deleting instead.

The browser's back/forward cache keeps a live page and reads no headers. The app hides a page that
shows someone as it goes into that cache. When it comes back it is shown again only if the device's
marks still name the same account, and loaded again otherwise (`watchForReturn` in `src/offline`).

API answers are fetched past the browser's cache (`no-store`). There, a second request for an address
waits for the first, so one request that hangs would hold back every later one, including the check
made before a waiting edit is sent.

- Everything about a person is in a cache starting `private-`.
- The worker records the last handle it saw (`private-account`). It learns it only from the service: a
  fresh `/v1/session`, or the reply to a sign-in. Pages can ask it to check, but cannot tell it who
  is signed in, so a saved page cannot mislead it.
- A different handle, including none, deletes every private cache and ends the browser’s push
  subscription. So does a successful `DELETE /v1/session` or `DELETE /v1/me`.
- Each deletion moves an epoch on. A request remembers the epoch it began in. Its answer is stored only
  if the epoch is unchanged, and removed again if it changed during the write. So a reply that arrives
  after signing out is not kept.
- The catalogue shared between visitors is fetched without cookies, and only once the service has said
  this is a visitor. Until then answers are treated as personal.
- The pages do the same from their side with `clearPrivateData()`, which also calls
  `askToForget()` so that answers already on their way are not kept.

One limit: a session that ends elsewhere (expiry, or signing out on another device) is noticed at the
next contact with the service. Until then, this device still shows its own saved copy.

## Updates

A new worker waits. The page shows "A new version is ready" with "Reload now" and "Later". "Reload now"
tells the worker to take over and reloads that tab only. If something has been typed and not sent, it
warns first. Other tabs are not reloaded; the previous release’s scripts stay in `previous-assets` so
they keep working.

## Shared text

The manifest’s share target posts a form to `/share-target`. The worker answers it, holds the text in
memory for at most thirty seconds, and gives it to the page once (`takeSharedText()`). It is never sent
to a server.

Signing in by e-mail takes longer than that, and a browser empties a worker’s memory when it likes. So
a little is also written to the `shared-text` cache for one hour: from a Compose file only the image
names, or else a single short line such as an address. Anything longer is not written down, as such
files often hold passwords. It is deleted when taken, on signing out or deleting the account, after the
hour, and it is never given to someone other than whoever was signed in when it was shared. Text shared
while signed out goes to whoever signs in next on that device. It is not a `private-` cache, because
signing in empties those.

Another website can post to the same address. One that sends a referrer is ignored, but a site can
choose to send none, and then its text is taken like a shared one. The worker cannot tell them apart.
So shared text is only ever put in the import box to be looked at: nothing is searched for or added to a
rack until the person says so. Any screen that uses `takeSharedText()` must keep it that way. If no worker is running for
the site (cleared by the browser, or bypassed by a forced reload), the form would reach the server, which
has no handler for it: it answers 405 and stores nothing, but the text has been sent.

## Push

The service sends `{ "kind": "copied" | "followed" | "invite-used", "url": "/notifications" }`. The
worker shows fixed wording for the kind and ignores any other text, since a push passes through other
companies’ servers. `url` must be a path on this site. Unknown kinds show nothing.

## Testing

`tests/e2e/pwa.spec.ts` and `tests/e2e/offline.spec.ts` run each against their own copy of the build,
which they can stop or change (`npm run build` first). Other browser tests that intercept requests with
`page.route` should set `serviceWorkers: 'block'`, as a worker’s requests pass them by.

Not checked automatically: installing on a real phone, sharing from the system share sheet, a push from
a real push service, and Safari or Firefox.

The offline page is saved without cookies, so it follows the system theme and not the one chosen in
Settings until the app has started.
