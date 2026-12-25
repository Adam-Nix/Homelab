import * as z from 'zod/mini';

/** Opaque: clients must never parse an ID. */
export const Id = z.string().check(z.minLength(1), z.maxLength(64));
export const Timestamp = z.iso.datetime();
export const Handle = z
  .string()
  .check(z.regex(/^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])$/, 'Use 2 to 30 letters, numbers or hyphens.'));
export const Slug = z.string().check(z.regex(/^[a-z0-9][a-z0-9-]{0,63}$/));
/**
 * Names stand on one line, also in the weekly e-mail, where a line break would let somebody write
 * lines of their own. Marks that turn the direction of what follows go too.
 */
const oneLine = z.overwrite<string>((text) =>
  text.replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '').replace(/[\s\p{Cc}]+/gu, ' '),
);
export const DisplayName = z.string().check(oneLine, z.trim(), z.minLength(2), z.maxLength(40));
export const AppName = z.string().check(oneLine, z.trim(), z.minLength(1), z.maxLength(40));
export const Note = z.string().check(z.trim(), z.maxLength(280));
export const Bio = z.string().check(z.trim(), z.maxLength(400));
export const Email = z.email().check(z.maxLength(254));
export const HttpsUrl = z.url({ protocol: /^https$/ });
export const Count = z.int().check(z.nonnegative());

export const pageOf = <T extends z.ZodMiniType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.nullable(z.string()) });

export const PageQuery = z.object({
  cursor: z.optional(z.string().check(z.maxLength(200))),
  limit: z.optional(z.coerce.number().check(z.int(), z.minimum(1), z.maximum(60))),
});

/**
 * A number worked out from many racks. When too few racks back it, the server
 * sends no number at all, so a client cannot show one by mistake.
 */
export const Figure = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ok'), value: Count, basis: Count }),
  z.object({ status: z.literal('not-enough-data'), minimum: Count }),
]);
export type Figure = z.infer<typeof Figure>;

/** RFC 9457 problem details, plus field errors and a reference code. */
export const Problem = z.object({
  type: z.string(),
  title: z.string(),
  status: z.int(),
  detail: z.optional(z.string()),
  reference: z.optional(z.string()),
  errors: z.optional(z.array(z.object({ field: z.string(), message: z.string() }))),
  retryAfterSeconds: z.optional(z.int()),
});
export type Problem = z.infer<typeof Problem>;

export const Empty = z.null();
