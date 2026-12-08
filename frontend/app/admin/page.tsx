"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import api from "@/lib/api";
import { ArrowLeft, Users, MessagesSquare, MessageCircle, ShieldAlert } from "lucide-react";

export default function AdminPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  useEffect(() => { api.get("/admin/overview").then(r => setData(r.data)).catch(e => setError(e.response?.data?.message || "Unable to load analytics.")); }, []);
  return <main className="min-h-screen bg-[#090b12] text-white p-6 md:p-10">
    <div className="max-w-5xl mx-auto">
      <Link href="/" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={16}/> Back to chat</Link>
      <div className="mt-8"><p className="text-xs tracking-[.2em] text-violet-400 font-semibold">NOVA CONTROL CENTER</p><h1 className="text-3xl font-semibold mt-2">Admin analytics</h1><p className="text-sm text-slate-400 mt-2">A snapshot of workspace activity.</p></div>
      {error && <div className="mt-8 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-rose-300 flex gap-2"><ShieldAlert size={18}/>{error}</div>}
      {data && <><div className="grid sm:grid-cols-3 gap-4 mt-8">
        {[["Total users", data.users, Users], ["Conversations", data.conversations, MessagesSquare], ["Messages", data.messages, MessageCircle]].map(([label, value, Icon]: any) => <div key={label} className="rounded-2xl border border-white/10 bg-[#121622] p-5"><Icon className="text-violet-400" size={20}/><div className="text-3xl font-semibold mt-5">{value}</div><div className="text-sm text-slate-400 mt-1">{label}</div></div>)}
      </div><div className="mt-8 rounded-2xl border border-white/10 bg-[#121622] p-6"><h2 className="font-semibold">Recently joined</h2><div className="mt-4 divide-y divide-white/[.06]">{data.recentUsers.map((u: any) => <div key={u._id} className="py-3 flex items-center justify-between gap-3"><div><div className="text-sm">{u.name}</div><div className="text-xs text-slate-500 mt-1">{u.email}</div></div><div className="text-xs text-slate-500">{new Date(u.createdAt).toLocaleDateString()}</div></div>)}</div></div></>}
    </div>
  </main>;
}
