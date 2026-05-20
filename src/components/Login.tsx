import React from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import { motion } from 'motion/react';

export default function Login() {
  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error('Login error:', error);
    }
  };

  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-blue-900 to-slate-950 p-6">
      <motion.h1 
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="text-7xl md:text-9xl font-game text-yellow-400 mb-16 text-center drop-shadow-[0_10px_0_rgba(180,83,9,1)]"
      >
        BRAWL STARS
      </motion.h1>

      <motion.div
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="bg-slate-900/80 backdrop-blur-xl p-12 rounded-[3rem] border-4 border-slate-800 shadow-2xl flex flex-col items-center max-w-md w-full"
      >
        <h2 className="text-3xl text-white font-game mb-8 text-center">BIENVENIDO</h2>
        <p className="text-slate-400 text-center mb-10 text-lg">Inicia sesión para guardar tus trofeos y progreso.</p>
        
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleLogin}
          className="brawl-button w-full py-6 text-2xl flex items-center justify-center gap-4 group"
        >
          <img src="https://www.google.com/favicon.ico" alt="Google" className="w-8 h-8 group-hover:rotate-12 transition-transform" />
          ACCEDER CON GOOGLE
        </motion.button>
      </motion.div>
      
      <p className="mt-8 text-slate-500 font-game text-sm uppercase tracking-widest">Powered by AI Studio</p>
    </div>
  );
}
