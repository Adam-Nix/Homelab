import type { Input, OperationId, Output } from './contract/endpoints';

export interface ApiResult<T> {
  data: T;
  /** Version tag to send back in `ifMatch` when editing. */
  etag: string | null;
  /** Set when the service worker answered from a saved copy. */
  savedAt: string | null;
}

export interface CallOptions {
  signal?: AbortSignal;
  /** Reuse the same key when repeating a call whose reply was lost. */
  idempotencyKey?: string;
}

type Call<K extends OperationId> =
  object extends Input<K>
    ? (input?: Input<K>, options?: CallOptions) => Promise<ApiResult<Output<K>>>
    : (input: Input<K>, options?: CallOptions) => Promise<ApiResult<Output<K>>>;

/** Everything a screen may ask of the service. Real and mock clients both satisfy it. */
export type ApiClient = { [K in OperationId]: Call<K> };
