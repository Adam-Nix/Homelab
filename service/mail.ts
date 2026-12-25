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

export function createMailer(settings: Config['mail']): Mailer {
  if (!settings) return { ready: false, send: () => Promise.resolve() };
  const transport = createTransport(settings.url, { from: settings.from });
  return {
    ready: true,
    async send({ to, subject, text }) {
      try {
        await transport.sendMail({ to: { name: '', address: to }, subject, text });
      } catch (error) {
        // The server's own words can repeat the address, so only their code goes into the log.
        const code = error instanceof Error && 'code' in error ? String(error.code) : 'unknown';
        throw new Error(`The mail server did not take a message (${code})`);
      }
    },
  };
}
