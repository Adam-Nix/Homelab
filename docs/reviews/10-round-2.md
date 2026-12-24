# Improvement round 2: the whole site again

Five new agents, none of whom had written any of it: privacy and accounts, accessibility, the brief line by line, a person using it for the first time, and correctness of the code. Each also checked fixes from round 1 that only their writers had checked.

## Fixed

| Finding                                                                                                                        | Severity | Result                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------ | -------- | -------------------------------------------------------------------------------------------- |
| My rack crashed, and kept crashing, when the same note was changed on two devices. A fix from round 1 had caused it            | critical | What has been said is worked out in one place that can't loop. Tested in a browser both ways |
| Signing in with another account's passkey deleted the first person's unsent changes without a word                             | medium   | The page says so before a passkey can be used                                                |
| With a full disk nothing could be changed, even online                                                                         | medium   | Changes are kept in memory and sent, and the page says to stay open                          |
| A browser that refuses storage could never edit again after signing out once                                                   | medium   | There is nothing to clear in a database that never opened                                    |
| A service that accepts and never answers held every page for 15 seconds                                                        | medium   | A page waits one second for the session, and then the browser asks                           |
| An empty rack said that anyone could see its password manager                                                                  | medium   | Said only once there is one                                                                  |
| The note about public password managers and remote access was missing from the first run, "Installed it" and Settings          | medium   | Shown in each, naming the app                                                                |
| Someone arriving from a friend's link was never told what the site is                                                          | medium   | One sentence and a link under the rack                                                       |
| The app page and the roundup gave different counts                                                                             | medium   | The roundup says "other racks" when yours is left out                                        |
| Import asked people to tick apps when there was nothing to tick                                                                | medium   | Its own heading                                                                              |
| The Tab key went to Undo long after the action; messages followed people to the next page and could cover what had focus       | medium   | The shortcut ends when you move on, messages end with the page, and room is left for them    |
| Empty racks in Explore, a bare "Sign in" after pressing Follow, an undone block that lost the follow, and eight smaller points | low      | Fixed                                                                                        |

## Found by running the tests in every browser

- The settings page loaded twice in Safari's engine on Linux. Asking for a push subscription before permission crashes a page there, so it is no longer asked.
- A page that took longer than a third of a second to arrive kept the handle as its title.

## Added

Said in words what differs between two versions of a rack, at the top of the question about which to keep. Proposed by one agent, approved by another with conditions, then by the lead. It is the only extra feature so far.

## Confirmed

The fixes from round 1 for signing out, the Back button, deleting an account, large uploads, names you may not see, and forms read out twice were each tried again by someone else and held.

## Changed at the owner's request

People's pages are headed with their name and handle, no longer "Ada's rack".
