import type { BossKind } from '../../core/types';
import { Apollyon } from './apollyon';
import type { Boss } from './base';
import { Beast } from './beast';
import { Chariot } from './chariot';
import { Dragon } from './dragon';
import { Goliath } from './goliath';
import { GreatImage } from './image';
import { Leviathan } from './leviathan';

export type { Boss, DamageResult, HitPart } from './base';

export function createBoss(kind: BossKind, hpMul: number, worldH: number): Boss {
  switch (kind) {
    case 'goliath':
      return new Goliath(hpMul, worldH);
    case 'apollyon':
      return new Apollyon(hpMul, worldH);
    case 'chariot':
      return new Chariot(hpMul, worldH);
    case 'image':
      return new GreatImage(hpMul, worldH);
    case 'dragon':
      return new Dragon(hpMul, worldH);
    case 'leviathan':
      return new Leviathan(hpMul, worldH);
    case 'beast':
      return new Beast(hpMul, worldH);
  }
}
