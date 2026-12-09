"use client";

import Link from "next/link";
import { useState } from "react";
import { BookOpen, FileUp, GraduationCap, Medal, Plus, Sparkles } from "lucide-react";
import type { CourseCard } from "@/modules/academy/demo";
import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import { Field, Input, Modal, Progress, Select, Stat, Tabs, Textarea, useToast } from "@/components/ui/kit";

const tabs = [
  { id: "courses", label: "Courses" },
  { id: "certificates", label: "Certificates" },
  { id: "leaderboard", label: "Leaderboard" },
] as const;
type TabId = (typeof tabs)[number]["id"];
const catTone = { Compliance: "gold", Skills: "navy", Onboarding: "green", Safety: "red" } as const;

export function AcademyView({ courses }: { courses: CourseCard[] }) {
  const toast = useToast();
  const [tab, setTab] = useState<TabId>("courses");
  const [filter, setFilter] = useState<"All" | CourseCard["category"]>("All");
  const [creating, setCreating] = useState<"manual" | "pdf" | null>(null);
  const enrolled = courses.reduce((a, c) => a + c.enrolled, 0);
  const completed = courses.reduce((a, c) => a + c.completed, 0);
  const list = courses.filter((c) => filter === "All" || c.category === filter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
        <div className="flex gap-2">
          <Button variant="gold" onClick={() => setCreating("pdf")}><Sparkles size={15} /> PDF → course</Button>
          <Button variant="glass" className="!bg-white !text-navy-900" onClick={() => setCreating("manual")}><Plus size={15} /> New course</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Courses" value={courses.length} delay={50} />
        <Stat label="Completion" value={`${Math.round((completed / enrolled) * 100)}%`} hint={`${completed} of ${enrolled}`} tone="good" delay={100} />
        <Stat label="Overdue" value="3" hint="nudge sent automatically" tone="bad" delay={150} />
        <Stat label="Certificates expiring" value="7" hint="next 30 days" tone="gold" delay={200} />
      </div>

      {tab === "courses" && (
        <>
          <div className="flex flex-wrap gap-2">
            {(["All", "Compliance", "Skills", "Safety", "Onboarding"] as const).map((c) => (
              <button key={c} onClick={() => setFilter(c)} className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${filter === c ? "bg-gold-400 text-navy-900" : "glass-strong text-white/70 hover:text-white"}`}>
                {c}
              </button>
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {list.map((c, i) => (
              <Link key={c.id} href={`/academy/${c.id}`} className="group">
                <GlassCard delay={100 + i * 70} className="h-full transition group-hover:-translate-y-0.5 group-hover:!border-gold-400/40" bodyClassName="flex flex-col gap-3">
                  <div className="glass-inset grid h-28 place-items-center rounded-2xl bg-[radial-gradient(circle_at_30%_20%,rgba(251,174,68,0.25),transparent_60%)]">
                    <BookOpen className="text-gold-300" size={30} />
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[15px] font-semibold leading-snug">{c.title}</h3>
                    <Badge tone={catTone[c.category]}>{c.category}</Badge>
                  </div>
                  <p className="text-xs text-white/55">{c.lessons.length} lessons · {c.quiz.length} questions{c.due ? ` · due ${c.due}` : ""}</p>
                  <div className="mt-auto space-y-1.5">
                    <div className="flex justify-between text-xs text-white/60"><span>Team completion</span><span>{c.completed}/{c.enrolled}</span></div>
                    <Progress value={(c.completed / c.enrolled) * 100} />
                  </div>
                </GlassCard>
              </Link>
            ))}
          </div>
        </>
      )}

      {tab === "certificates" && (
        <GlassCard title="Certificates" icon={<Medal size={15} />} delay={80}>
          <ul className="space-y-2 text-sm">
            {["Food Safety · Usman Tariq · valid to Dec 2027", "Fire Safety · Hamza Javed · expires in 12 days", "Fire Safety · Ayesha Mirza · expires in 20 days"].map((t, i) => (
              <li key={t} className="glass-inset flex items-center justify-between rounded-xl p-3">
                <span>{t}</span>
                <Badge tone={i === 0 ? "green" : "gold"}>{i === 0 ? "valid" : "renew"}</Badge>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}

      {tab === "leaderboard" && (
        <GlassCard title="Branch leaderboard" icon={<GraduationCap size={15} />} delay={80}>
          <ol className="space-y-3">
            {[["Gulberg", 94], ["DHA Phase 6", 88], ["Model Town", 81], ["Bahria Town", 70], ["Johar Town", 62]].map(([b, v], i) => (
              <li key={b} className="flex items-center gap-3 text-sm">
                <span className="w-5 text-white/50">{i + 1}</span>
                <span className="w-32">{b}</span>
                <Progress value={Number(v)} className="flex-1" />
                <b className="w-10 text-right">{v}%</b>
              </li>
            ))}
          </ol>
        </GlassCard>
      )}

      <Modal open={!!creating} onClose={() => setCreating(null)} title={creating === "pdf" ? "Turn a PDF into a course" : "New course"}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setCreating(null);
            toast(creating === "pdf" ? "Ora is turning your PDF into lessons and a quiz…" : "Course created as draft");
          }}
        >
          {creating === "pdf" ? (
            <Field label="SOP or policy PDF" hint="Ora writes short lessons and quiz questions. You review before publishing.">
              <label className="glass-inset flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-dashed p-6 text-sm text-white/60">
                <FileUp className="text-gold-300" /> Click to choose a PDF
                <input type="file" accept="application/pdf" className="sr-only" />
              </label>
            </Field>
          ) : (
            <>
              <Field label="Title"><Input required placeholder="e.g. Cash handling basics" /></Field>
              <Field label="Category">
                <Select defaultValue="Skills">{["Compliance", "Skills", "Safety", "Onboarding"].map((c) => <option key={c}>{c}</option>)}</Select>
              </Field>
              <Field label="Description"><Textarea placeholder="What staff will learn" /></Field>
            </>
          )}
          <Field label="Assign to">
            <Select defaultValue="all"><option value="all">All active staff</option><option>Kitchen</option><option>Front of House</option><option>Delivery</option></Select>
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" onClick={() => setCreating(null)}>Cancel</Button>
            <Button variant="gold" type="submit">{creating === "pdf" ? "Generate course" : "Create course"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
