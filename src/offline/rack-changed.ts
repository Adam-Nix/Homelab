import type { QueryClient } from '@tanstack/react-query';
import type { ApiResult } from '~/api/client';
import type { MyRack } from '~/api/contract/racks';
import { keys } from '~/api/queries';
import { marks } from './marks';
import { accountStore } from './store';

/**
 * For any change to your rack that does not go through `useMyRack`: hand over
 * the reply, so that the screen and the next edit both start from it.
 */
export function rackChangedElsewhere(client: QueryClient, result: ApiResult<MyRack>): void {
  const { handle } = result.data.owner;
  const shown = client.getQueryData<ApiResult<MyRack>>(keys.myRack);
  if (!marks.mayKeep(handle) || (shown && shown.data.owner.handle !== handle)) return;
  client.setQueryData(keys.myRack, result);
  accountStore(handle, client).adopt(result);
}
