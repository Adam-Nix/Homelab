# Decisions

Newest last. Each says what was chosen, why, and what it costs.

## Repository and process

1. **`master` is the main branch.** The repository was created with it and the owner asked for work to go to the default branch. Wherever the brief says `main`, read `master`.
2. **No pull requests.** The brief asks for them; the owner's later message says to push to the default branch with no pull request, and the later instruction wins. Everything else in section 15 still applies: each change is made on its own branch, reviewed by two agents who did not write it, then read and merged by the lead. Reviews are kept in `docs/reviews/`.
3. **Agent roles are passed as briefs.** Definitions in `.claude/agents/` are only picked up when a session starts, so the first session started general-purpose agents with the model set in the call and the role file as their brief.

## Stack

4. **TypeScript 6.0, not 7.** `typescript-eslint` supports versions below 6.1. Move up when it does.
5. **ESLint 9, not 10.** `eslint-plugin-jsx-a11y` stops at 9. ESLint 9 no longer gets updates, so this is the first dependency to revisit.
6. **Playwright 1.63,** which matches the browser installed where this was built.
7. **The mock runs on our server, not in a browser service worker.** MSW's browser worker and our own both need to control the whole site, and only one can. The same MSW handlers answer `/v1` on the server instead. Requests are real, server rendering and the browser see the same data, and offline behaviour can be tested for real.
8. **`/v1` always goes through this app's server.** With the real service it forwards the request. Cookies stay first-party, the content policy can be `connect-src 'self'`, and switching services is only configuration.
9. **`zod/mini`** for the contract, because it is a fraction of the size in the browser.
10. **The OpenAPI file comes from Zod's own JSON Schema output,** so no extra generator is needed.
11. **Native `<dialog>` and `popover`** for dialogs and small menus. They keep focus, close on Escape and make the page behind inert with no script to download. React Aria Components is used for the combobox and other controls the platform lacks.
12. **A small Express server** instead of `react-router-serve`, to set security headers and caching on files as well as pages.
13. **Preferences live in a cookie on the device,** so the server can apply the theme before the first paint. They are not part of the account.

## Product

14. **Removal first, reason after.** Taking an app out happens at once. The question "why?" comes afterwards and can be ignored, so it can never block the removal.
15. **No "replied to you" notification.** The brief names it, but no screen lets anyone reply. The contract leaves room for it.
16. **Lamps show notes, not status.** A green light would suggest we watch people's servers.
17. **A private, hidden, blocked or unknown rack all look the same: not found.** Saying "private" would confirm that the person exists.
18. **Secrets are the one thing the privacy guard refuses.** Addresses and domains only bring a warning.
19. **Adding an app back clears its "stopped" entry,** so nobody is shown both running and giving up on the same thing.
20. **Imports skip what is already there,** and one invalid entry refuses the whole batch, so a rack is never half-imported.
21. **Link-only racks can be read with the link and nothing more.** They cannot be followed, compared or counted.
22. **Reports are checked only for keys and passwords.** Someone reporting leaked private information may need to quote an address.
23. **A credit is shown only while the reader could open that person's rack.**
24. **One change is tried again when the session's token was replaced in another tab,** and only if the same person is still signed in. Nobody acts as someone else because a tab changed accounts.
25. **The framework ships as one file.** It compresses smaller than in pieces and stays cached when the app changes.
26. **Sixty-two plain sample people stand behind the trends.** The forty-two written ones are too few for any app to reach twenty people who stopped using it, so the pages about giving up had nothing to show.
27. **The 130 KB budget is measured in Brotli,** because that is what the server sends to every current browser over HTTPS. Over plain HTTP browsers only accept gzip, which is about 15% larger: a rack page is then about 148 KB. `npm run budget:size` prints both.

## Joining the parts

