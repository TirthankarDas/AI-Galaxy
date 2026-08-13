/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { fetchFirebaseConfig, initFirebase, auth, signInWithGoogle, logOut } from "./firebase";
import { Sidebar } from "./components/Sidebar";
import { ChatArea } from "./components/ChatArea";
import { Login } from "./components/Login";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    const setup = async () => {
      try {
        const config = await fetchFirebaseConfig();
        await initFirebase(config);
        setFirebaseReady(true);
      } catch (e) {
        console.error("Failed to initialize Firebase", e);
        setLoading(false);
      }
    };
    setup();
  }, []);

  useEffect(() => {
    if (!firebaseReady || !auth) return;
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [firebaseReady]);

  if (loading) {
    return <div className="h-screen w-screen flex items-center justify-center bg-bg-base text-accent text-2xl font-display font-bold">🌌 Loading Galaxy AI...</div>;
  }

  if (!user) {
    return <Login onLogin={signInWithGoogle} />;
  }

  return (
    <div className="h-screen w-screen flex overflow-hidden bg-bg-base">
      <Sidebar 
        user={user} 
        onLogout={logOut}
        activeConvId={activeConvId}
        onSelectConv={setActiveConvId}
      />
      <div className="flex-1 flex flex-col min-w-0 relative">
        <ChatArea 
          user={user}
          activeConvId={activeConvId}
          onSelectConv={setActiveConvId}
          theme={theme}
          onToggleTheme={() => setTheme(t => t === "dark" ? "light" : "dark")}
        />
      </div>
    </div>
  );
}

