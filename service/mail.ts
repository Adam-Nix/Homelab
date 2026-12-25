import { createTransport } from 'nodemailer';
import type { Config } from './config';

export interface Message {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  /** False when no mail server is set. Links then come from `admin link`. */
  ready: boolean;
  send: (message: Message) => Promise<void>;
}

/** The server itself cannot be used just now, whoever the message is for. */
export class MailServerAway extends Error {}

/** Faults with one message or one address. Everything else would stop the next message too. */
const onlyThisOne = ['EENVELOPE', 'EMESSAGE', 'EMAXRECIPIENTS'];

export function createMailer(settings: Config['mail']): Mailer {
  if (!settings) return { ready: false, send: () => Promise.resolve() };
  const patience = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 };
  const transport = createTransport({ url: settings.url, ...patience }, { from: settings.from });
  return {
    ready: true,
    async send({ to, subject, text }) {
      try {
        await transport.sendMail({ to: { name: '', address: to }, subject, text });
      } catch (error) {
        // The server's own words can repeat the address, so only their code goes into the log.
        const code = error instanceof Error && 'code' in error ? String(error.code) : 'unknown';
        const words = `The mail server did not take a message (${code})`;
        throw onlyThisOne.includes(code) ? new Error(words) : new MailServerAway(words);
      }
    },
  };
}
