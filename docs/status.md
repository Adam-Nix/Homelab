# Status

Last updated 24 December 2026.

## Done

- Every screen in section 5 of the brief, working against the mock, on phones and desktops, light and dark.
- Changing a rack offline and sending the changes later, with a choice when the same rack was changed in two places.
- Compose import that reads the file on the device and keeps none of it.
- Installing as an app, saved copies, and updates that wait for you.
- The contract, the mock that follows it, the OpenAPI file, a database schema and a handoff guide for building the service.
- A release action that stores a tested image, and a [guide for TrueNAS](deploy-truenas.md).
- Unit, component and browser tests, and checks on GitHub in Chromium, Firefox and Safari's engine, and on Windows.

## Left

- The improvement rounds in section 15 of the brief stopped after the fifth of at most six, because the owner asked to finish. Two clean rounds in a row were never reached. They are written up in [reviews](reviews).
- The service itself. See [Building the service](backend-handoff.md).
- Checks that need a person and real devices: iPhones and Android phones, screen readers, a real pushed message, real passkeys. The steps are in [Accessibility checks](accessibility-manual-tests.md).

## Known problems

- When two devices disagree about who can see a rack, only My rack, Settings and the first run say that a choice is needed. "See it as others do" and Share say only that the change is not sent.
- With that question open in two tabs, the second tab can say "nothing was sent" after the first has answered it, and its buttons can then replace the first answer.
- After a change of yours, pages saved for use offline are gone until you next open them.
- In the first run, going back shows a choice about who can see the rack that was ticked but skipped.

## Known and accepted

- The review queue can miss a report that arrives while it is open, until the next decision or a reload.
- Undoing the removal of a want-to-try entry puts it back with today's date.
- An app's page has no figure for the hardware it usually runs on.
- A rack a moderator has hidden can't be shown again from the site.
- A sign-in link can't say which address it is for until it is used.
- ESLint is held at version 9 and TypeScript at 6.0 by their plugins (decisions 4 and 5).

## Start here next time

1. `npm ci`, `npx playwright install`, `npm run check`, `npm run build`, `npm run test:e2e`.
2. Read [decisions](decisions.md) and the newest file in [reviews](reviews).
3. Fix the known problems above, or start on the service.
