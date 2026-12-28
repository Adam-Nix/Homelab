/** Practice mode’s words, apart so that a first visit to sign-up does not carry them. */
export const practiceMessages = {
  title: 'Practice mode: no email is really sent',
  open: 'Open the sign-in link',
  none: 'No account uses that address, so no link was made. Try a sample person or make a homelab.',
  people: 'Or sign in as a sample person',
  as: (name: string) => `Sign in as ${name}`,
};

export const samplePeople = [
  { handle: 'ada', name: 'Ada' },
  { handle: 'mara', name: 'Mara' },
  { handle: 'rowan', name: 'Rowan, the moderator' },
] as const;
