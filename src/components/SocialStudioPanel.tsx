import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Copy, Download, Instagram, Pencil, RefreshCw, Send, Sparkles, X, Youtube } from "lucide-react";
import { socialStudio, type SocialPost, type SocialStudioState } from "../lib/socialStudio";

const BTN = "px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer flex items-center gap-1 min-h-[36px] disabled:opacity-50";

type View = "review" | "approved" | "published" | "rejected";
type PlatformFilter = "all" | "instagram" | "youtube_shorts";

const VIEW_STATUSES: Record<View, SocialPost["status"][]> = {
  review: ["needs_attention", "draft"],
  approved: ["approved"],
  published: ["published"],
  rejected: ["rejected"],
};

const PILLAR_LABELS: Record<string, string> = {
  activity_inspo: "Things to do",
  city_life: "City life",
  trust_safety: "Trust & safety",
  earn_hobby: "Partner recruitment",
  how_it_works: "How it works",
};

function fmtDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

function fullCaption(p: SocialPost) {
  const tags = p.hashtags?.length ? `\n\n${p.hashtags.map((h) => `#${h}`).join(" ")}` : "";
  return `${p.caption}${tags}`;
}

function scriptText(p: SocialPost) {
  return (p.script || [])
    .map((b) => `[${b.time}] VISUAL: ${b.visual}\nVO: ${b.voiceover}${b.onScreenText ? `\nTEXT: ${b.onScreenText}` : ""}`)
    .join("\n\n");
}

