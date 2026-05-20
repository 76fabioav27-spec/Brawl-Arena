export interface Point {
  x: number;
  y: number;
}

export interface Entity extends Point {
  id: string;
  health: number;
  maxHealth: number;
  radius: number;
  type: 'player' | 'bot' | 'wall' | 'bush' | 'gem' | 'water' | 'pet';
  angle: number;
}

export interface Projectile extends Point {
  id: string;
  ownerId: string;
  velocityX: number;
  velocityY: number;
  damage: number;
  rangeRemaining: number;
  color: string;
  radius: number;
  originOwnerId?: string;
  isOverWall?: boolean;
  explosionDamage?: number;
  targetPoint?: Point;
  totalRange?: number;
  bounces?: number;
}

export interface Particle extends Point {
  id: string;
  velocityX: number;
  velocityY: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface AreaEffect extends Point {
  id: string;
  ownerId: string;
  radius: number;
  duration: number; // in ms
  startTime: number;
  damagePerSecond: number;
  color: string;
  type: 'spike_super' | 'generic';
}

export interface GameObject extends Entity {
  color: string;
  brawlerType?: string;
  ammo: number;
  maxAmmo: number;
  superCharge: number; // 0 to 1
  isReloading: boolean;
  lastShootTime: number;
  lastReloadTime: number;
  lastDamageTime: number;
  hitFlash: number;
  state: 'normal' | 'dashing' | 'jumping';
  stateTime: number;
  targetPoint?: Point;
  ownerId?: string; // For pets
  // AI fields
  aiState?: 'wander' | 'attack' | 'flee' | 'strafe';
  strafeDir?: number; // 1 or -1
  lastAiUpdate?: number;
  displayName?: string;
}
