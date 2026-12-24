# Plan

The brief is `HOMELAB_FRONTEND_PROMPT.md`. This is how it is being built.

1. **Foundation** (lead): tooling, tokens, contract, clients, shell. Branch `foundation`.
2. **Proof** (lead, two data builders): the rack page in every state, against the mock. Reviewed before anything copies it.
3. **Parallel build**, one branch and worktree each, split by folder so that no two agents share a file:
   - Public: home, explore, app page, compare, text pages, images and badge
   - Rack editing: editor, adding, compose import, the offline queue
   - Account: sign in, sign up, first run, settings, invite
   - Following along: want to try, roundup, notifications, moderation
   - PWA: manifest, icons, service worker, install, update, push
   - Tests: main journeys, accessibility, size matrix, budgets
4. **Review** by agents who did not write the code: accessibility, security, design, code, sizes, wording.
5. **Improvement rounds** until two in a row find nothing at medium or above, or six rounds.
6. **Finish**: clean clone, main journeys by hand, documents, report.
