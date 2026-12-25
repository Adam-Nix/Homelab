# The service

Two reviewers who had not written it read the service, one for security and privacy and one for correctness. One of them then read the fixes. They tried what they could against a real database.

Found sound: sign-in links, passkeys, sessions and cookies, the checks on where a change comes from, database statements, who may see whom, moderator checks, push addresses, what is logged, account deletion.

## Found and fixed

| What went wrong                                                                                  | Now                                                                                      |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| A database restart in the middle of a request ended the whole service                            | Only that request fails                                                                  |
| A stop during Monday's e-mails, or a mail server that was away, lost that week for everyone left | It carries on, or tries again, for a day                                                 |
| Far east of Greenwich the Monday e-mail came twice, first about the wrong week                   | It waits until the week has ended                                                        |
| A database change of more than fifteen seconds could never finish                                | Changes at the start have no time limit                                                  |
| Following somebody at the very moment they block you left the follow                             | The two take turns                                                                       |
| Two ways round the limit of 500 apps                                                             | Checked there too                                                                        |
| Somebody with a closed rack could make a phone buzz by following again and again                 | A phone only buzzes for something new, from somebody you can look up                     |
| Taking an app out put its reported note beyond a moderator                                       | Both notes can be seen and cleared                                                       |
| Limits for each visitor did not hold for somebody with an IPv6 network                           | A network counts as one visitor, and joining by e-mail has a limit for everyone together |
| A repeated request could name somebody who had since blocked you                                 | Such replies are emptied, and the repeat gets the rack as it is now                      |
| Nobody could be put out of an account they had got into                                          | `admin sign-out`                                                                         |

## Left as it is

- A signed-in session can add a passkey without another check. A stolen session is worth that much until the owner uses `admin sign-out`.
