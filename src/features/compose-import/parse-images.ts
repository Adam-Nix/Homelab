import { type Document, isAlias, isMap, isScalar, isSeq, parseAllDocuments, visit } from 'yaml';
import { appConfig } from '~/app.config';
import { imageName } from './image-name';

export type ParseError = 'too-big' | 'too-many-services' | 'too-complex' | 'unreadable' | 'no-services';
export type ParseResult = { ok: true; images: string[] } | { ok: false; error: ParseError };

const { maxBytes, maxServices } = appConfig.compose;
/** Real files reuse a block or two. Far more than that is a file built to blow up. */
const maxAliases = 100;
const maxMergeDepth = 5;

const refuse = (error: ParseError): ParseResult => ({ ok: false, error });

export const tooBig = (text: string) =>
  text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes;

/** Follows one alias. Aliases are only ever looked up, never expanded into copies. */
const follow = (node: unknown, doc: Document): unknown => (isAlias(node) ? node.resolve(doc) : node);

const valueOf = (map: unknown, key: string): unknown =>
  isMap(map) ? map.items.find((pair) => isScalar(pair.key) && pair.key.value === key)?.value : undefined;

/** The `image` of a service, its own or one merged in with `<<`. */
function imageOf(service: unknown, doc: Document, depth = 0): string | null {
  const map = follow(service, doc);
  if (!isMap(map) || depth > maxMergeDepth) return null;
  const own = follow(valueOf(map, 'image'), doc);
  if (isScalar(own)) return typeof own.value === 'string' ? own.value : null;
  const merged = valueOf(map, '<<');
  for (const source of isSeq(merged) ? merged.items : [merged]) {
    const found = imageOf(source, doc, depth + 1);
    if (found !== null) return found;
  }
  return null;
}

function countAliases(doc: Document) {
  let count = 0;
  visit(doc.contents, {
    Alias: () => {
      count += 1;
      return count > maxAliases ? visit.BREAK : undefined;
    },
  });
  return count;
}

/**
 * Reads image names out of a Compose file and nothing else. It walks the parsed
 * tree without ever turning it into objects, so environment values, volumes and
 * the rest are never copied anywhere, and nested aliases cannot multiply.
 */
export function parseImages(text: string): ParseResult {
  if (tooBig(text)) return refuse('too-big');
  try {
    const parsed = parseAllDocuments(text, {
      schema: 'core',
      customTags: [],
      // Checking for repeated keys is slow on huge maps, and nothing here needs it.
      uniqueKeys: false,
      // Warnings quote the file, so nothing may be written to the console.
      logLevel: 'silent',
    });
    const images: string[] = [];
    let services = 0;
    let found = false;
    for (const doc of Array.isArray(parsed) ? parsed : []) {
      if (doc.errors.length > 0) return refuse('unreadable');
      if (countAliases(doc) > maxAliases) return refuse('too-complex');
      const list = follow(valueOf(doc.contents, 'services'), doc);
      if (!isMap(list)) continue;
      found = true;
      services += list.items.length;
      if (services > maxServices) return refuse('too-many-services');
      for (const pair of list.items) {
        const name = imageName(imageOf(pair.value, doc) ?? '');
        if (name) images.push(name);
      }
    }
    return found ? { ok: true, images: [...new Set(images)] } : refuse('no-services');
  } catch {
    // The parser's own messages quote the file, so none of them are passed on.
    return refuse('unreadable');
  }
}
