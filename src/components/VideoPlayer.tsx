import React, { useState, useEffect } from 'react';
import { Play, Loader2 } from 'lucide-react';
import { auth } from '../firebase';

export function VideoPlayer({ operationName }: { operationName: string }) {
  const [status, setStatus] = useState<'polling' | 'ready' | 'error'>('polling');
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let interval: any;
    
    const checkStatus = async () => {
      try {
        const user = auth.currentUser;
        if (!user) return;
        const idToken = await user.getIdToken();
        const res = await fetch("/api/video-status", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${idToken}`
          },
          body: JSON.stringify({ operationName })
        });
        if (!res.ok) throw new Error("Failed to fetch status");
        const data = await res.json();
        if (data.done) {
          setStatus('ready');
          clearInterval(interval);
        }
      } catch (e: any) {
        console.error("Video poll error", e);
        setStatus('error');
        setErrorMsg(e.message);
        clearInterval(interval);
      }
    };

    interval = setInterval(checkStatus, 5000);
    checkStatus();

    return () => clearInterval(interval);
  }, [operationName]);

  if (status === 'polling') {
    return (
      <div className="flex items-center gap-2 p-4 rounded-lg bg-black/20 border border-white/10 text-sm text-text-muted">
        <Loader2 className="animate-spin" size={16} />
        Generating video... (this may take a few minutes)
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="p-4 rounded-lg bg-red-900/20 border border-red-500/20 text-sm text-red-400">
        Error generating video: {errorMsg}
      </div>
    );
  }

  return (
    <div className="rounded-lg overflow-hidden border border-white/10 max-w-[400px]">
      <video 
        controls 
        src={`/api/video-download?operationName=${encodeURIComponent(operationName)}`} 
        className="w-full"
      />
    </div>
  );
}
