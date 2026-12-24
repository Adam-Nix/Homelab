export const messages = {
  save: 'Want to try',
  onList: 'On your list',
  saved: (name: string) => `${name} is on your list`,
  notSaved: (name: string) => `${name} wasn’t saved. Try again in a moment.`,
  removed: (name: string) => `${name} is off your list`,
  notRemoved: (name: string) => `${name} is still on your list. Try again in a moment.`,
} as const;
