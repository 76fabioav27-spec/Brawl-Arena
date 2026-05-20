import React, { useRef, useEffect, useState, useCallback } from 'react';
import { BrawlerType, BRAWLERS, BrawlerStats, ARENA_WIDTH, ARENA_HEIGHT } from '../constants';
import { GameObject, Projectile, Particle, Point, Entity, AreaEffect } from '../types';
import HUD from './HUD';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence } from 'motion/react';

interface ArenaProps {
  playerBrawler: BrawlerType;
  onGameOver: (trophies: number) => void;
}

export default function Arena({ playerBrawler, onGameOver }: ArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  if (!playerBrawler || !BRAWLERS[playerBrawler]) {
    return <div className="text-white">Brawler no encontrado</div>;
  }
  const stats = BRAWLERS[playerBrawler];

  // Game Engine Refs (High frequency data)
  const playerRef = useRef<GameObject>({
    id: 'player',
    x: ARENA_WIDTH / 2,
    y: ARENA_HEIGHT / 2,
    health: stats.health,
    maxHealth: stats.health,
    radius: stats.radius,
    type: 'player',
    angle: 0,
    color: stats.color,
    brawlerType: playerBrawler,
    ammo: 3,
    maxAmmo: 3,
    superCharge: 0,
    isReloading: false,
    lastShootTime: 0,
    lastReloadTime: 0,
    lastDamageTime: 0,
    hitFlash: 0,
    state: 'normal',
    stateTime: 0,
  });

  const botsRef = useRef<GameObject[]>([]);
  const projectilesRef = useRef<Projectile[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const obstaclesRef = useRef<Entity[]>([]);
  const areaEffectsRef = useRef<AreaEffect[]>([]);
  const lastTimeRef = useRef<number>(0);
  const scoreRef = useRef<number>(0);
  const gasInsetRef = useRef<number>(0);

  // UI State
  const [hudData, setHudData] = useState({
    health: stats.health,
    maxHealth: stats.health,
    ammo: 3,
    maxAmmo: 3,
    superCharge: 0,
    score: 0,
    remaining: 8
  });
  const [showSurviveMessage, setShowSurviveMessage] = useState(false);
  const surviveMessageTriggered = useRef(false);
  // Match UI State
  const [matchStatus, setMatchStatus] = useState<{
    status: 'playing' | 'defeat' | 'victory';
    rank: number;
    trophies: number;
  }>({
    status: 'playing',
    rank: 0,
    trophies: 0
  });

  const handleGameOverState = (status: 'victory' | 'defeat') => {
    if (isGameOverRef.current) return;
    isGameOverRef.current = true;
    
    const rank = botsRef.current.filter(b => b.type === 'bot').length + 1;
    let trophies = 0;
    switch (rank) {
      case 1: trophies = 12; break;
      case 2: trophies = 10; break;
      case 3: trophies = 8; break;
      case 4: trophies = 5; break;
      case 5: trophies = 2; break;
      case 6: trophies = 0; break;
      case 7: trophies = -2; break;
      case 8: trophies = -4; break;
      default: trophies = -4;
    }
    
    setMatchStatus({ status, rank, trophies });
  };

  // Input State
  const keys = useRef<Record<string, boolean>>({});
  const mouse = useRef<Point>({ x: 0, y: 0 });

  // Collision Helper
  const checkCollider = (px: number, py: number, radius: number, excludeTypes: string[] = []) => {
    for (const obs of obstaclesRef.current) {
        if (excludeTypes.includes(obs.type)) continue;
        const dist = Math.sqrt((px - obs.x)**2 + (py - obs.y)**2);
        if (dist < radius + obs.radius) return obs;
    }
    return null;
  };

  // Initialize Map & Bots
  useEffect(() => {
    // Generate Desert Map
    const obstacles: Entity[] = [];
    const addObstacle = (x: number, y: number, w: number, h: number, type: Entity['type']) => {
      const radius = Math.max(w, h) / 2;
      obstacles.push({
        id: `obs-${Math.random()}`,
        x: x + w/2,
        y: y + h/2,
        radius,
        type,
        health: 100,
        maxHealth: 100,
        angle: 0,
      });
    };

    // Create L-shapes and pools
    for (let i = 0; i < 25; i++) {
      const x = Math.random() * (ARENA_WIDTH - 600) + 300;
      const y = Math.random() * (ARENA_HEIGHT - 600) + 300;
      const rand = Math.random();
      
      // Keep center clear for player
      if (Math.sqrt((x - ARENA_WIDTH/2)**2 + (y - ARENA_HEIGHT/2)**2) < 300) continue;

      if (rand < 0.3) {
        // L-Wall
        addObstacle(x, y, 200, 60, 'wall');
        addObstacle(x, y, 60, 200, 'wall');
      } else if (rand < 0.6) {
        // Water pool
        addObstacle(x, y, 150, 100, 'water');
      } else {
        // Bush patch
        addObstacle(x, y, 250, 150, 'bush');
      }
    }
    
    // Add some cactuses (walls)
    for (let i = 0; i < 30; i++) {
        const cx = Math.random() * ARENA_WIDTH;
        const cy = Math.random() * ARENA_HEIGHT;
        if (Math.sqrt((cx - ARENA_WIDTH/2)**2 + (cy - ARENA_HEIGHT/2)**2) < 400) continue;
        addObstacle(cx, cy, 40, 40, 'wall');
    }

    // Add some bones decoration
    const bones: Point[] = [];
    for (let i = 0; i < 40; i++) {
      bones.push({ x: Math.random() * ARENA_WIDTH, y: Math.random() * ARENA_HEIGHT });
    }

    obstaclesRef.current = obstacles;

    const initialBots: GameObject[] = [];
    const botTypes: BrawlerType[] = ['SHELLY', 'COLT', 'EL_PRIMO', 'LARRY_LAWRIE'];
    for (let i = 0; i < 7; i++) {
      const type = botTypes[Math.floor(Math.random() * botTypes.length)];
      const botStats = BRAWLERS[type];
      let bx, by;
      do {
        bx = Math.random() * ARENA_WIDTH;
        by = Math.random() * ARENA_HEIGHT;
      } while (
        Math.sqrt((bx - playerRef.current.x)**2 + (by - playerRef.current.y)**2) < 1000 ||
        obstacles.some(o => Math.sqrt((bx - o.x)**2 + (by - o.y)**2) < 100)
      );

      initialBots.push({
        id: `bot-${i}-${Math.random()}`,
        x: bx,
        y: by,
        health: botStats.health,
        maxHealth: botStats.health,
        radius: botStats.radius,
        type: 'bot',
        angle: 0,
        color: botStats.color,
        brawlerType: type,
        ammo: 3,
        maxAmmo: 3,
        superCharge: 0,
        isReloading: false,
        lastShootTime: 0,
        lastReloadTime: 0,
        lastDamageTime: 0,
        hitFlash: 0,
        state: 'normal',
        stateTime: 0,
        aiState: 'wander',
        strafeDir: Math.random() < 0.5 ? 1 : -1,
        lastAiUpdate: 0,
      });
    }
    botsRef.current = initialBots;
  }, []);

  const bonesRef = useRef<(Point & { angle: number })[]>([]);
  useEffect(() => {
    const list: (Point & { angle: number })[] = [];
    for (let i = 0; i < 60; i++) {
      list.push({ 
        x: Math.random() * ARENA_WIDTH, 
        y: Math.random() * ARENA_HEIGHT,
        angle: Math.random() * Math.PI * 2
      });
    }
    bonesRef.current = list;
  }, []);

  // Window Resize Handling
  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => (keys.current[e.key.toLowerCase()] = true);
    const handleKeyUp = (e: KeyboardEvent) => (keys.current[e.key.toLowerCase()] = false);
    const handleMouseMove = (e: MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      mouse.current = {
        x: (e.clientX - rect.left) * (canvas.width / rect.width),
        y: (e.clientY - rect.top) * (canvas.height / rect.height),
      };
    };
    const handleMouseDown = () => (keys.current['mouse_left'] = true);
    const handleMouseUp = () => (keys.current['mouse_left'] = false);

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const fireSuper = useCallback((owner: GameObject) => {
    const ownerStats = BRAWLERS[owner.brawlerType as BrawlerType];
    const angle = owner.angle;
    
    // Different Super effects per brawler
    if (owner.brawlerType === 'SHELLY') {
      // Massive blast
      for (let i = 0; i < 15; i++) {
        const spread = (i - 7) * 0.1;
        const finalAngle = angle + spread;
        projectilesRef.current.push({
          id: `super-${Math.random()}`,
          ownerId: owner.id,
          x: owner.x + Math.cos(finalAngle) * 40,
          y: owner.y + Math.sin(finalAngle) * 40,
          velocityX: Math.cos(finalAngle) * 15,
          velocityY: Math.sin(finalAngle) * 15,
          damage: ownerStats.damage * 1.5,
          rangeRemaining: 400,
          color: '#fbbf24',
          radius: 12
        });
      }
    } else if (owner.brawlerType === 'COLT') {
      // Long burst
      let delay = 0;
      for (let i = 0; i < 12; i++) {
        setTimeout(() => {
          projectilesRef.current.push({
            id: `super-${Math.random()}`,
            ownerId: owner.id,
            x: owner.x,
            y: owner.y,
            velocityX: Math.cos(owner.angle) * 20,
            velocityY: Math.sin(owner.angle) * 20,
            damage: ownerStats.damage * 1.2,
            rangeRemaining: 800,
            color: '#fbbf24',
            radius: 8
          });
        }, delay);
        delay += 50;
      }
    } else if (owner.brawlerType === 'EL_PRIMO') {
      // Find nearest rival for Jump
      let nearest: GameObject | null = null;
      let minDist = 1500;
      
      const potentialTargets = owner.id === 'player' 
        ? botsRef.current 
        : [playerRef.current, ...botsRef.current.filter(b => b.id !== owner.id)];
        
      potentialTargets.forEach(t => {
        const d = Math.sqrt((t.x - owner.x)**2 + (t.y - owner.y)**2);
        if (d < minDist) {
          minDist = d;
          nearest = t;
        }
      });

      if (nearest) {
        owner.state = 'jumping';
        owner.stateTime = performance.now();
        owner.targetPoint = { x: nearest.x, y: nearest.y };
      } else {
        // Jump forward if no target
        owner.state = 'jumping';
        owner.stateTime = performance.now();
        owner.targetPoint = { 
          x: owner.x + Math.cos(owner.angle) * 400, 
          y: owner.y + Math.sin(owner.angle) * 400 
        };
      }
    } else if (owner.brawlerType === 'CIRIUS') {
      // Find nearest rival for Cloning
      let nearest: GameObject | null = null;
      let minDist = 1500;
      
      const potentialTargets = [playerRef.current, ...botsRef.current].filter(t => {
        const tOwnerId = t.type === 'pet' ? t.ownerId : t.id;
        const ownerOriginId = owner.type === 'pet' ? (owner as any).ownerId : owner.id;
        return tOwnerId !== ownerOriginId;
      });
        
      potentialTargets.forEach(t => {
        const d = Math.sqrt((t.x - owner.x)**2 + (t.y - owner.y)**2);
        if (d < minDist) {
          minDist = d;
          nearest = t;
        }
      });

      if (nearest) {
        // Spawn Clone
        botsRef.current.push({
          id: `clone-${Math.random()}`,
          ownerId: owner.id,
          x: owner.x + Math.cos(owner.angle) * 100,
          y: owner.y + Math.sin(owner.angle) * 100,
          health: nearest.maxHealth * 0.8,
          maxHealth: nearest.maxHealth * 0.8,
          radius: nearest.radius,
          type: 'pet',
          angle: owner.angle,
          color: '#fbbf24',
          brawlerType: nearest.brawlerType || 'SHELLY',
          ammo: 3,
          maxAmmo: 3,
          superCharge: 0,
          isReloading: false,
          lastShootTime: 0,
          lastReloadTime: 0,
          lastDamageTime: 0,
          hitFlash: 0,
          state: 'normal',
          stateTime: 0,
        });
      }
    } else if (owner.brawlerType === 'LARRY_LAWRIE') {
      let nearest: GameObject | null = null;
      let minDist = 1500;
      
      const potentialTargets = owner.id === 'player' 
        ? botsRef.current 
        : [playerRef.current, ...botsRef.current.filter(b => b.id !== owner.id)];
        
      potentialTargets.forEach(t => {
        const d = Math.sqrt((t.x - owner.x)**2 + (t.y - owner.y)**2);
        if (d < minDist) {
          minDist = d;
          nearest = t;
        }
      });

      // Spawn Pet
      const spawnX = owner.x + Math.cos(owner.angle) * 100;
      const spawnY = owner.y + Math.sin(owner.angle) * 100;
      
      botsRef.current.push({
        id: `pet-${Math.random()}`,
        ownerId: owner.id, // Linked to owner
        x: spawnX,
        y: spawnY,
        health: 3000,
        maxHealth: 3000,
        radius: 25,
        type: 'pet', // Special type
        angle: owner.angle,
        color: '#ef4444', // Bright red for clone (looks like protagonist in red)
        brawlerType: 'SHELLY', // Fires like Shelly (Shellita)
        ammo: 3,
        maxAmmo: 3,
        superCharge: 0,
        isReloading: false,
        lastShootTime: 0,
        lastReloadTime: 0,
        lastDamageTime: 0,
        hitFlash: 0,
        state: 'normal',
        stateTime: 0,
      });
    } else if (owner.brawlerType === 'POCO') {
      // Super Heal Area
      const ownerOriginId = owner.type === 'pet' ? (owner as any).ownerId : owner.id;
      const targets = [playerRef.current, ...botsRef.current].filter(t => {
        const tOwnerId = t.type === 'pet' ? t.ownerId : t.id;
        return tOwnerId === ownerOriginId;
      });
      targets.forEach(t => {
        const d = Math.sqrt((t.x - owner.x)**2 + (t.y - owner.y)**2);
        if (d < 500) {
          t.health = Math.min(t.maxHealth, t.health + 2500);
          createExplosion(t.x, t.y, '#22c55e');
        }
      });
    } else if (owner.brawlerType === 'BROCK') {
      // Brock Super: Rain of rockets
      for (let i = 0; i < 9; i++) {
        setTimeout(() => {
          const rx = owner.x + (Math.random() - 0.5) * 800;
          const ry = owner.y + (Math.random() - 0.5) * 800;
          createExplosion(rx, ry, owner.color);
          const targets = [playerRef.current, ...botsRef.current];
          const ownerOriginId = owner.type === 'pet' ? (owner as any).ownerId : owner.id;
          targets.forEach(t => {
            const tOwnerId = t.type === 'pet' ? t.ownerId : t.id;
            if (tOwnerId === ownerOriginId) return;

            const d = Math.sqrt((t.x - rx)**2 + (t.y - ry)**2);
            if (d < 150) {
              t.health -= 800;
              t.hitFlash = 100;
              t.lastDamageTime = performance.now();
            }
          });
        }, i * 150);
      }
    } else if (owner.brawlerType === 'SPIKE') {
      // Spike Super: Slowness/Damage zone (circulo grande con pinchos)
      const zoneX = owner.x + Math.cos(owner.angle) * 300;
      const zoneY = owner.y + Math.sin(owner.angle) * 300;
      
      areaEffectsRef.current.push({
        id: `spike-super-${Math.random()}`,
        ownerId: owner.type === 'pet' ? (owner as any).ownerId : owner.id,
        x: zoneX,
        y: zoneY,
        radius: 250, // circulo grande
        duration: 3000,
        startTime: performance.now(),
        damagePerSecond: 1500,
        color: owner.color,
        type: 'spike_super'
      });
      
      createExplosion(zoneX, zoneY, owner.color);
    } else if (owner.brawlerType === 'RICO') {
      // Rico Super: Super Long Burst of Bouncing Bullets
      let delay = 0;
      for (let i = 0; i < 15; i++) {
        setTimeout(() => {
          projectilesRef.current.push({
            id: `rico-super-${Math.random()}`,
            ownerId: owner.id,
            originOwnerId: owner.type === 'pet' ? (owner as any).ownerId : owner.id,
            x: owner.x + Math.cos(owner.angle) * 40,
            y: owner.y + Math.sin(owner.angle) * 40,
            velocityX: Math.cos(owner.angle) * 20,
            velocityY: Math.sin(owner.angle) * 20,
            damage: ownerStats.damage * 1.1,
            rangeRemaining: 1200,
            color: '#c084fc',
            radius: 10,
            bounces: 6
          });
        }, delay);
        delay += 40;
      }
    }

    createExplosion(owner.x, owner.y, '#fbbf24');
    confetti({
      particleCount: 40,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#fbbf24', '#f59e0b', '#ffffff']
    });
  }, []);

  const shoot = useCallback((owner: GameObject, targetX: number, targetY: number, autoAim: boolean = false) => {
    if (owner.ammo <= 0) return;
    
    const ownerStats = BRAWLERS[owner.brawlerType as BrawlerType];
    let finalTargetX = targetX;
    let finalTargetY = targetY;
    let finalAngle = Math.atan2(targetY - owner.y, targetX - owner.x);

    // Los Gemelos Aimbot: Focus on nearest enemy
    if (owner.brawlerType === 'LARRY_LAWRIE') {
      let nearest: GameObject | null = null;
      let minDist = ownerStats.range * 1.5;
      const potentialTargets = owner.id === 'player' 
        ? botsRef.current.filter(t => t.type === 'bot')
        : [playerRef.current, ...botsRef.current.filter(b => b.id !== owner.id && b.id !== owner.ownerId && b.type === 'bot')];

      potentialTargets.forEach(t => {
        const d = Math.sqrt((t.x - owner.x)**2 + (t.y - owner.y)**2);
        if (d < minDist) {
          minDist = d;
          nearest = t;
        }
      });

      if (nearest) {
        finalTargetX = nearest.x;
        finalTargetY = nearest.y;
        finalAngle = Math.atan2(finalTargetY - owner.y, finalTargetX - owner.x);
      }
    }
    
    const commonProj = {
      ownerId: owner.id,
      originOwnerId: owner.type === 'pet' ? (owner as any).ownerId : owner.id,
      color: owner.color,
    };
    
    if (owner.brawlerType === 'COLT') {
      // Colt fires a burst of bullets
      let count = 0;
      const interval = setInterval(() => {
        if (count >= ownerStats.projectilesPerAttack) {
          clearInterval(interval);
          return;
        }
        
        // Use current position for each projectile in burst
        projectilesRef.current.push({
          id: `colt-${Math.random()}`,
          ...commonProj,
          x: owner.x + Math.cos(owner.angle) * (owner.radius + 15),
          y: owner.y + Math.sin(owner.angle) * (owner.radius + 15),
          velocityX: Math.cos(owner.angle) * ownerStats.projectileSpeed,
          velocityY: Math.sin(owner.angle) * ownerStats.projectileSpeed,
          damage: ownerStats.damage,
          rangeRemaining: ownerStats.range,
          radius: ownerStats.attackWidth / 2,
        });
        count++;
      }, 80);
    } else if (owner.brawlerType === 'EL_PRIMO') {
      // El Primo Dash Attack
      owner.state = 'dashing';
      owner.stateTime = performance.now();
      owner.targetPoint = {
        x: owner.x + Math.cos(finalAngle) * ownerStats.range,
        y: owner.y + Math.sin(finalAngle) * ownerStats.range
      };
      // Keep track of hit targets to avoid multiple hits per dash
      (owner as any).dashHits = [];
    } else if (owner.brawlerType === 'LARRY_LAWRIE') {
      // Larry fires a tape that jumps over walls
      const dist = Math.sqrt((finalTargetX - owner.x)**2 + (finalTargetY - owner.y)**2);
      // For auto-aim, allow hitting enemies up to the extended range. Manual aim is clamped to indicator range then overshoots.
      const maxClamp = autoAim ? ownerStats.range + 180 : ownerStats.range;
      const clampDist = Math.min(dist, maxClamp);
      
      // Auto-aim lands exactly on target. Manual aim travels 180px further than the aim range.
      const overshot = autoAim ? 0 : 180; 
      const totalFlyDist = Math.max(1, clampDist + overshot);
      
      const tx = owner.x + Math.cos(finalAngle) * totalFlyDist;
      const ty = owner.y + Math.sin(finalAngle) * totalFlyDist;

      projectilesRef.current.push({
        id: `loco-${Math.random()}`,
        ...commonProj,
        x: owner.x,
        y: owner.y,
        velocityX: Math.cos(finalAngle) * ownerStats.projectileSpeed,
        velocityY: Math.sin(finalAngle) * ownerStats.projectileSpeed,
        damage: ownerStats.damage,
        explosionDamage: (ownerStats as any).explosionDamage || 350,
        rangeRemaining: totalFlyDist,
        totalRange: totalFlyDist,
        radius: ownerStats.attackWidth / 2,
        isOverWall: true,
        targetPoint: { x: tx, y: ty }
      });
    } else if (owner.brawlerType === 'POCO') {
      // Poco fires a single wide musical wave
      projectilesRef.current.push({
        id: `poco-${Math.random()}`,
        ...commonProj,
        x: owner.x + Math.cos(finalAngle) * (owner.radius + 15),
        y: owner.y + Math.sin(finalAngle) * (owner.radius + 15),
        velocityX: Math.cos(finalAngle) * ownerStats.projectileSpeed,
        velocityY: Math.sin(finalAngle) * ownerStats.projectileSpeed,
        damage: ownerStats.damage,
        rangeRemaining: ownerStats.range,
        color: '#fde047', // Yellow
        radius: ownerStats.attackWidth / 2,
      });
    } else if (owner.brawlerType === 'BROCK') {
      // Brock fires a rocket
      projectilesRef.current.push({
        id: `brock-${Math.random()}`,
        ...commonProj,
        x: owner.x + Math.cos(finalAngle) * (owner.radius + 15),
        y: owner.y + Math.sin(finalAngle) * (owner.radius + 15),
        velocityX: Math.cos(finalAngle) * ownerStats.projectileSpeed,
        velocityY: Math.sin(finalAngle) * ownerStats.projectileSpeed,
        damage: ownerStats.damage,
        explosionDamage: (ownerStats as any).explosionDamage || 200,
        rangeRemaining: ownerStats.range,
        color: '#fb923c', // Orange
        radius: ownerStats.attackWidth / 2,
      });
    } else if (owner.brawlerType === 'CIRIUS') {
      // Cirius fires 3 projectiles: 1 straight, 2 that diverge then converge (diamond pattern)
      const range = ownerStats.range;
      const tx = owner.x + Math.cos(finalAngle) * range;
      const ty = owner.y + Math.sin(finalAngle) * range;

      // 1. Straight
      projectilesRef.current.push({
        id: `cirius-main-${Math.random()}`,
        ...commonProj,
        x: owner.x + Math.cos(finalAngle) * (owner.radius + 15),
        y: owner.y + Math.sin(finalAngle) * (owner.radius + 15),
        velocityX: Math.cos(finalAngle) * ownerStats.projectileSpeed,
        velocityY: Math.sin(finalAngle) * ownerStats.projectileSpeed,
        damage: ownerStats.damage,
        rangeRemaining: range,
        radius: ownerStats.attackWidth / 2,
      });

      // 2. Diamond side projectiles
      [-1, 1].forEach(side => {
        const startX = owner.x + Math.cos(finalAngle) * (owner.radius + 15) + Math.cos(finalAngle + Math.PI/2) * (side * 40);
        const startY = owner.y + Math.sin(finalAngle) * (owner.radius + 15) + Math.sin(finalAngle + Math.PI/2) * (side * 40);
        const sideAngle = Math.atan2(ty - startY, tx - startX);
        const sideDist = Math.sqrt((tx - startX)**2 + (ty - startY)**2);
        projectilesRef.current.push({
          id: `cirius-side-${Math.random()}-${side}`,
          ...commonProj,
          x: startX,
          y: startY,
          velocityX: Math.cos(sideAngle) * ownerStats.projectileSpeed,
          velocityY: Math.sin(sideAngle) * ownerStats.projectileSpeed,
          damage: ownerStats.damage * 0.8,
          rangeRemaining: sideDist,
          radius: ownerStats.attackWidth / 2,
        });
      });

      // 3. SPECIAL: Added airborne projectile (like Los Gemelos)
      const dist = Math.sqrt((finalTargetX - owner.x)**2 + (finalTargetY - owner.y)**2);
      const clampDist = Math.min(dist, ownerStats.range);
      const overshot = autoAim ? 0 : 150;
      const totalFlyDist = Math.max(1, clampDist + overshot);
      const ltx = owner.x + Math.cos(finalAngle) * totalFlyDist;
      const lty = owner.y + Math.sin(finalAngle) * totalFlyDist;

      projectilesRef.current.push({
        id: `cirius-lob-${Math.random()}`,
        ...commonProj,
        x: owner.x,
        y: owner.y,
        velocityX: Math.cos(finalAngle) * ownerStats.projectileSpeed * 0.8,
        velocityY: Math.sin(finalAngle) * ownerStats.projectileSpeed * 0.8,
        damage: ownerStats.damage * 0.7,
        explosionDamage: (ownerStats as any).explosionDamage || 350,
        rangeRemaining: totalFlyDist,
        totalRange: totalFlyDist,
        radius: ownerStats.attackWidth / 2,
        isOverWall: true,
        targetPoint: { x: ltx, y: lty }
      });
    } else if (owner.brawlerType === 'SPIKE') {
      for (let i = -1; i <= 1; i++) {
        const offsetAngle = finalAngle + (i * 0.08); // Slight spread for "flying together"
        projectilesRef.current.push({
          id: `spike-${Math.random()}-${i}`,
          ...commonProj,
          x: owner.x + Math.cos(finalAngle) * (owner.radius + 15),
          y: owner.y + Math.sin(finalAngle) * (owner.radius + 15),
          velocityX: Math.cos(offsetAngle) * ownerStats.projectileSpeed,
          velocityY: Math.sin(offsetAngle) * ownerStats.projectileSpeed,
          damage: ownerStats.damage,
          rangeRemaining: ownerStats.range,
          color: '#22c55e', // Green
          radius: ownerStats.attackWidth / 2,
          // Custom flag for update loop
          ...( { isSpike: true } as any )
        });
      }
    } else if (owner.brawlerType === 'RICO') {
      // Rico fires bouncing bullets
      for (let i = 0; i < ownerStats.projectilesPerAttack; i++) {
        const spread = (i - 1) * 0.05;
        const finalAngleProj = finalAngle + spread;
        projectilesRef.current.push({
          id: `rico-${Math.random()}-${i}`,
          ...commonProj,
          x: owner.x + Math.cos(finalAngleProj) * (owner.radius + 15),
          y: owner.y + Math.sin(finalAngleProj) * (owner.radius + 15),
          velocityX: Math.cos(finalAngleProj) * ownerStats.projectileSpeed,
          velocityY: Math.sin(finalAngleProj) * ownerStats.projectileSpeed,
          damage: ownerStats.damage,
          rangeRemaining: ownerStats.range,
          radius: ownerStats.attackWidth / 2,
          bounces: 3
        });
      }
    } else {
      // Default / Shelly (Shotgun)
      for (let i = 0; i < ownerStats.projectilesPerAttack; i++) {
        const spread = (i - (ownerStats.projectilesPerAttack - 1) / 2) * ownerStats.spread;
        const projectileAngle = finalAngle + spread;
        
        projectilesRef.current.push({
          id: Math.random().toString(36).substr(2, 9),
          ...commonProj,
          x: owner.x + Math.cos(projectileAngle) * (owner.radius + 15),
          y: owner.y + Math.sin(projectileAngle) * (owner.radius + 15),
          velocityX: Math.cos(projectileAngle) * ownerStats.projectileSpeed,
          velocityY: Math.sin(projectileAngle) * ownerStats.projectileSpeed,
          damage: ownerStats.damage,
          rangeRemaining: ownerStats.range,
          radius: ownerStats.attackWidth / 2,
        });
      }
    }
  }, []);

  const isGameOverRef = useRef(false);
  const hudUpdateCounter = useRef(0);

  // Main Loop
  useEffect(() => {
    let animationFrameId: number;
    let lastTimestamp = performance.now();

    const loop = (currentTime: number) => {
      if (isGameOverRef.current) return;

      const dt = Math.max(0.1, Math.min((currentTime - lastTimestamp) / 16.67, 5));
      lastTimestamp = currentTime;

      // Update Area Effects
      areaEffectsRef.current = areaEffectsRef.current.filter(ae => {
        const elapsed = currentTime - ae.startTime;
        if (elapsed > ae.duration) return false;
        
        const tickDamage = (ae.damagePerSecond * dt) / 60;
        const potentialVictims = [playerRef.current, ...botsRef.current];
        
        potentialVictims.forEach(v => {
          const vOwnerId = v.type === 'pet' ? v.ownerId : v.id;
          if (vOwnerId === ae.ownerId) return;
          
          const d = Math.sqrt((v.x - ae.x)**2 + (v.y - ae.y)**2);
          if (d < ae.radius) {
            v.health -= tickDamage;
            v.lastDamageTime = currentTime;
            if (v.hitFlash <= 0 && Math.random() < 0.05) v.hitFlash = 40;
            
            if (v.health <= 0) {
              if (v.id === 'player') {
                handleGameOverState('defeat');
              } else {
                createExplosion(v.x, v.y, v.color);
                if (ae.ownerId === 'player') scoreRef.current += 100;
                botsRef.current = botsRef.current.filter(b => b.id !== v.id);
                
                const realBotsRemaining = botsRef.current.filter(b => b.type === 'bot').length;
                if (realBotsRemaining === 0 && !isGameOverRef.current) {
                  handleGameOverState('victory');
                }
              }
            }
          }
        });
        
        return true;
      });

      // Character speed multiplier helper
      const getSpeedMultiplier = (char: GameObject) => {
        let mult = 1.0;
        areaEffectsRef.current.forEach(ae => {
          if (ae.type === 'spike_super') {
            const charOwnerId = char.type === 'pet' ? (char as any).ownerId : char.id;
            if (charOwnerId === ae.ownerId) return;
            const d = Math.sqrt((char.x - ae.x)**2 + (char.y - ae.y)**2);
            if (d < ae.radius) mult = Math.min(mult, 0.7); // 30% reduction
          }
        });
        return mult;
      };

      const p = playerRef.current;
      const k = keys.current;

      // ESC to menu
      if (k['escape']) {
        onGameOver(0);
        return;
      }
      const canvas = canvasRef.current;
      if (!canvas) {
        animationFrameId = requestAnimationFrame(loop);
        return;
      }

      // Update Characters (State Logic)
      const allChars = [playerRef.current, ...botsRef.current];
      allChars.forEach(char => {
        const charBType = char.brawlerType as BrawlerType;
        if (!BRAWLERS[charBType]) return;
        
        if (char.state === 'dashing') {
          const duration = 250;
          const elapsed = currentTime - char.stateTime;
          const bStats = BRAWLERS[charBType];
          
          if (elapsed > duration) {
            char.state = 'normal';
          } else {
            const speed = bStats.speed * 2.5;
            const nx = char.x + Math.cos(char.angle) * speed * dt;
            const ny = char.y + Math.sin(char.angle) * speed * dt;
            
            if (!checkCollider(nx, char.y, char.radius, ['bush', 'gem'])) char.x = nx;
            if (!checkCollider(char.x, ny, char.radius, ['bush', 'gem'])) char.y = ny;

            // Damage on contact
            const targets = allChars.filter(t => {
              const tOwnerId = t.type === 'pet' ? t.ownerId : t.id;
              const charOwnerId = char.type === 'pet' ? (char as any).ownerId : char.id;
              return tOwnerId !== charOwnerId;
            });
            targets.forEach(t => {
              const d = Math.sqrt((char.x - t.x)**2 + (char.y - t.y)**2);
              if (d < char.radius + t.radius) {
                const hits = (char as any).dashHits || [];
                if (!hits.includes(t.id)) {
                  t.health -= bStats.damage;
                  t.lastDamageTime = currentTime;
                  t.hitFlash = 100;
                  createHitSpark(t.x, t.y, '#fff');
                  hits.push(t.id);
                  (char as any).dashHits = hits;
                  
                  if (char.id === 'player') {
                     p.superCharge = Math.min(1, p.superCharge + 0.15);
                  }
                  
                  if (t.health <= 0) {
                    if (t.id === 'player') {
                      handleGameOverState('defeat');
                    } else {
                      createExplosion(t.x, t.y, t.color);
                      if (char.id === 'player') scoreRef.current += 100;
                      botsRef.current = botsRef.current.filter(b => b.id !== t.id);
                      
                      // Check Victory after dash death
                      const realBotsRemaining = botsRef.current.filter(b => b.type === 'bot').length;
                      if (realBotsRemaining === 0 && !isGameOverRef.current) {
                        handleGameOverState('victory');
                      }
                    }
                  }
                }
              }
            });
          }
        } else if (char.state === 'jumping') {
          const duration = 1000;
          const elapsed = currentTime - char.stateTime;
          const progress = Math.min(1, elapsed / duration);
          
          if (!char.targetPoint) {
            char.state = 'normal';
            return;
          }

          // Move shadow/base position
          const startX = (char as any).startX || char.x;
          const startY = (char as any).startY || char.y;
          if (!(char as any).startX) {
            (char as any).startX = char.x;
            (char as any).startY = char.y;
          }

          char.x = startX + (char.targetPoint.x - startX) * progress;
          char.y = startY + (char.targetPoint.y - startY) * progress;

          if (progress >= 1) {
            char.state = 'normal';
            delete (char as any).startX;
            delete (char as any).startY;
            createExplosion(char.x, char.y, '#fbbf24');
            
            // Area damage - Increased multiplier to 4.5 for "quite mas vida"
            const bStats = BRAWLERS[char.brawlerType as BrawlerType];
            const targets = allChars.filter(t => {
              const tOwnerId = t.type === 'pet' ? t.ownerId : t.id;
              const charOwnerId = char.type === 'pet' ? (char as any).ownerId : char.id;
              return tOwnerId !== charOwnerId;
            });
            targets.forEach(t => {
              const d = Math.sqrt((char.x - t.x)**2 + (char.y - t.y)**2);
              if (d < 220) { // Slightly larger impact area
                t.health -= bStats.damage * 4.5;
                t.lastDamageTime = currentTime;
                t.hitFlash = 100;
                if (t.health <= 0) {
                  if (t.id === 'player') {
                    handleGameOverState('defeat');
                  } else {
                    createExplosion(t.x, t.y, t.color);
                    if (char.id === 'player') scoreRef.current += 100;
                    botsRef.current = botsRef.current.filter(b => b.id !== t.id);

                    // Check Victory after jump death
                    const realBotsRemaining = botsRef.current.filter(b => b.type === 'bot').length;
                    if (realBotsRemaining === 0 && !isGameOverRef.current) {
                      handleGameOverState('victory');
                    }
                  }
                }
              }
            });
          }
        }
      });

      // Aiming (Mouse relative to screen center)
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      
      // Update angle based on mouse
      p.angle = Math.atan2(mouse.current.y - centerY, mouse.current.x - centerX);

      // Update Player Movement (Only if not dashing or jumping)
      if (p.state === 'normal') {
        let moveX = 0;
        let moveY = 0;
        
        // Move towards aim with 'W'
        if (k['w']) {
          moveX += Math.cos(p.angle);
          moveY += Math.sin(p.angle);
        }
        
        // Other keys maintain standard relative movement
        if (k['arrowup']) moveY -= 1;
        if (k['s'] || k['arrowdown']) moveY += 1;
        if (k['a'] || k['arrowleft']) moveX -= 1;
        if (k['d'] || k['arrowright']) moveX += 1;

        if (moveX !== 0 || moveY !== 0) {
          const length = Math.sqrt(moveX * moveX + moveY * moveY);
          const sMult = getSpeedMultiplier(p);
          const nextX = p.x + (moveX / length) * stats.speed * sMult * dt;
          const nextY = p.y + (moveY / length) * stats.speed * sMult * dt;
          
          // Wall/Water Collision
          if (!checkCollider(nextX, p.y, p.radius, ['bush', 'gem'])) {
              p.x = nextX;
          }
          if (!checkCollider(p.x, nextY, p.radius, ['bush', 'gem'])) {
              p.y = nextY;
          }
        }
      }

      // Bounds
      p.x = Math.max(p.radius, Math.min(ARENA_WIDTH - p.radius, p.x));
      p.y = Math.max(p.radius, Math.min(ARENA_HEIGHT - p.radius, p.y));
      
      // Update Gas
      const GAS_SPEED = 15; // Pixels per second
      const MAX_GAS = Math.min(ARENA_WIDTH, ARENA_HEIGHT) / 2 - 200;
      gasInsetRef.current = Math.min(MAX_GAS, gasInsetRef.current + (GAS_SPEED * dt) / 60);

      // Gas Damage
      const checkGas = (char: GameObject) => {
        const inset = gasInsetRef.current;
        if (char.x < inset || char.x > ARENA_WIDTH - inset || char.y < inset || char.y > ARENA_HEIGHT - inset) {
          const GAS_DPS = 800;
          char.health -= (GAS_DPS * dt) / 60;
          char.lastDamageTime = currentTime;
          if (char.hitFlash <= 0) char.hitFlash = 100;
          
          if (char.health <= 0 && char.id === 'player') {
             handleGameOverState('defeat');
          }
          return char.health <= 0;
        }
        return false;
      };
      
      checkGas(p);
      
      // Clean up dead bots from gas
      const deadBotsByGas = botsRef.current.filter(bot => checkGas(bot));
      if (deadBotsByGas.length > 0) {
        deadBotsByGas.forEach(bot => createExplosion(bot.x, bot.y, bot.color));
        botsRef.current = botsRef.current.filter(bot => bot.health > 0);
        
        // Check Victory after gas deaths
        const realBotsRemaining = botsRef.current.filter(b => b.type === 'bot').length;
        if (realBotsRemaining === 0 && p.health > 0 && !isGameOverRef.current) {
          handleGameOverState('victory');
        }
      }

      const mouseDistFromCenter = Math.sqrt((mouse.current.x - centerX)**2 + (mouse.current.y - centerY)**2);
      
      // Super Attack Input
      if (k[' '] && p.superCharge >= 1) {
        // Super Auto-aim?
        let sAngle = p.angle;
        if (mouseDistFromCenter < 50) {
           let nearest: GameObject | null = null;
           let minDist = 1000;
           botsRef.current.forEach(bot => {
             const d = Math.sqrt((bot.x - p.x)**2 + (bot.y - p.y)**2);
             if (d < minDist) { minDist = d; nearest = bot; }
           });
           if (nearest) sAngle = Math.atan2(nearest.y - p.y, nearest.x - p.x);
        }
        p.angle = sAngle;
        fireSuper(p);
        p.superCharge = 0;
      }

      // Reload
      if (p.ammo < p.maxAmmo && currentTime - p.lastReloadTime > stats.reloadSpeed) {
        p.ammo += 1;
        p.lastReloadTime = currentTime;
      }

      // Shoot
      if (k['mouse_left'] && p.ammo > 0 && currentTime - p.lastShootTime > 250) {
        let shootAngle = p.angle;
        let shootTarget = { x: p.x + Math.cos(p.angle) * 100, y: p.y + Math.sin(p.angle) * 100 };
        let autoAim = false;
        
        // Auto-aim if clicking near player (Quick fire behavior)
        if (mouseDistFromCenter < 60) {
           let nearest: GameObject | null = null;
           let minDist = stats.range * 1.5;
           botsRef.current.forEach(bot => {
             // Only target real bots, not pets
             if (bot.type !== 'bot') return;
             const d = Math.sqrt((bot.x - p.x)**2 + (bot.y - p.y)**2);
             if (d < minDist) { minDist = d; nearest = bot; }
           });
           if (nearest) {
             shootAngle = Math.atan2(nearest.y - p.y, nearest.x - p.x);
             shootTarget = { x: nearest.x, y: nearest.y };
             autoAim = true;
           }
        }

        shoot(p, shootTarget.x, shootTarget.y, autoAim);
        p.ammo -= 1;
        p.lastShootTime = currentTime;
        p.lastReloadTime = currentTime;
      }

      // Health Regeneration
      const REGEN_DELAY = 3000;
      const REGEN_RATE = 0.1; // 10% per second
      
      if (currentTime - p.lastShootTime > REGEN_DELAY && currentTime - p.lastDamageTime > REGEN_DELAY) {
        if (p.health < p.maxHealth) {
          p.health = Math.min(p.maxHealth, p.health + (p.maxHealth * REGEN_RATE * (dt / 60)));
        }
      }

      // Update Projectiles & Collisions (Global)
      projectilesRef.current = projectilesRef.current.filter(proj => {
        proj.x += proj.velocityX * dt;
        proj.y += proj.velocityY * dt;
        proj.rangeRemaining -= Math.sqrt((proj.velocityX * dt)**2 + (proj.velocityY * dt)**2);

        // Wall Collision
        if (!proj.isOverWall) {
          const wall = checkCollider(proj.x, proj.y, proj.radius, ['bush', 'gem', 'water']);
          if (wall) {
            if (proj.bounces && proj.bounces > 0) {
              // Simple reflection: determine if it hit vertically or horizontally
              const dx = Math.abs(proj.x - wall.x);
              const dy = Math.abs(proj.y - wall.y);
              
              if (dx > dy) {
                proj.velocityX *= -1;
              } else {
                proj.velocityY *= -1;
              }
              
              proj.bounces--;
              proj.rangeRemaining += 150; // Bonus range on bounce like Rico
              // Push out slightly to avoid getting stuck
              proj.x += proj.velocityX * dt;
              proj.y += proj.velocityY * dt;
              return true;
            }
            return false;
          }
        }

        // Hit Detection against all characters
        const targets = [playerRef.current, ...botsRef.current];
        for (let i = 0; i < targets.length; i++) {
          const target = targets[i];
          
          // Alloy check: Projectile origin owner must differ from target's ultimate owner
          const targetOwnerId = target.type === 'pet' ? target.ownerId : target.id;
          if (targetOwnerId === (proj as any).originOwnerId) continue;

          // SPECIAL: Player projectiles never hit clones
          const isClone = target.id.toString().startsWith('clone-');
          if (proj.ownerId === 'player' && isClone) continue;
          
          // SPECIAL: Clone projectiles never hit player
          const isOwnerAClone = proj.ownerId.toString().startsWith('clone-');
          if (isOwnerAClone && target.id === 'player') continue;

          const dist = Math.sqrt((proj.x - target.x)**2 + (proj.y - target.y)**2);
          if (dist < target.radius + proj.radius) {
            target.health -= proj.damage;
            target.lastDamageTime = currentTime;
            target.hitFlash = 100;
            createHitSpark(proj.x, proj.y, proj.color);
            
            // Explosion if applicable
            if (proj.explosionDamage) {
              const explosionTargets = [playerRef.current, ...botsRef.current];
              explosionTargets.forEach(et => {
                const etOwnerId = et.type === 'pet' ? et.ownerId : et.id;
                if (etOwnerId === (proj as any).originOwnerId) return;
                
                const d = Math.sqrt((proj.x - et.x)**2 + (proj.y - et.y)**2);
                if (d < 100) { // Explosion radius
                  et.health -= proj.explosionDamage!;
                  et.hitFlash = 100;
                  et.lastDamageTime = currentTime;
                  
                  // Check death for explosion hits
                  if (et.health <= 0 && et.id !== 'player') {
                     createExplosion(et.x, et.y, et.color);
                     if (proj.ownerId === 'player') scoreRef.current += 100;
                     botsRef.current = botsRef.current.filter(b => b.id !== et.id);
                  }
                }
              });
              createExplosion(proj.x, proj.y, proj.color);
            }
            
            // Charge super if owner is player
            if (proj.ownerId === 'player') {
              let chargeGain = 0.12;
              if (p.brawlerType === 'SHELLY') chargeGain = 0.08;
              if (p.brawlerType === 'COLT') chargeGain = 0.05;
              if (p.brawlerType === 'EL_PRIMO') chargeGain = 0.15;
              if (p.brawlerType === 'LARRY_LAWRIE') chargeGain = 0.25; 
              if (p.brawlerType === 'POCO') chargeGain = 0.18;
              if (p.brawlerType === 'BROCK') chargeGain = 0.2;
              if (p.brawlerType === 'SPIKE') chargeGain = 0.15;
              if (p.brawlerType === 'RICO') chargeGain = 0.07;
              
              p.superCharge = Math.min(1, p.superCharge + chargeGain);
            }

            if (target.health <= 0) {
              if (target.id === 'player') {
                handleGameOverState('defeat');
              } else {
                createExplosion(target.x, target.y, target.color);
                if (proj.ownerId === 'player') scoreRef.current += 100;
                // Remove bot
                botsRef.current = botsRef.current.filter(b => b.id !== target.id);
                
                // Check Victory
                const realBotsRemaining = botsRef.current.filter(b => b.type === 'bot').length;
                if (realBotsRemaining === 0 && !isGameOverRef.current) {
                  handleGameOverState('victory');
                }
              }
            }
            return false;
          }
        }

        if (proj.rangeRemaining <= 0) {
          if (proj.explosionDamage) {
            const explosionTargets = [playerRef.current, ...botsRef.current];
            explosionTargets.forEach(et => {
              if (et.id === proj.ownerId) return;
              const d = Math.sqrt((proj.x - et.x)**2 + (proj.y - et.y)**2);
              if (d < 100) {
                et.health -= proj.explosionDamage!;
                et.hitFlash = 100;
                et.lastDamageTime = currentTime;
                if (et.health <= 0 && et.id !== 'player') {
                   createExplosion(et.x, et.y, et.color);
                   if (proj.ownerId === 'player') scoreRef.current += 100;
                   botsRef.current = botsRef.current.filter(b => b.id !== et.id);
                }
              }
            });
            createExplosion(proj.x, proj.y, proj.color);
          }

          // Spike split logic
          if ((proj as any).isSpike) {
            for (let i = 0; i < 6; i++) {
              const ang = (i * Math.PI * 2) / 6;
              projectilesRef.current.push({
                id: `spike-split-${Math.random()}`,
                ownerId: proj.ownerId,
                x: proj.x,
                y: proj.y,
                velocityX: Math.cos(ang) * 10,
                velocityY: Math.sin(ang) * 10,
                damage: proj.damage * 0.6,
                rangeRemaining: 200,
                color: proj.color,
                radius: 4,
              });
            }
          }

          return false;
        }
        return true;
      });

      // Move Bots & AI logic
      botsRef.current.forEach(bot => {
        // Bot Regen
        if (currentTime - bot.lastShootTime > REGEN_DELAY && currentTime - bot.lastDamageTime > REGEN_DELAY) {
          if (bot.health < bot.maxHealth) {
            bot.health = Math.min(bot.maxHealth, bot.health + (bot.maxHealth * REGEN_RATE * (dt / 60)));
          }
        }

        const bStats = BRAWLERS[bot.brawlerType as BrawlerType];
        
        // Find nearest target (Player or other Bots)
        let nearestTarget: GameObject | null = null;
        let minDist = 1500;

        const isPet = bot.type === 'pet';
        
        // Separate from other bots (Push away if overlapping)
        const otherBots = botsRef.current.filter(b => b.id !== bot.id);
        const player = playerRef.current;
        const allDynamic = [player, ...otherBots];

        allDynamic.forEach(other => {
          const d = Math.sqrt((other.x - bot.x)**2 + (other.y - bot.y)**2);
          const minD = bot.radius + other.radius;
          if (d < minD && d > 0) {
            const overlap = minD - d;
            const pushX = ((bot.x - other.x) / d) * overlap * 0.5 * dt;
            const pushY = ((bot.y - other.y) / d) * overlap * 0.5 * dt;
            if (!checkCollider(bot.x + pushX, bot.y, bot.radius, ['bush', 'gem'])) bot.x += pushX;
            if (!checkCollider(bot.x, bot.y + pushY, bot.radius, ['bush', 'gem'])) bot.y += pushY;
          }
        });

        const potentialTargets = [playerRef.current, ...botsRef.current].filter(t => {
          if (t.id === bot.id) return false;
          
          // SPECIAL: Cirius clone never interacts with player
          const isCiriusClone = bot.id.toString().startsWith('clone-');
          const isTargetPlayer = t.id === 'player';
          if (isCiriusClone && isTargetPlayer) return false;

          if (isPet) {
            // Pet only targets things that aren't its owner or on its team
            return t.id !== bot.ownerId && (t as any).ownerId !== bot.ownerId;
          }
          return true;
        });

        potentialTargets.forEach(t => {
          const d = Math.sqrt((t.x - bot.x)**2 + (t.y - bot.y)**2);
          // Check visibility
          const targetInBush = checkCollider(t.x, t.y, 10, ['wall', 'water', 'gem'])?.type === 'bush';
          const iAmInBush = checkCollider(bot.x, bot.y, 10, ['wall', 'water', 'gem'])?.type === 'bush';
          
          let visibleDist = 1000;
          if (targetInBush && !iAmInBush) visibleDist = 150;
          
          if (d < minDist && d < visibleDist) {
            minDist = d;
            nearestTarget = t;
          }
        });

        // Decide AI state
        const inset = gasInsetRef.current;
        const safetyMargin = 150;
        const isNearGas = bot.x < inset + safetyMargin || 
                         bot.x > ARENA_WIDTH - inset - safetyMargin || 
                         bot.y < inset + safetyMargin || 
                         bot.y > ARENA_HEIGHT - inset - safetyMargin;

        if (isNearGas && !isPet) {
          bot.aiState = 'flee_gas';
        } else if (nearestTarget) {
          const isLowHealth = bot.health < bot.maxHealth * 0.35;
          if (isLowHealth && !isPet && bot.brawlerType !== 'EL_PRIMO') {
            bot.aiState = 'flee';
          } else {
            bot.aiState = 'attack';
          }
        } else {
          bot.aiState = 'wander';
        }

        if (bot.state === 'normal') {
          if (bot.aiState === 'flee_gas') {
            const dxCenter = ARENA_WIDTH / 2 - bot.x;
            const dyCenter = ARENA_HEIGHT / 2 - bot.y;
            const angleToCenter = Math.atan2(dyCenter, dxCenter);
            bot.angle = angleToCenter;
            
            const sMult = getSpeedMultiplier(bot);
            const moveSpd = bStats.speed * 0.9 * sMult * dt;
            const nx = bot.x + Math.cos(angleToCenter) * moveSpd;
            const ny = bot.y + Math.sin(angleToCenter) * moveSpd;
            
            if (!checkCollider(nx, bot.y, bot.radius, ['bush', 'gem'])) bot.x = nx;
            if (!checkCollider(bot.x, ny, bot.radius, ['bush', 'gem'])) bot.y = ny;
            
            // Still shoot if someone is near while running to center
            if (nearestTarget && minDist < bStats.range * 1.1 && currentTime - bot.lastShootTime > bStats.reloadSpeed) {
              shoot(bot, nearestTarget.x, nearestTarget.y);
              bot.lastShootTime = currentTime;
            }
          } else if (bot.aiState === 'attack' && nearestTarget) {
            const nt = nearestTarget;
            const dx = nt.x - bot.x;
            const dy = nt.y - bot.y;
            const angleToTarget = Math.atan2(dy, dx);
            
            // Aim with small randomness
            bot.angle = angleToTarget + (Math.random() - 0.5) * 0.1;

            // Movement behavior
            let targetDistRatio = 0.7;
            if (bot.brawlerType === 'COLT') targetDistRatio = 0.85; 
            if (bot.brawlerType === 'EL_PRIMO') targetDistRatio = 0.15;
            if (bot.brawlerType === 'LARRY_LAWRIE') targetDistRatio = 0.75;
            if (bot.brawlerType === 'SHELLY') targetDistRatio = 0.5;

            // Change strafe direction occasionally
            if (currentTime - (bot.lastAiUpdate || 0) > 2000) {
              bot.strafeDir = Math.random() < 0.5 ? 1 : -1;
              bot.lastAiUpdate = currentTime;
            }

            let vx = 0;
            let vy = 0;

            if (minDist > bStats.range * targetDistRatio) {
              // Move towards
              vx = Math.cos(angleToTarget);
              vy = Math.sin(angleToTarget);
            } else {
              // Strafe
              const strafeAngle = angleToTarget + (Math.PI / 2) * (bot.strafeDir || 1);
              vx = Math.cos(strafeAngle);
              vy = Math.sin(strafeAngle);
              
              // Also back up slightly if too close and not Primo
              if (minDist < bStats.range * 0.4 && bot.brawlerType !== 'EL_PRIMO') {
                vx -= Math.cos(angleToTarget) * 0.5;
                vy -= Math.sin(angleToTarget) * 0.5;
              }
            }

            const moveSpd = bStats.speed * 0.7 * getSpeedMultiplier(bot) * dt;
            const nx = bot.x + vx * moveSpd;
            const ny = bot.y + vy * moveSpd;

            // Try to move, if blocked try to "slide"
            if (!checkCollider(nx, bot.y, bot.radius, ['bush', 'gem'])) {
              bot.x = nx;
            } else {
              // Try sliding Y if X is blocked
              const slideY = bot.y + (vy !== 0 ? Math.sign(vy) : (Math.random() - 0.5)) * moveSpd;
              if (!checkCollider(bot.x, slideY, bot.radius, ['bush', 'gem'])) bot.y = slideY;
            }

            if (!checkCollider(bot.x, ny, bot.radius, ['bush', 'gem'])) {
              bot.y = ny;
            } else {
              // Try sliding X if Y is blocked
              const slideX = bot.x + (vx !== 0 ? Math.sign(vx) : (Math.random() - 0.5)) * moveSpd;
              if (!checkCollider(slideX, bot.y, bot.radius, ['bush', 'gem'])) bot.x = slideX;
            }

            // Shoot if in range
            if (minDist < bStats.range * 1.1 && currentTime - bot.lastShootTime > bStats.reloadSpeed) {
              shoot(bot, nt.x, nt.y);
              bot.lastShootTime = currentTime;
            }

            // Use Super if charged
            if (bot.superCharge >= 1) {
              fireSuper(bot);
              bot.superCharge = 0;
            }
          } else if (bot.aiState === 'flee' && nearestTarget) {
            const nt = nearestTarget;
            const angleAway = Math.atan2(bot.y - nt.y, bot.x - nt.x);
            bot.angle = angleAway;
            
            const moveSpd = bStats.speed * 0.9 * getSpeedMultiplier(bot) * dt;
            const nx = bot.x + Math.cos(angleAway) * moveSpd;
            const ny = bot.y + Math.sin(angleAway) * moveSpd;
            
            if (!checkCollider(nx, bot.y, bot.radius, ['bush', 'gem'])) bot.x = nx;
            if (!checkCollider(bot.x, ny, bot.radius, ['bush', 'gem'])) bot.y = ny;
          } else {
            // Wander behavior OR Follow owner if pet
            if (isPet) {
              const owner = [playerRef.current, ...botsRef.current].find(t => t.id === bot.ownerId);
              if (owner) {
                const dx = owner.x - bot.x;
                const dy = owner.y - bot.y;
                const distToOwner = Math.sqrt(dx * dx + dy * dy);

                if (distToOwner > 250) {
                  const angleToOwner = Math.atan2(dy, dx);
                  bot.angle = angleToOwner;
                  const moveSpd = bStats.speed * 0.8 * getSpeedMultiplier(bot) * dt;
                  const nx = bot.x + Math.cos(angleToOwner) * moveSpd;
                  const ny = bot.y + Math.sin(angleToOwner) * moveSpd;
                  if (!checkCollider(nx, bot.y, bot.radius, ['bush', 'gem'])) bot.x = nx;
                  if (!checkCollider(bot.x, ny, bot.radius, ['bush', 'gem'])) bot.y = ny;
                } else {
                  // Wander around owner
                  if (currentTime - (bot.lastAiUpdate || 0) > 1000) {
                    bot.angle += (Math.random() - 0.5) * 1.5;
                    bot.lastAiUpdate = currentTime;
                  }
                  const sMult = getSpeedMultiplier(bot);
                  const nextX = bot.x + Math.cos(bot.angle) * bStats.speed * 0.4 * sMult * dt;
                  const nextY = bot.y + Math.sin(bot.angle) * bStats.speed * 0.4 * sMult * dt;
                  if (!checkCollider(nextX, bot.y, bot.radius, ['bush', 'gem'])) bot.x = nextX;
                  if (!checkCollider(bot.x, nextY, bot.radius, ['bush', 'gem'])) bot.y = nextY;
                }
              } else {
                // Owner gone, just wander
                if (currentTime - (bot.lastAiUpdate || 0) > 1000) {
                  bot.angle += (Math.random() - 0.5) * 1.5;
                  bot.lastAiUpdate = currentTime;
                }
                const nextX = bot.x + Math.cos(bot.angle) * bStats.speed * 0.4 * dt;
                const nextY = bot.y + Math.sin(bot.angle) * bStats.speed * 0.4 * dt;
                if (!checkCollider(nextX, bot.y, bot.radius, ['bush', 'gem'])) bot.x = nextX;
                if (!checkCollider(bot.x, nextY, bot.radius, ['bush', 'gem'])) bot.y = nextY;
              }
            } else {
              // Standard wander for bots
              if (currentTime - (bot.lastAiUpdate || 0) > 1000) {
                bot.angle += (Math.random() - 0.5) * 1.5;
                bot.lastAiUpdate = currentTime;
              }
              const nextX = bot.x + Math.cos(bot.angle) * bStats.speed * 0.4 * dt;
              const nextY = bot.y + Math.sin(bot.angle) * bStats.speed * 0.4 * dt;
              if (!checkCollider(nextX, bot.y, bot.radius, ['bush', 'gem'])) bot.x = nextX;
              if (!checkCollider(bot.x, nextY, bot.radius, ['bush', 'gem'])) bot.y = nextY;
            }
          }
        }
      });

      particlesRef.current.forEach(pt => {
        pt.x += pt.velocityX * dt;
        pt.y += pt.velocityY * dt;
        pt.life -= 1 * dt;
      });
      particlesRef.current = particlesRef.current.filter(pt => pt.life > 0);

      // Decrement Hit Flashes
      const chars = [playerRef.current, ...botsRef.current];
      chars.forEach(c => {
        if (c.hitFlash > 0) c.hitFlash -= 16.67 * dt;
      });

      // HUD Update throttle (every 2 frames)
      hudUpdateCounter.current++;
      if (hudUpdateCounter.current % 2 === 0) {
        const remaining = botsRef.current.filter(b => b.type === 'bot').length + (p.health > 0 ? 1 : 0);
        
        // Show "Survive" message when 2 brawlers remain
        if (remaining === 2 && !surviveMessageTriggered.current) {
          surviveMessageTriggered.current = true;
          setShowSurviveMessage(true);
          setTimeout(() => setShowSurviveMessage(false), 2000);
        }

        setHudData({
          health: Math.ceil(Math.max(0, p.health)),
          maxHealth: p.maxHealth,
          ammo: p.ammo,
          maxAmmo: p.maxAmmo,
          superCharge: p.superCharge,
          score: scoreRef.current,
          remaining
        });
      }

      render(canvas, currentTime);
      animationFrameId = requestAnimationFrame(loop);
    };

    const render = (canvas: HTMLCanvasElement, currentTime: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const p = playerRef.current;

      const camX = p.x - canvas.width / 2;
      const camY = p.y - canvas.height / 2;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(-camX, -camY);

      // Desert Background
      ctx.fillStyle = '#e28d5c';
      ctx.fillRect(-1000, -1000, ARENA_WIDTH + 2000, ARENA_HEIGHT + 2000);

      // Canyon Floor Details
      ctx.fillStyle = '#d47b4d';
      for(let x=0; x<ARENA_WIDTH; x+=400) {
          for(let y=0; y<ARENA_HEIGHT; y+=400) {
            if((x+y)%3===0) ctx.fillRect(x, y, 100, 100);
          }
      }

      // Draw Bones
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      bonesRef.current.forEach(bone => {
          ctx.save();
          ctx.translate(bone.x, bone.y);
          ctx.rotate(bone.angle);
          ctx.fillRect(-8, -2, 16, 4);
          ctx.beginPath(); ctx.arc(-8, 0, 3, 0, Math.PI*2); ctx.arc(8, 0, 3, 0, Math.PI*2); ctx.fill();
          ctx.restore();
      });

      // Grid
      ctx.strokeStyle = 'rgba(0,0,0,0.05)';
      ctx.lineWidth = 2;
      for (let x = 0; x <= ARENA_WIDTH; x += 100) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ARENA_HEIGHT); ctx.stroke();
      }
      for (let y = 0; y <= ARENA_HEIGHT; y += 100) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(ARENA_WIDTH, y); ctx.stroke();
      }

      areaEffectsRef.current.forEach(ae => {
        ctx.save();
        ctx.translate(ae.x, ae.y);
        
        const pulse = 1 + Math.sin(currentTime * 0.005) * 0.05;
        
        // Main circle
        ctx.fillStyle = ae.color + '44'; // Add alpha
        ctx.strokeStyle = ae.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, ae.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        
        // Spikes inside for Spike Super
        if (ae.type === 'spike_super') {
          ctx.fillStyle = ae.color;
          for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2 + (currentTime * 0.001);
            const dist = ae.radius * (0.3 + (i % 3) * 0.2);
            const sx = Math.cos(ang) * dist;
            const sy = Math.sin(ang) * dist;
            
            ctx.beginPath();
            ctx.moveTo(sx, sy - 15);
            ctx.lineTo(sx + 10, sy + 10);
            ctx.lineTo(sx - 10, sy + 10);
            ctx.closePath();
            ctx.fill();
          }
        }
        
        ctx.restore();
      });

      // Draw Water/Bushes/Walls
      obstaclesRef.current.forEach(obs => {
          if (obs.type === 'water') {
            ctx.fillStyle = '#38bdf8';
            ctx.strokeStyle = '#0369a1';
            ctx.lineWidth = 4;
            // Use rect instead of roundRect for better compatibility
            ctx.beginPath(); 
            const r = obs.radius;
            ctx.rect(obs.x - r, obs.y - r, r * 2, r * 2);
            ctx.fill(); 
            ctx.stroke();
          } else if (obs.type === 'bush') {
            ctx.fillStyle = '#facc15';
            ctx.beginPath(); ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI*2); ctx.fill();
            // Texture
            ctx.fillStyle = '#eab308';
            ctx.beginPath(); ctx.arc(obs.x + 20, obs.y - 10, obs.radius/2, 0, Math.PI*2); ctx.fill();
          } else if (obs.type === 'wall') {
            const size = obs.radius * 2;
            if (obs.radius < 50) { // Cactus
                ctx.fillStyle = '#16a34a';
                ctx.beginPath(); ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI*2); ctx.fill();
                ctx.strokeStyle = '#064e3b'; ctx.lineWidth = 2; ctx.stroke();
                // Spines
                ctx.fillStyle = '#fff';
                for(let j=0; j<8; j++) {
                    const ang = j * Math.PI / 4;
                    ctx.fillRect(obs.x + Math.cos(ang)*obs.radius, obs.y + Math.sin(ang)*obs.radius, 2, 2);
                }
                // Flower
                ctx.fillStyle = '#ef4444';
                ctx.beginPath(); ctx.arc(obs.x, obs.y - obs.radius*0.8, 8, 0, Math.PI*2); ctx.fill();
            } else {
                ctx.fillStyle = '#8b4513';
                ctx.fillRect(obs.x - obs.radius, obs.y - obs.radius, size, size);
                ctx.fillStyle = '#5d2e0d';
                ctx.fillRect(obs.x - obs.radius, obs.y - obs.radius + size*0.7, size, size*0.3);
                ctx.strokeStyle = '#3d1e09';
                ctx.lineWidth = 2;
                ctx.strokeRect(obs.x - obs.radius, obs.y - obs.radius, size, size);
            }
          }
      });

      // Walls/Bounds
      ctx.strokeStyle = '#4c1d95';
      ctx.lineWidth = 40;
      ctx.strokeRect(-20, -20, ARENA_WIDTH + 40, ARENA_HEIGHT + 40);

      // Draw Gas/Poison (Cloud Effect)
      const inset = gasInsetRef.current;
      if (inset > 0) {
        ctx.fillStyle = 'rgba(74, 222, 128, 0.4)'; // Light green poison
        ctx.strokeStyle = 'rgba(22, 101, 52, 0.6)';
        ctx.lineWidth = 10;

        // Draw the 4 rectangles for the main gas volume
        ctx.fillRect(0, 0, ARENA_WIDTH, inset);
        ctx.fillRect(0, ARENA_HEIGHT - inset, ARENA_WIDTH, inset);
        ctx.fillRect(0, inset, inset, ARENA_HEIGHT - inset * 2);
        ctx.fillRect(ARENA_WIDTH - inset, inset, inset, ARENA_HEIGHT - inset * 2);

        // Draw "Clouds" along the inner border
        ctx.fillStyle = 'rgba(34, 197, 94, 0.6)';
        const cloudSpacing = 80;
        const cloudRadius = 60;
        const time = Date.now() / 1000;

        const drawCloudEdge = (x1: number, y1: number, x2: number, y2: number, horizontal: boolean) => {
          const length = horizontal ? Math.abs(x2 - x1) : Math.abs(y2 - y1);
          for (let i = 0; i <= length; i += cloudSpacing) {
            const progress = i / length;
            const x = x1 + (x2 - x1) * progress;
            const y = y1 + (y2 - y1) * progress;
            const pulse = Math.sin(time * 2 + i * 0.01) * 10;
            ctx.beginPath();
            ctx.arc(x, y, cloudRadius + pulse, 0, Math.PI * 2);
            ctx.fill();
          }
        };

        // Top edge
        drawCloudEdge(0, inset, ARENA_WIDTH, inset, true);
        // Bottom edge
        drawCloudEdge(0, ARENA_HEIGHT - inset, ARENA_WIDTH, ARENA_HEIGHT - inset, true);
        // Left edge
        drawCloudEdge(inset, 0, inset, ARENA_HEIGHT, false);
        // Right edge
        drawCloudEdge(ARENA_WIDTH - inset, 0, ARENA_WIDTH - inset, ARENA_HEIGHT, false);
      }

      // Entities
      particlesRef.current.forEach(pt => {
        ctx.globalAlpha = pt.life / pt.maxLife;
        ctx.fillStyle = pt.color;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1.0;

      projectilesRef.current.forEach(proj => {
        ctx.save();
        
        if (proj.isOverWall && proj.totalRange) {
          const progress = 1 - (proj.rangeRemaining / proj.totalRange);
          // High arc
          const height = Math.sin(progress * Math.PI) * 120;
          
          // Draw shadow
          ctx.fillStyle = 'rgba(0,0,0,0.2)';
          ctx.beginPath(); 
          ctx.ellipse(proj.x, proj.y, proj.radius, proj.radius * 0.6, 0, 0, Math.PI * 2); 
          ctx.fill();

          // Float projectile above
          const scale = 1 + Math.sin(progress * Math.PI) * 0.5;
          ctx.translate(proj.x, proj.y - height);
          ctx.scale(scale, scale);
        } else {
          ctx.translate(proj.x, proj.y);
        }

        ctx.fillStyle = proj.color;
        ctx.beginPath(); 
        ctx.arc(0, 0, proj.radius, 0, Math.PI * 2); 
        ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
      });

      // Draw Aim Indicator (Player only)
      if (matchStatus.status === 'playing') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        
        const bStats = BRAWLERS[p.brawlerType as BrawlerType];
        if (!bStats) {
          ctx.restore();
          return;
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 2;

        if (p.brawlerType === 'SHELLY') {
          const halfSpread = (bStats.projectilesPerAttack - 1) * bStats.spread / 2;
          ctx.beginPath();
          ctx.moveTo(p.radius + 5, 0);
          ctx.arc(0, 0, bStats.range, -halfSpread - 0.1, halfSpread + 0.1);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (p.brawlerType === 'COLT') {
          const w = bStats.attackWidth * 1.5;
          ctx.beginPath();
          ctx.rect(p.radius + 5, -w/2, bStats.range, w);
          ctx.fill();
          ctx.stroke();
        } else if (p.brawlerType === 'EL_PRIMO') {
          const w = bStats.attackWidth * 3;
          ctx.beginPath();
          ctx.rect(p.radius + 5, -w/2, bStats.range, w);
          ctx.fill();
          ctx.stroke();
        } else if (p.brawlerType === 'LARRY_LAWRIE') {
          ctx.beginPath();
          ctx.setLineDash([5, 5]);
          ctx.moveTo(p.radius + 5, 0);
          ctx.lineTo(bStats.range, 0);
          ctx.stroke();
          ctx.setLineDash([]);
          // Aim circle at end
          ctx.beginPath();
          ctx.arc(bStats.range, 0, 50, 0, Math.PI * 2);
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
          ctx.fill();
        } else if (p.brawlerType === 'RICO') {
          // Rico Bouncing Aim Preview
          let currentX = p.radius + 5;
          let currentY = 0;
          let currentVX = 1;
          let currentVY = 0;
          let remainingRange = bStats.range;
          let bouncesLeft = 3;
          
          ctx.beginPath();
          ctx.moveTo(currentX, currentY);
          ctx.lineWidth = 12; // Thicker for Rico
          ctx.lineJoin = 'round';
          
          const bouncePoints: {x: number, y: number}[] = [];
          
          while (remainingRange > 0) {
            const step = 5; // Smaller step for more accuracy
            const checkDist = Math.min(step, remainingRange);
            const nextX = currentX + currentVX * checkDist;
            const nextY = currentY + currentVY * checkDist;
            
            // Convert to world coordinates for collision check
            const worldX = p.x + Math.cos(p.angle) * nextX - Math.sin(p.angle) * nextY;
            const worldY = p.y + Math.sin(p.angle) * nextX + Math.cos(p.angle) * nextY;
            
            const wall = checkCollider(worldX, worldY, 12, ['bush', 'gem', 'water']);
            if (wall && bouncesLeft > 0) {
              const dx = Math.abs(worldX - wall.x);
              const dy = Math.abs(worldY - wall.y);
              
              if (dx > dy) {
                currentVX *= -1;
              } else {
                currentVY *= -1;
              }
              bouncesLeft--;
              remainingRange += 80; // Rico gets range bonus when bouncing
              bouncePoints.push({x: currentX, y: currentY});
              
              // Skip ahead slightly to avoid re-triggering same wall
              currentX += currentVX * 2;
              currentY += currentVY * 2;
            } else if (worldX < 0 || worldX > ARENA_WIDTH || worldY < 0 || worldY > ARENA_HEIGHT) {
              break;
            } else if (wall) {
              ctx.lineTo(nextX, nextY);
              break;
            }
            
            currentX = nextX;
            currentY = nextY;
            ctx.lineTo(currentX, currentY);
            remainingRange -= checkDist;
          }
          ctx.stroke();
          
          // Draw markers at bounce points
          ctx.fillStyle = '#fff';
          bouncePoints.forEach(pt => {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
            ctx.fill();
          });

          // Draw end circle
          ctx.beginPath();
          ctx.arc(currentX, currentY, 10, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.brawlerType === 'POCO') {
          const spread = bStats.spread;
          ctx.beginPath();
          ctx.moveTo(p.radius + 5, 0);
          ctx.arc(0, 0, bStats.range, -spread - 0.2, spread + 0.2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (p.brawlerType === 'BROCK' || p.brawlerType === 'SPIKE' || p.brawlerType === 'CIRIUS') {
          const w = bStats.attackWidth * 2;
          ctx.beginPath();
          ctx.rect(p.radius + 5, -w/2, bStats.range, w);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      botsRef.current.forEach(bot => drawChar(ctx, bot));
      drawChar(ctx, p);

      ctx.restore();
    };

    const drawChar = (ctx: CanvasRenderingContext2D, char: GameObject) => {
      ctx.save();
      // Check if invisible in bush
      const inBush = checkCollider(char.x, char.y, 10, ['wall', 'water', 'gem'])?.type === 'bush';
      if (inBush) {
          ctx.globalAlpha = char.id === 'player' ? 0.6 : 0.4;
          // Apply a "fuzzy" blur effect for player to signal they are hidden
          if (char.id === 'player') ctx.filter = 'blur(1px)';
      }

      ctx.translate(char.x, char.y);
      
      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(0, char.radius, char.radius, char.radius/3, 0, 0, Math.PI*2); ctx.fill();

      // Body
      ctx.rotate(char.angle);
      ctx.fillStyle = char.hitFlash > 0 ? '#fff' : char.color;
      ctx.beginPath(); ctx.arc(0, 0, char.radius, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.stroke();

      // Distinct visuals per brawler
      let scale = 1.0;
      if (char.state === 'jumping') {
        const currentTime = performance.now();
        const elapsed = currentTime - char.stateTime;
        const progress = Math.min(1, elapsed / 1000);
        // Parabolic jump height visually increases radius significantly
        // Jump is smaller at start/end (ground) and large at progress 0.5 (peak)
        scale = 1.0 + Math.sin(progress * Math.PI) * 1.5;
        
        // Draw shadow staying on ground
        ctx.save();
        ctx.scale(1/scale, 1/scale);
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath(); ctx.ellipse(0, 0, char.radius * 2.5, char.radius * 1.2, 0, 0, Math.PI*2); ctx.fill();
        ctx.restore();

        // Move char up vertically (y-axis in local space)
        ctx.translate(0, -Math.sin(progress * Math.PI) * 200);
      }
      ctx.scale(scale, scale);

      if (char.brawlerType === 'SHELLY' && char.type !== 'pet') {
        // Bandana
        ctx.fillStyle = '#fde047';
        const bSize = char.radius * 0.3;
        ctx.beginPath(); 
        ctx.moveTo(-char.radius, 0); 
        ctx.lineTo(-char.radius - bSize, bSize); 
        ctx.lineTo(-char.radius - bSize, -bSize); 
        ctx.fill();
      } else if (char.brawlerType === 'POCO') {
        // Mariachi Hat
        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.ellipse(0, 0, char.radius * 1.3, char.radius * 0.8, 0, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.ellipse(0, 0, char.radius * 0.5, char.radius * 0.3, 0, 0, Math.PI*2); ctx.fill();
      } else if (char.brawlerType === 'BROCK') {
        // Cool sunglasses and cap
        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.rect(-char.radius*0.8, -char.radius*0.8, char.radius*1.6, char.radius*0.5); ctx.fill();
      } else if (char.brawlerType === 'SPIKE') {
        // Flower on top
        ctx.fillStyle = '#ef4444';
        const fY = -char.radius * 0.8;
        ctx.beginPath(); ctx.arc(0, fY, 8, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.arc(0, fY, 3, 0, Math.PI*2); ctx.fill();
      } else if (char.brawlerType === 'COLT') {
        // Red hair / Dual guns
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath(); ctx.arc(0, 0, char.radius * 0.7, Math.PI, Math.PI * 2); ctx.fill();
        // Guns
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = char.radius * 0.2;
        const gOffset = char.radius * 0.5;
        const gLen = char.radius * 0.5;
        ctx.beginPath(); ctx.moveTo(char.radius, -gOffset); ctx.lineTo(char.radius + gLen, -gOffset); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(char.radius, gOffset); ctx.lineTo(char.radius + gLen, gOffset); ctx.stroke();
      } else if (char.brawlerType === 'EL_PRIMO') {
        // Mask markings - Larger features for larger radius
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(char.radius * 0.5, 0, char.radius * 0.45, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#fff';
        const eOffset = char.radius * 0.3;
        const eSize = char.radius * 0.12;
        ctx.beginPath(); ctx.arc(char.radius * 0.6, -eOffset, eSize, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(char.radius * 0.6, eOffset, eSize, 0, Math.PI*2); ctx.fill();
      } else if (char.brawlerType === 'LARRY_LAWRIE' || (char.type === 'pet' && char.brawlerType === 'SHELLY')) {
        const isPet = char.type === 'pet';
        
        // Helmet top (Orange for Larry, Red for Lawrie)
        ctx.fillStyle = isPet ? '#ef4444' : '#f97316';
        ctx.beginPath();
        ctx.arc(0, 0, char.radius, Math.PI, 0);
        ctx.fill();

        // Visor (Black)
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.rect(-char.radius, -5, char.radius * 2, 10);
        ctx.fill();

        // Star/Logo on helmet
        ctx.fillStyle = '#fde047';
        const logoY = -char.radius * 0.7;
        if (isPet) {
           // Smiley for Lawrie (the red clone)
           ctx.beginPath(); ctx.arc(0, logoY, 8, 0, Math.PI * 2); ctx.fill();
           ctx.fillStyle = '#000';
           ctx.beginPath(); ctx.arc(-3, logoY-2, 2, 0, Math.PI*2); ctx.fill();
           ctx.beginPath(); ctx.arc(3, logoY-2, 2, 0, Math.PI*2); ctx.fill();
           ctx.beginPath(); 
           ctx.arc(0, logoY, 4, 0, Math.PI); 
           ctx.stroke();
        } else {
           // Star for Larry
           for(let i=0; i<5; i++) {
             const ang = (i * Math.PI * 2 / 5) - Math.PI/2;
             ctx.beginPath();
             ctx.moveTo(10 * Math.cos(ang), logoY + 10 * Math.sin(ang));
             ctx.lineTo(5 * Math.cos(ang + Math.PI/5), logoY + 5 * Math.sin(ang + Math.PI/5));
             ctx.stroke();
           }
        }
      }

      // Eyes (only if not Primo or Lawrie-styled pet to avoid double eyes/overlap)
      if (char.brawlerType !== 'EL_PRIMO' && !(char.type === 'pet' && char.brawlerType === 'SHELLY')) {
        ctx.fillStyle = '#000';
        const eOffset = char.radius * 0.25;
        const eSize = char.radius * 0.15;
        ctx.beginPath(); ctx.arc(char.radius * 0.4, -eOffset, eSize, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(char.radius * 0.4, eOffset, eSize, 0, Math.PI*2); ctx.fill();
      }
      
      // Name
      ctx.restore(); // Restore to get back to non-rotated global space but before UI restoration
      ctx.save(); // Save again if we want to apply same unit properties but without character's local rotation/translation
      
      // Actually, we want name/health to follow character's globalAlpha but maybe not the blur?
      // Re-applying transparency for UI as well
      if (inBush) {
          ctx.globalAlpha = char.id === 'player' ? 0.6 : 0.4;
      }

      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px Inter';
      ctx.textAlign = 'center';
      
      let name = BRAWLERS[char.brawlerType as BrawlerType]?.name || 'Unknown';
      if (char.id === 'player') name = 'TI';
      if (char.type === 'pet') name = 'CLON';
      
      ctx.fillText(name, char.x, char.y - char.radius - 40);

      // Health
      const bw = char.radius * 2.5; const bh = 10;
      ctx.fillStyle = '#334155'; ctx.fillRect(char.x - bw/2, char.y - char.radius - 35, bw, bh);
      ctx.fillStyle = char.id === 'player' ? '#22c55e' : '#ef4444';
      ctx.fillRect(char.x - bw/2, char.y - char.radius - 35, bw * (char.health/char.maxHealth), bh);
      
      ctx.restore();
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);
  }, [matchStatus, stats, onGameOver]);
  
  const createHitSpark = useCallback((x: number, y: number, color: string) => {
    for (let i = 0; i < 8; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = Math.random() * 8 + 4;
        particlesRef.current.push({
          id: Math.random().toString(),
          x, y,
          velocityX: Math.cos(ang) * spd,
          velocityY: Math.sin(ang) * spd,
          life: 15,
          maxLife: 15,
          color,
          size: Math.random() * 3 + 1
        });
      }
  }, []);

  const createExplosion = useCallback((x: number, y: number, color: string) => {
    for (let i = 0; i < 20; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = Math.random() * 5 + 2;
      particlesRef.current.push({
        id: Math.random().toString(),
        x, y,
        velocityX: Math.cos(ang) * spd,
        velocityY: Math.sin(ang) * spd,
        life: 30,
        maxLife: 30,
        color,
        size: Math.random() * 4 + 2
      });
    }
  }, []);

  if (matchStatus.status !== 'playing') {
    return (
      <div 
        className="fixed inset-0 bg-black/90 backdrop-blur-2xl flex flex-col items-center justify-center p-8 z-[100] cursor-default"
        onClick={(e) => e.stopPropagation()}
      >
        <motion.div 
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="text-center w-full max-w-md"
        >
            <h1 className={`text-6xl md:text-8xl font-game mb-2 drop-shadow-[0_5px_0_rgba(0,0,0,0.5)] ${matchStatus.status === 'victory' ? 'text-yellow-500' : 'text-red-500'}`}>
                {matchStatus.status === 'victory' ? '¡VICTORIA!' : 'DERROTA'}
            </h1>
            
            <div className="bg-slate-900 border-4 border-slate-800 rounded-3xl p-8 my-8 shadow-2xl">
              <div className="flex justify-between items-center mb-6">
                <span className="text-2xl text-slate-400 font-game uppercase">Posición</span>
                <span className="text-5xl text-white font-game">#{matchStatus.rank}</span>
              </div>
              
              <div className="flex justify-between items-center">
                <span className="text-2xl text-slate-400 font-game uppercase">Trofeos</span>
                <div className="flex items-center gap-3">
                  <span className={`text-5xl font-game ${matchStatus.trophies >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {matchStatus.trophies > 0 ? `+${matchStatus.trophies}` : matchStatus.trophies}
                  </span>
                  <div className="w-10 h-10 bg-yellow-500 rounded-lg rotate-45 border-2 border-yellow-600 flex items-center justify-center">
                    <div className="rotate-[-45deg] text-yellow-100 font-bold">🏆</div>
                  </div>
                </div>
              </div>
            </div>

            <p className="text-2xl text-slate-500 font-game mb-12 uppercase tracking-widest">Puntuación: {hudData.score}</p>
            
            <button 
                onClick={() => {
                  console.log('Exit button clicked');
                  onGameOver(matchStatus.trophies);
                }}
                className="brawl-button px-16 py-6 text-3xl w-full hover:scale-105 transition-transform active:scale-95 cursor-pointer relative z-[110]"
            >
                SALIR AL MENÚ
            </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative w-full h-full bg-[#c2a47a] overflow-hidden cursor-crosshair">
      <canvas ref={canvasRef} className="block w-full h-full" />
      
      <HUD 
        health={hudData.health}
        maxHealth={hudData.maxHealth}
        ammo={hudData.ammo}
        maxAmmo={hudData.maxAmmo}
        superCharge={hudData.superCharge}
        brawler={stats}
        brawlersRemaining={hudData.remaining}
      />

      {/* Floating Instructions */}
      <div className="absolute top-4 left-4 bg-slate-900/40 p-4 rounded-xl text-xs font-bold font-game text-white/50 border border-white/5 pointer-events-none">
        WASD: MOVERSE<br />
        MOUSE click: DISPARAR<br />
        ESC: MENU
      </div>

      <AnimatePresence>
        {showSurviveMessage && (
          <motion.div
            initial={{ scale: 0.5, opacity: 0, y: -50 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 1.5, opacity: 0 }}
            className="fixed inset-0 flex items-center justify-center pointer-events-none z-[80]"
          >
            <div className="bg-red-600/90 backdrop-blur-md px-12 py-6 rounded-full border-4 border-white shadow-[0_0_50px_rgba(220,38,38,0.5)] transform -rotate-3">
              <h1 className="text-6xl md:text-8xl font-game text-white drop-shadow-[0_4px_0_rgba(0,0,0,0.5)] tracking-tighter">
                ¡SOBREVIVE!
              </h1>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
