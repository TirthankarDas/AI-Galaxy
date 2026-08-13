import React, { useState, useEffect, useRef } from "react";
import { User } from "firebase/auth";
import { doc, getDoc, updateDoc, onSnapshot } from "firebase/firestore";
import { db, auth } from "../firebase";
import { Conversation, Message } from "../types";
import { Sun, Moon, Send, Image as ImageIcon, Square, Mic, MicOff, Paperclip, Copy, Edit2, ThumbsUp, ThumbsDown, Trash2, X, Plus, ImagePlus, PenTool, Search as SearchIcon, Brain, Download, RefreshCw, MessageSquare } from "lucide-react";
import { VideoPlayer } from "./VideoPlayer";
import { Attachment } from "../types";
import ReactMarkdown from "react-markdown";
import clsx from "clsx";

interface ChatAreaProps {
  user: User;
  activeConvId: string | null;
  onSelectConv: (id: string | null) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export const ChatArea: React.FC<ChatAreaProps> = ({ user, activeConvId, onSelectConv, theme, onToggleTheme }) => {
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [streamAttachments, setStreamAttachments] = useState<Attachment[]>([]);
  const [chatMode, setChatMode] = useState<"default" | "image" | "write" | "search" | "deep">("default");
  const [selectedModel, setSelectedModel] = useState<string>("gemini-2.0-flash");
  const [showModelMenu, setShowModelMenu] = useState(false);
  const [showModeMenu, setShowModeMenu] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [isListening, setIsListening] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      const validFiles = files.filter(f => {
        if (f.size > 2 * 1024 * 1024) {
          alert(`File ${f.name} is too large. Please select a file smaller than 2MB.`);
          return false;
        }
        return true;
      });
      setAttachments(prev => [...prev, ...validFiles]);
    }
  };
  
  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };
  
  const recognitionRef = useRef<any>(null);
  const startInputRef = useRef<string>("");

  const toggleListening = () => {
    if (isListening) {
      setIsListening(false);
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      return;
    }
    
    // @ts-ignore
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.continuous = true;
      recognition.interimResults = true;
      
      startInputRef.current = input;
      
      recognition.onstart = () => {
        setIsListening(true);
      };
      
      recognition.onresult = (event: any) => {
        const transcript = Array.from(event.results)
          .map((result: any) => result[0])
          .map(result => result.transcript)
          .join('');
          
        setInput(startInputRef.current + (startInputRef.current.length > 0 && !startInputRef.current.endsWith(' ') ? ' ' : '') + transcript);
      };
      
      recognition.onerror = () => setIsListening(false);
      recognition.onend = () => setIsListening(false);
      recognition.start();
    } else {
      alert("Speech recognition is not supported in your browser.");
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        if (!file.type.startsWith('image/')) {
          const result = reader.result as string;
          // If non-image is too large (e.g. > 500KB), it might break Firestore.
          resolve(result.split(",")[1]);
          return;
        }
        
        const img = new Image();
        img.src = reader.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 800;
          const MAX_HEIGHT = 800;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height *= MAX_WIDTH / width;
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width *= MAX_HEIGHT / height;
              height = MAX_HEIGHT;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
          resolve(dataUrl.split(",")[1]);
        };
        img.onerror = error => reject(error);
      };
      reader.onerror = error => reject(error);
    });
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
  };
  
  const handleFeedback = async (msgId: string, feedback: "up" | "down") => {
    if (!conversation) return;
    const newMessages = conversation.messages.map(m => 
      m.id === msgId ? { ...m, feedback: m.feedback === feedback ? null : feedback } : m
    );
    await updateDoc(doc(db, "conversations", conversation.id), {
      messages: newMessages
    });
    setConversation({ ...conversation, messages: newMessages });
  };
  
  const handleEditMessage = (msg: Message) => {
    setInput(msg.content);
    // Ideally we would truncate the conversation history here, but just putting it in input is a start.
  };


  useEffect(() => {
    if (!activeConvId || !db) {
      setConversation(null);
      return;
    }
    const docRef = doc(db, "conversations", activeConvId);
    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        // Only update title or other fields to avoid race conditions with local messages
        // or just update everything if it's simpler
        setConversation(prev => {
          if (prev && prev.id === docSnap.id) {
            const data = docSnap.data() as Conversation;
            return { 
                ...prev, 
                ...data, 
                messages: (prev.messages && data.messages) 
                    ? (prev.messages.length > data.messages.length ? prev.messages : data.messages) 
                    : (data.messages || prev.messages || [])
            };
          }
          return { id: docSnap.id, ...docSnap.data() } as Conversation;
        });
      } else {
        setConversation(null);
      }
    });
    return () => unsubscribe();
  }, [activeConvId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversation?.messages, streamText]);

  const downloadImage = (dataUrl: string, filename: string) => {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };
  const handleRegenerate = (prompt: string) => {
    if (!prompt) return;
    setChatMode("image");
    setInput(prompt);
  };
  const handleSend = async () => {
    if ((!input.trim() && attachments.length === 0) || isStreaming) return;
    
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }
    
    let convId = activeConvId;
    let currentConv = conversation;

    if (!convId && db) {
       const { collection, addDoc, doc, updateDoc } = await import("firebase/firestore");
       const newConv = {
         userId: user.uid,
         title: "New Chat",
         messages: [],
         createdAt: Date.now(),
         updatedAt: Date.now(),
       };
       const docRef = await addDoc(collection(db, "conversations"), newConv);
       convId = docRef.id;
       onSelectConv(convId);
       currentConv = { id: convId, ...newConv } as Conversation;
       
       // Generate title in background
       const messageText = input || "Attachment";
       user.getIdToken().then(idToken => {
         fetch("/api/chat-title", {
           method: "POST",
           headers: {
             "Content-Type": "application/json",
             "Authorization": `Bearer ${idToken}`
           },
           body: JSON.stringify({ message: messageText, selectedModel: selectedModel })
         }).then(res => res.json()).then(data => {
           if (data.title) {
             updateDoc(docRef, { title: data.title });
             setConversation(prev => prev?.id === docRef.id ? { ...prev, title: data.title } : prev);
           }
         }).catch(console.error);
       });
    }

    if (!convId || !currentConv || !db) return;

    let messageAttachments: Attachment[] = [];
    if (attachments.length > 0) {
      try {
        messageAttachments = await Promise.all(attachments.map(async file => {
          const base64Data = await fileToBase64(file);
          return {
            inlineData: {
              data: base64Data,
              mimeType: file.type
            },
            file
          };
        }));
      } catch (err) {
        console.error("Failed to convert files", err);
      }
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input.trim(),
      timestamp: Date.now(),
      attachments: messageAttachments
    };

    const newMessages = [...(currentConv.messages || []), userMessage];
    setConversation(prev => prev ? { ...prev, messages: newMessages } : { ...currentConv, messages: newMessages });
    setInput("");
    setAttachments([]);
    setIsStreaming(true);
    setStreamText("");
    setStreamAttachments([]);

    try {
      const idToken = await user.getIdToken();
      // Remove the file object from attachments before sending to API
      const apiMessages = newMessages.map(m => ({
        ...m,
        attachments: m.attachments?.map(a => ({ inlineData: a.inlineData }))
      }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${idToken}`
        },
        body: JSON.stringify({
          messages: apiMessages,
          mode: chatMode,
          selectedModel: selectedModel
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to fetch response");
      }
      
      const reader = res.body?.getReader();
      const decoder = new TextDecoder("utf-8");
      
      let fullAssistantMessage = "";
      let generatedAttachments: any[] = [];
      let buffer = "";
      if (reader) {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          
          let eolIndex;
          while ((eolIndex = buffer.indexOf("\n\n")) >= 0) {
            const eventStr = buffer.slice(0, eolIndex).trim();
            buffer = buffer.slice(eolIndex + 2);
            
            if (eventStr.startsWith("data: ")) {
              const dataStr = eventStr.slice(6);
              if (dataStr === "[DONE]") {
                break;
              }
              try {
                const data = JSON.parse(dataStr);
                if (data.error) {
                  fullAssistantMessage += "\n\n**Error**: " + data.error;
                  setStreamText(fullAssistantMessage);
                  break;
                } else if (data.text) {
                  fullAssistantMessage += data.text;
                  setStreamText(fullAssistantMessage);
                } else if (data.type === "tool_call") {
                  // Do not show generating text
                } else if (data.type === "tool_result") {
                  if (data.name === "generate_image") {
                     generatedAttachments.push({
                        inlineData: {
                          mimeType: data.mimeType,
                          data: data.data
                        },
                        isGenerated: true,
                        prompt: data.prompt
                     });
                     setStreamAttachments([...generatedAttachments]);
                     if (data.description) {
                         fullAssistantMessage += (fullAssistantMessage ? `\n\n` : '') + data.description;
                         setStreamText(fullAssistantMessage);
                     }
                  } else if (data.name === "generate_video") {
                     generatedAttachments.push({
                        videoOperation: data.operationName
                     });
                     setStreamAttachments([...generatedAttachments]);
                  }
                } else if (data.type === "tool_error") {
                   fullAssistantMessage += `\n*[Error generating: ${data.error}]*\n`;
                   setStreamText(fullAssistantMessage);
                }
              } catch (e) {
                console.error("SSE parse error", e);
              }
            }
          }
        }
      }

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: fullAssistantMessage,
        timestamp: Date.now(),
        attachments: generatedAttachments.length > 0 ? generatedAttachments : undefined,
      };

      const finalMessages = [...newMessages, assistantMessage];
      
      // Store in DB without file objects
      const dbMessages = finalMessages.map(m => {
        const result: any = { ...m };
        if (m.attachments) {
          result.attachments = m.attachments.map(a => {
             const att: any = {};
             if (a.videoOperation) {
                 att.videoOperation = a.videoOperation;
             }
             if (a.inlineData) {
                 att.inlineData = a.inlineData;
             }
             if (a.isGenerated) att.isGenerated = a.isGenerated;
             if (a.prompt) att.prompt = a.prompt;
             return att;
          });
        } else {
          delete result.attachments;
        }
        Object.keys(result).forEach(key => {
          if (result[key] === undefined) {
            delete result[key];
          }
        });
        return result;
      });

      await updateDoc(doc(db, "conversations", convId), {
        messages: dbMessages,
        updatedAt: Date.now()
      });
      setConversation(prev => prev ? { ...prev, messages: finalMessages } : { ...currentConv, messages: finalMessages });
    
    } catch (error) {
      console.error(error);
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        role: "assistant",
        content: `❌ Sorry, an error occurred: ${(error as any).message || "Unknown error"}`,
        timestamp: Date.now()
      };
      const finalMessages = [...newMessages, errorMessage];
      
      const dbMessages = finalMessages.map(m => {
        const result: any = { ...m };
        if (m.attachments) {
          result.attachments = m.attachments.map(a => {
             const att: any = {};
             if (a.videoOperation) {
                 att.videoOperation = a.videoOperation;
             }
             if (a.inlineData) {
                 att.inlineData = a.inlineData;
             }
             if (a.isGenerated) att.isGenerated = a.isGenerated;
             if (a.prompt) att.prompt = a.prompt;
             return att;
          });
        } else {
          delete result.attachments;
        }
        Object.keys(result).forEach(key => {
          if (result[key] === undefined) {
            delete result[key];
          }
        });
        return result;
      });

      await updateDoc(doc(db, "conversations", convId), {
        messages: dbMessages,
        updatedAt: Date.now()
      });
      setConversation(prev => prev ? { ...prev, messages: finalMessages } : { ...currentConv, messages: finalMessages });
    } finally {
      setIsStreaming(false);
      setStreamText("");
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-bg-base relative">
      <header className="h-14 flex items-center justify-between px-5 border-b border-border bg-bg-surface shrink-0">
        <div className="font-display font-semibold text-text-primary text-[0.95rem] truncate max-w-[260px]">
          {conversation ? conversation.title : "New Conversation"}
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 bg-bg-elevated border border-border rounded-full text-[0.78rem] text-text-secondary font-medium relative cursor-pointer" onClick={() => setShowModelMenu(!showModelMenu)}>
            <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse shadow-[0_0_0_rgba(34,197,94,0.4)]"></span>
            {selectedModel}
            {showModelMenu && (
              <div className="absolute top-full right-0 mt-2 w-48 bg-bg-surface border border-border rounded-xl shadow-xl overflow-hidden z-50">
                 <div onClick={() => setSelectedModel("gemini-3.6-flash")} className={`px-4 py-2 hover:bg-bg-hover cursor-pointer ${selectedModel === "gemini-3.6-flash" ? "text-accent font-medium bg-bg-hover" : ""}`}>Gemini 3.6 Flash</div>
                 <div onClick={() => setSelectedModel("gemini-3.5-flash")} className={`px-4 py-2 hover:bg-bg-hover cursor-pointer ${selectedModel === "gemini-3.5-flash" ? "text-accent font-medium bg-bg-hover" : ""}`}>Gemini 3.5 Flash</div>
                 <div onClick={() => setSelectedModel("gemini-2.5-flash")} className={`px-4 py-2 hover:bg-bg-hover cursor-pointer ${selectedModel === "gemini-2.5-flash" ? "text-accent font-medium bg-bg-hover" : ""}`}>Gemini 2.5 Flash</div>
                 <div onClick={() => setSelectedModel("gemini-2.0-flash")} className={`px-4 py-2 hover:bg-bg-hover cursor-pointer ${selectedModel === "gemini-2.0-flash" ? "text-accent font-medium bg-bg-hover" : ""}`}>Gemini 2.0 Flash</div>
              </div>
            )}
          </div>
          <button onClick={onToggleTheme} className="w-9 h-9 rounded-lg border border-border bg-bg-elevated text-text-secondary flex items-center justify-center hover:bg-bg-hover hover:text-accent hover:border-border-focus transition-all">
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto scroll-smooth">
        {!conversation || conversation.messages.length === 0 ? (
          <div className="max-w-[700px] mx-auto p-10 px-6 text-center flex flex-col items-center gap-5 animate-[fadeSlideUp_0.6s_ease_both]">
            <div className="w-[72px] h-[72px] rounded-2xl bg-gradient-to-br from-accent to-accent-alt flex items-center justify-center text-4xl shadow-[0_0_32px_rgba(245,158,11,0.15)] animate-[float_4s_ease-in-out_infinite]">🌌</div>
            <div className="font-display text-[2.4rem] font-extrabold bg-gradient-to-br from-accent to-accent-alt text-transparent bg-clip-text tracking-tight leading-tight">
              Hello, how can I help?
            </div>
            <div className="text-base text-text-secondary max-w-[420px] leading-relaxed">
              I'm Galaxy AI, your AI assistant powered by Gemini. Ask me anything — I'm here to help.
            </div>
          </div>
        ) : (
          <div className="max-w-[780px] w-full mx-auto px-6 pt-7 pb-4 flex flex-col gap-6">
            {conversation.messages.map(msg => (
              <div key={msg.id} className={clsx("flex gap-3.5 animate-[msgFadeIn_0.35s_ease_both]", msg.role)}>
                <div className={clsx(
                  "w-[34px] h-[34px] rounded-xl flex items-center justify-center shrink-0 text-[0.85rem] font-bold font-display mt-0.5 overflow-hidden",
                  msg.role === "user" ? "bg-gradient-to-br from-accent to-accent-alt text-white" : "bg-bg-elevated border border-border text-accent"
                )}>
                  {msg.role === "user" ? (user.photoURL ? <img src={user.photoURL} alt="You" className="w-full h-full object-cover" /> : user.displayName?.[0] || 'Y') : "🌌"}
                </div>
                <div className="flex-1 min-w-0 group/msg relative">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[0.82rem] font-bold text-text-secondary font-display">{msg.role === "user" ? user.displayName : "Galaxy AI"}</span>
                      <span className="text-[0.72rem] text-text-muted">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <div className="opacity-0 group-hover/msg:opacity-100 transition-opacity flex items-center gap-1">
                      <button onClick={() => copyToClipboard(msg.content)} className="p-1 text-text-muted hover:text-accent transition-colors" title="Copy">
                        <Copy size={14} />
                      </button>
                      {msg.role === "user" && (
                        <button onClick={() => handleEditMessage(msg)} className="p-1 text-text-muted hover:text-accent transition-colors" title="Edit">
                          <Edit2 size={14} />
                        </button>
                      )}
                      {msg.role === "assistant" && (
                        <>
                          <button onClick={() => handleFeedback(msg.id, "up")} className={`p-1 transition-colors ${msg.feedback === 'up' ? 'text-green-500' : 'text-text-muted hover:text-green-400'}`} title="Thumbs up">
                            <ThumbsUp size={14} />
                          </button>
                          <button onClick={() => handleFeedback(msg.id, "down")} className={`p-1 transition-colors ${msg.feedback === 'down' ? 'text-red-500' : 'text-text-muted hover:text-red-400'}`} title="Thumbs down">
                            <ThumbsDown size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div 
                    className={clsx(
                      "text-[0.93rem] leading-[1.72] text-text-primary",
                      msg.role === "user" && "p-3 px-4 rounded-[14px_14px_14px_4px] inline-block max-w-full"
                    )}
                    style={msg.role === "user" ? { background: "linear-gradient(to bottom right, var(--user-bubble-from), var(--user-bubble-to))", color: "var(--user-bubble-text)" } : undefined}
                  >
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-2">
                        {msg.attachments.map((a, i) => {
                          // @ts-ignore
                          if (a.videoOperation) {
                            // @ts-ignore
                            return <VideoPlayer key={i} operationName={a.videoOperation} />;
                          }
                          if (!a.inlineData) return null;
                          return a.inlineData.mimeType.startsWith('image/') ? (
                            <div key={i} className="relative group/img inline-block">
                              <img src={`data:${a.inlineData.mimeType};base64,${a.inlineData.data}`} alt="Attachment" className="max-w-[200px] max-h-[200px] object-cover rounded-lg border border-border" />
                              {/* @ts-ignore */}
                              {a.isGenerated && (
                                <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover/img:opacity-100 transition-opacity">
                                  {/* @ts-ignore */}
                                  <button onClick={() => downloadImage(`data:${a.inlineData.mimeType};base64,${a.inlineData.data}`, "generated.jpg")} className="p-1.5 bg-black/60 text-white rounded-md hover:bg-black/80" title="Save Image">
                                    <Download size={14} />
                                  </button>
                                  {/* @ts-ignore */}
                                  <button onClick={() => handleRegenerate(a.prompt)} className="p-1.5 bg-black/60 text-white rounded-md hover:bg-black/80" title="Regenerate Image">
                                    <RefreshCw size={14} />
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div key={i} className="flex items-center gap-2 bg-black/20 p-2 rounded-lg border border-white/10 text-xs text-text-muted">
                              <Paperclip size={14} />
                              Document
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {msg.role === "user" ? (
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                    ) : (
                      <div className="markdown-body">
                        <ReactMarkdown>{msg.content}</ReactMarkdown>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {isStreaming && (
              <div className="flex gap-3.5 animate-[msgFadeIn_0.35s_ease_both]">
                <div className="w-[34px] h-[34px] rounded-xl flex items-center justify-center shrink-0 text-[0.85rem] font-bold font-display mt-0.5 overflow-hidden bg-bg-elevated border border-border text-accent">🌌</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-[0.82rem] font-bold text-text-secondary font-display">Galaxy AI</span>
                  </div>
                  <div className="text-[0.93rem] leading-[1.72] text-text-primary">
                    {streamAttachments && streamAttachments.length > 0 && (
                      <div className="flex flex-wrap gap-2 mb-2">
                        {streamAttachments.map((a, i) => {
                          if (a.videoOperation) {
                            return <VideoPlayer key={i} operationName={a.videoOperation} />;
                          }
                          if (!a.inlineData) return null;
                          return a.inlineData.mimeType.startsWith('image/') ? (
                            <div key={i} className="relative group/img inline-block">
                              <img src={`data:${a.inlineData.mimeType};base64,${a.inlineData.data}`} alt="Attachment" className="max-w-[200px] max-h-[200px] object-cover rounded-lg border border-border" />
                              {/* @ts-ignore */}
                              {a.isGenerated && (
                                <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover/img:opacity-100 transition-opacity">
                                  {/* @ts-ignore */}
                                  <button onClick={() => downloadImage(`data:${a.inlineData.mimeType};base64,${a.inlineData.data}`, "generated.jpg")} className="p-1.5 bg-black/60 text-white rounded-md hover:bg-black/80" title="Save Image">
                                    <Download size={14} />
                                  </button>
                                  {/* @ts-ignore */}
                                  <button onClick={() => handleRegenerate(a.prompt)} className="p-1.5 bg-black/60 text-white rounded-md hover:bg-black/80" title="Regenerate Image">
                                    <RefreshCw size={14} />
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div key={i} className="flex items-center gap-2 bg-black/20 p-2 rounded-lg border border-white/10 text-xs text-text-muted">
                              <Paperclip size={14} />
                              Document
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <div className="markdown-body">
                      <ReactMarkdown>{streamText}</ReactMarkdown>
                    </div>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      <div className="px-5 pt-4 pb-5 bg-bg-base border-t border-border shrink-0">
        <div className="max-w-[780px] mx-auto">
          <div className="bg-bg-surface border border-border rounded-[28px] flex flex-col gap-2 px-[18px] py-3 transition-all shadow-lg focus-within:border-border-focus focus-within:shadow-[0_0_24px_rgba(245,158,11,0.15)] bg-bg-input">
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {attachments.map((file, idx) => (
                  <div key={idx} className="relative group bg-bg-elevated border border-border rounded-lg p-2 flex items-center gap-2">
                    <span className="text-xs text-text-secondary truncate max-w-[120px]">{file.name}</span>
                    <button onClick={() => removeAttachment(idx)} className="text-text-muted hover:text-accent">
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-end gap-2 w-full relative">
              <div className="relative">
                <button 
                  onClick={() => setShowModeMenu(!showModeMenu)} 
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-all shrink-0 ${showModeMenu || chatMode !== 'default' ? 'bg-bg-hover text-accent' : 'text-text-muted hover:bg-bg-hover hover:text-accent'}`}
                  title="Chat Mode"
                >
                  {chatMode === 'default' ? <Plus size={20} className={`transition-transform ${showModeMenu ? 'rotate-45' : ''}`} /> :
                   chatMode === 'image' ? <ImagePlus size={20} /> :
                   chatMode === 'write' ? <PenTool size={20} /> :
                   chatMode === 'search' ? <SearchIcon size={20} /> :
                   chatMode === 'deep' ? <Brain size={20} /> : <Plus size={20} />}
                </button>
                {showModeMenu && (
                  <div className="absolute bottom-full left-0 mb-2 w-48 bg-bg-surface border border-border rounded-xl shadow-xl overflow-hidden z-50 animate-[fadeSlideUp_0.2s_ease_out]">
                    <button onClick={() => { setChatMode("default"); setShowModeMenu(false); }} className={`w-full text-left px-4 py-2.5 text-sm flex items-center gap-2 hover:bg-bg-hover transition-colors ${chatMode === 'default' ? 'text-accent bg-bg-hover' : 'text-text-primary'}`}>
                      <MessageSquare size={16} /> Standard Chat
                    </button>
                    <button onClick={() => { setChatMode("image"); setShowModeMenu(false); }} className={`w-full text-left px-4 py-2.5 text-sm flex items-center gap-2 hover:bg-bg-hover transition-colors ${chatMode === 'image' ? 'text-accent bg-bg-hover' : 'text-text-primary'}`}>
                      <ImagePlus size={16} /> Create Image
                    </button>
                    <button onClick={() => { setChatMode("write"); setShowModeMenu(false); }} className={`w-full text-left px-4 py-2.5 text-sm flex items-center gap-2 hover:bg-bg-hover transition-colors ${chatMode === 'write' ? 'text-accent bg-bg-hover' : 'text-text-primary'}`}>
                      <PenTool size={16} /> Write or Edit
                    </button>
                    <button onClick={() => { setChatMode("search"); setShowModeMenu(false); }} className={`w-full text-left px-4 py-2.5 text-sm flex items-center gap-2 hover:bg-bg-hover transition-colors ${chatMode === 'search' ? 'text-accent bg-bg-hover' : 'text-text-primary'}`}>
                      <SearchIcon size={16} /> Search the Web
                    </button>
                    <button onClick={() => { setChatMode("deep"); setShowModeMenu(false); }} className={`w-full text-left px-4 py-2.5 text-sm flex items-center gap-2 hover:bg-bg-hover transition-colors ${chatMode === 'deep' ? 'text-accent bg-bg-hover' : 'text-text-primary'}`}>
                      <Brain size={16} /> Think Deeply
                    </button>
                  </div>
                )}
              </div>
              <button 
                onClick={() => fileInputRef.current?.click()} 
                className="w-9 h-9 rounded-full flex items-center justify-center text-text-muted hover:bg-bg-hover hover:text-accent transition-all shrink-0"
                title="Attach file"
              >
                <Paperclip size={18} />
              </button>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                className="hidden" 
                multiple 
                accept="image/*,.pdf,.txt,.doc,.docx"
              />
              <button 
                onClick={toggleListening} 
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-all shrink-0 ${isListening ? 'bg-red-500/20 text-red-500 hover:bg-red-500/30' : 'text-text-muted hover:bg-bg-hover hover:text-accent'}`}
                title="Voice dictation"
              >
                {isListening ? <MicOff size={18} /> : <Mic size={18} />}
              </button>
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder={chatMode === 'image' ? "Describe the image to create..." : chatMode === 'write' ? "What should I write or edit?" : chatMode === 'search' ? "What do you want to search for?" : chatMode === 'deep' ? "What should I think deeply about?" : "Message Galaxy AI..."}
                rows={1}
                className="flex-1 bg-transparent border-none outline-none resize-none font-body text-[0.95rem] text-text-primary leading-[1.55] max-h-[180px] min-h-[26px] py-1.5"
              />
              <div className="flex items-end gap-1.5 pl-2.5 shrink-0">
                <button disabled={isStreaming} onClick={handleSend} className="w-[38px] h-[38px] rounded-full border-none bg-gradient-to-br from-accent to-accent-alt text-white cursor-pointer flex items-center justify-center transition-all shadow-[0_2px_12px_rgba(245,158,11,0.35)] hover:scale-105 hover:shadow-[0_4px_18px_rgba(245,158,11,0.5)] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100">
                  {isStreaming ? <Square size={16} fill="currentColor" /> : <Send size={16} className="-ml-0.5" />}
                </button>
              </div>
            </div>
          </div>
          <div className="text-center text-[0.72rem] text-text-muted mt-2.5">
            Galaxy AI is powered by Gemini and can make mistakes. Verify important information.
          </div>
        </div>
      </div>
    </div>
  );
};
