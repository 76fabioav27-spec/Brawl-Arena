import React, { useRef, useEffect, useState, useCallback } from 'react';
import { BrawlerType, BRAWLERS, BrawlerStats, ARENA_WIDTH, ARENA_HEIGHT } from '../constants';
import { GameObject, Projectile, Particle, Point, Entity } from '../types';
import HUD from './HUD';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence } from 'motion/react';
import { io, Socket } from 'socket.io-client';

interface MultiplayerArenaProps {
  playerBrawler: BrawlerType;
  onGameOver: (trophies: number) => void;
  roomId: string;
  user: any;
}

export default function MultiplayerArena({ playerBrawler, onGameOver, roomId, user }: MultiplayerArenaProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);
  if (!playerBrawler || !BRAWLERS[playerBrawler]) {
    return <div className="text-white">Brawler no encontrado</div>;
  }
  const stats = BRAWLERS[playerBrawler];

  // Game Engine Refs
  const playerRef = useRef<GameObject>({
    id: user.uid,
    x: Math.random() * (ARENA_WIDTH - 200) + 100,
    y: Math.random() * (ARENA_HEIGHT - 200) + 100,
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
    displayName: user.displayName || 'Brawlerito',
  });

  const remotePlayersRef = useRef<Record<string, GameObject>>({});
  const projectilesRef = useRef<Projectile[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const obstaclesRef = useRef<Entity[]>([]);
  const lastTimeRef = useRef<number>(0);
  const gasInsetRef = useRef<number>(0);
  const isGameOverRef = useRef(false);
  const keys = useRef<Record<string, boolean>>({});
  const mouse = useRef<Point>({ x: 0, y: 0 });

  // UI State
  const [hudData, setHudData] = useState({
    health: stats.health,
    maxHealth: stats.health,
    ammo: 3,
    maxAmmo: 3,
    superCharge: 0,
    score: 0,
    remaining: 1
  });
  
  const [matchStatus, setMatchStatus] = useState<{
    status: 'playing' | 'defeat' | 'victory';
    rank: number;
    trophies: number;
  }>({
    status: 'playing',
    rank: 0,
    trophies: 0
  });

  const [connectedPlayers, setConnectedPlayers] = useState<number>(1);
  const [showSurviveMessage, setShowSurviveMessage] = useState(false);
  const surviveMessageTriggered = useRef(false);

  // Helper: Collision
  const checkCollider = (px: number, py: number, radius: number, excludeTypes: string[] = []) => {
    for (const obs of obstaclesRef.current) {
        if (excludeTypes.includes(obs.type)) continue;
        const dist = Math.sqrt((px - obs.x)**2 + (py - obs.y)**2);
        if (dist < radius + obs.radius) return obs;
    }
    return null;
  };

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

  const spawnProjectile = useCallback((ownerId: string, x: number, y: number, tx: number, ty: number, bType: BrawlerType, isSuper: boolean = false) => {
    const bStats = BRAWLERS[bType];
    if (!bStats) return;
    const angle = Math.atan2(ty - y, tx - x);
      
      // Adapted from Arena.tsx shoot logic
      if (bType === 'COLT' && !isSuper) {
          let count = 0;
          const interval = setInterval(() => {
              if (count >= bStats.projectilesPerAttack) { clearInterval(interval); return; }
              projectilesRef.current.push({
                  id: Math.random().toString(36).substr(2, 9),
                  ownerId, x, y,
                  velocityX: Math.cos(angle) * bStats.projectileSpeed,
                  velocityY: Math.sin(angle) * bStats.projectileSpeed,
                  damage: bStats.damage,
                  rangeRemaining: bStats.range,
                  color: bStats.color,
                  radius: bStats.attackWidth / 2,
              });
              count++;
          }, 80);
      } else if (bType === 'SHELLY' && !isSuper) {
          for (let i = 0; i < bStats.projectilesPerAttack; i++) {
            const spread = (i - (bStats.projectilesPerAttack - 1) / 2) * bStats.spread;
            const finalAngle = angle + spread;
            projectilesRef.current.push({
                id: Math.random().toString(36).substr(2, 9),
                ownerId, x, y,
                velocityX: Math.cos(finalAngle) * bStats.projectileSpeed,
                velocityY: Math.sin(finalAngle) * bStats.projectileSpeed,
                damage: bStats.damage,
                rangeRemaining: bStats.range,
                color: bStats.color,
                radius: bStats.attackWidth / 2,
            });
          }
      } else if (bType === 'POCO' && !isSuper) {
          projectilesRef.current.push({
              id: Math.random().toString(36).substr(2, 9),
              ownerId, x, y,
              velocityX: Math.cos(angle) * bStats.projectileSpeed,
              velocityY: Math.sin(angle) * bStats.projectileSpeed,
              damage: bStats.damage,
              rangeRemaining: bStats.range,
              color: '#fde047',
              radius: bStats.attackWidth / 2,
          });
      } else if (bType === 'BROCK' && !isSuper) {
          projectilesRef.current.push({
              id: Math.random().toString(36).substr(2, 9),
              ownerId, x, y,
              velocityX: Math.cos(angle) * bStats.projectileSpeed,
              velocityY: Math.sin(angle) * bStats.projectileSpeed,
              damage: bStats.damage,
              explosionDamage: (bStats as any).explosionDamage || 200,
              rangeRemaining: bStats.range,
              color: '#fb923c',
              radius: bStats.attackWidth / 2,
          });
      } else if (bType === 'CIRIUS' && !isSuper) {
          const range = bStats.range;
          const tx_main = x + Math.cos(angle) * range;
          const ty_main = y + Math.sin(angle) * range;

          // 1. Straight
          projectilesRef.current.push({
              id: `cirius-main-${Math.random()}`,
              ownerId, x, y,
              velocityX: Math.cos(angle) * bStats.projectileSpeed,
              velocityY: Math.sin(angle) * bStats.projectileSpeed,
              damage: bStats.damage,
              rangeRemaining: range,
              color: bStats.color,
              radius: bStats.attackWidth / 2,
              originOwnerId: ownerId,
          });

          // 2. Side projectiles
          [-1, 1].forEach(side => {
              const startX = x + Math.cos(angle) * (30 + 15) + Math.cos(angle + Math.PI/2) * (side * 40);
              const startY = y + Math.sin(angle) * (30 + 15) + Math.sin(angle + Math.PI/2) * (side * 40);
              const sideAngle = Math.atan2(ty_main - startY, tx_main - startX);
              const sideDist = Math.sqrt((tx_main - startX)**2 + (ty_main - startY)**2);
              
              projectilesRef.current.push({
                  id: `cirius-side-${Math.random()}-${side}`,
                  ownerId, x: startX, y: startY,
                  velocityX: Math.cos(sideAngle) * bStats.projectileSpeed,
                  velocityY: Math.sin(sideAngle) * bStats.projectileSpeed,
                  damage: bStats.damage * 0.8,
                  rangeRemaining: sideDist,
                  color: bStats.color,
                  radius: bStats.attackWidth / 2,
                  originOwnerId: ownerId,
              });
          });

          // 3. SPECIAL: Added airborne projectile (like Los Gemelos)
          const dist = Math.sqrt((tx - x)**2 + (ty - y)**2);
          const totalFlyDist = Math.max(1, Math.min(dist, range));
          projectilesRef.current.push({
            id: `cirius-lob-${Math.random()}`,
            ownerId, x, y,
            velocityX: Math.cos(angle) * bStats.projectileSpeed * 0.8,
            velocityY: Math.sin(angle) * bStats.projectileSpeed * 0.8,
            damage: bStats.damage * 0.7,
            explosionDamage: (bStats as any).explosionDamage || 350,
            rangeRemaining: totalFlyDist,
            totalRange: totalFlyDist,
            color: bStats.color,
            radius: bStats.attackWidth / 2,
            isOverWall: true,
            targetPoint: { x: x + Math.cos(angle) * totalFlyDist, y: y + Math.sin(angle) * totalFlyDist },
            originOwnerId: ownerId,
          });
      } else if (bType === 'SPIKE' && !isSuper) {
          for (let i = -1; i <= 1; i++) {
              const offsetAngle = angle + (i * 0.08);
              projectilesRef.current.push({
                  id: Math.random().toString(36).substr(2, 9) + i,
                  ownerId, x, y,
                  velocityX: Math.cos(offsetAngle) * bStats.projectileSpeed,
                  velocityY: Math.sin(offsetAngle) * bStats.projectileSpeed,
                  damage: bStats.damage,
                  rangeRemaining: bStats.range,
                  color: '#22c55e',
                  radius: bStats.attackWidth / 2,
                  ...( { isSpike: true } as any )
              });
          }
      } else if (bType === 'LARRY_LAWRIE' && !isSuper) {
          const dist = Math.sqrt((tx - x)**2 + (ty - y)**2);
          const totalFlyDist = Math.max(1, dist); // In multiplayer we trust the target coordinates sent
          projectilesRef.current.push({
            id: Math.random().toString(36).substr(2, 9),
            ownerId, x, y,
            velocityX: Math.cos(angle) * bStats.projectileSpeed,
            velocityY: Math.sin(angle) * bStats.projectileSpeed,
            damage: bStats.damage,
            explosionDamage: (bStats as any).explosionDamage || 350,
            rangeRemaining: totalFlyDist,
            totalRange: totalFlyDist,
            color: bStats.color,
            radius: bStats.attackWidth / 2,
            isOverWall: true,
            targetPoint: { x: tx, y: ty }
          });
      } else {
        // Generic or Super
        projectilesRef.current.push({
            id: Math.random().toString(36).substr(2, 9),
            ownerId, x, y,
            velocityX: Math.cos(angle) * bStats.projectileSpeed,
            velocityY: Math.sin(angle) * bStats.projectileSpeed,
            damage: bStats.damage * (isSuper ? 1.5 : 1),
            rangeRemaining: bStats.range * (isSuper ? 1.5 : 1),
            color: isSuper ? '#fbbf24' : bStats.color,
            radius: bStats.attackWidth / (isSuper ? 1 : 2),
        });
      }
  }, []);

  // Initialize Socket
  useEffect(() => {
    const socket = io();
    socketRef.current = socket;

    socket.emit('join-room', {
      roomId,
      playerData: {
        x: playerRef.current.x,
        y: playerRef.current.y,
        health: playerRef.current.health,
        maxHealth: playerRef.current.maxHealth,
        brawlerType: playerRef.current.brawlerType,
        displayName: playerRef.current.displayName,
        angle: playerRef.current.angle,
        state: playerRef.current.state,
      }
    });

    socket.on('room-state', (room: any) => {
      const players = room.players;
      Object.keys(players).forEach(id => {
        if (id !== socket.id) {
          const pData = players[id];
          remotePlayersRef.current[id] = {
            id,
            ...pData,
            type: 'bot', // Visual proxy
            radius: BRAWLERS[pData.brawlerType as BrawlerType]?.radius || 30,
            color: BRAWLERS[pData.brawlerType as BrawlerType]?.color || '#fff',
            hitFlash: 0,
          };
        }
      });
      setConnectedPlayers(Object.keys(players).length);
    });

    socket.on('player-joined', (pData: any) => {
      remotePlayersRef.current[pData.id] = {
        ...pData,
        type: 'bot',
        radius: BRAWLERS[pData.brawlerType as BrawlerType]?.radius || 30,
        color: BRAWLERS[pData.brawlerType as BrawlerType]?.color || '#fff',
        hitFlash: 0,
      };
      setConnectedPlayers(prev => prev + 1);
    });

    socket.on('player-updated', (pData: any) => {
      if (remotePlayersRef.current[pData.id]) {
        Object.assign(remotePlayersRef.current[pData.id], pData);
      }
    });

    socket.on('player-left', (id: string) => {
      delete remotePlayersRef.current[id];
      setConnectedPlayers(prev => Math.max(1, prev - 1));
    });

    socket.on('player-shot', (data: any) => {
        const { playerId, x, y, tx, ty, brawlerType, isSuper } = data;
        spawnProjectile(playerId, x, y, tx, ty, brawlerType, isSuper);
    });

    socket.on('player-damaged', ({ targetId, damage }: { targetId: string, damage: number }) => {
        if (targetId === user.uid) {
            playerRef.current.health -= damage;
            playerRef.current.hitFlash = 100;
            playerRef.current.lastDamageTime = Date.now();
        } else if (remotePlayersRef.current[targetId]) {
            remotePlayersRef.current[targetId].health -= damage;
            remotePlayersRef.current[targetId].hitFlash = 100;
        }
    });

    return () => {
      socket.disconnect();
    };
  }, [roomId, playerBrawler, user.uid, spawnProjectile]);

  // Window Resize & Controls (same as Arena)
  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };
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

    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    handleResize();

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  // Map Initialization (same as Arena)
  useEffect(() => {
    const obstacles: Entity[] = [];
    const addObstacle = (x: number, y: number, w: number, h: number, type: Entity['type']) => {
      obstacles.push({
        id: `obs-${Math.random()}`,
        x: x + w/2, y: y + h/2,
        radius: Math.max(w, h) / 2,
        type, health: 100, maxHealth: 100, angle: 0,
      });
    };
    // deterministic seeds for multiplayer obstacles (simplified)
    for (let i = 0; i < 25; i++) {
      const x = (Math.sin(i) * 0.5 + 0.5) * (ARENA_WIDTH - 600) + 300;
      const y = (Math.cos(i) * 0.5 + 0.5) * (ARENA_HEIGHT - 600) + 300;
      addObstacle(x, y, 100, 100, i % 3 === 0 ? 'wall' : (i % 3 === 1 ? 'water' : 'bush'));
    }
    obstaclesRef.current = obstacles;
  }, []);

  const handleGameOverState = (status: 'victory' | 'defeat') => {
    if (isGameOverRef.current) return;
    isGameOverRef.current = true;
    
    const aliveRemotes = (Object.values(remotePlayersRef.current) as GameObject[]).filter(p => p.health > 0).length;
    const rank = aliveRemotes + 1;
    let trophies = rank === 1 ? 12 : (rank === 2 ? 8 : (rank === 3 ? 4 : 0));
    
    setMatchStatus({ status, rank, trophies });
  };

  // Main Loop
  useEffect(() => {
    let animationFrameId: number;
    let lastTimestamp = performance.now();
    let lastEmitTime = 0;

    const loop = (currentTime: number) => {
      if (isGameOverRef.current) return;

      const dt = Math.max(0.1, Math.min((currentTime - lastTimestamp) / 16.67, 5));
      lastTimestamp = currentTime;

      const p = playerRef.current;
      const k = keys.current;

      const canvas = canvasRef.current;
      if (!canvas) { animationFrameId = requestAnimationFrame(loop); return; }

      // Movement
      let moveX = 0, moveY = 0;
      if (k['w']) { moveX += Math.cos(p.angle); moveY += Math.sin(p.angle); }
      if (k['arrowup']) moveY -= 1;
      if (k['s'] || k['arrowdown']) moveY += 1;
      if (k['a'] || k['arrowleft']) moveX -= 1;
      if (k['d'] || k['arrowright']) moveX += 1;

      if (moveX !== 0 || moveY !== 0) {
        const length = Math.sqrt(moveX * moveX + moveY * moveY);
        const nx = p.x + (moveX / length) * stats.speed * dt;
        const ny = p.y + (moveY / length) * stats.speed * dt;
        if (!checkCollider(nx, p.y, p.radius)) p.x = nx;
        if (!checkCollider(p.x, ny, p.radius)) p.y = ny;
      }

      // Aim
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      p.angle = Math.atan2(mouse.current.y - centerY, mouse.current.x - centerX);

      // Shooting
      if (k['mouse_left'] && p.ammo > 0 && currentTime - p.lastShootTime > 250) {
         let tx = p.x + Math.cos(p.angle) * stats.range;
         let ty = p.y + Math.sin(p.angle) * stats.range;

         // Larry Aimbot in Multiplayer
         if (playerBrawler === 'LARRY_LAWRIE') {
           let nearest: GameObject | null = null;
           let minDist = stats.range * 1.5;
           const others = Object.values(remotePlayersRef.current) as GameObject[];
           others.forEach(rem => {
             if (rem.health <= 0) return;
             const d = Math.sqrt((rem.x - p.x)**2 + (rem.y - p.y)**2);
             if (d < minDist) {
               minDist = d;
               nearest = rem;
             }
           });
           if (nearest) {
             tx = nearest.x;
             ty = nearest.y;
           }
         }

         spawnProjectile(user.uid, p.x, p.y, tx, ty, playerBrawler);
         socketRef.current?.emit('shoot', { roomId, shootData: { x: p.x, y: p.y, tx, ty, brawlerType: playerBrawler, isSuper: false } });
         p.ammo -= 1;
         p.lastShootTime = currentTime;
         p.lastReloadTime = currentTime;
      }
      
      // Super
      if (k[' '] && p.superCharge >= 1) {
          const tx = p.x + Math.cos(p.angle) * stats.range * 1.5;
          const ty = p.y + Math.sin(p.angle) * stats.range * 1.5;
          spawnProjectile(user.uid, p.x, p.y, tx, ty, playerBrawler, true);
          socketRef.current?.emit('shoot', { roomId, shootData: { x: p.x, y: p.y, tx, ty, brawlerType: playerBrawler, isSuper: true } });
          p.superCharge = 0;
      }

      // Reload
      if (p.ammo < p.maxAmmo && currentTime - p.lastReloadTime > stats.reloadSpeed) {
        p.ammo += 1;
        p.lastReloadTime = currentTime;
      }

      // Sync with server
      if (currentTime - lastEmitTime > 50) {
        socketRef.current?.emit('update-player', { roomId, playerData: { x: p.x, y: p.y, health: p.health, angle: p.angle, state: p.state } });
        lastEmitTime = currentTime;
      }

      // Update Projectiles
      projectilesRef.current = projectilesRef.current.filter(proj => {
        proj.x += proj.velocityX * dt;
        proj.y += proj.velocityY * dt;
        proj.rangeRemaining -= Math.sqrt((proj.velocityX * dt)**2 + (proj.velocityY * dt)**2);

        // Hit detection
        const targets = [p, ...(Object.values(remotePlayersRef.current) as GameObject[])];
        for (const target of targets) {
          if (target.id === proj.ownerId || target.health <= 0) continue;
          if (Math.sqrt((proj.x - target.x)**2 + (proj.y - target.y)**2) < target.radius + proj.radius) {
            if (proj.ownerId === user.uid) {
                socketRef.current?.emit('damage', { roomId, targetId: target.id, damage: proj.damage });
                p.superCharge = Math.min(1, p.superCharge + 0.1);
            }
            createHitSpark(proj.x, proj.y, proj.color);
            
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
        }

        if (proj.rangeRemaining <= 0) {
          // Spike split logic on max range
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

      // Death check
      if (p.health <= 0) handleGameOverState('defeat');

      // Victory Check
      const aliveRemotes = (Object.values(remotePlayersRef.current) as GameObject[]).filter(rem => rem.health > 0).length;
      if (connectedPlayers > 1 && aliveRemotes === 0 && p.health > 0) handleGameOverState('victory');

      // Update HUD
      const remaining = aliveRemotes + 1;
      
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
        score: (Object.values(remotePlayersRef.current) as GameObject[]).length,
        remaining: aliveRemotes + 1
      });

      render(canvas);
      animationFrameId = requestAnimationFrame(loop);
    };

    const render = (canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const p = playerRef.current;
      const camX = p.x - canvas.width / 2;
      const camY = p.y - canvas.height / 2;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.translate(-camX, -camY);

      // BG
      ctx.fillStyle = '#e28d5c';
      ctx.fillRect(-1000, -1000, ARENA_WIDTH + 2000, ARENA_HEIGHT + 2000);

      // Obstacles
      obstaclesRef.current.forEach(obs => {
          ctx.fillStyle = obs.type === 'wall' ? '#8b4513' : (obs.type === 'water' ? '#38bdf8' : '#facc15');
          ctx.beginPath(); ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI*2); ctx.fill();
      });

      // Projectiles
      projectilesRef.current.forEach(proj => {
        ctx.fillStyle = proj.color;
        ctx.beginPath(); ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.stroke();
      });

      // Draw Aim Indicator (Player only)
      if (matchStatus.status === 'playing') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        
        const bStats = BRAWLERS[p.brawlerType as BrawlerType];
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
        } else if (p.brawlerType === 'COLT' || p.brawlerType === 'EL_PRIMO' || p.brawlerType === 'BROCK' || p.brawlerType === 'SPIKE' || p.brawlerType === 'CIRIUS') {
          const w = bStats.attackWidth * (p.brawlerType === 'EL_PRIMO' ? 3 : 2);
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
          ctx.beginPath();
          ctx.arc(bStats.range, 0, 50, 0, Math.PI * 2);
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
          ctx.fill();
        } else if (p.brawlerType === 'POCO') {
          const spread = bStats.spread;
          ctx.beginPath();
          ctx.moveTo(p.radius + 5, 0);
          ctx.arc(0, 0, bStats.range, -spread - 0.2, spread + 0.2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw players
      const drawChar = (char: GameObject) => {
          ctx.save();
          ctx.translate(char.x, char.y);
          ctx.save();
          ctx.rotate(char.angle);
          ctx.fillStyle = char.hitFlash > 0 ? '#fff' : char.color;
          ctx.beginPath(); ctx.arc(0, 0, char.radius, 0, Math.PI*2); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
          ctx.restore();
          
          // Name and Health
          ctx.fillStyle = '#fff'; ctx.font = 'bold 14px Inter'; ctx.textAlign = 'center';
          ctx.fillText(char.displayName || 'Brawlerito', 0, -char.radius - 20);
          ctx.fillStyle = '#334155'; ctx.fillRect(-25, -char.radius - 15, 50, 6);
          ctx.fillStyle = char.id === user.uid ? '#22c55e' : '#ef4444';
          ctx.fillRect(-25, -char.radius - 15, 50 * (char.health/char.maxHealth), 6);
          ctx.restore();
      };

      drawChar(p);
      (Object.values(remotePlayersRef.current) as GameObject[]).forEach(drawChar);

      ctx.restore();
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);
  }, [matchStatus, stats, onGameOver, roomId, user.uid, spawnProjectile, connectedPlayers, playerBrawler]);

  return (
    <div className="relative w-full h-full bg-[#c2a47a]" ref={containerRef}>
      <div className="fixed top-8 left-1/2 -translate-x-1/2 flex items-center gap-6 bg-slate-900/80 backdrop-blur-md px-8 py-4 rounded-3xl border-4 border-slate-700 z-[80] shadow-2xl">
         <div className="flex flex-col items-center">
            <span className="text-slate-400 text-[10px] font-game">SALA</span>
            <span className="text-yellow-400 font-game text-xl">{roomId}</span>
         </div>
         <div className="w-px h-10 bg-slate-700" />
         <div className="flex flex-col items-center">
            <span className="text-slate-400 text-[10px] font-game">JUGADORES</span>
            <span className="text-white font-game text-xl">{connectedPlayers}</span>
         </div>
      </div>

      <canvas ref={canvasRef} className="block cursor-crosshair" />
      <HUD {...hudData} />

      <AnimatePresence>
        {showSurviveMessage && (
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1.2, opacity: 1 }}
            exit={{ scale: 2, opacity: 0 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[90] pointer-events-none"
          >
            <h2 className="text-8xl font-game text-yellow-400 drop-shadow-[0_10px_10px_rgba(0,0,0,0.5)] italic">
              ¡SOBREVIVE!
            </h2>
          </motion.div>
        )}
      </AnimatePresence>
      
      {matchStatus.status !== 'playing' && (
        <div className="fixed inset-0 bg-black/80 flex flex-col items-center justify-center z-[100] backdrop-blur-sm">
          <h2 className={`text-8xl font-game mb-4 ${matchStatus.status === 'victory' ? 'text-yellow-400' : 'text-red-500'}`}>
            {matchStatus.status === 'victory' ? '¡VICTORIA!' : '¡DERROTA!'}
          </h2>
          <div className="text-white font-game text-4xl mb-8">RANGO #{matchStatus.rank}</div>
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => onGameOver(matchStatus.trophies)}
            className="brawl-button px-12 py-6 text-4xl"
          >
            VOLVER AL MENÚ
          </motion.button>
        </div>
      )}
    </div>
  );
}
