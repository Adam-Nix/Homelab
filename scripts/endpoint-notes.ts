import type { OperationId } from '../src/api/contract/endpoints.ts';

interface EndpointNote {
  summary: string;
  /** Who may call it, checked by the server on every request. */
  who: 'anyone' | 'member' | 'moderator';
  /** Which data the caller may see or change. */
  scope: string;
  /** Statuses besides 200, 400, 422, 429 and 500, which any endpoint can answer. */
  problems?: number[];
}

const own =
  'Only the signed-in person’s own data. The person comes from the session, never from the request.';
const visibleRack =
  'Public racks, the caller’s own, and link-only racks when the right key is given. A private, hidden, blocked or unknown rack answers the same 404, so nobody can tell which it was.';

/** Kept out of the app’s bundle: only the OpenAPI file and the hand-off document use it. */
export const endpointNotes: Record<OperationId, EndpointNote> = {
  getSession: { summary: 'Who is signed in', who: 'anyone', scope: 'The caller’s own session.' },
  signOut: { summary: 'Sign out', who: 'member', scope: 'Ends the caller’s current session only.' },
  checkHandle: {
    summary: 'Is this handle free?',
    who: 'anyone',
    scope: 'Says only yes or no. Rate limited, so that it cannot be used to list people.',
  },
  passkeyRegisterOptions: {
    summary: 'Start signing up with a passkey',
    who: 'anyone',
    scope: 'Creates a single-use challenge that lasts five minutes.',
    problems: [409],
  },
  passkeyRegister: {
    summary: 'Finish signing up with a passkey',
    who: 'anyone',
    scope: 'Creates a new account. The server verifies challenge, origin and signature.',
    problems: [409],
  },
  passkeySignInOptions: {
    summary: 'Start signing in with a passkey',
    who: 'anyone',
    scope: 'Creates a single-use challenge. Never says which accounts exist.',
  },
  passkeySignIn: {
    summary: 'Finish signing in with a passkey',
    who: 'anyone',
    scope: 'Starts a session for the account the verified passkey belongs to.',
    problems: [401],
  },
  sendEmailLink: {
    summary: 'Email a sign-in or sign-up link',
    who: 'anyone',
    scope: 'Answers the same whether or not the address has an account.',
    problems: [409],
  },
  lookAtEmailLink: {
    summary: 'Whose account does this link open?',
    who: 'anyone',
    scope: 'Only for whoever holds the link, and leaves it unused.',
  },
  openEmailLink: {
    summary: 'Use an emailed link',
    who: 'anyone',
    scope: 'Works once, for fifteen minutes. `next` is reduced to a path on this site.',
    problems: [401],
  },
  listApps: { summary: 'Search the catalogue', who: 'anyone', scope: 'Public catalogue data.' },
  getApp: {
    summary: 'One app and how people use it',
    who: 'anyone',
    scope:
      'Figures count public racks only and are withheld below the minimum group size. `viewer` describes the caller.',
    problems: [404],
  },
  exploreRacks: {
    summary: 'Search racks',
    who: 'anyone',
    scope: 'Public racks only, minus people the caller blocked or muted and people who blocked the caller.',
  },
  getRack: { summary: 'One person’s rack', who: 'anyone', scope: visibleRack, problems: [404] },
  compareRacks: {
    summary: 'Compare two racks',
    who: 'anyone',
    scope: `Both racks must be visible to the caller. ${visibleRack}`,
    problems: [404],
  },
  getMyRack: { summary: 'Your rack', who: 'member', scope: own },
  editRack: {
    summary: 'Change visibility, finish or hardware',
    who: 'member',
    scope: `${own} The locked finishes need an invite to have been used.`,
    problems: [403, 412, 428],
  },
  resetLinkKey: {
    summary: 'Replace the private link',
    who: 'member',
    scope: `${own} The old link stops working at once.`,
    problems: [412, 428],
  },
  addItem: {
    summary: 'Add an app to the top of your rack',
    who: 'member',
    scope: `${own} \`creditedTo\` must be a visible rack that has the app.`,
    problems: [409, 412, 428],
  },
  importItems: {
    summary: 'Add several apps at once',
    who: 'member',
    scope: `${own} Apps already in the rack are skipped.`,
    problems: [412, 428],
  },
  editItem: { summary: 'Change an app’s note', who: 'member', scope: own, problems: [404, 412, 428] },
  removeItem: { summary: 'Take an app out', who: 'member', scope: own, problems: [404, 412, 428] },
  reorderItems: {
    summary: 'Put your apps in a new order',
    who: 'member',
    scope: `${own} The list must hold exactly the current items.`,
    problems: [412, 428],
  },
  placeItems: {
    summary: 'Say which machine apps run on',
    who: 'member',
    scope: `${own} Each \`hostId\` must be one of your machines, or null for none.`,
    problems: [404, 412, 428],
  },
  editStopped: {
    summary: 'Say why you stopped using an app',
    who: 'member',
    scope: own,
    problems: [404, 412, 428],
  },
  restoreStopped: {
    summary: 'Undo taking an app out',
    who: 'member',
    scope: own,
    problems: [404, 409, 412, 428],
  },
  deleteStopped: {
    summary: 'Forget that you ever ran an app',
    who: 'member',
    scope: own,
    problems: [404, 412, 428],
  },
  listWants: { summary: 'Your want-to-try list', who: 'member', scope: own },
  addWant: {
    summary: 'Save an app to try',
    who: 'member',
    scope: `${own} \`from\` must be a visible rack.`,
    problems: [404],
  },
  removeWant: { summary: 'Take an app off your list', who: 'member', scope: own, problems: [404] },
  installWant: {
    summary: 'Move an app from your list into your rack',
    who: 'member',
    scope: `${own} Credits the person the idea came from and tells them.`,
    problems: [404, 409],
  },
  getFollowing: { summary: 'People and apps you follow', who: 'member', scope: own },
  followPerson: {
    summary: 'Follow someone',
    who: 'member',
    scope: 'Changes the caller’s list. The person must be visible to the caller.',
    problems: [404],
  },
  unfollowPerson: { summary: 'Stop following someone', who: 'member', scope: own },
  followApp: { summary: 'Follow an app', who: 'member', scope: own, problems: [404] },
  unfollowApp: { summary: 'Stop following an app', who: 'member', scope: own },
  getRoundup: {
    summary: 'Your weekly roundup',
    who: 'member',
    scope: `${own} Trends count public racks only and are withheld below the minimum group size.`,
  },
  listNotifications: { summary: 'Things that are about you', who: 'member', scope: own },
  markNotificationsRead: { summary: 'Mark notifications as read', who: 'member', scope: own },
  getSettings: {
    summary: 'Your account settings',
    who: 'member',
    scope: `${own} The email address is never part of any other answer.`,
  },
  editSettings: { summary: 'Change your account settings', who: 'member', scope: own },
  getHiddenPeople: {
    summary: 'People you blocked or muted',
    who: 'member',
    scope: `${own} The other person is never told.`,
  },
  blockPerson: {
    summary: 'Block someone',
    who: 'member',
    scope: 'Changes the caller’s list and removes follows in both directions.',
    problems: [404],
  },
  unblockPerson: { summary: 'Unblock someone', who: 'member', scope: own },
  mutePerson: { summary: 'Mute someone', who: 'member', scope: own, problems: [404] },
  unmutePerson: { summary: 'Unmute someone', who: 'member', scope: own },
  exportAccount: { summary: 'Download everything held about you', who: 'member', scope: own },
  signOutElsewhere: {
    summary: 'Sign out everywhere else',
    who: 'member',
    scope: `${own} Ends every other session, unused links, and passkeys other than the one in use. Without an email address, the passkey they joined with stays too.`,
  },
  deleteAccount: {
    summary: 'Delete your account',
    who: 'member',
    scope: `${own} \`confirmHandle\` must match. Removes the person everywhere.`,
  },
  getInvite: { summary: 'Your invite code', who: 'member', scope: own },
  previewInvite: {
    summary: 'Who sent this invite?',
    who: 'anyone',
    scope: 'Name and handle of the sender, nothing else.',
    problems: [404],
  },
  getPushKey: { summary: 'Public key for push messages', who: 'anyone', scope: 'Public by design.' },
  subscribePush: { summary: 'Send push messages to this device', who: 'member', scope: own },
  unsubscribePush: {
    summary: 'Stop push messages to this device',
    who: 'member',
    scope: own,
    problems: [404],
  },
  createReport: {
    summary: 'Report a rack or a note',
    who: 'member',
    scope: 'Any rack the caller can see. The person reported is never told who did it.',
    problems: [404],
  },
  listReports: {
    summary: 'Reports waiting for review',
    who: 'moderator',
    scope: 'All reports, without the name of whoever sent them.',
  },
  decideReport: {
    summary: 'Act on a report',
    who: 'moderator',
    scope: 'Dismiss it, clear the text, or hide the rack. Every decision is written to an audit log.',
    problems: [404],
  },
};
