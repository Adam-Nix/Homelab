import type { Cable } from '~/api/contract/catalogue';
import type { Finish } from '~/api/contract/racks';

/*
 * A picture is drawn outside any stylesheet, so it repeats the light-theme
 * colours from src/design/tokens.css. A test keeps the two in step.
 */
export const ground = '#ffd22e';
export const ink = '#17150c';

export interface Hardware {
  chassis: string;
  hole: string;
  face: string;
  unitInk: string;
  quiet: string;
  vent: string;
  host: string;
  hostInk: string;
  tabEdge: string;
}

const charcoal: Hardware = {
  chassis: '#24262b',
  hole: '#0b0c0e',
  face: '#363940',
  unitInk: '#f4f4f1',
  quiet: '#c9ccd3',
  vent: '#17181c',
  host: '#ddd9cc',
  hostInk: '#17150c',
  tabEdge: 'none',
};

export const finishes: Record<Finish, Hardware> = {
  charcoal,
  beige: {
    chassis: '#b9ae90',
    hole: '#4f4830',
    face: '#e9e2cd',
    unitInk: '#17150c',
    quiet: '#4f4830',
    vent: '#b9ae90',
    host: '#363940',
    hostInk: '#f4f4f1',
    tabEdge: '#17150c',
  },
  blueprint: {
    ...charcoal,
    chassis: '#10264a',
    face: '#1b3c70',
    unitInk: '#f2f6ff',
    quiet: '#c5d6f2',
    vent: '#0b1b36',
  },
  oxide: {
    ...charcoal,
    chassis: '#3d170e',
    face: '#6b2c1c',
    unitInk: '#fff1e8',
    quiet: '#f0cdbd',
    vent: '#2b0f08',
  },
};

export const cables: Record<Cable, string> = {
  red: '#ff7a6b',
  orange: '#ff9f45',
  green: '#6fd07c',
  teal: '#45c9c1',
  blue: '#7eb0ff',
  pink: '#ff93bd',
  brown: '#d3a06c',
  grey: '#b4bac6',
  white: '#f4f4f1',
  lime: '#c4dd54',
};
