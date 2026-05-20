import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BRAWLERS, BrawlerType } from '../constants';
import { Shield, Target, Hand, Crosshair, Lock, Music, Rocket, Sun, Star } from 'lucide-react';
import { cn } from '../lib/utils';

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

interface CharacterSelectProps {
  onSelect: (type: BrawlerType) => void;
  totalTrophies: number;
  initialSelected?: BrawlerType;
}

export default function CharacterSelect({ onSelect, totalTrophies, initialSelected = 'SHELLY' }: CharacterSelectProps) {
  const [selected, setSelected] = React.useState<BrawlerType>(initialSelected);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setSelected(initialSelected);
  }, [initialSelected]);

  React.useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
  }, []);

  return (
    <div 
      id="character-select" 
      ref={containerRef}
      className="flex flex-col items-center h-screen overflow-y-auto p-8 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-blue-900 to-slate-950 custom-scrollbar"
    >
      <motion.h1 
        initial={{ y: -50, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="text-6xl font-game text-yellow-400 mb-12 mt-20 drop-shadow-[0_5px_0_rgba(180,83,9,1)]"
      >
        ELIGE TU BRAWLER
      </motion.h1>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 w-full max-w-6xl pb-20">
        {(Object.keys(BRAWLERS) as BrawlerType[]).map((key) => {
          const brawler = BRAWLERS[key];
          const Icon = icons[brawler.icon as keyof typeof icons] || Crosshair;
          const isSelected = selected === key;
          const isLocked = totalTrophies < brawler.unlockAt;
          const handleBrawlerClick = () => {
            if (isLocked) return;
            if (selected === key) {
              onSelect(key);
            } else {
              setSelected(key);
            }
          };

          return (
            <motion.div
              key={key}
              whileHover={isLocked ? {} : { scale: 1.02 }}
              whileTap={isLocked ? {} : { scale: 0.98 }}
              onClick={handleBrawlerClick}
              className={cn(
                "brawl-card transition-all border-8 relative overflow-hidden",
                isLocked ? "cursor-not-allowed border-slate-900 opacity-50 grayscale" : "cursor-pointer border-slate-800 opacity-80",
                !isLocked && isSelected && "border-yellow-400 opacity-100 shadow-[0_0_30px_rgba(250,204,21,0.3)]"
              )}
            >
              {isLocked ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 z-10 p-6 text-center">
                  <Lock size={48} className="text-slate-400 mb-4" />
                  <p className="text-white font-game text-xl mb-2">BLOQUEADO</p>
                  <p className="text-yellow-400 font-game text-3xl flex items-center gap-2">
                    {brawler.unlockAt} <span className="text-sm">🏆</span>
                  </p>
                </div>
              ) : (
                <div 
                  className="absolute top-0 right-0 p-4 rounded-bl-3xl opacity-20"
                  style={{ backgroundColor: brawler.color }}
                >
                  <Icon size={120} />
                </div>
              )}

              <h2 className="text-4xl font-game mb-2" style={{ color: brawler.color }}>{brawler.name}</h2>
              <p className="text-slate-400 mb-6 font-medium h-12">{brawler.description}</p>

              <div className="space-y-4">
                <StatBar label="SALUD" value={brawler.health} max={8000} color="bg-green-500" />
                <StatBar label="DAÑO" value={brawler.damage * brawler.projectilesPerAttack} max={2500} color="bg-red-500" />
                <StatBar label="ALCANCE" value={brawler.range} max={800} color="bg-blue-500" />
              </div>

              {!isLocked && isSelected && (
                <motion.div 
                  layoutId="selection-glow"
                  className="absolute inset-0 border-4 border-yellow-400 rounded-2xl pointer-events-none"
                  initial={false}
                  animate={{ opacity: [0.5, 1, 0.5] }}
                  transition={{ repeat: Infinity, duration: 2 }}
                />
              )}
            </motion.div>
          );
        })}
      </div>

      <motion.button
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        disabled={totalTrophies < BRAWLERS[selected].unlockAt}
        onClick={() => onSelect(selected)}
        className={cn(
          "brawl-button mt-16 px-16 py-6 text-4xl",
          totalTrophies < BRAWLERS[selected].unlockAt && "opacity-50 grayscale pointer-events-none"
        )}
      >
        SELECCIONAR
      </motion.button>
    </div>
  );
}

function StatBar({ label, value, max, color }: { label: string, value: number, max: number, color: string }) {
  const percentage = Math.min((value / max) * 100, 100);
  return (
    <div>
      <div className="flex justify-between text-xs font-bold mb-1 tracking-wider opacity-60">
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <div className="h-4 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
        <motion.div 
          initial={{ width: 0 }}
          animate={{ width: `${percentage}%` }}
          className={cn("h-full", color)}
        />
      </div>
    </div>
  );
}
