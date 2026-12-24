# Review 3: the home page, text pages and pictures

Two agents who had not written any of it looked: a code reviewer, and a design and accessibility reviewer who used the running pages. A third, who had also written none of it, checked the fixes in Chromium. It found two only partly fixed and a few smaller things, fixed afterwards where the table says so. Nobody has checked those later changes by eye.

## Practice rack and home page

| Finding                                                       | Result                                                                        |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| A damaged stored rack stopped the home page loading           | Checked on reading; repeats dropped                                           |
| Half the starter rack could be saved if the catalogue failed  | All three apps or none; the first fix missed one failing search               |
| An unreachable catalogue said "The rack is empty"             | The line is left out                                                          |
| Focus went to the wrong app after a move                      | Follows the app                                                               |
| Six quick-add buttons showed instead of eight                 | One small search for each app                                                 |
| The drawer and the chosen app could not both be seen          | The drawer stays on screen                                                    |
| A message covered "Save note" on a phone                      | Shared change: messages in a sheet sit at the top. Not looked at again        |
| Without script the page still said the rack could be changed  | Those lines are hidden and it says script is needed                           |
| "Keep this rack" was below the fold, and tablets wasted space | Rearranged                                                                    |
| The example panel had a large bare gap and hid an app         | All apps shown, blank ports fill the row. The second row is still mostly bare |
| The note claimed a warning for things it does not catch       | Reworded                                                                      |
| Wrong intro when only some apps had figures                   | Wording for the mixed case                                                    |

## Text size and shortcuts

| Finding                                                         | Result                                                     |
| --------------------------------------------------------------- | ---------------------------------------------------------- |
| At double text size, rack names broke one or two letters a line | Fixed later in the shared rack styles. Not looked at again |
| At double text size, text pages scrolled sideways               | Fixed                                                      |
| At double text size, shortcut descriptions stacked in a sliver  | Rows wrap                                                  |
| The shortcuts listed in help did nothing                        | Switched on                                                |

## Preview pictures

| Finding                                        | Result                       |
| ---------------------------------------------- | ---------------------------- |
| Letters the font lacks left holes in names     | The handle is used instead   |
| An app name it could not draw showed a raw key | The category's name is shown |
| A long handle ran under the rack               | Cut short                    |

## Waiting on account work

| Finding                                                      | Result                                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Nothing brings the practice rack over after sign-up          | Not fixed: sign-up is still being built, so "Keep this rack" is not yet true         |
| Privacy and terms describe export, deletion and saved copies | Not fixed: Settings and saved copies are still being built. Recheck the wording then |

## Not checked

- Screen readers, Firefox and Safari.
- The signed-in home page.
- The load on picture drawing, and Docker.
- "Search for another app" and the "/" shortcut to search, both of which needed parts joined later.
