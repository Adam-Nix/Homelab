# Improvement round 1: the whole site

Five agents looked at the finished site, each with one concern and none with a hand in the code they read: security and privacy, accessibility, design and screen sizes, code and tests, and wording. Everything below was reproduced before it was reported, and fixed by someone other than the finder.

## Security and privacy

| Finding                                                                                                                          | Result                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| After signing out or deleting the account, the Back button showed the pages with their email address and notes (critical)        | Pages say they depend on the session, and a page kept by the browser reloads itself     |
| Anyone could fill the server's memory with one huge upload (high)                                                                | Counted while reading, and refused above 1 MB                                           |
| Someone who made their rack private was still named, with their newest name, to followers and in notifications                   | You see a name only while you could open that person's rack. In the backend handoff too |
| Display names were not checked for keys and passwords on the server, nor at sign-up at all                                       | Checked in both places                                                                  |
| `npm start` showed stack traces and file paths to visitors                                                                       | Never shown                                                                             |
| Data requests carried no caching rule, though they can hold the private link                                                     | Same rule as pages                                                                      |
| A lost reply to deleting an account could claim it was deleted when only the session had ended (high, found confirming review 7) | Believed only when the handle is free as well. Otherwise it says it cannot tell         |

## Accessibility

| Finding                                                                                  | Result                                       |
| ---------------------------------------------------------------------------------------- | -------------------------------------------- |
| In high contrast, nothing showed which page you were on in the navigation                | Marked in the system's own highlight colours |
| Changes waiting to be sent were announced over and over, and then nothing said they went | Said once, and once more when sent           |
| The first run announced the action before the last one                                   | Action and count are said together           |
| Undo on the practice rack was 25 presses of Tab away                                     | Beside where you were                        |
| Form errors and open messages were read twice; "Put it back" said nothing                | Each said once                               |

## Design and sizes

| Finding                                                              | Result                       |
| -------------------------------------------------------------------- | ---------------------------- |
| Your own rack had lost its front panels and looked like a plain list | Shown wherever there is room |
| A phone on its side had no navigation in view                        | A slim bar                   |
| Long app names broke in the middle of a word                         | The panel gives way first    |
| Buttons, gaps and narrow columns: five smaller points                | Fixed                        |

## Code, tests and wording

- The API document said 200 where the service answers 202 or 204, and promised a version header on replies that have none. Corrected.
- "Try again" could leave the error on screen when the answer came quickly. This was found by running every test in Safari's engine on a slow machine. It now counts as a fresh visit to the page.
- Nine journeys from section 14 of the brief had no test that walked them from end to end. They have now, on a phone and on a desk, one with the keyboard alone.
- Two helpers and two test screens existed twice.
- "Unlock" is on the brief's list of words not to use, and was in four places. Gone, along with two warnings that sounded like threats.

## Left as it is

- An invitation names whoever sent it, even if their rack is private: they handed the code out themselves.
- Follower counts include people whose racks you cannot see. A number names nobody.
- The settings page of a deployed site is last-write-wins. Only racks detect that two devices changed them.

## Proposed

Marking only what differs when two devices changed the same rack. Not decided yet at the time of writing; see `docs/ideas.md`.
