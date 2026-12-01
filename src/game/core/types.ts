export type PickupKind =
  | 'manna'
  | 'shield'
  | 'wings'
  | 'fire'
  | 'loaves'
  | 'grace'
  | 'w_bolt'
  | 'w_laser'
  | 'w_seekers'
  | 'w_scatter'
  | 'silver'
  | 'gold';

export type EnemyType = 'shade' | 'locust' | 'serpent' | 'idol' | 'brimstone';

export type BossKind = 'goliath' | 'apollyon' | 'chariot' | 'image' | 'dragon' | 'leviathan' | 'beast';

export interface Verse {
  t: string;
  r: string;
}
