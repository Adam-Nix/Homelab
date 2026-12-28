/**
 * The mock keeps one state for the whole server, and tests run side by side.
 * A person who is changed by a test belongs to that test alone: check this
 * table before using anyone, and add your own line when you do.
 * Sample people are listed in `src/mock/people.ts`.
 *
 * | Person   | Used by                       | What changes                               |
 * | -------- | ----------------------------- | ------------------------------------------ |
 * | ada      | rack, layout (read only)      | notifications marked as seen               |
 * | mara     | rack (read only)              | nothing                                    |
 * | jules    | rack (read only)              | follower count may move                    |
 * | bo       | rack, layout (read only)      | follower count moves                       |
 * | sanjay   | rack, layout (read only)      | nothing                                    |
 * | bellamy  | layout (read only)            | nothing                                    |
 * | kwame    | rack: follow                  | follows bo, then stops                     |
 * | lena     | rack: mute and undo           | mutes jules, then undoes                   |
 * | oskar    | rack: undo after moving on    | mutes bo, then undoes                      |
 * | noor     | rack: want in the phone sheet | saves immich, then undoes                  |
 * | yusuf    | rack: token replaced          | follows ravi, then stops                   |
 * | ravi     | rack (read only target)       | follower count moves                       |
 * | greta    | rack: token of another person | nothing (the change must be refused)       |
 * | tariq    | rack: the other account       | nothing                                    |
 * | meera    | rack: focus after saving      | saves immich, then undoes                  |
 * | farah    | rack: block from the menu     | blocks liam, then unblocks                 |
 * | liam     | rack: blocked by farah        | nothing                                    |
 * | sofia    | rack: blocks amara            | blocks amara, then unblocks                |
 * | amara    | rack: the blocked reader      | nothing                                    |
 * | viktor   | rack: link-only owner         | nothing                                    |
 * | chiara   | rack: reports viktor          | one report (five an hour are allowed)      |
 * | zanele   | rack: reports bartek          | one report                                 |
 * | rowan    | rack: moderator               | hides bartek’s rack, which stays hidden    |
 * | bartek   | rack: the hidden rack         | hidden for the life of the server          |
 * | hugo     | rack: the private rack        | nothing                                    |
 * | priya    | journeys 6: roundup, layout   | nothing                                    |
 * | j1-* to j9-* | journeys: one per journey | made new by each run, so nothing is shared |
 */
export type Handle = string;
