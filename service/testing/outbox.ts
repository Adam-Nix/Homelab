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
    const links = messages
      .filter((message) => message.to === email.toLowerCase())
      .flatMap(({ text }) => /https?:\/\/\S+\/auth\/email\?token=[\w-]+/.exec(text) ?? []);
    const link = links.at(-1);
    if (!link) return null;
    const { pathname, search } = new URL(link);
    return `${pathname}${search}`;
  };
  return { messages, mailer, linkFor };
}
