"use client";

import { useState } from "react";
import { CheckCheck, Hash, Megaphone, MessageCircle, Pin, Send, Sparkles, Volume2 } from "lucide-react";
import type { Channel, FeedPost } from "@/modules/connect/demo";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Avatar, Input, Progress, Select, Textarea, useToast } from "@/components/ui/kit";
import { CoverageBars } from "@/components/charts/charts";

export function ConnectView({ posts: initial, channels, engagement }: { posts: FeedPost[]; channels: Channel[]; engagement: { label: string; value: number }[] }) {
  const toast = useToast();
  const [posts, setPosts] = useState(initial);
  const [draft, setDraft] = useState({ title: "", body: "", audience: "All branches", mustAck: false, whatsapp: false });
  const [comment, setComment] = useState<Record<string, string>>({});

  const publish = () => {
    if (!draft.title.trim() || !draft.body.trim()) return;
    setPosts((p) => [{ id: `n${Date.now()}`, title: draft.title, body: draft.body, author: "Sana Malik", authorRole: "Operations Manager", when: "Just now", audience: draft.audience, mustAck: draft.mustAck, reads: 0, total: 24, readByMe: true, comments: [] }, ...p]);
    setDraft({ title: "", body: "", audience: "All branches", mustAck: false, whatsapp: false });
    toast(draft.whatsapp ? "Published · also sent on WhatsApp/SMS" : "Announcement published");
  };
  const polish = () => {
    if (!draft.body.trim()) return toast("Write a message first, then Ora can polish it");
    setDraft((d) => ({ ...d, body: `${d.body.trim().replace(/\s+/g, " ")}\n\nThank you for your cooperation.`, title: d.title || "Important update" }));
    toast("Ora polished the message · Urdu version ready");
  };
  const ack = (id: string) => setPosts((all) => all.map((p) => (p.id === id && !p.readByMe ? { ...p, readByMe: true, reads: p.reads + 1 } : p)));
  const addComment = (id: string) => {
    const text = comment[id]?.trim();
    if (!text) return;
    setPosts((all) => all.map((p) => (p.id === id ? { ...p, comments: [...p.comments, { id: `${Date.now()}`, author: "Sana Malik", text }] } : p)));
    setComment({ ...comment, [id]: "" });
  };

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12 space-y-4 xl:col-span-8">
        <GlassCard title="New announcement" icon={<Megaphone size={15} />} delay={60}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); publish(); }}>
            <Input aria-label="Title" placeholder="Title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            <Textarea aria-label="Message" placeholder="Write a message to your teams…" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Select aria-label="Audience" value={draft.audience} onChange={(e) => setDraft({ ...draft, audience: e.target.value })} className="!w-44 !py-2">
                {["All branches", "Gulberg", "DHA Phase 6", "Johar Town", "Bahria Town", "Managers"].map((a) => <option key={a}>{a}</option>)}
              </Select>
              <label className="flex items-center gap-2 text-white/70"><input type="checkbox" className="accent-[#FBAE44]" checked={draft.mustAck} onChange={(e) => setDraft({ ...draft, mustAck: e.target.checked })} /> Must acknowledge</label>
              <label className="flex items-center gap-2 text-white/70"><input type="checkbox" className="accent-[#FBAE44]" checked={draft.whatsapp} onChange={(e) => setDraft({ ...draft, whatsapp: e.target.checked })} /> Also WhatsApp / SMS</label>
              <div className="flex-1" />
              <Button type="button" variant="gold" onClick={polish}><Sparkles size={14} /> Polish</Button>
              <Button type="submit" className="!bg-white !text-navy-900">Publish</Button>
            </div>
          </form>
        </GlassCard>

        {posts.map((p, i) => {
          const pct = Math.round((p.reads / p.total) * 100);
          return (
            <GlassCard key={p.id} delay={120 + i * 80} bodyClassName="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {p.pinned && <Badge tone="gold"><Pin size={11} /> Pinned</Badge>}
                {p.mustAck && <Badge tone="red">Must acknowledge</Badge>}
                <Badge>{p.audience}</Badge>
              </div>
              <div className="flex items-center gap-3">
                <Avatar name={p.author} size={38} />
                <div>
                  <h3 className="font-semibold">{p.title}</h3>
                  <p className="text-xs text-white/50">{p.author} · {p.authorRole} · {p.when}</p>
                </div>
              </div>
              <p className="whitespace-pre-line text-sm leading-relaxed text-white/80">{p.body}</p>
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-[200px] flex-1">
                  <div className="mb-1 text-xs text-white/55">{p.mustAck ? "Acknowledged" : "Read"} by {p.reads} of {p.total} ({pct}%)</div>
                  <Progress value={pct} />
                </div>
                <Button className="px-3 py-1.5 text-xs" onClick={() => toast("Voice-note reminder sent to people who haven't read it")}><Volume2 size={13} /> Nudge unread</Button>
                {p.readByMe ? (
                  <span className="flex items-center gap-1 text-xs font-semibold text-emerald-300"><CheckCheck size={14} /> {p.mustAck ? "Acknowledged" : "Read"}</span>
                ) : (
                  <Button variant="gold" className="px-3 py-1.5 text-xs" onClick={() => ack(p.id)}><CheckCheck size={13} /> I acknowledge</Button>
                )}
              </div>
              <div className="space-y-2 border-t border-white/[0.08] pt-3">
                {p.comments.map((c) => (
                  <p key={c.id} className="text-sm"><b className="text-gold-200">{c.author}:</b> <span className="text-white/80">{c.text}</span></p>
                ))}
                <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addComment(p.id); }}>
                  <Input aria-label="Write a comment" placeholder="Write a comment…" value={comment[p.id] ?? ""} onChange={(e) => setComment({ ...comment, [p.id]: e.target.value })} className="!py-2" />
                  <Button aria-label="Send comment" className="px-3"><Send size={14} /></Button>
                </form>
              </div>
            </GlassCard>
          );
        })}
      </div>

      <div className="col-span-12 grid gap-4 md:grid-cols-2 xl:col-span-4 xl:grid-cols-1 xl:content-start">
        <GlassCard title="Channels" icon={<Hash size={15} />} delay={140}>
          <ul className="space-y-1">
            {channels.map((c) => (
              <li key={c.id}>
                <button onClick={() => toast(`Team chat for #${c.name} opens in phase 2`)} className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm hover:bg-white/[0.06]">
                  <Hash size={14} className="text-white/40" />
                  <span className="flex-1">{c.name}</span>
                  <span className="text-xs text-white/40">{c.members}</span>
                  {c.unread > 0 && <span className="rounded-full bg-gold-400 px-1.5 text-[11px] font-bold text-navy-900">{c.unread}</span>}
                </button>
              </li>
            ))}
          </ul>
        </GlassCard>
        <GlassCard title="Read rate by branch" icon={<MessageCircle size={15} />} delay={200}>
          <CoverageBars data={engagement} />
        </GlassCard>
        <GlassCard title="Ora" icon={<Sparkles size={15} />} delay={260} className="!border-gold-400/40">
          <p className="text-sm text-white/75">10 people at Bahria Town haven&apos;t read the hygiene SOP. Send them a voice-note reminder?</p>
          <Button variant="gold" className="mt-3 px-3 py-1.5 text-xs" onClick={() => toast("Reminder sent to 10 people")}>Send reminder</Button>
        </GlassCard>
      </div>
    </div>
  );
}
