import { describe, expect, it } from 'vitest';
import * as z from 'zod/mini';
import { CatalogueApp, StopReason } from '~/api/contract/catalogue';
import { Bio, DisplayName, Handle, HttpsUrl, Note, Slug } from '~/api/contract/primitives';
import { Finish, HardwareInput, Visibility } from '~/api/contract/racks';
import { catalogue } from '~/rules/catalogue';
import { neighbours } from './neighbours';
import { people } from './people';

const CatalogueEntry = z.omit(CatalogueApp, { id: true });
const HYPE = /unlock|supercharge|seamless|elevate|effortless|all-in-one/i;
const DOTTED_NUMBER = /\d\.\d/;
const DOMAIN_OR_ADDRESS =
  /\b[a-z0-9-]+\.(?:com|org|net|io|app|dev|ie|uk|me|local|lan|home|arpa|sh|tv)\b|:\/\/|@|\blocalhost\b|\bport \d/i;

const slugs = new Set(catalogue.map((entry) => entry.slug));
const byHandle = new Map(people.map((person) => [person.handle, person]));
const entries = (person: (typeof people)[number]) =>
  person.apps.map((item) => (typeof item === 'string' ? { app: item } : item));

const unique = (values: string[]) => new Set(values).size === values.length;

function expectValid(schema: z.ZodMiniType, value: unknown, label: string) {
  expect(schema.safeParse(value).success, `${label}: ${JSON.stringify(value)}`).toBe(true);
}

describe('catalogue seed', () => {
  it('has about 64 apps with unique slugs and names', () => {
    expect(catalogue.length).toBeGreaterThanOrEqual(60);
    expect(unique(catalogue.map((entry) => entry.slug))).toBe(true);
    expect(unique(catalogue.map((entry) => entry.name))).toBe(true);
  });

  it.each(catalogue)('$slug matches the contract', (entry) => {
    const { description, officialUrl, similar, ...app } = entry;
    expectValid(CatalogueEntry, app, entry.slug);
    expectValid(HttpsUrl, officialUrl, entry.slug);
    expect(entry.summary.length).toBeLessThan(90);
    expect(entry.summary).not.toMatch(/\.$/);
    expect(`${entry.summary} ${description}`).not.toMatch(HYPE);
    expect(similar.length).toBeGreaterThanOrEqual(2);
    expect(similar.length).toBeLessThanOrEqual(4);
    for (const other of similar) {
      expect(slugs.has(other), other).toBe(true);
      expect(other).not.toBe(entry.slug);
    }
  });

  it('writes image names without a registry host, tag or digest', () => {
    for (const image of catalogue.flatMap((entry) => entry.images)) {
      expect(image).toMatch(/^[a-z0-9._-]+(?:\/[a-z0-9._-]+)?$/);
      const [first, rest] = image.split('/');
      if (rest !== undefined) expect(first, image).not.toContain('.');
    }
    expect(unique(catalogue.flatMap((entry) => entry.images))).toBe(true);
  });
});

