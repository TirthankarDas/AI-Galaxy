import React, { useEffect, useState } from "react";
import { User } from "firebase/auth";
import { collection, query, where, orderBy, onSnapshot, addDoc, serverTimestamp, deleteDoc, doc } from "firebase/firestore";
import { db } from "../firebase";
import { Conversation } from "../types";
import { PlusCircle, Search, Trash2, LogOut, Settings, Edit2, Check, X } from "lucide-react";
import { updateDoc } from "firebase/firestore";
import clsx from "clsx";

interface SidebarProps {
  user: User;
  onLogout: () => void;
  activeConvId: string | null;
  onSelectConv: (id: string | null) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ user, onLogout, activeConvId, onSelectConv }) => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");

  const handleEditClick = (e: React.MouseEvent, conv: Conversation) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setEditTitle(conv.title || "");
  };

  const handleEditSave = async (e: React.MouseEvent | React.KeyboardEvent, id: string) => {
    e.stopPropagation();
    if (!db) return;
    if (editTitle.trim()) {
      await updateDoc(doc(db, "conversations", id), { title: editTitle.trim() });
    }
    setEditingId(null);
  };

  const handleEditCancel = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(null);
  };

  useEffect(() => {
    if (!db) return;
    const q = query(
      collection(db, "conversations"),
      where("userId", "==", user.uid),
      orderBy("updatedAt", "desc")
    );
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const convs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Conversation[];
      setConversations(convs);
    });

    return () => unsubscribe();
  }, [user.uid]);

  const handleNewChat = async () => {
    if (!db) return;
    const newConv = {
      userId: user.uid,
      title: "New Chat",
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const docRef = await addDoc(collection(db, "conversations"), newConv);
    onSelectConv(docRef.id);
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!db) return;
    await deleteDoc(doc(db, "conversations", id));
    if (activeConvId === id) {
      onSelectConv(null);
    }
  };

  const filteredConvs = conversations.filter(c => c.title?.toLowerCase().includes(search.toLowerCase()));

  return (
    <aside className="w-[280px] bg-bg-surface border-r border-border flex flex-col shrink-0 transition-colors z-10 relative hidden md:flex">
      <div className="p-4 border-b border-border flex items-center justify-between">
        <a className="flex items-center gap-3 decoration-transparent">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-accent to-accent-alt flex items-center justify-center text-lg text-white shadow-[0_0_15px_rgba(245,158,11,0.2)]">🌌</div>
          <span className="font-display text-lg font-extrabold bg-gradient-to-br from-accent to-accent-alt text-transparent bg-clip-text tracking-tight">Galaxy AI</span>
        </a>
        <button onClick={handleNewChat} className="w-8 h-8 rounded-lg border border-border bg-bg-elevated text-text-secondary flex items-center justify-center hover:bg-bg-hover hover:text-accent hover:border-border-focus transition-all">
          <PlusCircle size={16} />
        </button>
      </div>

      <div className="p-3 border-b border-border">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <input 
            type="text" 
            placeholder="Search conversations..." 
            className="w-full bg-bg-elevated border border-border rounded-lg py-2 pl-9 pr-3 text-text-primary text-sm outline-none focus:border-border-focus focus:bg-bg-input transition-all"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
        {filteredConvs.length === 0 ? (
          <div className="text-center p-6 text-text-muted text-sm">No conversations yet.<br/>Start a new chat!</div>
        ) : (
          filteredConvs.map(conv => (
            <div 
              key={conv.id}
              onClick={() => onSelectConv(conv.id)}
              className={clsx(
                "group flex items-center justify-between gap-2 p-2.5 rounded-lg cursor-pointer transition-all border border-transparent",
                activeConvId === conv.id 
                  ? "bg-[rgba(245,158,11,0.15)] border-border-focus" 
                  : "hover:bg-bg-hover hover:border-border"
              )}
            >
              {editingId === conv.id ? (
                <div className="flex-1 flex items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    className="w-full bg-bg-input border border-border-focus rounded px-1.5 py-0.5 text-sm text-text-primary outline-none"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleEditSave(e, conv.id);
                      if (e.key === 'Escape') handleEditCancel(e as any);
                    }}
                    onClick={e => e.stopPropagation()}
                  />
                  <button onClick={(e) => handleEditSave(e, conv.id)} className="w-6 h-6 rounded flex items-center justify-center text-text-muted hover:text-accent hover:bg-[rgba(245,158,11,0.1)] shrink-0">
                    <Check size={14} />
                  </button>
                  <button onClick={handleEditCancel} className="w-6 h-6 rounded flex items-center justify-center text-text-muted hover:text-danger hover:bg-[rgba(239,68,68,0.1)] shrink-0">
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <>
                  <span className={clsx(
                    "text-sm truncate flex-1 transition-colors",
                    activeConvId === conv.id ? "text-text-primary" : "text-text-secondary group-hover:text-text-primary"
                  )}>
                    {conv.title || "Untitled"}
                  </span>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={(e) => handleEditClick(e, conv)}
                      className="w-6 h-6 rounded border-none bg-transparent text-text-muted flex items-center justify-center hover:bg-bg-input hover:text-text-primary transition-all shrink-0"
                    >
                      <Edit2 size={12} />
                    </button>
                    <button 
                      onClick={(e) => handleDelete(e, conv.id)}
                      className="w-6 h-6 rounded border-none bg-transparent text-text-muted flex items-center justify-center hover:bg-[rgba(239,68,68,0.15)] hover:text-danger transition-all shrink-0"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>

      <div className="border-t border-border p-3 flex flex-col gap-1">
        <button onClick={onLogout} className="flex items-center gap-3 p-2.5 rounded-lg text-text-secondary text-sm hover:bg-bg-hover hover:text-text-primary transition-all w-full text-left">
          <LogOut size={16} className="opacity-70 group-hover:opacity-100" />
          Sign out
        </button>

        <div className="flex items-center gap-3 p-2.5 rounded-lg border border-transparent hover:bg-bg-hover hover:border-border cursor-pointer transition-all mt-2">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-accent to-accent-alt flex items-center justify-center text-xs font-bold text-white overflow-hidden shrink-0 font-display">
            {user.photoURL ? <img src={user.photoURL} alt="User" className="w-full h-full object-cover" /> : (user.displayName?.[0] || 'U')}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-text-primary truncate">{user.displayName || 'Guest User'}</div>
            <div className="text-xs text-text-muted truncate">{user.email || ''}</div>
          </div>
        </div>
      </div>
    </aside>
  );
};
