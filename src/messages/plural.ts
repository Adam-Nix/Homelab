interface Forms {
  one: string;
  other: string;
}

const rules = new Intl.PluralRules('en-GB');
const numbers = new Intl.NumberFormat('en-GB');

/** `plural(1, { one: 'app', other: 'apps' })` gives "1 app". */
export function plural(count: number, forms: Forms) {
  return `${numbers.format(count)} ${rules.select(count) === 'one' ? forms.one : forms.other}`;
}

export const apps = (count: number) => plural(count, { one: 'app', other: 'apps' });
export const racks = (count: number) => plural(count, { one: 'homelab', other: 'homelabs' });
export const people = (count: number) => plural(count, { one: 'person', other: 'people' });