describe('people seed', () => {
  it('has 42 people with unique handles and the stated visibility', () => {
    expect(people).toHaveLength(42);
    expect(unique(people.map((person) => person.handle))).toBe(true);
    const count = (visibility: string) => people.filter((person) => person.visibility === visibility).length;
    expect([count('public'), count('link'), count('private')]).toEqual([38, 2, 2]);
    expect(people.filter((person) => person.moderator).map((person) => person.handle)).toEqual(['rowan']);
  });

  it('includes the shortest and longest display names', () => {
    expect(byHandle.get('bo')?.displayName).toHaveLength(2);
    expect(people.some((person) => person.displayName.length === 40)).toBe(true);
  });

  it.each(people)('$handle matches the contract', (person) => {
    expectValid(Handle, person.handle, person.handle);
    expectValid(DisplayName, person.displayName, person.handle);
    expectValid(Bio, person.bio, person.handle);
    expectValid(Visibility, person.visibility, person.handle);
    expectValid(Finish, person.finish, person.handle);
    for (const hardware of person.hardware) expectValid(HardwareInput, hardware, person.handle);
    for (const item of entries(person)) {
      expectValid(Slug, item.app, person.handle);
      expectValid(Note, item.note ?? '', person.handle);
    }
    for (const stopped of person.stopped) {
      expectValid(z.nullable(StopReason), stopped.reason, person.handle);
      expectValid(Note, stopped.note ?? '', person.handle);
    }
  });

  it.each(people)('$handle refers only to things that exist', (person) => {
    const running = entries(person).map((item) => item.app);
    const stopped = person.stopped.map((item) => item.app);
    expect(unique([...running, ...stopped])).toBe(true);
    expect(stopped.length).toBeLessThanOrEqual(4);
    for (const slug of [...running, ...stopped, ...person.followsApps]) {
      expect(slugs.has(slug), slug).toBe(true);
    }
    for (const item of person.stopped) {
      if (item.movedTo !== undefined) expect(running).toContain(item.movedTo);
      expect(item.daysAgo).toBeLessThanOrEqual(person.joinedDaysAgo);
    }
    for (const handle of person.follows) {
      expect(handle).not.toBe(person.handle);
      expect(byHandle.get(handle)?.visibility, handle).toBe('public');
    }
    for (const item of entries(person)) {
      expect(item.addedDaysAgo ?? 0).toBeLessThanOrEqual(person.joinedDaysAgo);
      if (item.creditedTo === undefined) continue;
      const source = byHandle.get(item.creditedTo);
      expect(source?.visibility).toBe('public');
      expect(source && entries(source).map((other) => other.app)).toContain(item.app);
    }
  });

  it('keeps bios and notes free of addresses, versions and hype', () => {
    for (const person of people) {
      const texts = [
        person.bio,
        ...entries(person).map((item) => item.note ?? ''),
        ...person.stopped.map((item) => item.note ?? ''),
      ];
      for (const text of texts) {
        expect(text).not.toMatch(DOTTED_NUMBER);
        expect(text).not.toMatch(DOMAIN_OR_ADDRESS);
        expect(text).not.toMatch(HYPE);
      }
      for (const text of texts.slice(1)) expect(text.length).toBeLessThan(160);
    }
  });

  it('backs at least seven apps with 20 or more public racks', () => {
    const racks = new Map<string, number>();
    for (const person of people.filter((each) => each.visibility === 'public')) {
      for (const { app } of entries(person)) racks.set(app, (racks.get(app) ?? 0) + 1);
    }
    const popular = [...racks].filter(([, count]) => count >= 20).map(([slug]) => slug);
    expect(popular.length).toBeGreaterThanOrEqual(7);
    expect(popular.length).toBeLessThan(10);
    expect(popular).toEqual(expect.arrayContaining(['jellyfin', 'adguard-home']));
  });

  it('has recent activity for the weekly round-up', () => {
    const added = people.filter((person) =>
      entries(person).some((item) => (item.addedDaysAgo ?? Infinity) < 7),
    );
    expect(added.length).toBeGreaterThanOrEqual(12);
    const stopped = people.flatMap((person) => person.stopped.filter((item) => item.daysAgo < 7));
    const repeated = new Set(stopped.map((item) => item.app).filter((app, i, all) => all.indexOf(app) !== i));
    expect(repeated.size).toBeGreaterThanOrEqual(3);
  });
});

describe('neighbours seed', () => {
  const crowd = [...people, ...neighbours].filter((person) => person.visibility === 'public');

  it('adds people with their own handles and consistent racks', () => {
    expect(unique([...people, ...neighbours].map((person) => person.handle))).toBe(true);
    for (const person of neighbours) {
      const running = entries(person).map((item) => item.app);
      expectValid(Handle, person.handle, person.handle);
      expect(unique([...running, ...person.stopped.map((item) => item.app)]), person.handle).toBe(true);
      for (const { app, movedTo } of person.stopped) {
        expect(slugs.has(app)).toBe(true);
        if (movedTo) expect(running).toContain(movedTo);
      }
      for (const app of running) expect(slugs.has(app), app).toBe(true);
    }
  });

  it.each(['nextcloud', 'plex', 'pi-hole', 'watchtower'])('puts at least 20 people behind %s', (app) => {
    const stops = crowd.filter((person) => person.stopped.some((item) => item.app === app));
    expect(stops.length).toBeGreaterThanOrEqual(20);
  });

  it('still leaves most of the catalogue below the minimum', () => {
    const racks = (slug: string) =>
      crowd.filter((person) => entries(person).some((item) => item.app === slug)).length;
    const rare = catalogue.filter(({ slug }) => racks(slug) < 20);
    expect(rare.length).toBeGreaterThan(catalogue.length / 2);
  });
});