export default function SocialStudioPanel() {
  const [state, setState] = useState<SocialStudioState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<View>("review");
  const [platform, setPlatform] = useState<PlatformFilter>("all");
  const [briefText, setBriefText] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setState(await socialStudio.list());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const replacePost = (post: SocialPost) =>
    setState((s) => (s ? { ...s, posts: s.posts.map((p) => (p.id === post.id ? post : p)) } : s));

  const act = async (id: string, fn: () => Promise<{ post: SocialPost }>, msg: string) => {
    setBusyId(id);
    setError("");
    try {
      const { post } = await fn();
      replacePost(post);
      setNotice(msg);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId("");
    }
  };

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNotice(`${what} copied.`);
    } catch {
      setError("Couldn't copy. Select the text and copy it manually.");
    }
  };

  const counts = useMemo(() => {
    const c: Record<View, number> = { review: 0, approved: 0, published: 0, rejected: 0 };
    for (const p of state?.posts || []) for (const v of Object.keys(VIEW_STATUSES) as View[]) if (VIEW_STATUSES[v].includes(p.status)) c[v]++;
    return c;
  }, [state]);

  const visible = useMemo(
    () =>
      (state?.posts || [])
        .filter((p) => VIEW_STATUSES[view].includes(p.status))
        .filter((p) => platform === "all" || p.platform === platform)
        .sort((a, b) => {
          if (view === "review" && a.status !== b.status) return a.status === "needs_attention" ? -1 : 1;
          return (a.scheduledFor || "").localeCompare(b.scheduledFor || "");
        }),
    [state, view, platform],
  );

  const openBriefs = (state?.briefs || []).filter((b) => b.status === "open");

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center gap-4 justify-between">
        <div>
          <h3 className="font-display text-lg font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0A2EB8]" />
            Social Studio
          </h3>
          <p className="text-xs text-[#0B1230]/65 mt-1">
            Every Sunday the agents plan next week's Instagram and YouTube Shorts content, write it, check it against brand and safety rules, and
            queue it here. Nothing goes live until you approve it.
          </p>
          {state?.lastRun && (
            <p className="text-[11px] text-[#0B1230]/55 mt-1.5">
              Last run {fmtDate(state.lastRun.startedAt)} · {state.lastRun.status}
              {state.lastRun.weekTheme ? ` · "${state.lastRun.weekTheme}"` : ""}
              {state.lastRun.errors?.length ? ` · ${state.lastRun.errors.length} error(s)` : ""}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
              state?.instagramConnected ? "bg-green-50 border-green-200 text-green-700" : "bg-[#F3F7FF] border-[#0A2EB8]/15 text-[#0B1230]/60"
            }`}
          >
            Instagram {state?.instagramConnected ? "connected" : "not connected"}
          </span>
          {state?.canTriggerRun && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await socialStudio.runNow();
                  setNotice("Agents started. New drafts appear here in about 5 minutes; hit Refresh.");
                } catch (err) {
                  setError((err as Error).message);
                }
              }}
              className="px-3 py-2 rounded-lg bg-[#0A2EB8] text-white text-xs font-bold cursor-pointer min-h-[40px]"
            >
              Run agents now
            </button>
          )}
          <button
            type="button"
            onClick={() => void load()}
            className="px-3 py-2 rounded-lg bg-[#F3F7FF] border border-[#0A2EB8]/20 text-xs font-bold text-[#0A2EB8] cursor-pointer flex items-center gap-1.5 min-h-[40px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError("")} className="cursor-pointer" aria-label="Dismiss">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-green-50 border border-green-200 text-xs text-green-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="flex-1">{notice}</span>
          <button type="button" onClick={() => setNotice("")} className="cursor-pointer" aria-label="Dismiss">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Brief box */}
      <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 space-y-3">
        <h4 className="font-bold text-sm">Tell the agents what to push next</h4>
        <form
          className="flex flex-col sm:flex-row gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!briefText.trim()) return;
            try {
              const { brief } = await socialStudio.addBrief(briefText);
              setState((s) => (s ? { ...s, briefs: [brief, ...s.briefs] } : s));
              setBriefText("");
              setNotice("Saved. The next run will plan at least one post for it.");
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          <input
            value={briefText}
            onChange={(e) => setBriefText(e.target.value)}
            maxLength={600}
            placeholder="e.g. We need more photographers as partners. Or: wedding season plus-one push for December."
            className="flex-1 px-3 py-2.5 rounded-xl border border-[#0A2EB8]/20 text-sm"
          />
          <button type="submit" className="px-4 py-2.5 rounded-xl bg-[#FFC83D] text-[#0B1230] text-xs font-bold cursor-pointer min-h-[40px]">
            Add request
          </button>
        </form>
        {openBriefs.length > 0 && (
          <ul className="text-xs text-[#0B1230]/70 space-y-1">
            {openBriefs.map((b) => (
              <li key={b.id}>• {b.text}</li>
            ))}
          </ul>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(VIEW_STATUSES) as View[]).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer border min-h-[40px] ${
              view === v ? "bg-[#0A2EB8] text-white border-[#0A2EB8]" : "bg-white text-[#0B1230]/70 border-[#0A2EB8]/15"
            }`}
          >
            {v === "review" ? "To review" : v[0].toUpperCase() + v.slice(1)} ({counts[v]})
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-[#0A2EB8]/15" />
        {(["all", "instagram", "youtube_shorts"] as PlatformFilter[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPlatform(p)}
            className={`px-3 py-2 rounded-lg text-xs font-bold cursor-pointer border min-h-[40px] ${
              platform === p ? "bg-[#FFC83D]/40 border-[#FFC83D] text-[#0B1230]" : "bg-white text-[#0B1230]/70 border-[#0A2EB8]/15"
            }`}
          >
            {p === "all" ? "All" : p === "instagram" ? "Instagram" : "YouTube Shorts"}
          </button>
        ))}
      </div>

      {!loading && state && visible.length === 0 && (
        <div className="bg-white border border-dashed border-[#0A2EB8]/25 rounded-2xl p-8 text-center text-sm text-[#0B1230]/60">
          {state.posts.length === 0
            ? "No drafts yet. The agents run every Sunday morning, or run them now from GitHub Actions."
            : "Nothing here."}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {visible.map((p) => (
          <React.Fragment key={p.id}>
          <PostCard
            post={p}
            busy={busyId === p.id}
            instagramConnected={!!state?.instagramConnected}
            onCopy={copy}
            onSave={(patch, msg) => act(p.id, () => socialStudio.update(p.id, patch), msg)}
            onPublish={() => act(p.id, () => socialStudio.publishInstagram(p.id), "Published to Instagram.")}
            onMarkPublished={(link, mediaId) => act(p.id, () => socialStudio.markPublished(p.id, link, mediaId), "Marked as posted.")}
          />
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

function PostCard({
  post: p,
  busy,
  instagramConnected,
  onCopy,
  onSave,
  onPublish,
  onMarkPublished,
}: {
  post: SocialPost;
  busy: boolean;
  instagramConnected: boolean;
  onCopy: (text: string, what: string) => void;
  onSave: (patch: Partial<SocialPost>, msg: string) => void;
  onPublish: () => void;
  onMarkPublished: (link: string, mediaId?: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [caption, setCaption] = useState(p.caption);
  const [hashtags, setHashtags] = useState(p.hashtags.join(" "));
  const [title, setTitle] = useState(p.title);
  const [description, setDescription] = useState(p.description);
  const [note, setNote] = useState(p.adminNote || "");
  const [posting, setPosting] = useState(false);
  const [link, setLink] = useState("");
  const [mediaId, setMediaId] = useState("");

  const isShort = p.platform === "youtube_shorts";
  const canAutoPublish = instagramConnected && p.status === "approved" && p.platform === "instagram" && p.format === "single_image" && !!p.imageUrl;
  const editable = p.status !== "published";

  const saveEdits = (extra: Partial<SocialPost> = {}, msg = "Saved.") => {
    const patch: Partial<SocialPost> = {
      caption,
      hashtags: hashtags.split(/[\s,]+/).map((h) => h.replace(/^#/, "")).filter(Boolean),
      adminNote: note,
      ...(isShort && { title, description }),
      ...extra,
    };
    onSave(patch, msg);
    setEditing(false);
  };

  return (
    <article className={`bg-white border rounded-2xl overflow-hidden ${p.status === "needs_attention" ? "border-[#FFC83D]" : "border-[#0A2EB8]/15"}`}>
      <div className="flex flex-col sm:flex-row">
        {p.imageUrl && (
          <a href={p.imageUrl} target="_blank" rel="noreferrer" className="sm:w-44 shrink-0 bg-[#F3F7FF]">
            <img src={p.imageUrl} alt={p.coverText || p.topic} className="w-full h-56 sm:h-full object-cover" loading="lazy" />
          </a>
        )}
        <div className="p-4 flex-1 min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="px-2 py-0.5 rounded-full bg-[#F3F7FF] text-[#0A2EB8] flex items-center gap-1">
              {isShort ? <Youtube className="w-3 h-3" /> : <Instagram className="w-3 h-3" />}
              {isShort ? "Short" : p.format.replace("_", " ")}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#FFC83D]/30 text-[#0B1230]">{PILLAR_LABELS[p.pillar] || p.pillar}</span>
            <span className="px-2 py-0.5 rounded-full bg-[#F3F7FF] text-[#0B1230]/70">{fmtDate(p.scheduledFor)}</span>
            <span
              className={`px-2 py-0.5 rounded-full ${p.review.score >= 8 ? "bg-green-50 text-green-700" : p.review.score >= 7 ? "bg-[#F3F7FF] text-[#0B1230]/70" : "bg-red-50 text-red-700"}`}
            >
              Review {p.review.score}/10
            </span>
          </div>

          <p className="font-bold text-sm leading-snug">{p.hook}</p>

          {p.status === "needs_attention" && p.review.issues.length > 0 && (
            <div className="p-2.5 rounded-lg bg-[#FFC83D]/15 border border-[#FFC83D]/60 text-[11px] text-[#0B1230]/80">
              <span className="font-bold">Reviewer flagged ({p.review.verdict}):</span>
              <ul className="mt-1 space-y-0.5">
                {p.review.issues.map((i, n) => (
                  <li key={n}>• {i}</li>
                ))}
              </ul>
            </div>
          )}

          {isShort && (
            editing ? (
              <div className="space-y-2">
                <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} className="w-full px-2.5 py-2 rounded-lg border border-[#0A2EB8]/20 text-xs font-bold" />
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="w-full px-2.5 py-2 rounded-lg border border-[#0A2EB8]/20 text-xs" />
              </div>
            ) : (
              <div className="text-xs space-y-1">
                <p><span className="font-bold">Title:</span> {p.title}</p>
                <p className="whitespace-pre-line text-[#0B1230]/75">{p.description}</p>
                {p.tags.length > 0 && <p className="text-[#0B1230]/55">Tags: {p.tags.join(", ")}</p>}
              </div>
            )
          )}

          {editing ? (
            <div className="space-y-2">
              <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={7} maxLength={2200} className="w-full px-2.5 py-2 rounded-lg border border-[#0A2EB8]/20 text-xs" />
              <input value={hashtags} onChange={(e) => setHashtags(e.target.value)} placeholder="hashtags separated by spaces" className="w-full px-2.5 py-2 rounded-lg border border-[#0A2EB8]/20 text-xs" />
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Note to self / team (optional)" className="w-full px-2.5 py-2 rounded-lg border border-[#0A2EB8]/20 text-xs" />
            </div>
          ) : (
            <details className="text-xs" open={!isShort}>
              <summary className="cursor-pointer font-bold text-[#0A2EB8]">Caption</summary>
              <p className="whitespace-pre-line mt-1.5 text-[#0B1230]/80">{p.caption}</p>
              {p.hashtags.length > 0 && <p className="mt-1.5 text-[#0A2EB8]/80">{p.hashtags.map((h) => `#${h}`).join(" ")}</p>}
              {p.adminNote && <p className="mt-1.5 italic text-[#0B1230]/55">Note: {p.adminNote}</p>}
            </details>
          )}

          {p.slides.length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer font-bold text-[#0A2EB8]">Carousel slides ({p.slides.length})</summary>
              <ol className="mt-1.5 space-y-1.5 list-decimal list-inside">
                {p.slides.map((s, i) => (
                  <li key={i}>
                    <span className="font-bold">{s.heading}</span> <span className="text-[#0B1230]/70">{s.body}</span>
                  </li>
                ))}
              </ol>
            </details>
          )}

          {p.script.length > 0 && (
            <details className="text-xs">
              <summary className="cursor-pointer font-bold text-[#0A2EB8]">Video script & shot list ({p.script.length} beats)</summary>
              <div className="mt-1.5 space-y-2">
                {p.script.map((b, i) => (
                  <div key={i} className="p-2 rounded-lg bg-[#F3F7FF]">
                    <p className="font-bold text-[#0A2EB8]">{b.time}</p>
                    <p><span className="font-semibold">Shot:</span> {b.visual}</p>
                    <p><span className="font-semibold">Voiceover:</span> {b.voiceover}</p>
                    {b.onScreenText && <p><span className="font-semibold">On screen:</span> {b.onScreenText}</p>}
                  </div>
                ))}
              </div>
            </details>
          )}

          {p.permalink && (
            <a href={p.permalink} target="_blank" rel="noreferrer" className="block text-xs font-bold text-[#0A2EB8] underline">
              View live post
            </a>
          )}
          {p.metrics && (
            <p className="text-[11px] text-[#0B1230]/60">
              {p.metrics.likes ?? 0} likes · {p.metrics.comments ?? 0} comments
              {p.metrics.saved !== undefined ? ` · ${p.metrics.saved} saves` : ""}
              {p.metrics.reach !== undefined ? ` · ${p.metrics.reach} reach` : ""}
            </p>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {editing ? (
              <>
                <button type="button" disabled={busy} onClick={() => saveEdits()} className={`${BTN} bg-[#0A2EB8] text-white`}>Save</button>
                <button type="button" onClick={() => setEditing(false)} className={`${BTN} bg-[#F3F7FF] text-[#0B1230]/70`}>Cancel</button>
              </>
            ) : (
              <>
                {(p.status === "draft" || p.status === "needs_attention" || p.status === "rejected") && (
                  <button type="button" disabled={busy} onClick={() => onSave({ status: "approved" }, "Approved.")} className={`${BTN} bg-green-600 text-white`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </button>
                )}
                {editable && (
                  <button type="button" onClick={() => setEditing(true)} className={`${BTN} bg-[#F3F7FF] text-[#0A2EB8]`}>
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                )}
                <button type="button" onClick={() => onCopy(isShort ? `${p.title}\n\n${p.description}` : fullCaption(p), isShort ? "Title & description" : "Caption")} className={`${BTN} bg-[#F3F7FF] text-[#0A2EB8]`}>
                  <Copy className="w-3.5 h-3.5" /> {isShort ? "Copy title & desc" : "Copy caption"}
                </button>
                {p.script.length > 0 && (
                  <button type="button" onClick={() => onCopy(scriptText(p), "Script")} className={`${BTN} bg-[#F3F7FF] text-[#0A2EB8]`}>
                    <Copy className="w-3.5 h-3.5" /> Copy script
                  </button>
                )}
                {p.imageUrl && (
                  <a href={p.imageUrl} target="_blank" rel="noreferrer" className={`${BTN} bg-[#F3F7FF] text-[#0A2EB8]`}>
                    <Download className="w-3.5 h-3.5" /> Image
                  </a>
                )}
                {canAutoPublish && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm("Publish this post to Instagram now? This can't be undone from here.")) onPublish();
                    }}
                    className={`${BTN} bg-[#0A2EB8] text-white`}
                  >
                    <Send className="w-3.5 h-3.5" /> Publish to Instagram
                  </button>
                )}
                {p.status === "approved" && (
                  <button type="button" onClick={() => setPosting((v) => !v)} className={`${BTN} bg-[#FFC83D] text-[#0B1230]`}>
                    Mark as posted
                  </button>
                )}
                {(p.status === "draft" || p.status === "needs_attention" || p.status === "approved") && (
                  <button type="button" disabled={busy} onClick={() => onSave({ status: "rejected" }, "Rejected. The strategist won't repeat this topic.")} className={`${BTN} bg-white border border-red-200 text-red-600`}>
                    Reject
                  </button>
                )}
              </>
            )}
          </div>

          {posting && (
            <form
              className="space-y-2 p-2.5 rounded-lg bg-[#F3F7FF]"
              onSubmit={(e) => {
                e.preventDefault();
                onMarkPublished(link, mediaId || undefined);
                setPosting(false);
              }}
            >
              <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link to the live post" className="w-full px-2.5 py-2 rounded-lg border border-[#0A2EB8]/20 text-xs" />
              {!isShort && (
                <input value={mediaId} onChange={(e) => setMediaId(e.target.value)} placeholder="Instagram media ID (optional, lets the agents learn from its numbers)" className="w-full px-2.5 py-2 rounded-lg border border-[#0A2EB8]/20 text-xs" />
              )}
              <button type="submit" disabled={busy} className={`${BTN} bg-[#0A2EB8] text-white`}>Confirm posted</button>
            </form>
          )}
        </div>
      </div>
    </article>
  );
}
