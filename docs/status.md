# Status

Last updated 25 December 2026.

## Done

- Every screen in section 5 of the brief, working against the mock, on phones and desktops, light and dark.
- Changing a rack offline and sending the changes later, with a choice when the same rack was changed in two places.
- Compose import that reads the file on the device and keeps none of it.
- Installing as an app, saved copies, and updates that wait for you.
- The contract, a practice service with made-up people, and the OpenAPI file.
- [The service itself](backend-handoff.md): accounts, passkeys, racks and everything else, kept in PostgreSQL. The same cases test it and the practice service, and the browser tests run on both.
- A release action that stores a tested image, and a [guide for TrueNAS](deploy-truenas.md).
- Unit, component and browser tests, and checks on GitHub in Chromium, Firefox and Safari's engine, and on Windows.

## Left

- The improvement rounds in section 15 of the brief stopped after the fifth of at most six, because the owner asked to finish. Two clean rounds in a row were never reached. They are written up in [reviews](reviews).
- The first start on a real TrueNAS server. The checks on GitHub start the same file, but on another system.
- Checks that need a person and real devices: iPhones and Android phones, screen readers, a real pushed message, a passkey on a real device. The steps are in [Accessibility checks](accessibility-manual-tests.md).

## Known problems

- When two devices disagree about who can see a rack, only My rack, Settings and the first run say that a choice is needed. "See it as others do" and Share say only that the change is not sent.
- With that question open in two tabs, the second tab can say "nothing was sent" after the first has answered it, and its buttons can then replace the first answer.
- After a change of yours, pages saved for use offline are gone until you next open them.
- In the first run, going back shows a choice about who can see the rack that was ticked but skipped.

## Known and accepted

- A note on a stopped app can only be reported through the rack it was in, not from the app's page.
- The review queue can miss a report that arrives while it is open, until the next decision or a reload.
- Undoing the removal of a want-to-try entry puts it back with today's date.
- An app's page has no figure for the hardware it usually runs on.
- A rack a moderator has hidden can't be shown again from the site, only with a [command](backend-handoff.md#commands).
- A sign-in link can't say which address it is for until it is used.
- ESLint is held at version 9 and TypeScript at 6.0 by their plugins (decisions 4 and 5).

## Start here next time

1. `npm ci`, `npx playwright install`, `npm run check`, `npm run build`, `npm run test:e2e`.
2. Read [decisions](decisions.md) and the newest file in [reviews](reviews).
3. Fix the known problems above.
