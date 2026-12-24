# Review 6: changing your rack, adding apps and Compose import

Two agents who had not written any of it looked: a code and security reviewer, and a design and accessibility reviewer who used the running pages. A third, who had also written none of it, checked the fixes in Chromium, typed real keystrokes, and tried again to make a pasted file leak.

## Losing work

| Finding                                                                | Result                                                                      |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| An edit made offline and later refused vanished without a word         | Listed with its text and the reason, until dismissed                        |
| Signed out with edits waiting: they waited for ever                    | Says so, with a link to sign in                                             |
| Words typed while a note was being saved were thrown away              | Only the text that was sent is cleared                                      |
| "Save anyway" sent the choices from the first press, not the last      | Sends what is on screen                                                     |
| Undoing an add wiped the app's earlier "stopped using" entry           | Put back as it was                                                          |
| Unsaved notes were lost on leaving the page                            | Kept in memory until saved or signed out                                    |
| Being sent closed the drawer of an app added offline                   | It stays open, with its draft                                               |
| Found in the check: typing in the middle of a note made the caret jump | Fixed afterwards: the box keeps its own text. A browser test types into one |

## Using it

| Finding                                                              | Result                                                              |
| -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Opening a low app on a wide screen jumped to the top                 | The drawer stays in view and scrolls by itself                      |
| Every edit flashed "waiting" and pushed the rack down                | Shown only when it takes more than a moment, in a space kept for it |
| Errors were silent, and focus was lost after eight different buttons | Focus goes to the error, the field or the heading                   |
| "Why did you stop?" opened off the screen on a phone                 | Scrolled into view                                                  |
| Pressing "Move up" twice moved two different apps                    | The page moves with the row, so the button stays under the thumb    |
| Dragging could not go past the edge of the screen                    | The page scrolls while holding                                      |
| Editing rows were 100 pixels tall on a phone                         | About half that, with "Take out" away from the move buttons         |
| Search said "Nothing matches" before it had looked                   | Waits for the answer                                                |
| "Put it back" was read out under another name                        | Same words                                                          |
| Focusing the drawer's close button scrolled the page                 | Found in the check, fixed afterwards                                |

## Privacy

| Finding                                                                     | Result                                                             |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| No warning when Vaultwarden was added to a public rack by a shortcut        | Shown on every way in, and on going public                         |
| The test for leaks only watched the import that works                       | Watches broken, too big, slow, dropped, chosen and abandoned files |
| An image given as a default value was skipped, and a lost reader blamed you | Read properly, and said truthfully with the text kept              |
| The box for choosing between two versions left out some differences         | Shows reasons, system, memory and storage                          |

Nothing from a pasted file was found in requests, the console, storage, caches, cookies, history or the address in any check.

## Not checked

- Screen readers, phone keyboards and real phones.
- Text shared from another app on a real device.
