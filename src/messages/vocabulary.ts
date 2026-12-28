import type { Category, StopReason } from '~/api/contract/catalogue';
import type { Finish, HardwareKind, HostSystem, SetupSize, Visibility } from '~/api/contract/racks';

/** Names for the fixed choices in the contract, shared by every screen. */
export const categoryNames: Record<Category, string> = {
  media: 'Media',
  photos: 'Photos',
  files: 'Files',
  documents: 'Documents',
  network: 'Network',
  'smart-home': 'Smart home',
  cameras: 'Cameras',
  passwords: 'Passwords',
  'remote-access': 'Remote access',
  monitoring: 'Monitoring',
  dashboards: 'Dashboards',
  development: 'Development',
  reading: 'Reading',
  household: 'Household',
  backups: 'Backups',
  automation: 'Automation',
  other: 'Other',
};

export const hardwareNames: Record<HardwareKind, string> = {
  'raspberry-pi': 'Raspberry Pi',
  'mini-pc': 'Mini PC',
  'old-desktop': 'Old desktop PC',
  nas: 'NAS',
  'tower-server': 'Tower server',
  'rack-server': 'Rack server',
  laptop: 'Laptop',
};

export const systemNames: Record<HostSystem, string> = {
  truenas: 'TrueNAS',
  proxmox: 'Proxmox',
  unraid: 'Unraid',
  debian: 'Debian',
  ubuntu: 'Ubuntu',
  'raspberry-pi-os': 'Raspberry Pi OS',
  nixos: 'NixOS',
  synology: 'Synology',
  openmediavault: 'OpenMediaVault',
  other: 'Another system',
};

export const sizeNames: Record<SetupSize, string> = {
  small: 'Small, 1 to 5 apps',
  medium: 'Medium, 6 to 15 apps',
  large: 'Large, 16 apps or more',
};

export const reasonNames: Record<StopReason, string> = {
  'too-much-upkeep': 'Too much upkeep',
  'too-heavy': 'Too heavy for the hardware',
  unreliable: 'Kept breaking',
  'found-better': 'Found something better',
  'not-needed': 'Stopped needing it',
  'too-hard-for-household': 'Nobody else at home could use it',
  'security-worry': 'Worried about security',
  other: 'Something else',
};

export const visibilityNames: Record<Visibility, string> = {
  public: 'Public',
  link: 'Only people with the link',
  private: 'Private',
};

/** What each choice means, shown beside its name. */
const visibilityHints: Record<Visibility, string> = {
  public: 'Anyone can find it, follow it and compare it. It counts towards app figures.',
  link: 'Only someone with your private link can read it. Nobody can follow or compare it.',
  private: 'Only you. Anyone else is told there’s no homelab here.',
};

/** The three choices, in the order shown wherever one is made. */
export const visibilityOptions = (['public', 'link', 'private'] as const).map((value) => ({
  value,
  label: visibilityNames[value],
  hint: visibilityHints[value],
}));

export const finishNames: Record<Finish, string> = {
  charcoal: 'Charcoal',
  beige: 'Office beige',
  blueprint: 'Blueprint',
  oxide: 'Oxide red',
};
