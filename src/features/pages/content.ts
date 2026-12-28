import { appConfig } from '~/app.config';

/** The wording of the text pages: longer than labels, so it has a file beside `messages.ts`. */
export type Block =
  string | { list: string[] } | { link: string; to: string } | { link: string; href: string };

export interface Page {
  title: string;
  intro?: string;
  sections: { title: string; id?: string; blocks: Block[] }[];
}

const { name, sourceUrl, minimumRacksForFigures, offlineRacks } = appConfig;
const source: Block = { link: 'Source code and issue tracker', href: sourceUrl };

export const help: Page = {
  title: 'Help',
  intro: 'How the main parts work.',
  sections: [
    {
      title: 'Your homelab',
      blocks: [
        'Each app you run is one unit in the homelab. New ones go in at the top. Your hardware sits at the bottom.',
        'Open a unit to write why it’s there, move it or take it out. A lit lamp means there is a note to read. It isn’t a status light, because nothing connects to your server.',
      ],
    },
    {
      title: 'More than one machine',
      blocks: [
        'On your homelab page, press Add another machine. Then tick the apps that run on it. Each machine gets a rack of its own.',
        'To move one app, open it and change Runs on.',
      ],
    },
    {
      title: 'Adding apps',
      blocks: [
        'Search the catalogue, or type in an app that isn’t listed. You can also paste a Docker Compose file. It is read in your browser and only the image names are used. You tick what to add.',
      ],
    },
    {
      title: 'Taking apps out',
      blocks: [
        'The app comes out at once. You can then say why, or skip it. You can undo.',
        `Figures about why people stop are only shown once ${minimumRacksForFigures} people back them.`,
      ],
    },
    {
      title: 'Who can see your homelab',
      blocks: [
        {
          list: [
            'Public: anyone, and it counts towards figures.',
            'Link only: anyone who has your private link. It has no preview picture or badge and isn’t counted.',
            'Private: only you.',
          ],
        },
      ],
    },
    {
      title: 'Without an account',
      blocks: [
        'You can change the homelab on the home page without signing up. It stays on your device until you choose to keep it.',
        { link: 'Try it on the home page', to: '/' },
      ],
    },
    {
      title: 'Something wrong?',
      blocks: [
        'To report a homelab, use More, then Report, on its page. To report a problem with the site, open an issue in the source repository.',
        source,
      ],
    },
  ],
};

export const about: Page = {
  title: `About ${name}`,
  intro: appConfig.description,
  sections: [
    {
      title: 'Why it exists',
      blocks: [
        'People post their home server setup on a forum and it is gone in a day. A homelab here stays put, so others can see what you run and what you stopped running.',
      ],
    },
    {
      title: 'How it behaves',
      blocks: [
        {
          list: [
            'It never connects to your server. You type in or paste what you want to show.',
            'No analytics and no advertising.',
            'It never asks for IP addresses, hostnames, domains, ports, exact versions or locations.',
            `It shows no trend from fewer than ${minimumRacksForFigures} homelabs.`,
          ],
        },
      ],
    },
    {
      title: 'The code',
      blocks: ['You can read how it works, and report what is wrong with it.', source],
    },
  ],
};

