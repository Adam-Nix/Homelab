# Improvement round 3

Four new agents: changing a rack and offline work, accounts and privacy, accessibility and layout, and the site as four different people would meet it, with the documents.

## Fixed

| Finding                                                                                                                                          | Severity | Result                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------- |
| Keeping this device's version could lose an app that was put back and a reason that was written, when the other device had touched the same ones | high     | The account is now brought to exactly what the question showed. A test with 150 random pairs of racks checks it |
| "This device: Private" could leave the rack open to people with the link                                                                         | high     | A setting changed on this device is always sent                                                                 |
| After a session ended, the question about two versions showed this device's notes as blank                                                       | high     | The missing words are filled in from the account before anything is shown, compared or sent                     |
| "Make my rack link-only" said it was done while the change was still waiting and the rack was public                                             | high     | Says the rack stays public until the change is sent, everywhere the button appears                              |
| "Saved" was said of changes that were only waiting                                                                                               | medium   | Says that they wait, and that others still see the old setting                                                  |
| Settings gave no way to sign in after the session had ended                                                                                      | medium   | A link to sign in                                                                                               |
| The owner of a rack a moderator had hidden was never told                                                                                        | medium   | Said on My rack, on their page, in Settings and in the share dialog                                             |
| Quick taps on apps in the first run were dropped                                                                                                 | medium   | Every tap counts, in order                                                                                      |
| Making an account from a friend's link never led back to the friend                                                                              | medium   | The last step of the first run offers the way back                                                              |
| Sign-up scrolled sideways, and the two-versions buttons covered half the dialog, with very large text                                            | medium   | Fixed, with tests                                                                                               |
| Squeezed messages, broken words, silence after Dismiss, a count that didn't add up, a wrong error for "Add a passkey"                            | low      | Fixed                                                                                                           |

## Found by the lead

- Keeping this device's version could have made a rack public again that had been made private on another device. The account's setting now stays unless it was changed here.
- Two files whose names differed only by a capital letter could not exist side by side on Windows. The check on GitHub caught it.
- Text boxes and group headings would not shrink in Safari's engine with text at 200%.
- Two quick taps on a rack could add an extra step to the Back button.

## Left on purpose

A moderator can't show a hidden rack again. The brief asks only for hiding, so it is in [ideas](../ideas.md).
