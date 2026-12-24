# Review 2: offline editing

Two agents who had not written any of it read the code and reproduced faults in tests against the sample service. Neither used a real browser. A third, who had also written none of it, checked the first round of fixes with tests, again with no browser. It found one fix that no test guarded and five gaps. Those were fixed afterwards, each with a test that failed first, and nobody independent has checked that second round.

## Accounts and clearing

| Finding                                                                    | Result                                                                         |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Waiting edits could be written into the rack of whoever signed in next     | Each send is tied to the person the edits belong to, and other replies refused |
| Choosing a version after switching accounts stored the other person's rack | The owner is checked first                                                     |
| Other tabs kept a signed-out person's data, and could save it again        | Every tab is emptied and reloaded, and late edits are refused                  |
| A clear that failed part way was never tried again                         | Marked as pending and retried before anyone new is taken on                    |
| An expired session left the rack on the device                             | Only what the waiting edits need is kept                                       |
| Damaged or out-of-date stored values broke the rack or blocked the queue   | Checked on reading; bad ones are dropped and reported                          |

## Merging and sending

| Finding                                                      | Result                                                |
| ------------------------------------------------------------ | ----------------------------------------------------- |
| Changes made elsewhere could be overwritten without asking   | The remaining edits are checked first                 |
| "Keep mine" reverted untouched things, including privacy     | Only what you changed is applied to the newer copy    |
| A note typed offline could vanish if the app was added twice | It moves onto the app, or you are asked               |
| A refused add left edits that depended on it to fail oddly   | Dropped together, with one message, and the text kept |
| A request to wait was ignored                                | Honoured                                              |

## Found when checking the fixes

| Finding                                                            | Result                                     |
| ------------------------------------------------------------------ | ------------------------------------------ |
| No test failed if edits stopped being tied to their owner          | Test added                                 |
| An edit queued during a merge could be lost                        | The merge happens as the record is written |
| A stale tab could write private notes back after the session ended | Only the cut-down copy is stored           |
| Clearing while a version was being fetched brought the rack back   | Checked again after every wait             |
| A request to wait was still ignored when reading                   | Honoured for every request                 |
| Without browser locks, clearing during a send raised an error      | Ends quietly                               |

## Left as it is

After signing back in, a view of two clashing versions can show other notes as blank. The person who made the fixes reported this.

## Not checked

- A real browser after the second round. After the first, its builder tried two tabs in Chromium.
- Firefox, Safari, and browsers without locks in real use.
- Saved pages and offline page loads, which need the service worker.
- A new account reusing a deleted account's name.
