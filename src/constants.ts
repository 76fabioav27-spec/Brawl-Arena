export type BrawlerType = 'SHELLY' | 'COLT' | 'EL_PRIMO' | 'LARRY_LAWRIE' | 'POCO' | 'BROCK' | 'SPIKE' | 'CIRIUS' | 'RICO';

export interface BrawlerStats {
  id: BrawlerType;
  name: string;
  health: number;
  speed: number;
  damage: number;
  range: number;
  reloadSpeed: number; // ms per ammo
  attackWidth: number;
  projectileSpeed: number;
  spread: number; // For shotgun style
  projectilesPerAttack: number;
  description: string;
  color: string;
  icon: string;
  radius: number;
  unlockAt: number;
  explosionDamage?: number;
}
 
export const BRAWLERS: Record<BrawlerType, BrawlerStats> = {
  SHELLY: {
    id: 'SHELLY',
    name: 'Shellita',
    health: 4800,
    speed: 4,
    damage: 180,
    range: 280,
    reloadSpeed: 1400,
    attackWidth: 10,
    projectileSpeed: 11,
    spread: 0.35,
    projectilesPerAttack: 5,
    description: 'Brawler equilibrada con una escopeta de corto alcance.',
    color: '#a855f7', // Purple
    icon: 'Shield',
    radius: 30,
    unlockAt: 0,
  },
  COLT: {
    id: 'COLT',
    name: 'Pistolero',
    health: 3800,
    speed: 4.5,
    damage: 140,
    range: 480,
    reloadSpeed: 1500,
    attackWidth: 6,
    projectileSpeed: 15,
    spread: 0,
    projectilesPerAttack: 6,
    description: 'Rápido y de largo alcance. ¡Cuidado con sus pistolas!',
    color: '#ef4444', // Red
    icon: 'Target',
    radius: 30,
    unlockAt: 15,
  },
  EL_PRIMO: {
    id: 'EL_PRIMO',
    name: 'El Brutote',
    health: 8000,
    speed: 3.2,
    damage: 1500,
    range: 150,
    reloadSpeed: 1100,
    attackWidth: 40,
    projectileSpeed: 9,
    spread: 0.15,
    projectilesPerAttack: 4,
    description: '¡El campeón de los pesos pesados! Gran salud, poco alcance.',
    color: '#3b82f6', // Blue
    icon: 'Hand',
    radius: 30,
    unlockAt: 200,
  },
  POCO: {
    id: 'POCO',
    name: 'Poco Loco',
    health: 4400,
    speed: 4,
    damage: 750,
    range: 350,
    reloadSpeed: 1600,
    attackWidth: 60, // Wide musical wave
    projectileSpeed: 10,
    spread: 0.8,
    projectilesPerAttack: 1, // One big wave effect
    description: '¡Música para tus oídos! Gran área de ataque.',
    color: '#facc15', // Yellowish
    icon: 'Music',
    radius: 30,
    unlockAt: 100,
  },
  BROCK: {
    id: 'BROCK',
    name: 'Brock n Roll',
    health: 3400,
    speed: 4.1,
    damage: 1500,
    range: 520,
    reloadSpeed: 2100,
    attackWidth: 12,
    projectileSpeed: 16,
    spread: 0,
    projectilesPerAttack: 1,
    description: '¡Toma pepinazo! Cohetes de largo alcance que explotan.',
    color: '#38bdf8', // Light blue
    icon: 'Rocket',
    radius: 30,
    unlockAt: 50,
    explosionDamage: 200,
  },
  SPIKE: {
    id: 'SPIKE',
    name: 'Cactusín',
    health: 3200,
    speed: 3.8,
    damage: 450,
    range: 300,
    reloadSpeed: 2000,
    attackWidth: 20,
    projectileSpeed: 12,
    spread: 0.1,
    projectilesPerAttack: 3,
    description: '¡Un cactus espinoso! Sus granadas estallan en todas direcciones.',
    color: '#22c55e', // Green
    icon: 'Sun',
    radius: 28,
    unlockAt: 350,
  },
  LARRY_LAWRIE: {
    id: 'LARRY_LAWRIE',
    name: 'Los Gemelos',
    health: 4200,
    speed: 4.2,
    damage: 500,
    explosionDamage: 350,
    range: 360,
    reloadSpeed: 1100,
    attackWidth: 15,
    projectileSpeed: 13,
    spread: 0,
    projectilesPerAttack: 1,
    description: 'Throw tapes over walls! Lawrie (his twin) joins the fight.',
    color: '#10b981', // Emerald
    icon: 'Crosshair',
    radius: 30,
    unlockAt: 150,
  },
  CIRIUS: {
    id: 'CIRIUS',
    name: 'Cirius',
    health: 4000,
    speed: 4.3,
    damage: 320,
    range: 400,
    reloadSpeed: 1000,
    attackWidth: 12,
    projectileSpeed: 14,
    spread: 0,
    projectilesPerAttack: 3,
    description: '¡Una estrella brillante! Lanza proyectiles en formación de rombo.',
    color: '#fbbf24', // Amber
    icon: 'Star',
    radius: 28,
    unlockAt: 100,
  },
  RICO: {
    id: 'RICO',
    name: 'Rico',
    health: 2800,
    speed: 4.5,
    damage: 320,
    range: 650,
    reloadSpeed: 1000,
    attackWidth: 10,
    projectileSpeed: 16,
    spread: 0.05,
    projectilesPerAttack: 3,
    description: '¡Balas de goma! Sus proyectiles rebotan en las paredes y aumentan su alcance.',
    color: '#a855f7', // Purple
    icon: 'Target',
    radius: 25,
    unlockAt: 700,
  }
};

export const ARENA_WIDTH = 4000;
export const ARENA_HEIGHT = 4000;
export const VIEWPORT_PADDING = 100;
