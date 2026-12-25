# Security, front to back

On 25 December 2026 three reviewers who had not written the code went through it: accounts and permissions, servers and hosting, and the browser side. They looked for what studies find in sites built with AI: missing limits, data of other people within reach, secrets left in the code, servers that can be sent to other addresses, and settings that fail open. A fourth then read the fixes.

Nobody found a way into somebody else's account or data without that person's own click, a database injection, a script injection or a secret in the code or its history.

## Found and fixed

| What could happen                                                                                             | Now                                                                                   |
| ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Somebody who once got into an account could add a passkey and stay, and the owner couldn't see or undo it     | An e-mail tells the owner, and Settings has "Sign out everywhere else"                |
| Somebody could send you their own sign-in link. After one press your practice rack went into their account    | The page and the e-mail name the account first                                        |
| Every change stored a copy of the whole rack for a day, so one member could fill the disk                     | The copy is no longer kept                                                            |
| Adding and removing made-up apps without end made a public rack too large to open                             | The last 200 stopped apps are kept, and there is an end to saved apps and devices too |
| A program could make accounts with passkeys without end                                                       | 20 an hour from one place                                                             |
| A signed-in program could read without any limit                                                              | 600 requests a minute                                                                 |
| A slip in `API_MODE`, or leaving it out, started practice mode, where anyone can sign in as anyone            | It refuses to start, and the image starts the real service                            |
| A name with line breaks could add lines to other people's weekly e-mail                                       | Names stay on one line                                                                |
| A moderator could read what somebody wrote after making their rack private                                    | They see nothing of a private rack                                                    |
| Another site on the same domain could swap your session for its own                                           | Over HTTPS the cookie belongs to this address alone                                   |
| The key of a private link could be saved on the device inside a sign-in address                               | Such pages are never saved                                                            |
| A name could put a link of its own into the README badge that others copy                                     | It is written as plain text                                                           |
| Whoever took the handle `ada` would have appeared on the home page, and anybody could be `admin` or `support` | The example is for sample people only, and such names can't be taken                  |
| Slow senders could hold a connection for five minutes                                                         | About a minute and a half at most                                                     |
| Two addresses in `SITE_ORIGIN` gave broken picture links on the site                                          | It uses the first                                                                     |

## What the fourth reviewer found in the fixes

All of it is fixed, and each has a test that fails without its fix.

| What went wrong                                                                                                                                                                       | Now                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Since replies are no longer stored, a repeated request is answered with the newest rack. A device that lost a reply could then write over a change from another device without asking | It asks, as it does after any other clash                                           |
| Something an intruder had asked for a moment before "Sign out everywhere else" was still carried out after it                                                                         | The session is looked at again once it is their turn                                |
| An intruder could use up the account's limits, so that the owner couldn't reach the button                                                                                            | It has a limit of its own for each session, and reading is counted for each address |
| A name from before that broke the new rules made every page with it fail                                                                                                              | The update puts old names in order                                                  |
| "Try again" on a sign-in link dropped the keyboard's place, and signing out could seem to be called off when it was too late                                                          | Both buttons wait where they are                                                    |

## Set up with care

- With a Cloudflare tunnel, remove the open port. [The guide](../deploy-truenas.md#open-it-from-outside-your-home) says why.
- Without `TRUST_PROXY` behind a tunnel, everybody counts as one visitor and shares one set of limits.

## Left as it is

- Without a robot check, a stranger can use up the joining links for an hour, or the five links an hour of one address. Both need the site to be open to strangers, and passkeys still work. It is on [the list](../backend-handoff.md#before-opening-it-to-people).
- A signed-in session can add a passkey, or delete the account by typing its handle, without signing in again. Unlocked devices are worth that much.
- Another website can put text into the box for shared Compose files. Nothing is added until you have looked through it and confirmed.
- `glob` and `minimatch`, used only while the site is built, have warnings about slow patterns. Neither is given anything from outside, and there is no fixed version of what brings them in.

## Not covered

Nobody attacked the running server, Cloudflare's settings or TrueNAS itself, and it isn't a paid security test.
