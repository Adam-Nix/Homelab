# Review 1: the rack page and the shared code under it

Three agents who had not written any of it looked at the running production build: a design critic, an accessibility reviewer and a code reviewer. The lead then read the fixes. Everything below was fixed unless it says otherwise.

## Design

| Finding                                                       | Result                                                          |
| ------------------------------------------------------------- | --------------------------------------------------------------- |
| Share dialog scrolled sideways and hid its close button       | Picture and dialog body now keep to the width                   |
| Rack lost its front panels on phones and read as a plain list | Narrower panels down to 15rem                                   |
| App names broke mid-word in the lists                         | Date drops to the next line instead                             |
| A 40-character name filled the screen                         | Smaller heading past 24 characters, full width                  |
| Unsorted apps looked like monitoring tools                    | Given the mesh panel                                            |
| Long racks buried everything after them on a phone            | Links to the lists above the rack, and the lamp key comes first |
| Tiny text on very wide screens                                | Text grows a little past 160rem                                 |
| Last mounting hole cut in half, wrong icon, wrapped "made-up" | Fixed                                                           |

## Accessibility

axe found nothing in either theme, signed in or out. By hand:

| Finding                                                       | Result                                                           |
| ------------------------------------------------------------- | ---------------------------------------------------------------- |
| Focus was lost when a dialog or sheet closed                  | Closed while still on the page, so the browser gives focus back  |
| The bottom bar covered focused items, and messages covered it | Bar height is known to the whole page                            |
| Undo dropped focus                                            | Focus returns to where it was                                    |
| Script-only buttons did nothing without JavaScript            | Hidden without it; Follow and Want to try are links for visitors |
| Titles changed after moving within the app                    | Same title either way                                            |
| Follow had a changing name and a pressed state                | Only the name changes                                            |
| The More menu stayed open                                     | Closes first, and gives focus back                               |
| Small link targets in lists                                   | Room for a fingertip                                             |

## Code

| Finding                                                            | Result                                                          |
| ------------------------------------------------------------------ | --------------------------------------------------------------- |
| Undo could act on the wrong person after moving on                 | The person travels with the action                              |
| Changing page would have rebuilt the whole shell                   | Server results are handed over beside the screen, not around it |
| A token replaced in another tab was never renewed                  | Renewed once, and only for the same person                      |
| Link-only racks offered following and comparing, which always fail | Not offered. Reports now carry the key                          |
| Opening a unit without script lost the private link's key          | Kept in the form                                                |
| Undo could not be reached from a phone sheet                       | Messages move into the dialog in front                          |
| A blocked person could still be followed, and not unblocked        | Fixed in the page and the mock                                  |
| Forwarding headers from the browser were passed on                 | Replaced with trusted values                                    |
| The file server remembered every address asked for                 | It lists the packed files once                                  |
| A service that is down gave a plain 500                            | A 503 in the contract's format, after 15 seconds at most        |
