"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import ReactMarkdown from "react-markdown";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity, ArrowDown, ArrowUp, Bot, Check, ChevronDown, CircleHelp, Command,
  Compass, Copy, LogOut, Menu, MessageSquare, Moon, MoreHorizontal, PanelLeftClose,
  Plus, Search, Send, Settings2, Sparkles, Sun, ThumbsDown, ThumbsUp, Trash2, User,
  WandSparkles, X, Zap
} from "lucide-react";
import api from "@/lib/api";

type UserType = { id: string; name: string; email: string; role: string; preferences?: { theme?: string; assistantName?: string } };
type Message = { _id?: string; role: "user" | "assistant"; content: string; feedback?: string | null };
type Conversation = { _id: string; title: string; updatedAt?: string; messages?: Message[] };

const starters = [
  { icon: Compass, title: "Explore an idea", prompt: "Help me explore an interesting idea and turn it into a plan." },
  { icon: Command, title: "Write something", prompt: "Help me write a clear, engaging piece of content." },
  { icon: Zap, title: "Solve a problem", prompt: "Help me break down a problem and find a practical solution." },
  { icon: WandSparkles, title: "Learn something", prompt: "Teach me a new concept step by step with examples." }
];

export default function Home() {
  const [user, setUser] = useState<UserType | null>(null);
  const [token, setToken] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authForm, setAuthForm] = useState({ name: "", email: "", password: "" });
  const [authError, setAuthError] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [dark, setDark] = useState(true);
  const [assistantName, setAssistantName] = useState("Nova");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);

  const activeConversation = useMemo(() => conversations.find(c => c._id === activeId), [conversations, activeId]);

  useEffect(() => {
    const saved = localStorage.getItem("nova_token");
    if (saved) { setToken(saved); loadMe(saved); }
  }, []);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  useEffect(() => {
    if (!token) return;
    const socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:5000", { auth: { token } });
    socketRef.current = socket;
    socket.on("assistant:complete", ({ conversationId, message }) => {
      if (conversationId === activeId) {
        setMessages(current => current.some(m => m._id === message._id) ? current : [...current, message]);
      }
    });
    return () => { socket.disconnect(); };
  }, [token, activeId]);

  async function loadMe(currentToken: string) {
    try {
      const response = await api.get("/auth/me", { headers: { Authorization: `Bearer ${currentToken}` } });
      setUser(response.data.user);
      setAssistantName(response.data.user.preferences?.assistantName || "Nova");
      setDark((response.data.user.preferences?.theme || "dark") === "dark");
      await loadConversations(currentToken);
    } catch { localStorage.removeItem("nova_token"); setToken(""); }
  }

  async function loadConversations(currentToken = token) {
    const response = await api.get("/conversations", { headers: { Authorization: `Bearer ${currentToken}` } });
    setConversations(response.data.conversations);
    if (response.data.conversations.length && !activeId) {
      const first = response.data.conversations[0];
      setActiveId(first._id);
      await openConversation(first._id, currentToken);
    }
  }

  async function openConversation(id: string, currentToken = token) {
    try {
      const response = await api.get(`/conversations/${id}`, { headers: { Authorization: `Bearer ${currentToken}` } });
      setActiveId(id);
      setMessages(response.data.conversation.messages || []);
      setMobileSidebar(false);
    } catch { notify("Could not open this conversation."); }
  }

  async function authenticate(e: React.FormEvent) {
    e.preventDefault(); setAuthError(""); setAuthLoading(true);
    try {
      const endpoint = authMode === "signup" ? "/auth/signup" : "/auth/login";
      const response = await api.post(endpoint, authForm);
      localStorage.setItem("nova_token", response.data.token);
      setToken(response.data.token); setUser(response.data.user);
      setAssistantName(response.data.user.preferences?.assistantName || "Nova");
      setDark(true);
      await loadConversations(response.data.token);
    } catch (error: any) { setAuthError(error.response?.data?.message || "Unable to sign in. Please try again."); }
    finally { setAuthLoading(false); }
  }

  async function newChat() {
    try {
      const response = await api.post("/conversations", {});
      const conversation = response.data.conversation;
      setConversations(current => [conversation, ...current]);
      setActiveId(conversation._id); setMessages([]); setInput(""); setMobileSidebar(false);
    } catch { notify("Could not create a new chat."); }
  }

  async function sendMessage(value = input) {
    const text = value.trim();
    if (!text || loading) return;

    let id = activeId;

    try {
      if (!id) {
        const created = await api.post("/conversations", {});
        id = created.data.conversation._id;
        setActiveId(id);
        setConversations(current => [created.data.conversation, ...current]);
      }

      setInput("");
      setMessages(current => [
        ...current,
        { role: "user", content: text },
        { role: "assistant", content: "" }
      ]);
      setLoading(true);

      const authToken = localStorage.getItem("nova_token");
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api"}/chat/stream/${id}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
          },
          body: JSON.stringify({ message: text })
        }
      );

      if (!response.ok || !response.body) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || `Request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let streamError = "";

      const handleEvent = (rawEvent: string) => {
        const dataLine = rawEvent.split("\n").find(line => line.startsWith("data: "));

        if (!dataLine) return;

        let event: any;
        try {
          event = JSON.parse(dataLine.slice(6));
        } catch {
          console.error("Invalid SSE event:", rawEvent);
          return;
        }

        if (event.type === "token") {
          setMessages(current => {
            const updated = [...current];
            const last = updated[updated.length - 1];
            if (last?.role === "assistant") {
              updated[updated.length - 1] = {
                ...last,
                content: last.content + event.text
              };
            }
            return updated;
          });
        } else if (event.type === "error") {
          streamError = event.message || "AI service is temporarily unavailable.";
        }
      };

      while (true) {
        const { value: chunk, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(chunk, { stream: true }).replace(/\r\n/g, "\n");
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";
        events.forEach(handleEvent);
      }

      buffer += decoder.decode();
      if (buffer.trim()) handleEvent(buffer);

      if (streamError) {
        setMessages(current => {
          const updated = [...current];
          const last = updated[updated.length - 1];
          if (last?.role === "assistant") {
            updated[updated.length - 1] = {
              ...last,
              content: last.content
                ? `${last.content}

