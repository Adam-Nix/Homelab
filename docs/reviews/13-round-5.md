# Improvement round 5

Three new agents: changing a rack offline and on two devices, the whole site used by four kinds of people, and privacy with the contract and the code. The owner then asked to finish, so the third agent was stopped before it reported, and there was no sixth round.

## Fixed

| Finding                                                                                                                                                                     | Severity | Result                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------- |
| When two devices disagreed about who can see a rack, Settings and the first run said the change would be sent, though it waited for a choice that was asked only on My rack | high     | Both say it is not sent and link to the choice |
| After adding apps from a compose file in the first run, the panel said there was nothing new to add                                                                         | medium   | The panel closes and says how many were added  |
| The first run went on saying "waiting" after the change had been sent                                                                                                       | low      | Fixed                                          |
| A report could be sent without a reason, and was filed as the most serious one                                                                                              | low      | Asks for a reason                              |
| With JavaScript off, opening an app on a phone landed far from its details                                                                                                  | low      | Lands on them                                  |
| A word broken at its hyphen, a wrong count of mistakes at sign-up, one finish with two names, an uneven menu                                                                | low      | Fixed                                          |

Running every browser test in Safari's engine also turned up three faults, all fixed:

- If the connection dropped while My rack was still loading, Safari never asked again for the file that sends changes. They stayed on the device until the page was reloaded. The pages that change a rack now bring that file with them.
- Headings of groups of choices kept their old width when the window got narrower.
- A long word in Explore pushed the page sideways at double text size.

## Left, and listed in [status](../status.md)

- See it as others do, Share, and My rack once the question has been closed still say only that the change is not sent, not that it waits for a choice (part of the high finding).
- With the question open in two tabs, the second can say "nothing was sent" after the first has answered it (medium).
- Pages saved for use offline are dropped after a change of yours, until they are next shown (low).
- In the first run, going back shows a choice that was ticked but skipped (low).

## Not reviewed

The first fix in the table, the three for Safari and the TrueNAS set-up were written and checked by the lead alone. The privacy and contract part of this round was not finished. Round 4 covered the same ground.
