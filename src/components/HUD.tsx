import React from 'react';
import { motion } from 'motion/react';
import { Shield, Zap, Target, Hand, Crosshair, Music, Rocket, Sun, Star } from 'lucide-react';
import { BrawlerStats } from '../constants';

const icons = {
  Shield: Shield,
  Target: Target,
  Hand: Hand,
  Crosshair: Crosshair,
  Music: Music,
  Rocket: Rocket,
  Sun: Sun,
  Star: Star,
};

interface HUDProps {
  health: number;
  maxHealth: number;
  ammo: number;
  maxAmmo: number;
  superCharge: number;
  brawler: BrawlerStats;
  brawlersRemaining: number;
}

export default function HUD({ health, maxHealth, ammo, maxAmmo, superCharge, brawler, brawlersRemaining }: HUDProps) {
  const healthPercent = (health / maxHealth) * 100;
  const superPercent = superCharge * 100;
  const Icon = icons[brawler.icon as keyof typeof icons] || Target;

  return (
    <div className="fixed inset-0 pointer-events-none p-8 flex flex-col justify-between">
      {/* Top Bar - Game Status (Brawlers Remaining) */}
      <div className="flex justify-center">
        <motion.div 
          initial={{ y: -100 }}
          animate={{ y: 0 }}
          className="bg-slate-900/80 backdrop-blur-md px-12 py-3 rounded-full border-4 border-slate-800 flex items-center gap-8 shadow-2xl"
        >
          <div className="flex flex-col items-center">
            <span className="text-slate-400 text-xs font-black uppercase">Quedan</span>
            <span className="text-white font-game text-3xl tracking-tighter">{brawlersRemaining}</span>
          </div>
        </motion.div>
      </div>

      {/* Bottom Controls UI */}
      <div className="flex items-end justify-between">
        {/* Left: Brawler Info */}
        <motion.div 
          initial={{ x: -200, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          className="flex items-end gap-6"
        >
          <div className="relative">
            <div className="w-24 h-24 rounded-3xl border-4 border-white overflow-hidden shadow-2xl flex items-center justify-center" style={{ backgroundColor: brawler.color }}>
              <div className="text-white/40">
                <Icon size={64} strokeWidth={3} />
              </div>
            </div>
            <div className="absolute -bottom-2 -right-2 bg-yellow-400 text-slate-900 font-game px-3 py-1 rounded-lg text-lg border-2 border-slate-900">
              Lv1
            </div>
          </div>

          <div className="flex flex-col gap-2 w-72">
            <h3 className="font-game text-2xl text-white drop-shadow-md">{brawler.name}</h3>
            
            {/* Health Bar */}
            <div className="h-8 bg-slate-900 rounded-xl border-4 border-slate-800 overflow-hidden relative shadow-lg">
              <motion.div 
                animate={{ width: `${healthPercent}%` }}
                className="h-full bg-green-500 shadow-[0_0_15px_rgba(34,197,94,0.5)] transition-all duration-300"
              />
              <div className="absolute inset-0 flex items-center justify-center text-xs font-black drop-shadow-sm">
                {Math.ceil(health)} / {maxHealth}
              </div>
            </div>

            {/* Ammo Bars */}
            <div className="flex gap-2 h-4 pr-12">
              {[...Array(maxAmmo)].map((_, i) => (
                <div key={i} className="flex-1 bg-slate-900 rounded-full border-2 border-slate-800 overflow-hidden">
                  <motion.div 
                    initial={false}
                    animate={{ width: i < ammo ? '100%' : '0%' }}
                    className="h-full bg-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.4)]"
                  />
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Right: Super Charge Button (Visual only for now, charges on hits) */}
        <motion.div 
          initial={{ x: 200, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          className="flex flex-col items-center gap-4"
        >
          <div className="relative group">
            <div 
              className={HUD_CLASSES.superContainer}
              style={{ padding: '8px' }}
            >
              <div className="w-24 h-24 rounded-full bg-slate-900 border-8 border-slate-800 flex items-center justify-center overflow-hidden relative">
                {/* super fill background circle */}
                <div 
                  className="absolute bottom-0 left-0 right-0 bg-yellow-400/90 transition-all duration-500" 
                  style={{ height: `${superPercent}%` }}
                />
                <Zap 
                  size={48} 
                  className={superPercent >= 100 ? "text-slate-900 relative z-10 animate-pulse" : "text-slate-700 relative z-10"} 
                  fill={superPercent >= 100 ? "currentColor" : "none"} 
                />
              </div>
            </div>
            {superPercent >= 100 && (
              <div className="absolute -top-12 left-1/2 -translate-x-1/2 bg-white text-slate-900 px-4 py-1 rounded-lg font-black text-sm animate-bounce shadow-xl">
                SUPER READY!
              </div>
            )}
          </div>
          <div className="font-game text-xs text-yellow-400 opacity-60">PULSA 'SPACE'</div>
        </motion.div>
      </div>
    </div>
  );
}

const HUD_CLASSES = {
  superContainer: "relative p-2 rounded-full",
};