**Notice:** ${streamError}`
                : `**I couldn't complete that request.** ${streamError}`
            };
          }
          return updated;
        });
      }

      const saved = await api.get(`/conversations/${id}`);
      setConversations(current => {
        const updated = saved.data.conversation;
        return [updated, ...current.filter(c => c._id !== updated._id)];
      });
      if (!streamError) setMessages(saved.data.conversation.messages || []);

    } catch (error: any) {
      const message = error.message || "Something went wrong. Please try again.";
      setMessages(current => {
        const updated = [...current];
        const last = updated[updated.length - 1];
        if (last?.role === "assistant" && !last.content) {
          updated[updated.length - 1] = {
            ...last,
            content: `**I couldn't complete that request.** ${message}`
          };
        } else {
          updated.push({
            role: "assistant",
            content: `**I couldn't complete that request.** ${message}`
          });
        }
        return updated;
      });
    } finally {
      setLoading(false);
    }
  }

  async function removeConversation(id: string) {
    try {
      await api.delete(`/conversations/${id}`);
      const remaining = conversations.filter(c => c._id !== id);
      setConversations(remaining);
      if (activeId === id) { setActiveId(""); setMessages([]); }
      notify("Conversation deleted.");
    } catch { notify("Could not delete conversation."); }
  }

  async function savePreferences(patch: object) {
    try {
      await api.patch("/settings", patch);
      notify("Preferences saved.");
    } catch { notify("Could not save preferences."); }
  }

  async function feedback(message: Message, rating: "up" | "down") {
    if (!message._id || !activeId) return;
    try {
      await api.patch(`/chat/${activeId}/messages/${message._id}/feedback`, { rating });
      setMessages(current => current.map(m => m._id === message._id ? { ...m, feedback: rating } : m));
    } catch { notify("Feedback could not be saved."); }
  }

  function notify(message: string) { setToast(message); window.setTimeout(() => setToast(""), 2600); }
  function logout() { localStorage.removeItem("nova_token"); setToken(""); setUser(null); setMessages([]); setConversations([]); setActiveId(""); }

  const shell = dark ? "bg-[#090b12] text-slate-100" : "bg-[#f5f6fb] text-slate-900";
  const panel = dark ? "bg-[#10131d] border-white/[.07]" : "bg-white border-slate-200";
  const muted = dark ? "text-slate-400" : "text-slate-500";
  const field = dark ? "bg-[#171b29] border-white/10 text-white placeholder:text-slate-500" : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400";

  if (!user) return (
    <main className="min-h-screen bg-[#090b12] text-white flex items-center justify-center p-5 relative overflow-hidden">
      <div className="absolute -top-40 -left-24 w-96 h-96 rounded-full bg-violet-600/20 blur-[110px]" />
      <div className="absolute -bottom-40 -right-24 w-96 h-96 rounded-full bg-cyan-500/10 blur-[110px]" />
      <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="relative w-full max-w-[430px]">
        <div className="flex justify-center mb-8"><Logo /></div>
        <div className="glass rounded-3xl p-8 shadow-2xl shadow-black/30">
          <div className="text-center mb-7">
            <div className="text-2xl font-semibold tracking-tight">{authMode === "login" ? "Welcome back" : "Create your account"}</div>
            <p className="text-sm text-slate-400 mt-2">{authMode === "login" ? "Pick up where your ideas left off." : "Your personal AI workspace starts here."}</p>
          </div>
          <form onSubmit={authenticate} className="space-y-4">
            {authMode === "signup" && <AuthInput label="Full name" value={authForm.name} onChange={v => setAuthForm({ ...authForm, name: v })} placeholder="Your name" />}
            <AuthInput label="Email address" type="email" value={authForm.email} onChange={v => setAuthForm({ ...authForm, email: v })} placeholder="you@example.com" />
            <AuthInput label="Password" type="password" value={authForm.password} onChange={v => setAuthForm({ ...authForm, password: v })} placeholder="At least 8 characters" />
            {authError && <p className="text-sm text-rose-400">{authError}</p>}
            <button disabled={authLoading} className="w-full rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 py-3 font-medium transition shadow-lg shadow-violet-950/40">
              {authLoading ? "Please wait…" : authMode === "login" ? "Sign in" : "Create account"}
            </button>
          </form>
          <p className="text-center text-sm text-slate-400 mt-6">
            {authMode === "login" ? "New to Nova?" : "Already have an account?"}{" "}
            <button onClick={() => { setAuthMode(authMode === "login" ? "signup" : "login"); setAuthError(""); }} className="text-violet-300 hover:text-violet-200 font-medium">
              {authMode === "login" ? "Create account" : "Sign in"}
            </button>
          </p>
        </div>
        <p className="text-center text-xs text-slate-600 mt-6">Thoughtful AI. Clearer possibilities.</p>
      </motion.div>
    </main>
  );

  return (
    <main className={`h-[100dvh] min-h-0 w-full overflow-hidden flex ${shell}`}>
      <AnimatePresence>
        {(sidebarOpen || mobileSidebar) && <motion.aside initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ duration: .2 }}
          className={`fixed md:relative z-30 h-full w-[min(86vw,278px)] md:w-[278px] shrink-0 border-r ${panel} flex flex-col ${mobileSidebar ? "flex shadow-2xl" : "hidden md:flex"}`}>
          <div className="h-[76px] px-5 flex items-center justify-between border-b border-white/[.06]">
            <Logo small />
            <button onClick={() => { setSidebarOpen(false); setMobileSidebar(false); }} className={`p-2 rounded-lg ${muted} hover:bg-white/5`}><PanelLeftClose size={17}/></button>
          </div>
          <div className="p-4">
            <button onClick={newChat} className="w-full flex items-center justify-center gap-2 rounded-xl bg-violet-600 hover:bg-violet-500 py-3 text-sm font-semibold shadow-lg shadow-violet-950/30 transition">
              <Plus size={17}/> New conversation
            </button>
          </div>
          <div className="px-5 pb-2 flex items-center justify-between text-[11px] uppercase tracking-[.16em] text-slate-500 font-semibold">
            <span>Recent chats</span><span>{conversations.length}</span>
          </div>
          <div className="flex-1 overflow-y-auto soft-scroll px-3 space-y-1">
            {conversations.map(c => <div key={c._id} className={`group flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm ${activeId === c._id ? (dark ? "bg-white/[.08] text-white" : "bg-violet-50 text-violet-900") : `${muted} hover:bg-white/[.04]`}`}>
              <MessageSquare size={15} className="shrink-0 opacity-60"/>
              <button onClick={() => openConversation(c._id)} className="flex-1 min-w-0 text-left truncate">{c.title}</button>
              <button onClick={() => removeConversation(c._id)} title="Delete chat" className="opacity-0 group-hover:opacity-100 p-1 hover:text-rose-400"><Trash2 size={14}/></button>
            </div>)}
            {!conversations.length && <p className="text-xs text-slate-600 px-3 py-4">Your conversations will appear here.</p>}
          </div>
          <div className="p-3 border-t border-white/[.06]">
            <button onClick={() => setSettingsOpen(true)} className={`w-full flex items-center gap-3 rounded-xl p-3 hover:bg-white/[.05] ${muted}`}>
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-violet-500 to-cyan-500 flex items-center justify-center text-white font-semibold">{user.name.slice(0,1).toUpperCase()}</div>
              <div className="flex-1 min-w-0 text-left"><div className={`text-sm font-medium truncate ${dark ? "text-white" : "text-slate-900"}`}>{user.name}</div><div className="text-xs truncate">{user.email}</div></div>
              <MoreHorizontal size={18}/>
            </button>
          </div>
        </motion.aside>}
      </AnimatePresence>
      {mobileSidebar && <button aria-label="Close menu" onClick={() => setMobileSidebar(false)} className="fixed inset-0 bg-black/60 z-20 md:hidden"/>}

      <section className="flex-1 min-w-0 min-h-0 w-full flex flex-col relative overflow-hidden">
        <header className={`h-16 sm:h-[76px] shrink-0 flex items-center justify-between px-3 sm:px-4 md:px-7 border-b ${dark ? "border-white/[.06]" : "border-slate-200"} `}>
          <div className="flex items-center gap-3">
            {!sidebarOpen && <button onClick={() => setSidebarOpen(true)} className={`hidden md:block p-2 rounded-lg ${muted} hover:bg-white/5`}><Menu size={19}/></button>}
            <button onClick={() => setMobileSidebar(true)} className={`md:hidden p-2 rounded-lg ${muted}`}><Menu size={20}/></button>
            <div><div className="font-semibold text-sm">{assistantName} <span className="text-violet-400">AI</span></div><div className={`text-[11px] ${muted} flex items-center gap-1.5 mt-0.5`}><span className="w-1.5 h-1.5 rounded-full bg-emerald-400"/> Ready to help</div></div>
          </div>
          <div className="flex items-center gap-2">
            <div className={`hidden sm:flex items-center gap-2 text-xs ${muted} border ${dark ? "border-white/10" : "border-slate-200"} rounded-full px-3 py-2`}><Sparkles size={13} className="text-violet-400"/> AI workspace</div>
            <button onClick={() => { const next = !dark; setDark(next); savePreferences({ theme: next ? "dark" : "light" }); }} className={`p-2.5 rounded-xl ${dark ? "hover:bg-white/10 text-slate-300" : "hover:bg-slate-100 text-slate-600"}`} title="Toggle theme">{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
            <button onClick={() => setSettingsOpen(true)} className={`p-2.5 rounded-xl ${muted} hover:bg-white/5`} title="Settings"><Settings2 size={18}/></button>
          </div>
        </header>

        <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain soft-scroll">
          <div className="w-full max-w-[850px] mx-auto min-w-0 px-3 sm:px-4 md:px-8 pt-5 sm:pt-8 pb-6 sm:pb-8">
            {!messages.length ? (
              <div className="min-h-[calc(100dvh-150px)] md:min-h-[calc(100vh-190px)] flex flex-col justify-center py-6">
                <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}>
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-700 flex items-center justify-center shadow-xl shadow-violet-950/40 mb-7"><Sparkles size={25}/></div>
                  <p className={`text-sm font-medium ${muted} mb-3`}>YOUR SPACE TO THINK BIGGER</p>
                  <h1 className="text-3xl sm:text-4xl md:text-[52px] leading-[1.08] tracking-[-.045em] font-semibold max-w-2xl">What can we <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-400 to-cyan-300">create</span> today?</h1>
                  <p className={`mt-5 text-base md:text-lg max-w-xl leading-relaxed ${muted}`}>A fresh perspective, a tricky problem, or a bold new idea. Start anywhere — we’ll figure it out together.</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-7 sm:mt-10 max-w-2xl">
                    {starters.map(item => <button key={item.title} onClick={() => sendMessage(item.prompt)} className={`text-left rounded-2xl border p-4 transition group ${dark ? "border-white/[.08] bg-white/[.025] hover:bg-white/[.06] hover:border-violet-400/30" : "border-slate-200 bg-white hover:border-violet-300 hover:shadow-lg"}`}>
                      <item.icon size={18} className="text-violet-400 mb-3"/><div className="font-medium text-sm">{item.title}</div><div className={`text-xs mt-1 ${muted}`}>{item.prompt}</div>
                    </button>)}
                  </div>
                </motion.div>
              </div>
            ) : (
              <div className="space-y-6 sm:space-y-8 pt-3 sm:pt-4">
                {messages.map((m, i) => <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} key={m._id || `${i}-${m.role}`} className={`flex min-w-0 gap-2 sm:gap-3 md:gap-4 ${m.role === "user" ? "flex-row-reverse" : ""}`} >
                  <div className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${m.role === "assistant" ? "bg-gradient-to-br from-violet-500 to-indigo-700" : (dark ? "bg-slate-700" : "bg-slate-200 text-slate-700")}`}>{m.role === "assistant" ? <Sparkles size={15}/> : <User size={15}/>}</div>
                  <div className={`w-full max-w-[calc(100%-2.5rem)] sm:max-w-[88%] min-w-0 ${m.role === "user" ? "text-right" : ""}`} >
                    <div className={`text-xs font-semibold mb-2 ${muted}`}>{m.role === "assistant" ? assistantName : "You"}</div>
                    <div className={`inline-block max-w-full min-w-0 text-left rounded-2xl px-3 sm:px-4 py-3 text-sm break-words [overflow-wrap:anywhere] ${m.role === "user" ? "bg-violet-600 text-white rounded-tr-md" : (dark ? "bg-[#151927] border border-white/[.06]" : "bg-white border border-slate-200 shadow-sm")}`}>
                      {m.role === "assistant" ? <div className="prose-chat"><ReactMarkdown>{m.content}</ReactMarkdown></div> : <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>}
                    </div>
                    {m.role === "assistant" && <div className="flex items-center gap-1 mt-2">
                      <button onClick={() => { navigator.clipboard.writeText(m.content); notify("Copied to clipboard."); }} className={`p-1.5 rounded-lg ${muted} hover:bg-white/5`} title="Copy"><Copy size={13}/></button>
                      <button onClick={() => feedback(m, "up")} className={`p-1.5 rounded-lg ${m.feedback === "up" ? "text-emerald-400" : muted} hover:bg-white/5`} title="Helpful"><ThumbsUp size={13}/></button>
                      <button onClick={() => feedback(m, "down")} className={`p-1.5 rounded-lg ${m.feedback === "down" ? "text-rose-400" : muted} hover:bg-white/5`} title="Not helpful"><ThumbsDown size={13}/></button>
                    </div>}
                  </div>
                </motion.div>)}
                {loading && <div className="flex gap-3"><div className="w-8 h-8 rounded-xl bg-violet-600 flex items-center justify-center"><Sparkles size={15}/></div><div className={`rounded-2xl px-4 py-3 ${dark ? "bg-[#151927]" : "bg-white"}`}><div className="flex gap-1.5"><span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce"/><span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce [animation-delay:120ms]"/><span className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce [animation-delay:240ms]"/></div></div></div>}
                <div ref={bottomRef}/>
              </div>
            )}
          </div>
        </div>

        <div className={`shrink-0 w-full px-3 sm:px-4 md:px-8 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 sm:pt-3 ${dark ? "bg-gradient-to-t from-[#090b12] via-[#090b12]" : "bg-gradient-to-t from-[#f5f6fb] via-[#f5f6fb]"}`}>
          <div className={`w-full max-w-[850px] mx-auto min-w-0 rounded-2xl border p-2 shadow-2xl ${dark ? "bg-[#151927] border-white/10 shadow-black/20" : "bg-white border-slate-200 shadow-slate-200/60"}`}>
            <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} rows={1} placeholder={`Message ${assistantName}…`} className={`w-full min-w-0 resize-none bg-transparent outline-none px-2 sm:px-3 pt-2.5 pb-1 text-sm max-h-36 ${dark ? "text-white placeholder:text-slate-500" : "text-slate-900 placeholder:text-slate-400"}`} />
            <div className="flex items-center justify-between px-1 pt-2">
              <div className={`hidden sm:flex items-center gap-2 text-[11px] ${muted}`}><Sparkles size={13} className="text-violet-400"/> Responses may occasionally be inaccurate</div>
              <button disabled={!input.trim() || loading} onClick={() => sendMessage()} className="w-9 h-9 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition"><ArrowUp size={18}/></button>
            </div>
          </div>
          <p className={`text-center text-[10px] mt-3 ${muted}`}>Nova AI · Built to help you think, learn and create</p>
        </div>
      </section>

      <AnimatePresence>
        {settingsOpen && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setSettingsOpen(false)}>
          <motion.div initial={{ y: 15, scale: .98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 15, scale: .98 }} onClick={e => e.stopPropagation()} className={`w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border p-4 sm:p-6 shadow-2xl ${panel}`} >
            <div className="flex items-center justify-between mb-6"><div><h2 className="text-lg font-semibold">Workspace settings</h2><p className={`text-xs mt-1 ${muted}`}>Make Nova feel like your own.</p></div><button onClick={() => setSettingsOpen(false)} className={`p-2 rounded-lg ${muted}`}><X size={18}/></button></div>
            <label className={`block text-xs font-medium mb-2 ${muted}`}>Assistant name</label>
            <input value={assistantName} onChange={e => setAssistantName(e.target.value)} maxLength={24} className={`w-full rounded-xl border px-3 py-3 text-sm outline-none focus:border-violet-500 ${field}`}/>
            <button onClick={() => savePreferences({ assistantName })} className="mt-3 w-full rounded-xl bg-violet-600 hover:bg-violet-500 py-3 text-sm font-medium">Save preferences</button>
            <div className={`h-px my-6 ${dark ? "bg-white/10" : "bg-slate-200"}`}/>
            <div className="flex items-center justify-between"><div><div className="text-sm font-medium">Appearance</div><div className={`text-xs mt-1 ${muted}`}>Choose your workspace theme</div></div><button onClick={() => { const next = !dark; setDark(next); savePreferences({ theme: next ? "dark" : "light" }); }} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${dark ? "border-white/10" : "border-slate-200"}`}>{dark ? <Moon size={14}/> : <Sun size={14}/>} {dark ? "Dark" : "Light"}</button></div>
            <div className={`h-px my-6 ${dark ? "bg-white/10" : "bg-slate-200"}`}/>
            {user.role === "admin" && <a href="/admin" className="block text-sm text-violet-400 mb-4">Open admin analytics →</a>}
            <button onClick={logout} className="flex items-center gap-2 text-sm text-rose-400 hover:text-rose-300"><LogOut size={16}/> Sign out</button>
          </motion.div>
        </motion.div>}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] glass rounded-xl px-4 py-3 text-sm shadow-xl">{toast}</motion.div>}</AnimatePresence>
    </main>
  );
}

function Logo({ small = false }: { small?: boolean }) {
  return <div className="flex items-center gap-2.5"><div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-700 flex items-center justify-center shadow-lg shadow-violet-950/40"><Sparkles size={18}/></div><span className={`${small ? "text-lg" : "text-xl"} font-semibold tracking-tight`}>nova<span className="text-violet-400">.</span></span></div>;
}
function AuthInput({ label, value, onChange, placeholder, type = "text" }: { label: string; value: string; onChange: (v: string) => void; placeholder: string; type?: string }) {
  return <label className="block"><span className="block text-xs text-slate-400 mb-2">{label}</span><input required type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="w-full rounded-xl border border-white/10 bg-[#111521] px-4 py-3 text-sm outline-none focus:border-violet-500 transition placeholder:text-slate-600"/></label>;
}
