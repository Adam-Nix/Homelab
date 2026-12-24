import { appConfig } from '~/app.config';

/** Names the file for what it is, whose it is and when it was made. */
export const exportName = (handle: string, exportedAt: string) =>
  `${appConfig.shortName.toLowerCase()}-${handle}-${exportedAt.slice(0, 10)}.json`;

export function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers start reading the file only after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
