import type { MyRack } from '~/api/contract/racks';
import { plural } from '~/messages/plural';
import type { RackEdit } from './rack-edit';

const appName = (rack: MyRack, id: string) =>
  [...rack.items, ...rack.stopped].find((one) => one.id === id)?.app.name ?? 'an app';

function what(edit: RackEdit, rack: MyRack): string {
  switch (edit.kind) {
    case 'add':
      return `adding ${edit.app.name}`;
    case 'import':
      return 'your import';
    case 'note':
      return `your note on ${appName(rack, edit.itemId)}`;
    case 'remove':
      return `taking out ${appName(rack, edit.itemId)}`;
    case 'restore':
      return `putting back ${appName(rack, edit.stoppedId)}`;
    case 'reason':
      return `why you stopped using ${appName(rack, edit.stoppedId)}`;
    case 'forget':
      return `clearing ${appName(rack, edit.stoppedId)} from your stopped list`;
    case 'reorder':
      return 'the new order';
    case 'place':
      return 'which machine your apps run on';
    case 'rack':
      return 'your homelab settings';
  }
}

export const messages = {
  /** `why` is the service's own sentence. */
  notSaved: (edit: RackEdit, rack: MyRack, why: string, others: number) =>
    `Not saved: ${what(edit, rack)}. ${why}${
      others > 0
        ? ` ${plural(others, { one: 'later change to it was', other: 'later changes to it were' })} not sent either.`
        : ''
    }`,
  /** Shown above the button that gives the change up. */
  stuck: (edit: RackEdit, rack: MyRack, others: number) =>
    `The service can’t take one change at the moment: ${what(edit, rack)}. It will be sent later, or you can discard it.${
      others > 0
        ? ` ${plural(others, { one: 'later change to it goes', other: 'later changes to it go' })} with it.`
        : ''
    }`,
  unreadable: 'A change saved on this device could not be read, so it was not sent.',
  signIn: 'Sign in to carry on.',
};
