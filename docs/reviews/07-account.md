# Review 7: signing in, the first run and settings

Two agents who had not written any of it looked: a code and security reviewer, and a design and accessibility reviewer who used the running pages. A third, who had also written none of it, checked the fixes in Chromium, and checked a second round of fixes after that.

## Accounts and private data

| Finding                                                                     | Result                                                                  |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| A flagged note was published by pressing "Try adding them again" (critical) | Trying again never accepts a warning. That has its own button           |
| Opening someone's sign-in link switched accounts and deleted unsent edits   | Says who is signed in now and how many changes would go, before you act |
| One press in the first run removed an app you already had, with its note    | Only apps added in this visit can be taken out there                    |
| Other tabs kept a signed-out account and could save it again                | Every tab empties and reloads                                           |
| Someone else signing in after a session ran out inherited waiting edits     | Checked on every arrival                                                |
| Sign-up told a stranger whether an address had an account                   | Same answer either way                                                  |
| With no script, settings put what you typed in the address                  | Forms wait for the script                                               |
| Notes typed before signing up were lost on apps picked in the meantime      | Written onto them. A different note already there is left alone         |
| Apps picked on a shared computer were offered to the next person            | Cleared on signing out                                                  |
| A lost reply to deleting an account said it had failed                      | Asks who is signed in, then says what happened                          |

## Using it

| Finding                                                                | Result                                    |
| ---------------------------------------------------------------------- | ----------------------------------------- |
| "Send it again" flashed the form back and hid any error                | The screen stays, and says "Sent again"   |
| Two quick changes to notifications undid each other on screen          | Sent in order, and shown as you left them |
| Focus was lost after signing out, retrying and changing address        | Goes to the new heading, warning or field |
| A new rack is public from the first app, and nothing said so           | Said on the first step                    |
| "Sign in again" had no link, and failures blamed your connection       | A link, and words that fit the failure    |
| Text ran off the side at double size on a narrow screen                | Fixed, with a test                        |
| The choices of who can see a rack had different names on three screens | One list, used by all three               |

## Not fixed

- The page for a sign-in link cannot say which address it is for. The service would have to answer that without using the link up.
- When an app already has a different note, the one typed before signing up is kept on the device, but nothing says so.

## Not checked

- Real passkey devices, screen readers and real phones. Passkeys were tested with Chromium's stand-in.
