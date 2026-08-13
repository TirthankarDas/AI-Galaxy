import React, { useState } from "react";
import { User } from "firebase/auth";

interface LoginProps {
  onLogin: () => Promise<any>;
}

export const Login: React.FC<LoginProps> = ({ onLogin }) => {
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    try {
      setError(null);
      await onLogin();
    } catch (e: any) {
      if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") {
        console.error(e);
        setError("Failed to sign in. Please try again.");
      }
    }
  };

  return (
    <div className="fixed inset-0 bg-[#fffbeb] flex items-center justify-center z-50 text-[#451a03] overflow-y-auto">
      <div className="flex flex-col md:flex-row w-full h-full max-w-7xl mx-auto">
        
        {/* Left Side */}
        <div className="flex-1 flex flex-col justify-center p-8 md:p-16">
          <div className="text-6xl mb-6 animate-pulse">🌌</div>
          <h1 className="font-display text-4xl md:text-5xl font-extrabold leading-tight mb-6 bg-gradient-to-br from-[#d97706] to-[#b45309] text-transparent bg-clip-text">
            Unlock the Power of Galaxy AI.
          </h1>
          <p className="text-lg leading-relaxed text-[#78350f] max-w-lg mb-10">
            Experience seamless conversations and creative insights powered by cutting-edge AI.
            Whether you are analyzing complex data or just chatting, Galaxy AI provides a secure, fast, and intelligent environment.
          </p>
        </div>

        {/* Right Side */}
        <div className="flex-1 flex items-center justify-center p-8 md:p-10 relative">
          <div className="flex flex-col gap-4 w-full max-w-sm">
            <button
              onClick={handleLogin}
              className="flex items-center justify-center gap-3 w-full p-4 bg-white border border-black/10 rounded-xl text-[#1a1d2e] font-semibold transition-all hover:-translate-y-1 hover:shadow-xl"
            >
              <svg className="w-6 h-6 shrink-0" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              Continue with Google
            </button>
            {error && (
              <div className="text-red-600 text-sm text-center mt-2 bg-red-50 p-2 rounded-lg border border-red-200">
                {error}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
