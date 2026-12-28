/** Apart from the rack page's words, so that they come with the dialogs and not before. */
export const messages = {
  shareDialog: {
    title: 'Share this homelab',
    link: 'Link',
    copy: 'Copy link',
    copied: 'Copied',
    copyFailed: 'Your browser didn’t allow that. Select the link and copy it yourself.',
    system: 'Share with an app',
    image: 'Download the picture',
    imageAlt: (name: string) => `A drawing of what ${name} runs`,
    badge: 'README badge',
    badgeHelp: 'Paste this into a Markdown file to show how many apps you run.',
    copyBadge: 'Copy badge code',
    unsent:
      'A change to who can see your homelab has not been sent yet, so others still see the old setting. Share it once the change has gone.',
    privateNote: 'This homelab is private, so its link, picture and badge won’t work for anyone else.',
    linkNote:
      'This link has a key in it. Anyone who has it can see your homelab. There’s no picture or badge.',
  },
  reportDialog: {
    title: (name: string) => `Report ${name}`,
    reason: 'What’s wrong?',
    chooseReason: 'Choose a reason.',
    detail: 'Anything that would help us understand (optional)',
    send: 'Send report',
    done: 'Thanks. A person will look at this.',
    failed: 'The report wasn’t sent. What you wrote is still here, so try again.',
    tooMany: 'You’ve sent several reports in the last hour. Try again later.',
    reasons: {
      'private-information': 'It shows someone’s private information',
      abuse: 'It’s abusive or threatening',
      spam: 'It’s spam',
      impersonation: 'It pretends to be someone else',
      'something-else': 'Something else',
    },
  },
} as const;
