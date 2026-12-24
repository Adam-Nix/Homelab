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
27. **The 130 KB budget is measured in Brotli,** because that is what the server sends to every current browser over HTTPS. Over plain HTTP browsers only accept gzip, which is about 15% larger: a rack page is then about 139 KB. `npm run budget:size` prints both.
