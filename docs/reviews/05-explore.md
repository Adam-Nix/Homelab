# Review 5: Explore, app pages and Compare

Two agents who had not written any of it looked: a code reviewer, and a design and accessibility reviewer who used the running pages. A third, who had also written none of it, checked the fixes in Chromium and found smaller things. Some were changed afterwards, and nobody has checked those changes by eye.

## Explore

| Finding                                                                   | Result                                                                                  |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| A failed filter change replaced the whole page and lost what was typed    | Only the list shows the error                                                           |
| A pause in typing could undo "Clear filters" on a slow connection         | Fixed                                                                                   |
| Words typed within a moment of "Clear filters" are wiped, and focus jumps | Not fixed                                                                               |
| Without script only the first 20 racks could be reached                   | A next-page link                                                                        |
| Purpose links and "Remove that filter" dropped focus                      | Focus goes to the list heading                                                          |
| Arrowing through a list filled the browser history                        | Filter changes replace the entry, so Back leaves Explore rather than undoing one filter |
| Purpose buttons pushed the racks off a phone screen                       | Folded away on narrow screens                                                           |
| Rows were tall, so a phone showed few racks                               | Name and facts share a line. Height not measured again                                  |

## App pages

| Finding                                                       | Result                                                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| "31 of 32" drew the same bar as "32 of 32"                    | A part never fills the bar                                                            |
| Sideways scroll at double text size                           | Fixed                                                                                 |
| Patch cables did not look plugged in, and tabs stretched      | Cables fill the width and ports are one size. The app in the middle still has no port |
| Narrow screens show no cables                                 | Not changed: there the lists stand on their own                                       |
| Wrong heading level under "Moves"                             | Fixed                                                                                 |
| "See racks that run it" when none do                          | Now "Look for racks that run it". It can still find none                              |
| Only the reasons for leaving showed, with no word on the rest | Says when nobody who keeps it has written why                                         |
| Nothing about what hardware an app runs on                    | Not fixed: the page has no such figure                                                |

## Compare

| Finding                                                    | Result                           |
| ---------------------------------------------------------- | -------------------------------- |
| The "change sides" form vanished when the service was slow | Fixed                            |
| A badly typed handle showed only the browser's bubble      | A written error beside the field |
| On a phone, cables ran off into nothing                    | A port tab at each end           |

## Not checked

- Screen readers, real forced colours, Firefox, Safari and real devices.
- WCAG text spacing and loading placeholders by eye.
- A blocked pair on Compare.
- Signed-in views after the fixes.
