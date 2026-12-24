# Review 4: want to try, roundup, notifications and moderation

Two agents who had not written any of it looked: a code reviewer, and a design and accessibility reviewer who used the running pages. A third, who had also written none of it, checked the fixes in Chromium. It found two only partly fixed, and further changes followed. Nobody has checked those in a browser. The last of them was committed as unfinished work before the full check had passed; the unit tests for these screens passed when this record was written.

## Review queue

| Finding                                                              | Result                                                                                           |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| One decision hid the remaining open reports                          | The queue is fetched again after a decision                                                      |
| New reports arriving meanwhile gave duplicates and were missed       | Duplicates removed. Partly fixed: a new report can stay unseen until the next decision or reload |
| "Already decided" left the stale card and dropped focus              | The card goes and focus moves on                                                                 |
| A slow answer pulled focus from another card                         | Focus is left alone                                                                              |
| A removed app's report looked like a whole-rack one and "cleared" it | Named correctly; only dismiss and hide are offered                                               |
| A second decision could be sent while one was waiting                | The card's other actions wait                                                                    |
| A hidden or private rack's text "didn't load"                        | The report carries the text, and the link says it may not open                                   |

## Want to try

| Finding                                                 | Result                                                    |
| ------------------------------------------------------- | --------------------------------------------------------- |
| A second press sent a second request and a false error  | Repeats are ignored                                       |
| Replies out of order brought removed apps back          | Each reply removes only its own app                       |
| "Installed it" and Remove on one app could both be sent | Each blocks the other                                     |
| Undo dropped focus and said nothing                     | Focus goes to the app, and the return is announced        |
| Undo could also bring back apps removed meanwhile       | Only the undone app is added                              |
| Undo puts the app at the top with today's date          | Not fixed: the service has no way to restore the old date |

## Roundup, notifications and large text

| Finding                                               | Result                                                                    |
| ----------------------------------------------------- | ------------------------------------------------------------------------- |
| A muted person was listed as having nothing new       | Left out                                                                  |
| Notifications wrapped badly at double size on a phone | Fixed later                                                               |
| Logo and headings broke apart at large text           | The header wraps and the logo keeps its size. Headings were not rechecked |

## Not checked

- Screen readers, Firefox, Safari and real touch devices.
- "Show more" on notifications, and grouped notifications, in a browser.
- "Installed it" while offline edits are waiting.
- The developer panel's buttons in the running app during review.
