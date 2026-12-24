# Review 8: working offline, installing and notifications

Two agents who had not written any of it looked: a code and security reviewer, and a design and accessibility reviewer who used the running pages. A third, who had also written none of it, checked the fixes in Chromium, and checked the most serious one again after it was fixed.

## Saved copies

| Finding                                                                                                  | Result                                                                      |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Opening the offline page counted as signing out and deleted your saved rack and waiting edits (critical) | It says nothing about who you are. Only an answer the page asked for counts |
| A crafted address made "Try that page again" lead to another website                                     | Only addresses on this site, checked after they are resolved                |
| A reply on its way while you signed out was saved again                                                  | Each reply belongs to the account that asked, or is dropped                 |
| A rack made private stayed on the devices of people who had seen it                                      | Removed on their next visit                                                 |
| With storage full, signing out and saving failed                                                         | A failed save of a copy never stops a request                               |
| On a slow connection you could see the state before your own change                                      | Copies older than your last change are only used with no connection         |
| Invite codes were kept                                                                                   | Never kept or repeated                                                      |

## Using it

| Finding                                                             | Result                                                                             |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| A clock running fast labelled every page a saved copy               | The worker marks the page itself                                                   |
| The offline page treated you as a visitor                           | Shows your own navigation                                                          |
| Notices pushed the page away under your finger                      | They sit over the bottom, and the page makes room                                  |
| "Later" threw keyboard users back to the top                        | Focus returns to where it was                                                      |
| Turning notifications off said nothing to a screen reader           | Announced                                                                          |
| Updating could discard typing after a save that failed              | Typing is protected until the field is empty or gone. That can warn once too often |
| The home-screen offer broke into single letters at double text size | Fixed                                                                              |

## Not checked

- A real iPhone or Android phone, an installed copy, and a real pushed message.
- Screen readers.
- Text shared from another website's form cannot be told apart from a real share. It is only ever shown for you to confirm.
