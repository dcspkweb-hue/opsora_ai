"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CheckCheck,
  Megaphone,
  MessageCircle,
  Pin,
  Send,
} from "lucide-react";

import type {
  ConnectLocation,
  ConnectPost,
  ConnectRole,
} from "@/modules/connect/types";

import { GlassCard } from "@/components/ui/GlassCard";
import { Badge, Button } from "@/components/ui/primitives";
import {
  Avatar,
  Input,
  Select,
  Textarea,
  useToast,
} from "@/components/ui/kit";


type Props = {
  posts: ConnectPost[];
  locations: ConnectLocation[];
  role: ConnectRole;
};

type PostAnalytics = {
  post: {
    id: string;
    title: string;
    mustAck: boolean;
    locationId: string | null;
  };
  audience: number;
  readCount: number;
  readRate: number;
  acknowledgedCount: number;
  acknowledgementRate: number | null;
  commentCount: number;
};

export function ConnectView({ posts, locations, role }: Props) {
  const router = useRouter();
  const toast = useToast();

  const canPublish = role !== "EMPLOYEE";
  const canChooseCompanyWide = role === "OWNER" || role === "ADMIN";

  const [draft, setDraft] = useState({
    title: "",
    body: "",
    locationId: canChooseCompanyWide ? "" : locations[0]?.id ?? "",
    mustAck: false,
  });

  const [comments, setComments] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [busyPostId, setBusyPostId] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<
    Record<string, PostAnalytics>
  >({});
  const [analyticsLoading, setAnalyticsLoading] = useState<string | null>(null);
  const [analyticsErrors, setAnalyticsErrors] = useState<
    Record<string, string>
  >({});
  const [analyticsOpen, setAnalyticsOpen] = useState<
    Record<string, boolean>
  >({});

  const publish = async () => {
    if (!draft.title.trim() || !draft.body.trim()) {
      toast("Enter an announcement title and message.");
      return;
    }

    if (!canChooseCompanyWide && !draft.locationId) {
      toast("Select a branch before publishing.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/v1/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draft.title,
          body: draft.body,
          locationId: draft.locationId || null,
          mustAck: draft.mustAck,
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || "Could not publish announcement.");
      }

      setDraft({
        title: "",
        body: "",
        locationId: canChooseCompanyWide ? "" : locations[0]?.id ?? "",
        mustAck: false,
      });

      toast("Announcement published.");
      router.refresh();
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Could not publish announcement.",
      );
    } finally {
      setSaving(false);
    }
  };

  const markPost = async (post: ConnectPost) => {
    setBusyPostId(post.id);

    try {
      const action = post.mustAck ? "acknowledge" : "read";

      const response = await fetch(
        `/api/v1/posts/${post.id}/${action}`,
        { method: "POST" },
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || "Could not update announcement.");
      }

      toast(post.mustAck ? "Acknowledgement recorded." : "Marked as read.");
      router.refresh();
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Could not update announcement.",
      );
    } finally {
      setBusyPostId(null);
    }
  };

  const addComment = async (postId: string) => {
    const body = comments[postId]?.trim();

    if (!body) return;

    setBusyPostId(postId);

    try {
      const response = await fetch(`/api/v1/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error || "Could not add comment.");
      }

      setComments((current) => ({ ...current, [postId]: "" }));
      toast("Comment added.");
      router.refresh();
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Could not add comment.",
      );
    } finally {
      setBusyPostId(null);
    }
  };

  const toggleAnalytics = async (postId: string) => {
    const isOpen = Boolean(analyticsOpen[postId]);

    setAnalyticsOpen((current) => ({
      ...current,
      [postId]: !isOpen,
    }));

    if (isOpen || analytics[postId] || analyticsLoading) return;

    setAnalyticsLoading(postId);
    setAnalyticsErrors((current) => ({
      ...current,
      [postId]: "",
    }));

    try {
      const response = await fetch(
        `/api/v1/posts/${postId}/analytics`,
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.error || "Could not load analytics.");
      }

      setAnalytics((current) => ({
        ...current,
        [postId]: result as PostAnalytics,
      }));
    } catch (error) {
      setAnalyticsErrors((current) => ({
        ...current,
        [postId]:
          error instanceof Error
            ? error.message
            : "Could not load analytics.",
      }));
      setAnalyticsOpen((current) => ({
        ...current,
        [postId]: false,
      }));
    } finally {
      setAnalyticsLoading(null);
    }
  };

  const formatDate = (date: Date) =>
    new Intl.DateTimeFormat("en-PK", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(date));

  return (
    <div className="grid grid-cols-12 gap-4">
      <div className="col-span-12 space-y-4 xl:col-span-8">
        {canPublish && (
          <GlassCard
            title="New announcement"
            icon={<Megaphone size={15} />}
            delay={60}
          >
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void publish();
              }}
            >
              <Input
                aria-label="Title"
                placeholder="Announcement title"
                value={draft.title}
                onChange={(event) =>
                  setDraft({ ...draft, title: event.target.value })
                }
              />

              <Textarea
                aria-label="Message"
                placeholder="Write a message to your teams…"
                value={draft.body}
                onChange={(event) =>
                  setDraft({ ...draft, body: event.target.value })
                }
              />

              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Select
                  aria-label="Audience"
                  value={draft.locationId}
                  onChange={(event) =>
                    setDraft({ ...draft, locationId: event.target.value })
                  }
                  className="!w-52 !py-2"
                >
                  {canChooseCompanyWide && (
                    <option value="">All branches</option>
                  )}

                  {locations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
                </Select>

                <label className="flex items-center gap-2 text-white/70">
                  <input
                    type="checkbox"
                    className="accent-[#FBAE44]"
                    checked={draft.mustAck}
                    onChange={(event) =>
                      setDraft({ ...draft, mustAck: event.target.checked })
                    }
                  />
                  Must acknowledge
                </label>

                <div className="flex-1" />

                <Button
                  type="submit"
                  disabled={saving}
                  className="!bg-white !text-navy-900"
                >
                  <Send size={14} />
                  {saving ? "Publishing…" : "Publish"}
                </Button>
              </div>
            </form>
          </GlassCard>
        )}

        {posts.length === 0 ? (
          <GlassCard>
            <div className="py-8 text-center">
              <Megaphone className="mx-auto mb-3 text-white/40" size={28} />
              <h3 className="font-semibold">No announcements yet</h3>
              <p className="mt-1 text-sm text-white/50">
                Company announcements will appear here.
              </p>
            </div>
          </GlassCard>
        ) : (
          posts.map((post, index) => {
            const myRead = post.reads[0];
            const isAcknowledged = Boolean(myRead?.acknowledgedAt);
            const isRead = Boolean(myRead?.readAt);

            const authorName = post.author
              ? `${post.author.firstName} ${post.author.lastName}`
              : "Former employee";

            const locationName = post.locationId
              ? locations.find((location) => location.id === post.locationId)
                ?.name ?? "Branch announcement"
              : "All branches";

            return (
              <GlassCard
                key={post.id}
                delay={120 + index * 60}
                bodyClassName="space-y-3"
              >
                <div className="flex flex-wrap gap-1.5">
                  {post.pinned && (
                    <Badge tone="gold">
                      <Pin size={11} /> Pinned
                    </Badge>
                  )}

                  {post.mustAck && (
                    <Badge tone="red">Must acknowledge</Badge>
                  )}

                  <Badge>{locationName}</Badge>
                </div>

                <div className="flex items-center gap-3">
                  <Avatar name={authorName} size={38} />

                  <div>
                    <h3 className="font-semibold">{post.title}</h3>
                    <p className="text-xs text-white/50">
                      {authorName}
                      {post.author?.jobTitle
                        ? ` · ${post.author.jobTitle}`
                        : ""}
                      {" · "}
                      {formatDate(post.createdAt)}
                    </p>
                  </div>
                </div>

                <p className="whitespace-pre-line text-sm leading-relaxed text-white/80">
                  {post.body}
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  {role !== "EMPLOYEE" && post._count && (
                    <div className="flex-1 text-xs text-white/55">
                      {post._count.reads} reads · {post._count.comments} comments
                    </div>
                  )}

                  {isAcknowledged ? (
                    <span className="flex items-center gap-1 text-xs font-semibold text-emerald-300">
                      <CheckCheck size={14} /> Acknowledged
                    </span>
                  ) : isRead && !post.mustAck ? (
                    <span className="flex items-center gap-1 text-xs font-semibold text-emerald-300">
                      <CheckCheck size={14} /> Read
                    </span>
                  ) : (
                    <Button
                      variant="gold"
                      className="px-3 py-1.5 text-xs"
                      disabled={busyPostId === post.id}
                      onClick={() => void markPost(post)}
                    >
                      <CheckCheck size={13} />
                      {busyPostId === post.id
                        ? "Saving…"
                        : post.mustAck
                          ? "I acknowledge"
                          : "Mark as read"}
                    </Button>
                  )}

                  {role !== "EMPLOYEE" && (
                    <Button
                      type="button"
                      variant="gold"
                      className="px-3 py-1.5 text-xs"
                      disabled={
                        analyticsLoading !== null &&
                        analyticsLoading !== post.id
                      }
                      onClick={() => void toggleAnalytics(post.id)}
                    >
                      <BarChart3 size={13} />
                      {analyticsOpen[post.id] ? "Hide analytics" : "Analytics"}
                    </Button>
                  )}
                </div>

                {analyticsOpen[post.id] && (
                  <div className="space-y-3 rounded-xl border border-white/10 bg-white/[0.025] p-4">
                    <h4 className="text-sm font-semibold text-white">
                      Announcement analytics
                    </h4>

                    {analyticsLoading === post.id ? (
                      <p className="text-sm text-white/50">
                        Loading analytics...
                      </p>
                    ) : analyticsErrors[post.id] ? (
                      <p className="text-sm text-red-400">
                        {analyticsErrors[post.id]}
                      </p>
                    ) : analytics[post.id] ? (
                      <>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                          <div className="rounded-lg bg-white/[0.04] p-3">
                            <p className="text-xs text-white/45">Audience</p>
                            <p className="mt-1 text-xl font-semibold">
                              {analytics[post.id].audience}
                            </p>
                          </div>

                          <div className="rounded-lg bg-white/[0.04] p-3">
                            <p className="text-xs text-white/45">Reads</p>
                            <p className="mt-1 text-xl font-semibold">
                              {analytics[post.id].readCount}
                            </p>
                          </div>

                          <div className="rounded-lg bg-white/[0.04] p-3">
                            <p className="text-xs text-white/45">Read rate</p>
                            <p className="mt-1 text-xl font-semibold">
                              {analytics[post.id].readRate}%
                            </p>
                          </div>

                          <div className="rounded-lg bg-white/[0.04] p-3">
                            <p className="text-xs text-white/45">Comments</p>
                            <p className="mt-1 text-xl font-semibold">
                              {analytics[post.id].commentCount}
                            </p>
                          </div>
                        </div>

                        {analytics[post.id].post.mustAck && (
                          <div className="rounded-lg bg-white/[0.04] p-3">
                            <p className="text-xs text-white/45">
                              Acknowledgements
                            </p>
                            <p className="mt-1 text-lg font-semibold">
                              {analytics[post.id].acknowledgedCount}
                              {" / "}
                              {analytics[post.id].audience}
                              {" · "}
                              {analytics[post.id].acknowledgementRate ?? 0}%
                            </p>
                          </div>
                        )}

                        <p className="text-xs text-white/40">
                          Audience and engagement figures are limited to the
                          branches this account is authorized to manage.
                        </p>
                      </>
                    ) : null}
                  </div>
                )}

                <div className="space-y-2 border-t border-white/[0.08] pt-3">
                  {post.comments.map((comment) => {
                    const name = `${comment.employee.firstName} ${comment.employee.lastName}`;

                    return (
                      <p key={comment.id} className="text-sm">
                        <b className="text-gold-200">{name}:</b>{" "}
                        <span className="text-white/80">{comment.body}</span>
                      </p>
                    );
                  })}

                  <form
                    className="flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void addComment(post.id);
                    }}
                  >
                    <Input
                      aria-label="Write a comment"
                      placeholder="Write a comment…"
                      value={comments[post.id] ?? ""}
                      onChange={(event) =>
                        setComments((current) => ({
                          ...current,
                          [post.id]: event.target.value,
                        }))
                      }
                      className="!py-2"
                    />

                    <Button
                      type="submit"
                      aria-label="Send comment"
                      className="px-3"
                      disabled={
                        busyPostId === post.id ||
                        !comments[post.id]?.trim()
                      }
                    >
                      <Send size={14} />
                    </Button>
                  </form>
                </div>
              </GlassCard>
            );
          })
        )}
      </div>

      <div className="col-span-12 xl:col-span-4">
        <GlassCard
          title="Connect"
          icon={<MessageCircle size={15} />}
          delay={140}
        >
          <p className="text-sm text-white/70">
            Company announcements, acknowledgements, and team discussions are
            managed here.
          </p>
          <p className="mt-2 text-xs text-white/45">
            External messaging channels and automated reminders are not
            connected yet.
          </p>
        </GlassCard>
      </div>
    </div>
  );
}