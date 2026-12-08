import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Flag,
  Heart,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  Send,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import {
  buildGameShareUrl,
  eduApi,
  EduGameComment,
  EduGameVisibility,
  EduShareChannel,
} from "../../lib/eduGamesApi";

export interface SocialGameSummary {
  id: string;
  gameCode: string;
  title: string;
  grade?: string;
  subject?: string;
  visibility: EduGameVisibility;
  likeCount?: number;
  commentCount?: number;
  shareCount?: number;
  viewerHasLiked?: boolean;
  sharingSuspended?: boolean;
}

export interface SocialCountPatch {
  likeCount?: number;
  commentCount?: number;
  shareCount?: number;
  viewerHasLiked?: boolean;
}

interface GameCommentsPanelProps {
  game: SocialGameSummary;
  isAuthenticated: boolean;
  authToken?: string;
  onRequireLogin?: () => void;
  onCommentCountChange?: (newCount: number) => void;
  compact?: boolean;
}

export function GameCommentsPanel({
  game,
  isAuthenticated,
  authToken,
  onRequireLogin,
  onCommentCountChange,
  compact = false,
}: GameCommentsPanelProps) {
  const [comments, setComments] = useState<EduGameComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [reportingCommentId, setReportingCommentId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("");

  const loadComments = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await eduApi<{ comments: EduGameComment[]; commentCount: number }>(
        `/games/${encodeURIComponent(game.id)}/comments`,
        { skipAuth: !isAuthenticated, authToken }
      );
      setComments(res.comments || []);
      onCommentCountChange?.(Number(res.commentCount) || 0);
    } catch (err: any) {
      setErrorMsg(err?.message || "கருத்துகளை ஏற்றுவதில் பிழை ஏற்பட்டது.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadComments();
  }, [game.id, isAuthenticated, authToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onRequireLogin?.();
      return;
    }
    const clean = body.trim();
    if (clean.length < 2) return;
    setSubmitting(true);
    setErrorMsg("");
    setFeedback("");
    try {
      const res = await eduApi<{ comment: EduGameComment; commentCount: number }>(
        `/games/${encodeURIComponent(game.id)}/comments`,
        {
          method: "POST",
          body: { body: clean },
          authToken,
        }
      );
      setComments((prev) => [res.comment, ...prev]);
      setBody("");
      onCommentCountChange?.(Number(res.commentCount) || comments.length + 1);
      setFeedback("உங்கள் கருத்து வெற்றிகரமாகப் பதிவிடப்பட்டது!");
    } catch (err: any) {
      setErrorMsg(err?.message || "கருத்தைப் பதிவிட முடியவில்லை.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (commentId: string) => {
    setErrorMsg("");
    try {
      const res = await eduApi<{ commentCount: number }>(`/comments/${encodeURIComponent(commentId)}`, {
        method: "DELETE",
        authToken,
      });
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      onCommentCountChange?.(Number(res.commentCount) || Math.max(0, comments.length - 1));
    } catch (err: any) {
      setErrorMsg(err?.message || "கருத்தை நீக்க முடியவில்லை.");
    }
  };

  const handleReportComment = async (commentId: string) => {
    if (!isAuthenticated) {
      onRequireLogin?.();
      return;
    }
    const cleanReason = reportReason.trim();
    if (cleanReason.length < 3) {
      setErrorMsg("புகாருக்கான காரணத்தைக் குறிப்பிடவும்.");
      return;
    }
    try {
      const res = await eduApi<{ message?: string }>("/reports", {
        method: "POST",
        authToken,
        body: {
          targetType: "comment",
          targetId: commentId,
          gameId: game.id,
          reason: cleanReason,
        },
      });
      setReportingCommentId(null);
      setReportReason("");
      setFeedback(res.message || "புகார் பதிவு செய்யப்பட்டது.");
    } catch (err: any) {
      setErrorMsg(err?.message || "புகார் அளிக்க முடியவில்லை.");
    }
  };

  return (
    <div className="space-y-4">
      {isAuthenticated ? (
        <form onSubmit={handleSubmit} className="space-y-2.5">
          <label className="block text-xs font-bold text-slate-700">
            உங்கள் கருத்தைப் பதிவிடவும் (Write a comment)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              maxLength={400}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="இந்த விளையாட்டு எப்படி இருந்தது? (Links / Phone numbers தவிர்க்கவும்)"
              className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={submitting || body.trim().length < 2}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
              Post
            </button>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>மரியாதையான கல்வி சார்ந்த கருத்துகளை மட்டும் பதிவிடவும்.</span>
            <span className="font-mono tabular-nums">{body.length}/400</span>
          </div>
        </form>
      ) : (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-slate-700">
            கருத்து பதிவிட மாணவர் கணக்கில் உள்நுழையவும் (Login to post a comment).
          </p>
          {onRequireLogin && (
            <button
              type="button"
              onClick={onRequireLogin}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              Student Login
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}

      {feedback && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="py-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 size={15} className="animate-spin" /> கருத்துகள் ஏற்றப்படுகின்றன...
        </div>
      ) : comments.length === 0 ? (
        <div className="py-6 text-center text-xs sm:text-sm text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
          இன்னும் கருத்துகள் இல்லை. முதல் கருத்தை நீங்களே பதிவிடுங்கள்!
        </div>
      ) : (
        <div className={`space-y-3 ${compact ? "max-h-72 overflow-y-auto pr-1" : ""}`}>
          {comments.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-bold text-slate-900">{c.authorDisplayName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">
                    {c.authorRole === "admin"
                      ? "Academy Admin"
                      : c.authorRole === "teacher"
                      ? "Teacher"
                      : "Student"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {c.createdAt ? new Date(c.createdAt).toLocaleDateString() : ""}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {isAuthenticated && !c.canDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        setReportingCommentId(reportingCommentId === c.id ? null : c.id);
                        setReportReason("");
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                      title="Report comment"
                      aria-label="Report comment"
                    >
                      <Flag size={14} />
                    </button>
                  )}
                  {c.canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                      title="Delete comment"
                      aria-label="Delete comment"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>

              <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
                {c.body}
              </p>

              {reportingCommentId === c.id && (
                <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="புகாருக்கான காரணம் (எ.கா: தவறான வார்த்தை)..."
                    className="flex-1 px-3 py-2 rounded-lg border border-amber-300 text-xs outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleReportComment(c.id)}
                      className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Submit Report
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportingCommentId(null)}
                      className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface GameSocialBarProps {
  game: SocialGameSummary;
  isAuthenticated: boolean;
  authToken?: string;
  variant?: "card" | "play" | "dark";
  onRequireLogin?: () => void;
  onCountsUpdated?: (gameId: string, patch: SocialCountPatch) => void;
  onOpenInlineComments?: () => void;
}

export default function GameSocialBar({
  game,
  isAuthenticated,
  authToken,
  variant = "card",
  onRequireLogin,
  onCountsUpdated,
  onOpenInlineComments,
}: GameSocialBarProps) {
  const [liking, setLiking] = useState(false);
  const [liked, setLiked] = useState(Boolean(game.viewerHasLiked));
  const [likeCount, setLikeCount] = useState(Number(game.likeCount) || 0);
  const [commentCount, setCommentCount] = useState(Number(game.commentCount) || 0);
  const [shareCount, setShareCount] = useState(Number(game.shareCount) || 0);

  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedType, setCopiedType] = useState<"canonical" | "preview" | "">("");
  const [statusNotice, setStatusNotice] = useState("");
  const [showReportGame, setShowReportGame] = useState(false);
  const [gameReportReason, setGameReportReason] = useState("");

  useEffect(() => {
    setLiked(Boolean(game.viewerHasLiked));
    setLikeCount(Number(game.likeCount) || 0);
    setCommentCount(Number(game.commentCount) || 0);
    setShareCount(Number(game.shareCount) || 0);
  }, [game.id, game.viewerHasLiked, game.likeCount, game.commentCount, game.shareCount]);

  const canonicalUrl = buildGameShareUrl(game.gameCode || game.id, false);
  const currentOriginUrl = buildGameShareUrl(game.gameCode || game.id, true);
  const isDifferentOrigin =
    typeof window !== "undefined" &&
    window.location?.origin &&
    window.location.origin !== "https://agaramdhines.lk";

  const shareText = `🎮 "${game.title}" (${game.grade || "Grade 06–11"}) கல்வி விளையாட்டை AGARAM DHINES EDU GAMES-இல் விளையாடுங்கள்! ${canonicalUrl}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(canonicalUrl)}`;

  const handleToggleLike = async () => {
    if (!isAuthenticated) {
      onRequireLogin?.();
      return;
    }
    if (liking) return;
    setLiking(true);
    setStatusNotice("");
    try {
      const res = await eduApi<{ liked: boolean; likeCount: number }>(
        `/games/${encodeURIComponent(game.id)}/like`,
        { method: "POST", authToken }
      );
      setLiked(Boolean(res.liked));
      setLikeCount(Number(res.likeCount) || 0);
      onCountsUpdated?.(game.id, {
        viewerHasLiked: Boolean(res.liked),
        likeCount: Number(res.likeCount) || 0,
      });
    } catch (err: any) {
      setStatusNotice(err?.message || "Like செய்ய முடியவில்லை.");
    } finally {
      setLiking(false);
    }
  };

  const trackShare = async (channel: EduShareChannel) => {
    try {
      const res = await eduApi<{ shareCount: number }>(
        `/games/${encodeURIComponent(game.id)}/share`,
        {
          method: "POST",
          body: { channel },
          skipAuth: !isAuthenticated,
          authToken,
        }
      );
      const nextCount = Number(res.shareCount) || shareCount + 1;
      setShareCount(nextCount);
      onCountsUpdated?.(game.id, { shareCount: nextCount });
    } catch {
      // Non-blocking: user share still succeeds even if tracking retries
    }
  };

  const handleCopyUrl = async (urlToCopy: string, type: "canonical" | "preview") => {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopiedType(type);
      setTimeout(() => setCopiedType(""), 2500);
      trackShare("copy_link");
    } catch {
      setStatusNotice("இணைப்பைக் கையால் நகலெடுக்கவும் (Copy the link manually).");
    }
  };

  const handleReportGame = async () => {
    if (!isAuthenticated) {
      onRequireLogin?.();
      return;
    }
    if (gameReportReason.trim().length < 3) {
      setStatusNotice("புகாருக்கான காரணத்தைக் குறிப்பிடவும்.");
      return;
    }
    try {
      const res = await eduApi<{ message?: string }>("/reports", {
        method: "POST",
        authToken,
        body: {
          targetType: "game",
          targetId: game.id,
          gameId: game.id,
          reason: gameReportReason.trim(),
        },
      });
      setShowReportGame(false);
      setGameReportReason("");
      setStatusNotice(res.message || "புகார் பதிவு செய்யப்பட்டது.");
    } catch (err: any) {
      setStatusNotice(err?.message || "புகார் அளிக்க முடியவில்லை.");
    }
  };

  const isDark = variant === "dark";

  const baseBtn = isDark
    ? "min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
    : "min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap";

  const likeBtnStyle = liked
    ? isDark
      ? "bg-rose-600 text-white hover:bg-rose-500"
      : "bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-100"
    : isDark
    ? "bg-slate-800 text-slate-200 hover:bg-slate-700"
    : "bg-white border-slate-200 text-slate-700 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700";

  const commentBtnStyle = isDark
    ? "bg-slate-800 text-slate-200 hover:bg-slate-700"
    : "bg-white border-slate-200 text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700";

  const shareBtnStyle = isDark
    ? "bg-slate-800 text-slate-200 hover:bg-slate-700"
    : "bg-white border-slate-200 text-slate-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700";

  return (
    <>
      <div className={variant === "card" ? "grid grid-cols-3 gap-2" : "flex flex-wrap items-center gap-2.5"}>
        {/* 1. MANDATORY LIKE BUTTON */}
        <button
          type="button"
          onClick={handleToggleLike}
          disabled={liking}
          aria-pressed={liked}
          className={`${baseBtn} ${likeBtnStyle}`}
          title={liked ? "Unlike this game" : "Like this game"}
        >
          <Heart
            size={15}
            className={liked ? "fill-rose-500 text-rose-500 shrink-0" : "shrink-0"}
          />
          <span>{liked ? "Liked" : "Like"}</span>
          <span className="font-mono tabular-nums text-[11px] opacity-90">{likeCount}</span>
        </button>

        {/* 2. MANDATORY COMMENT BUTTON */}
        <button
          type="button"
          onClick={() => {
            if (onOpenInlineComments) {
              onOpenInlineComments();
            } else {
              setShowCommentsModal(true);
            }
          }}
          className={`${baseBtn} ${commentBtnStyle}`}
          title="View & write comments for this game"
        >
          <MessageCircle size={15} className="shrink-0" />
          <span>Comment</span>
          <span className="font-mono tabular-nums text-[11px] opacity-90">{commentCount}</span>
        </button>

        {/* 3. MANDATORY SHARE BUTTON */}
        <button
          type="button"
          onClick={() => {
            setStatusNotice("");
            setShowShareModal(true);
          }}
          disabled={Boolean(game.sharingSuspended)}
          className={`${baseBtn} ${shareBtnStyle} disabled:opacity-50`}
          title="Share this game via WhatsApp, Facebook or Copy Link"
        >
          <Share2 size={15} className="shrink-0" />
          <span>Share</span>
          <span className="font-mono tabular-nums text-[11px] opacity-90">{shareCount}</span>
        </button>
      </div>

      {statusNotice && !showShareModal && !showCommentsModal && (
        <p className="text-[11px] font-semibold text-amber-700 mt-1">{statusNotice}</p>
      )}

      {/* PER-GAME COMMENT MODAL (from Game Card or Fullscreen Arena) */}
      {showCommentsModal && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Comments for ${game.title}`}
        >
          <div className="bg-white text-slate-900 rounded-3xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-indigo-700 flex items-center gap-1.5">
                  <MessageCircle size={14} /> Comments ({commentCount})
                </div>
                <h3 className="text-base font-bold text-slate-900 truncate">{game.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCommentsModal(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                aria-label="Close comments"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              <GameCommentsPanel
                game={game}
                isAuthenticated={isAuthenticated}
                authToken={authToken}
                onRequireLogin={() => {
                  setShowCommentsModal(false);
                  onRequireLogin?.();
                }}
                onCommentCountChange={(nextCount) => {
                  setCommentCount(nextCount);
                  onCountsUpdated?.(game.id, { commentCount: nextCount });
                }}
                compact
              />
            </div>
          </div>
        </div>
      )}

      {/* PER-GAME SHARE MODAL (WhatsApp, Facebook, Copy Link, Report) */}
      {showShareModal && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Share ${game.title}`}
        >
          <div className="bg-white text-slate-900 rounded-3xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                  <Share2 size={14} /> Share This Game · {shareCount} shares
                </div>
                <h3 className="text-base font-bold text-slate-900 truncate">{game.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowShareModal(false);
                  setShowReportGame(false);
                }}
                className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                aria-label="Close share dialog"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {game.visibility === "SCHOOL" ? (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
                  <Lock size={15} className="shrink-0 mt-0.5 text-amber-700" />
                  <span>
                    இது <strong>My School Only</strong> விளையாட்டு. இந்த இணைப்பைத் திறப்பவர்கள் உங்கள் பாடசாலை மாணவர் கணக்கில் உள்நுழைந்தால் மட்டுமே விளையாட முடியும்.
                  </span>
                </div>
              ) : (
                <p className="text-xs text-slate-600 leading-relaxed">
                  இந்தத் தனிப்பட்ட இணைப்பை உங்கள் நண்பர்கள் மற்றும் வகுப்பு மாணவர்களுடன் பகிருங்கள் — விருந்தினராகவும் (Guest) உடனடியாக விளையாடலாம்!
                </p>
              )}

              {/* Social Buttons: WhatsApp & Facebook (safe anchor navigation, zero window.open) */}
              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackShare("whatsapp")}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Share2 size={15} /> WhatsApp
                </a>
                <a
                  href={facebookHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackShare("facebook")}
                  className="min-h-[46px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Share2 size={15} /> Facebook
                </a>
              </div>

              {/* Unique Canonical Share Link */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700">
                  Unique Game Link
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 truncate">
                    {canonicalUrl}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyUrl(canonicalUrl, "canonical")}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedType === "canonical" ? <Check size={14} /> : <Copy size={14} />}
                    {copiedType === "canonical" ? "Copied" : "Copy Link"}
                  </button>
                </div>

                {isDifferentOrigin && (
                  <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="truncate inline-flex items-center gap-1">
                      <Link2 size={12} /> Preview link available
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(currentOriginUrl, "preview")}
                      className="text-indigo-700 font-semibold hover:underline cursor-pointer whitespace-nowrap"
                    >
                      {copiedType === "preview" ? "Preview Link Copied!" : "Copy Preview Link"}
                    </button>
                  </div>
                )}
              </div>

              {statusNotice && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800">
                  {statusNotice}
                </div>
              )}

              {/* Discreet Report Game control */}
              <div className="pt-3 border-t border-slate-100">
                {!showReportGame ? (
                  <button
                    type="button"
                    onClick={() => setShowReportGame(true)}
                    className="text-xs font-semibold text-slate-500 hover:text-rose-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Flag size={13} /> Report an issue with this game
                  </button>
                ) : (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      விளையாட்டு குறித்த புகார் (Report Game)
                    </label>
                    <input
                      type="text"
                      value={gameReportReason}
                      onChange={(e) => setGameReportReason(e.target.value)}
                      placeholder="காரணத்தைக் குறிப்பிடவும்..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs outline-none focus:ring-2 focus:ring-rose-500"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleReportGame}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Submit Report
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowReportGame(false)}
                        className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
