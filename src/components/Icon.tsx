import styles from './Icon.module.css';

/**
 * Drawn for this project on a 20px grid: 1.75px strokes, square ends and hard
 * corners, like the pictograms engraved on equipment panels.
 */
const paths = {
  // Purposes
  media: 'M3 4h14v12H3zM8.5 7.5v5l4-2.5z',
  photos: 'M3 4h14v12H3zM3 13l4-4 4 4 2.5-2.5L17 14M13 7.5h.01',
  files: 'M3 16V4h5l2 2.5h7V16z',
  documents: 'M5 3h7l3 3v11H5zM8 9h4M8 12.5h4',
  network: 'M8 3h4v4H8zM3 13h4v4H3zM13 13h4v4h-4zM10 7v3M5 13v-3h10v3',
  'smart-home': 'M3 9.5 10 3l7 6.5V17H3zM10 17v-4.5',
  cameras: 'M3 5h10v7H3zM13 8l4-2.5v6L13 9M6 12v4M3.5 16h5',
  passwords: 'M4 9h12v8H4zM7 9V6a3 3 0 0 1 6 0v3M10 12v2',
  'remote-access': 'M3 4h14v9H3zM7 17h6M10 13v4M8 7l2 1.5L8 10',
  monitoring: 'M3 10h3.5L8.5 5l3 10 2-5H17',
  dashboards: 'M3 3h6v8H3zM11 3h6v4h-6zM11 9h6v8h-6zM3 13h6v4H3z',
  development: 'M7 6l-4 4 4 4M13 6l4 4-4 4',
  reading: 'M10 5v12M10 5C8 3.8 5.5 3.5 3 4v11.5c2.5-.5 5-.2 7 1.5 2-1.7 4.5-2 7-1.5V4c-2.5-.5-5-.2-7 1z',
  household: 'M4 3v5a2 2 0 0 0 4 0V3M6 10v7M13 17V3c2.5 1 3.5 4 3.5 7H13',
  backups: 'M3 5h14v4H3zM4 9v7h12V9M8 12h4',
  automation: 'M3 5h5v4H3zM12 11h5v4h-5zM8 7h6.5v4M12 13H5.5V9',
  other: 'M3 6h14v8H3zM6 10h.01M9 10h5',
  // Actions and navigation
  rack: 'M3 3h14v4H3zM3 8h14v4H3zM3 13h14v4H3zM5.5 5h.01M5.5 10h.01M5.5 15h.01',
  explore: 'M9 3a6 6 0 1 0 0 12A6 6 0 0 0 9 3zM13.5 13.5 17 17',
  bookmark: 'M5 3h10v14l-5-4-5 4z',
  roundup: 'M4 4h12v13H4zM4 8h12M7 2.5V5M13 2.5V5M7 11.5h6M7 14h4',
  bell: 'M5 14V9a5 5 0 0 1 10 0v5l1.5 1h-13zM8.5 17.5h3',
  person: 'M10 3a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM3.5 17c.5-3 3-4.5 6.5-4.5s6 1.5 6.5 4.5',
  settings: 'M3 6h8M15 6h2M3 14h2M9 14h8M13 4v4M7 12v4',
  add: 'M10 4v12M4 10h12',
  close: 'M5 5l10 10M15 5 5 15',
  check: 'M4 10.5 8 15l8-9.5',
  up: 'M10 16V4M5 9l5-5 5 5',
  down: 'M10 4v12M5 11l5 5 5-5',
  top: 'M4 3h12M10 17V7M5.5 11.5 10 7l4.5 4.5',
  forward: 'M4 10h12M11 5l5 5-5 5',
  back: 'M16 10H4M9 5l-5 5 5 5',
  chevron: 'M5 7.5l5 5 5-5',
  share: 'M10 12V3M6.5 6 10 2.5 13.5 6M4 10v7h12v-7',
  link: 'M8.5 11.5l3-3M7 9l-2.5 2.5a2.8 2.8 0 0 0 4 4L11 13M13 11l2.5-2.5a2.8 2.8 0 0 0-4-4L9 7',
  download: 'M10 3v10M5.5 8.5 10 13l4.5-4.5M4 17h12',
  compare: 'M3 4h6v12H3zM11 4h6v12h-6zM5 8h2M13 8h2M13 11h2',
  edit: 'M4 16l1-4 8.5-8.5 3 3L8 15z',
  remove: 'M4 6h12M8 6V3.5h4V6M5.5 6l1 11h7l1-11',
  more: 'M4.5 10h.01M10 10h.01M15.5 10h.01',
  warning: 'M10 3 2.5 16.5h15zM10 8v4M10 14.3h.01',
  wait: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM10 6v4.5l3 1.5',
  offline: 'M3 3l14 14M10 16h.01M7 12.5a4.5 4.5 0 0 1 4-1.2M4 9a9 9 0 0 1 4-2.3M16 9a9 9 0 0 0-5.5-2.9',
  grip: 'M7 5h.01M13 5h.01M7 10h.01M13 10h.01M7 15h.01M13 15h.01',
  key: 'M6.5 7a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 10.5h7M14 10.5V14',
  mail: 'M3 5h14v11H3zM3 6l7 5.5L17 6',
  external: 'M8 4H4v12h12v-4M11 3h6v6M17 3l-8 8',
  flag: 'M5 17V3M5 4h10l-2 3.5 2 3.5H5',
} as const;

export type IconName = keyof typeof paths;

/** Always decoration: the control or text beside it carries the name. */
export function Icon({ name, size = 'm' }: { name: IconName; size?: 's' | 'm' | 'l' }) {
  return (
    <svg className={styles.icon} data-size={size} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d={paths[name]} />
    </svg>
  );
}
