import { createContext, use } from 'react';
import { useHydrated } from './hydration';

export const LocaleContext = createContext('en-IE');

const formats = {
  date: { day: 'numeric', month: 'long', year: 'numeric' },
  short: { day: 'numeric', month: 'short', year: 'numeric' },
  month: { month: 'long', year: 'numeric' },
  time: { hour: 'numeric', minute: '2-digit' },
  full: { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

/**
 * A date in the reader's language and time zone. The server cannot know the
 * time zone, so the first paint uses UTC and the browser corrects it.
 */
export function Time({ iso, format = 'date' }: { iso: string; format?: keyof typeof formats }) {
  const locale = use(LocaleContext);
  const hydrated = useHydrated();
  const text = new Intl.DateTimeFormat(locale, {
    ...formats[format],
    ...(hydrated ? {} : { timeZone: 'UTC' }),
  }).format(new Date(iso));
  return (
    // Browsers word some dates a little differently from the server ("at 9:00" or ", 9:00").
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
