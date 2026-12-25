import type { Mailer, Message } from '../mail';

/** Takes messages in place of a mail server, and gives back the link in the last one to an address. */
export function createOutbox() {
  const messages: Message[] = [];
  const mailer: Mailer = {
    ready: true,
    send(message) {
      messages.push(message);
      return Promise.resolve();
    },
  };
  const linkFor = (email: string) => {
    const last = messages.findLast((message) => message.to === email.toLowerCase());
    const link = /https?:\/\/\S+\/auth\/email\?token=[\w-]+/.exec(last?.text ?? '')?.[0];
    if (!link) return null;
    const { pathname, search } = new URL(link);
    return `${pathname}${search}`;
  };
  return { messages, mailer, linkFor };
}
