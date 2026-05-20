/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import CharacterSelect from './components/CharacterSelect';
import Arena from './components/Arena';
import Login from './components/Login';
import MultiplayerArena from './components/MultiplayerArena';
import { BrawlerType, BRAWLERS } from './constants';
import { motion, AnimatePresence } from 'motion/react';
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth, db, handleFirestoreError, OperationType, serverTimestamp } from './lib/firebase';
import { doc, getDoc, setDoc, updateDoc, onSnapshot } from 'firebase/firestore';

type GameState = 'MENU' | 'SELECT' | 'PLAYING' | 'MULTIPLAYER_LOBBY';

export default function App() {
  const [user, loading] = useAuthState(auth);
  const [gameState, setGameState] = useState<GameState>('MENU');
  const [selectedBrawler, setSelectedBrawler] = useState<BrawlerType>('SHELLY');
  const [totalTrophies, setTotalTrophies] = useState<number>(0);
  const [isMultiplayer, setIsMultiplayer] = useState(false);
  const [roomId, setRoomId] = useState('');
  const [tempRoomId, setTempRoomId] = useState('');
  const menuScrollRef = useRef<HTMLDivElement>(null);

  // Reset scroll on menu when returning
  useEffect(() => {
    if (gameState === 'MENU' && menuScrollRef.current) {
      menuScrollRef.current.scrollTop = 0;
    }
  }, [gameState]);

  // Sync trophies from Firestore
  useEffect(() => {
    if (!user) return;

    const userRef = doc(db, 'users', user.uid);
    
    // Initial fetch and subscribe
    const unsubscribe = onSnapshot(userRef, (docSnap) => {
      if (docSnap.exists()) {
        setTotalTrophies(docSnap.data().totalTrophies || 0);
      } else {
        // Create user if they don't exist
        const newUser = {
          userId: user.uid,
          displayName: user.displayName || 'Brawler',
          email: user.email || '',
          photoURL: user.photoURL || '',
          totalTrophies: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        setDoc(userRef, newUser).catch(err => handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`));
      }
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
    });

    return () => unsubscribe();
  }, [user]);

  const handleBrawlerSelect = (type: BrawlerType) => {
    if (!type || !BRAWLERS[type]) return;
    setSelectedBrawler(type);
    setGameState('MENU');
  };

  const startMultiplayer = () => {
    // If no room ID is set, generate a random one
    if (!roomId) {
      const randomId = Math.random().toString(36).substring(2, 7).toUpperCase();
      setRoomId(`BRAWL-${randomId}`);
    }
    setGameState('PLAYING');
  };

  const handleGameOver = async (trophyChange: number = 0) => {
    // Return to menu immediately
    setGameState('MENU');
    setIsMultiplayer(false);

    if (user) {
      const userRef = doc(db, 'users', user.uid);
      const newTrophies = Math.max(0, totalTrophies + trophyChange);
      try {
        await updateDoc(userRef, {
          totalTrophies: newTrophies,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Trophy sync delayed or failed:', err);
      }
    }
  };

  if (loading) {
    return (
      <div className="w-screen h-screen flex items-center justify-center bg-slate-950 text-white font-game text-4xl animate-pulse">
        CARGANDO...
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  return (
    <main className="w-screen h-screen overflow-hidden bg-slate-950">
      <AnimatePresence>
        {gameState === 'MENU' && (
          <motion.div
            key="menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="w-full h-full flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-blue-900 to-slate-950"
          >
            <div className="absolute top-8 left-8 flex items-center gap-4 bg-slate-900/50 backdrop-blur-md px-6 py-3 rounded-2xl border-2 border-slate-800">
              {user.photoURL && (
                <img src={user.photoURL} alt="Profile" className="w-10 h-10 rounded-full border-2 border-white/20 shadow-lg" referrerPolicy="no-referrer" />
              )}
              <span className="text-white font-game text-lg hidden md:block">{user.displayName}</span>
              <button 
                onClick={() => auth.signOut()}
                className="ml-2 text-red-400 hover:text-red-300 font-game text-xs transition-colors p-2 hover:bg-red-500/10 rounded-lg"
              >
                CERRAR SESIÓN
              </button>
            </div>
            <motion.h1 
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="text-8xl font-game text-yellow-400 mb-16 drop-shadow-[0_10px_0_rgba(180,83,9,1)]"
            >
              BRAWL STARS
            </motion.h1>

            <div className="mb-12 flex items-center gap-4 bg-slate-900/50 backdrop-blur-md px-12 py-6 rounded-3xl border-4 border-slate-800 shadow-2xl">
              <span className="text-4xl text-white font-game">{totalTrophies}</span>
              <div className="w-12 h-12 bg-yellow-500 rounded-xl rotate-45 border-4 border-yellow-600 flex items-center justify-center shadow-lg">
                <div className="rotate-[-45deg] text-2xl">🏆</div>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row items-center justify-center gap-10 w-full px-4 lg:px-20">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  setIsMultiplayer(false);
                  setGameState('PLAYING');
                }}
                className="brawl-button py-8 px-12 text-4xl w-full lg:w-80 order-2 lg:order-1"
              >
                SOLO BRAWL
              </motion.button>

              {/* Selected Brawler Display */}
              <div className="bg-slate-900/80 backdrop-blur-md p-8 rounded-3xl border-4 border-slate-800 shadow-2xl flex flex-col items-center gap-6 relative overflow-hidden group w-full max-w-sm order-1 lg:order-2">
                <div 
                  className="absolute inset-0 opacity-10"
                  style={{ backgroundColor: BRAWLERS[selectedBrawler]?.color || '#000' }}
                />
                <div className="relative z-10 flex flex-col items-center">
                  <span className="text-8xl mb-4 filter drop-shadow-lg">
                    {selectedBrawler === 'SHELLY' ? '🔫' : 
                     selectedBrawler === 'COLT' ? '🎯' :
                     selectedBrawler === 'BROCK' ? '🚀' :
                     selectedBrawler === 'POCO' ? '🎸' :
                     selectedBrawler === 'LARRY_LAWRIE' ? '🪄' :
                     selectedBrawler === 'EL_PRIMO' ? '👊' :
                     selectedBrawler === 'SPIKE' ? '🌵' :
                     selectedBrawler === 'RICO' ? '🔮' :
                     selectedBrawler === 'CIRIUS' ? '⭐' : '👤'}
                  </span>
                  <h2 className="text-4xl font-game text-white tracking-widest" style={{ color: BRAWLERS[selectedBrawler]?.color || '#fff' }}>
                    {BRAWLERS[selectedBrawler]?.name?.toUpperCase() || 'UNKNOWN'}
                  </h2>
                </div>
                
                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setGameState('SELECT')}
                  className="relative z-10 brawl-button-secondary py-3 px-12 text-xl bg-blue-600 border-blue-800 shadow-lg"
                >
                  CAMBIAR
                </motion.button>
              </div>

              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  setIsMultiplayer(true);
                  const randomId = Math.random().toString(36).substring(2, 7).toUpperCase();
                  const newRoomId = `BRAWL-${randomId}`;
                  setRoomId(newRoomId);
                  setTempRoomId(newRoomId);
                  setGameState('MULTIPLAYER_LOBBY');
                }}
                className="brawl-button py-8 px-12 text-4xl w-full lg:w-80 bg-orange-500 border-orange-700 order-3"
              >
                MULTIJUGADOR
              </motion.button>
            </div>
          </motion.div>
        )}

        {gameState === 'SELECT' && (
          <motion.div
            key="select"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="w-full h-full relative"
          >
            <CharacterSelect onSelect={handleBrawlerSelect} totalTrophies={totalTrophies} initialSelected={selectedBrawler} />
            <button 
              onClick={() => setGameState('MENU')}
              className="fixed top-8 left-8 text-white flex items-center gap-2 font-game text-2xl hover:text-yellow-400 transition-colors z-50 bg-slate-900/50 p-4 rounded-xl"
            >
              ← SALIR
            </button>
            <div className="fixed top-8 right-8 flex items-center gap-3 bg-slate-900/50 backdrop-blur-md px-6 py-3 rounded-2xl border-2 border-slate-800 z-50">
              <span className="text-2xl text-white font-game">{totalTrophies}</span>
              <div className="w-8 h-8 bg-yellow-500 rounded-lg rotate-45 border-2 border-yellow-600 flex items-center justify-center">
                <div className="rotate-[-45deg] text-sm">🏆</div>
              </div>
            </div>
          </motion.div>
        )}

        {gameState === 'MULTIPLAYER_LOBBY' && (
          <motion.div
            key="lobby"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="w-full h-full flex flex-col items-center justify-center bg-slate-900 shadow-inner"
          >
            <div className="bg-slate-800 p-8 rounded-3xl border-4 border-slate-700 shadow-2xl flex flex-col items-center max-w-md w-full">
              <h2 className="text-4xl font-game text-white mb-6">SALA DE ESPERA</h2>
              
              <div className="w-full mb-8 space-y-4">
                <div className="flex flex-col gap-2">
                  <label className="text-slate-400 font-game text-xs px-2">TU CÓDIGO DE SALA</label>
                  <div className="flex gap-2">
                    <input 
                      type="text" 
                      value={tempRoomId}
                      onChange={(e) => setTempRoomId(e.target.value.toUpperCase())}
                      className="bg-slate-900 text-yellow-400 font-game text-2xl p-4 rounded-xl border-2 border-slate-700 w-full text-center outline-none focus:border-yellow-500 transition-colors"
                    />
                    <button 
                      onClick={() => setRoomId(tempRoomId)}
                      className="bg-blue-600 hover:bg-blue-500 text-white font-game px-4 rounded-xl border-b-4 border-blue-800"
                    >
                      UNIRSE
                    </button>
                  </div>
                  <p className="text-slate-500 text-[10px] text-center font-game">¡COMPARTE ESTE CÓDIGO CON TU AMIGO!</p>
                </div>

                <div className="flex flex-col gap-3">
                  <div className="bg-slate-900 p-4 rounded-xl border-2 border-slate-700 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-green-500 rounded-full flex items-center justify-center text-xs">👤</div>
                      <span className="text-white font-game text-sm">{user?.displayName}</span>
                    </div>
                    <span className="text-green-400 text-[10px] font-game">✓ LISTO</span>
                  </div>
                  <div className="bg-slate-900/50 p-4 rounded-xl border-2 border-slate-700 border-dashed flex items-center justify-center h-16">
                    <span className="text-slate-500 font-game text-xs animate-pulse text-center">ESPERANDO A TU AMIGO EN LA SALA <br/><span className="text-yellow-500/50">{roomId}</span></span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-4 w-full">
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={startMultiplayer}
                  className="brawl-button py-4 text-3xl w-full"
                >
                  ¡JUGAR YA!
                </motion.button>
                <button
                  onClick={() => setGameState('SELECT')}
                  className="text-slate-400 font-game hover:text-white transition-colors text-sm"
                >
                  CANCELAR
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {gameState === 'PLAYING' && (
          <motion.div
            key={`game-${selectedBrawler}-${isMultiplayer ? 'multi' : 'solo'}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="w-full h-full bg-[#c2a47a]"
          >
            {isMultiplayer ? (
              <MultiplayerArena 
                playerBrawler={selectedBrawler} 
                onGameOver={handleGameOver}
                roomId={roomId || 'BRAWL-ROOM-1'}
                user={user}
              />
            ) : (
              <Arena 
                playerBrawler={selectedBrawler} 
                onGameOver={handleGameOver} 
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Vignette and Filter */}
      <div className="fixed inset-0 pointer-events-none shadow-[inset_0_0_150px_rgba(0,0,0,0.5)] z-40" />
      <div className="fixed inset-0 pointer-events-none mix-blend-overlay opacity-20 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] z-40" />
    </main>
  );
}
