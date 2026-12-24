/** One channel for each tab. A channel never hears its own messages. */
export interface TabMessage {
  handle?: string;
  cleared?: boolean;
}

export const channel =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('homelab-offline');

export const tellOtherTabs = (message: TabMessage) => channel?.postMessage(message);