export const privacy: Page = {
  title: 'Privacy',
  intro: 'What is kept, where it is kept, and how to get it out or remove it.',
  sections: [
    {
      title: 'What your account holds',
      blocks: [
        {
          list: [
            'Your handle, display name and bio.',
            'Your email address, if you sign in by email link.',
            'The public half of your passkeys, if you use them. The private half never leaves your device.',
            'Your homelab, hardware summary, what you call your machines, notes, the apps you stopped using and why.',
            'What you follow, your want-to-try list, who you have blocked or muted, and your notifications.',
            'Your invitation code and how many people joined with it.',
            'If you turn on push notifications, the address your browser gives us to send them to.',
            'Reports you send about other homelabs.',
          ],
        },
        'Searching, and checking whether a handle is free, sends what you typed so that it can be answered. It isn’t kept.',
        'Please don’t put addresses or keys in notes. The site warns you about addresses and refuses things that look like keys or passwords.',
      ],
    },
    {
      title: 'Who can see it',
      blocks: [
        'You choose: public, link only or private. A public homelab can be read by anyone, including search engines, and counts towards figures. It also has a preview picture and a badge. Copies that others have already saved or shared are out of our hands.',
      ],
    },
    {
      title: 'Cookies',
      blocks: [
        'There are two, and neither is used to track you, so there is no cookie banner.',
        {
          list: [
            'hl_session, or __Host-hl_session, keeps you signed in. Scripts can’t read it. It is only set when you sign in.',
            'prefs remembers your appearance and accessibility choices, such as theme and text size. It is only set when you change one.',
          ],
        },
      ],
    },
    {
      title: 'Kept on your device',
      blocks: [
        {
          list: [
            'The practice homelab from the home page. We don’t receive it unless you keep it with an account.',
            `Saved copies of pages you opened, including your own homelab and up to ${offlineRacks} others, so they open without a connection.`,
            'Changes you made while offline, until they are sent.',
            'Whether you said no to installing the app, and this browser’s address for push notifications if you turned them on.',
          ],
        },
        'Signing out or deleting your account clears the saved copies and any changes not yet sent. Clearing this site’s data in your browser removes all of it.',
      ],
    },
    {
      title: 'What we don’t do',
      blocks: [
        'No analytics, no advertising, no tracking cookies and no fingerprinting. Fonts and pictures come from this site, not from other companies.',
        'As with any website, the server that answers you sees your network address. It is not shown to anyone or made part of your homelab.',
      ],
    },
    {
      title: 'Export and deletion',
      blocks: [
        'In Settings you can download your data as a file, and delete your account. Deleting removes your account, homelab and notifications, and takes your name off ideas others credited to you. Only the handle itself is kept, so that nobody else can take over your old address.',
        'Whoever runs this site may keep backups. What you deleted can stay in those for up to 30 days.',
        { link: 'Go to Settings', to: '/settings' },
      ],
    },
    {
      title: 'Questions',
      blocks: ['Open an issue in the source repository. Don’t include private details in it.', source],
    },
  ],
};

export const terms: Page = {
  title: 'Terms',
  intro: `The rules for using ${name}, in plain words.`,
  sections: [
    {
      title: 'Your content',
      blocks: [
        'What you write stays yours. By putting it in a homelab you let this site store it and show it to whoever your visibility setting allows, including in preview pictures and badges for public homelabs.',
      ],
    },
    {
      title: 'What not to post',
      blocks: [
        {
          list: [
            'Other people’s private information.',
            'Abuse or threats.',
            'Spam or advertising.',
            'Anything that pretends to be someone else.',
          ],
        },
      ],
    },
    {
      title: 'Moderation',
      blocks: [
        'Anyone signed in can report a homelab. A moderator may dismiss the report, clear a note or hide the homelab.',
      ],
    },
    {
      title: 'No promises',
      blocks: [
        'The site is offered as it is. It may be wrong, slow or unavailable, and it may change. Notes and figures are other people’s experience, not advice. Keep your own copy of anything you would miss.',
      ],
    },
    {
      title: 'Leaving',
      blocks: ['You can delete your account in Settings at any time.'],
    },
  ],
};

export const accessibility: Page = {
  title: 'Accessibility',
  intro: 'What we aim for, what has been checked and what hasn’t.',
  sections: [
    {
      title: 'The aim',
      blocks: ['The target is WCAG 2.2 level AA.'],
    },
    {
      title: 'What is checked',
      blocks: [
        {
          list: [
            'Automated checks of the code and of colour contrast in every theme.',
            'Tests that work the main controls by keyboard and by their names.',
          ],
        },
        'Automated checks only find some problems.',
      ],
    },
    {
      title: 'What is not tested yet',
      blocks: [
        'The site has not been tested with real screen readers, such as NVDA, VoiceOver or TalkBack. It has not been tested by disabled people.',
        'So we don’t claim that it meets the target.',
      ],
    },
    {
      title: 'Settings that help',
      blocks: [
        'You can choose the theme, higher contrast, less motion, larger text, extra spacing and underlined links, and turn single-key shortcuts off.',
        { link: 'Go to Settings', to: '/settings' },
      ],
    },
    {
      title: 'Report a problem',
      blocks: [
        'Open an issue in the source repository. Say which page, what you were doing and what you use to browse.',
        source,
      ],
    },
  ],
};
