import type { AddItem } from '~/api/contract/racks';
import type { RackEdit, Refusal } from '~/offline/rack-edit';

const ofItem = ({ custom, note }: AddItem) => [custom?.name, custom?.summary, note];

function ofEdit(edit: RackEdit | undefined) {
  switch (edit?.kind) {
    case 'add':
      return ofItem(edit.input);
    case 'import':
      return edit.items.flatMap((one) => ofItem(one.input));
    case 'note':
      return [edit.note];
    case 'reason':
      return [edit.input.note];
    case 'rack':
      return edit.input.hardware?.map((one) => one.name) ?? [];
    default:
      return [];
  }
}

/** Everything someone typed that a refused change, or one dropped with it, was carrying. */
export const typedWords = ({ edit, alsoDropped = [] }: Refusal): string[] =>
  [edit, ...alsoDropped.map((other) => other.edit)]
    .flatMap(ofEdit)
    .filter((words): words is string => Boolean(words?.trim()));
