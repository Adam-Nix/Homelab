import { newId } from '~/rules/new-id';
import type { AppRef, Category } from '~/api/contract/catalogue';
import type { AddItem } from '~/api/contract/racks';

/** An app typed in by hand, as it is shown until the service gives it a real ID. */
export function customApp(name: string, category: Category, summary: string): AppRef {
  return {
    id: `new-${newId()}`,
    slug: null,
    name: name.trim(),
    summary: summary.trim(),
    category,
    cable: 'grey',
    caution: null,
  };
}

/** What to send for an app: a catalogue app by ID, a typed one by description. */
export function addInputFor(app: AppRef, acceptPrivacyWarning?: boolean): AddItem {
  const accept = acceptPrivacyWarning ? { acceptPrivacyWarning } : {};
  if (app.slug !== null) return { appId: app.id, ...accept };
  const { name, category, summary } = app;
  return { custom: { name, category, ...(summary ? { summary } : {}) }, ...accept };
}