28. **The shell is one named file, listed by hand in `vite.config.ts`.** Left alone, the build spread it over a dozen small files and every public page went over the size limit.
29. **When code is lost on the way, it is asked for once more, and then "Try again" loads the page afresh.** Safari never asks twice for a file that failed.
30. **No `interactive-widget` in the viewport tag.** Safari warns about it on every page. The bottom bar already hides while a phone keyboard is open.
31. **Only a session answer the page asked for can clear private data.** What a page arrives with may be old, or made for nobody.
32. **Typing counts as unsaved until its field is empty or gone.** A successful request does not say which form it saved. One needless question is better than lost words.
33. **"Try again" on a failed page is a link to that page.** It works before the script has arrived and without it. With the script, it asks again without leaving.
34. **The browser tests let a few harmless messages through:** the service worker starting halfway through a page, a page change cutting a request short, and a file loaded ahead of time that was not needed. The list is in `tests/support/console.ts`. Anything else in the console fails a test unless that test causes it on purpose.
35. **The site links to its source code, and the repository is private.** The help, privacy and accessibility pages send people there to report problems. The link only works for the owner until the repository is made public or `sourceUrl` in `src/app.config.ts` points somewhere else.
36. **A display name may be a real one, so only addresses, hosts and secrets are questioned,** as in the bio.
37. **Only a rack carries a version (`ETag`).** Settings, want to try and follows are one person's short lists and switches, where the last change winning loses nothing worth a dialog. For the same reason the want-to-try and following lists come whole, not in pages.
38. **Nobody is asked about push messages on the settings page until they are allowed.** Before that there can be no subscription, and asking crashes a page in WebKit's Linux build.
39. **Fonts come from the saved copy first, with no check behind it.** The brief suggests using the copy while asking for a newer one. A font's file never changes under the same name here, so asking would only cost data. The catalogue does work that way.
40. **A person’s page is headed with their name and handle, not “Ada’s rack”.** The owner asked for it. Elsewhere it is “what Ada runs”, or just the name.
41. **Undoing a block brings back your follow, not theirs.** A block ends both, and only your own can be made again for you.
42. **A change the service fails on three times can be discarded.** It is otherwise sent again later. Only answers that say the service was reached count, so a poor connection never offers it.
43. **One extra feature so far: "What differs".** When two devices changed the same rack, the question lists the differences in words above the two versions.
44. **"Keep this device's" makes the account match what the question showed, and nothing is merged.** The one exception is who can see the rack: if it was not changed on this device, the account's setting stays, so that keeping a version never makes a rack more public by surprise.
45. **A deleted account's handle can't be used again,** not even by the same person. Links to the old address must never lead to somebody else.
46. **The service is this repository's own, in TypeScript, and starts from the same image as the site.** It can then use the contract, the privacy check and the rules for figures as they are, and there is one thing to release. The database is the only other part. Its regular jobs are a timer and a table and not a queue, because there are three of them and one service.
47. **Without a mail server the site says that nothing was sent,** and whoever runs it makes the link with a command. Most home servers can't send e-mail that arrives, and a page that says "check your email" would leave people waiting.
48. **The practice service and the real one run the same tests** (`tests/service`), so that what the screens were built against is what they get.
49. **A sign-in link names its account before it is used.** Anyone can ask for a link for their own account and send it to somebody else, who would then add their things to it.
50. **"Sign out everywhere else" is one button, not a list of devices and passkeys.** Nobody can tell from a list which one is the intruder's. Without an e-mail address the first passkey always stays, or an intruder could shut the owner out with the same button.
51. **The image runs the real service unless it is told otherwise.** In practice mode anyone can sign in as anyone, so nobody should get there by leaving a setting out.
52. **What people make here is called a "homelab", not a "rack".** The owner prefers the word. The site is **Homelab** with a capital, somebody’s own is a homelab without one. The drawing is still a server rack, and the code, the database and the service’s addresses still say `rack`: nobody sees those, and changing them would break copies saved on people’s devices. `/my-rack` leads to `/my-homelab` for good.
53. **An app runs on one machine or on none said, and a machine is a drawing of its own.** A friend with a server and a Raspberry Pi asked for it. Someone with one machine is never asked and sees no change, and with several it stays one drawing until the first app is put on one. Machines keep their ids, and an app keeps pointing at a machine that was taken off the list, so that Undo puts everything back. With two machines the first ticks place every app, because what is not on the one can only be on the other.
