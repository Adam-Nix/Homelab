# Status

Last updated 24 December 2026.

## Done

- Every screen in section 5 of the brief, working against the mock, on phones and desktops, light and dark.
- Changing a rack offline and sending the changes later, with a choice when the same rack was changed in two places.
- Compose import that reads the file on the device and keeps none of it.
- Installing as an app, saved copies, and updates that wait for you.
- The contract, the mock that follows it, the OpenAPI file, a database schema and a handoff guide for building the service.
- Unit, component and browser tests, and checks on GitHub in Chromium, Firefox and Safari's engine, and on Windows.

## Left

- The improvement rounds in section 15 of the brief. Two are finished and written up in [reviews](reviews), and the third is under way.
- The service itself. See [Building the service](backend-handoff.md).
- Checks that need a person and real devices: iPhones and Android phones, screen readers, a real pushed message, real passkeys. The steps are in [Accessibility checks](accessibility-manual-tests.md).

## Known and accepted

- The review queue can miss a report that arrives while it is open, until the next decision or a reload.
- Undoing the removal of a want-to-try entry puts it back with today's date.
- An app's page has no figure for the hardware it usually runs on.
- A rack a moderator has hidden can't be shown again from the site.
- In Safari's engine, turning the device or resizing the window with text at 200% can leave a box too wide until the page is opened again.
- A sign-in link can't say which address it is for until it is used.
- ESLint is held at version 9 and TypeScript at 6.0 by their plugins (decisions 4 and 5).

## Start here next time

1. `npm ci`, `npx playwright install`, `npm run check`, `npm run build`, `npm run test:e2e`.
2. Read [decisions](decisions.md) and the newest file in [reviews](reviews).
3. Pick up the improvement rounds, or start on the service.
