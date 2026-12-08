import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  Award,
  BookOpen,
  Calculator,
  CheckCircle2,
  Clock,
  Compass,
  Cpu,
  Crown,
  Edit3,
  FlaskConical,
  Gamepad2,
  Globe,
  Languages,
  Lock,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  X,
} from "lucide-react";
import {
  EDU_GRADES,
  eduApi,
  EduGame,
  EduGameStructuredData,
  EduGameVisibility,
  EduGameMode,
} from "../../lib/eduGamesApi";
import SandboxedGamePlayer, {
  EduGameFinishPayload,
  EduGameProgressPayload,
} from "./SandboxedGamePlayer";
import GameSocialBar, { SocialCountPatch } from "./GameSocialBar";
import GameEditorModal from "./GameEditorModal";

interface PaidStudentEduGamesSectionProps {
  studentId?: string;
  studentName?: string;
  studentGrade?: string;
  isBlocked?: boolean;
}

type PaidSectionFilter = "all" | "academy" | "mine" | "community";
type PaidSortOption = "popular" | "recent" | "played" | "liked";

const normalizeGrade = (raw?: string): string => {
  if (!raw) return "All";
  const m = String(raw).match(/(\d{1,2})/);
  if (m) {
    const n = Number(m[1]);
    if (n >= 6 && n <= 11) return `Grade ${n < 10 ? "0" + n : n}`;
  }
  return "All";
};

const normalizeGameGrade = (raw?: string): string => {
  const s = String(raw || "").trim();
  if (!s) return "All";
  const match = s.match(/^grade\s*0?(\d{1,2})$/i);
  if (match) {
    const n = Number(match[1]);
    if (n >= 6 && n <= 11) return `Grade ${n < 10 ? "0" + n : n}`;
  }
  return s;
};

const gameMatchesGrade = (game: EduGame, selectedGrade: string): boolean => {
  if (selectedGrade === "All") return true;
  const target = normalizeGameGrade(selectedGrade).toLowerCase();
  const candidates: string[] = [];
  if (Array.isArray(game.grades) && game.grades.length > 0) candidates.push(...game.grades);
  if (game.grade) candidates.push(game.grade);
  if (game.educationLevel) candidates.push(game.educationLevel);
  if (game.gameData?.grade) candidates.push(game.gameData.grade);
  return candidates.some((c) => {
    const norm = normalizeGameGrade(c).toLowerCase();
    return norm === target || norm.includes("general") || norm.includes("any level");
  });
};

const getGameSubject = (game: EduGame): string => {
  const raw = String(game.subject || game.gameData?.subject || "").trim();
  return raw || "General";
};

const getSubjectVisual = (subject: string) => {
  const s = subject.toLowerCase();
  if (s.includes("math") || s.includes("கணித")) {
    return { icon: Calculator, gradient: "from-blue-600 via-indigo-600 to-violet-600" };
  }
  if (s.includes("sci") || s.includes("bio") || s.includes("chem") || s.includes("phys") || s.includes("விஞ்ஞா")) {
    return { icon: FlaskConical, gradient: "from-emerald-600 via-teal-600 to-cyan-600" };
  }
  if (s.includes("tamil") || s.includes("தமிழ்") || s.includes("eng") || s.includes("sinhala") || s.includes("lang")) {
    return { icon: Languages, gradient: "from-orange-500 via-rose-500 to-pink-600" };
  }
  if (s.includes("ict") || s.includes("comp") || s.includes("tech")) {
    return { icon: Cpu, gradient: "from-cyan-600 via-sky-600 to-indigo-600" };
  }
  if (s.includes("hist") || s.includes("geo") || s.includes("வரலா")) {
    return { icon: Compass, gradient: "from-amber-500 via-orange-600 to-red-600" };
  }
  return { icon: BookOpen, gradient: "from-indigo-600 via-sky-600 to-teal-500" };
};

const formatEngineLabel = (style?: string): string => {
  if (!style) return "Interactive Game";
  return style
    .split("_")
    .map((w) => (w === "3d" ? "3D" : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
};

const sortPaidGames = (list: EduGame[], sortBy: PaidSortOption): EduGame[] => {
  const copy = [...list];
  copy.sort((a, b) => {
    // Inside the Academy Official section, always keep VIP Paid Course games cleanly ahead of Admin Public unless sorted explicitly
    if (sortBy === "liked") {
      const diff = (Number(b.likeCount) || 0) - (Number(a.likeCount) || 0);
      if (diff !== 0) return diff;
    } else if (sortBy === "played") {
      const diff = (Number(b.playCount) || 0) - (Number(a.playCount) || 0);
      if (diff !== 0) return diff;
    } else if (sortBy === "popular") {
      const score = (g: EduGame) =>
        (Number(g.likeCount) || 0) * 3 + (Number(g.playCount) || 0) + (Number(g.shareCount) || 0) * 2;
      const diff = score(b) - score(a);
      if (diff !== 0) return diff;
    }
    return String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""));
  });
  return copy;
};

interface PaidGameCardProps {
  game: EduGame;
  accent: "amber" | "violet" | "sky";
  sectionLabel: string;
  authToken?: string;
  isOwnGame?: boolean;
  onPlay: (game: EduGame) => void;
  onEdit?: (game: EduGame) => void;
  onDelete?: (game: EduGame) => void;
  onSocialUpdated: (gameId: string, patch: SocialCountPatch) => void;
}

function PaidStudentGameCard({
  game,
  accent,
  sectionLabel,
  authToken,
  isOwnGame = false,
  onPlay,
  onEdit,
  onDelete,
  onSocialUpdated,
}: PaidGameCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const subject = getGameSubject(game);
  const subjectVisual = getSubjectVisual(subject);
  const SubjectIcon = subjectVisual.icon;

  const buttonClass =
    accent === "amber"
      ? "bg-amber-600 hover:bg-amber-700"
      : accent === "violet"
      ? "bg-violet-600 hover:bg-violet-700"
      : "bg-sky-600 hover:bg-sky-700";

  const labelClass =
    accent === "amber"
      ? "text-amber-700"
      : accent === "violet"
      ? "text-violet-700"
      : "text-sky-700";

  const creatorLabel =
    game.ownerRole === "admin" || !game.ownerRole
      ? "Agaram Dhines Academy"
      : game.ownerRole === "student"
      ? `${game.ownerName || "Student"} · Student Creator`
      : game.ownerName || game.schoolName || "Teacher";

  const durationMin = Math.max(1, Math.round((game.durationSec || 300) / 60));

  return (
    <article className="group bg-white rounded-2xl border border-slate-200 hover:border-slate-300 shadow-xs hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col">
      <div className="h-40 relative overflow-hidden bg-slate-900">
        {game.thumbnail && !imgFailed ? (
          <>
            <img
              src={game.thumbnail}
              alt={game.title}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
          </>
        ) : (
          <div
            className={`w-full h-full bg-gradient-to-br ${subjectVisual.gradient} p-5 flex flex-col justify-between relative overflow-hidden`}
          >
            <div className="flex items-center justify-between text-white/90">
              <div className="w-11 h-11 rounded-xl bg-white/15 backdrop-blur-xs flex items-center justify-center">
                <SubjectIcon size={22} className="text-white" />
              </div>
              <span className="text-xs font-mono font-bold tracking-wider text-white/90">
                #{game.gameCode}
              </span>
            </div>
            <div className="text-xs font-semibold text-white/90 tracking-wide uppercase">
              {formatEngineLabel(game.gameStyle)}
            </div>
          </div>
        )}

        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs font-semibold text-white">
          <span className="truncate bg-slate-950/65 backdrop-blur-xs px-2.5 py-1 rounded-lg">
            {game.grade || "Grade 06–11"} · {subject}
          </span>
          {game.visibility === "PAID_STUDENTS" && (
            <span className="bg-amber-500 text-slate-950 px-2 py-0.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 ml-2">
              <Crown size={11} /> VIP
            </span>
          )}
        </div>
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold">
            <span className={`${labelClass} truncate`}>{sectionLabel}</span>
            <span className="text-slate-500 tabular-nums shrink-0 inline-flex items-center gap-1">
              <Clock size={12} /> {durationMin}m
            </span>
          </div>

          <h3 className="font-bold text-slate-900 text-base leading-snug line-clamp-2">
            {game.title}
          </h3>

          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
            {game.description || "Interactive educational game on Agaram Dhines Online Academy."}
          </p>

          <div className="pt-1 flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="truncate font-medium text-slate-700">{creatorLabel}</span>
            <span className="tabular-nums shrink-0">{Number(game.playCount) || 0} plays</span>
          </div>
        </div>

        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <GameSocialBar
            game={{
              id: game.id,
              gameCode: game.gameCode,
              title: game.title,
              grade: game.grade,
              subject,
              visibility: game.visibility,
              likeCount: game.likeCount,
              commentCount: game.commentCount,
              shareCount: game.shareCount,
              viewerHasLiked: game.viewerHasLiked,
              sharingSuspended: game.moderationStatus === "sharing_suspended",
            }}
            isAuthenticated={Boolean(authToken)}
            authToken={authToken}
            variant="card"
            onCountsUpdated={onSocialUpdated}
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPlay(game)}
              className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-xl text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${buttonClass}`}
            >
              <Play size={16} /> Play Now
            </button>

            {isOwnGame && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(game)}
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer"
                title="Edit your game"
                aria-label="Edit game"
              >
                <Edit3 size={16} />
              </button>
            )}

            {isOwnGame && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(game)}
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-600 inline-flex items-center justify-center cursor-pointer"
                title="Delete your game"
                aria-label="Delete game"
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export default function PaidStudentEduGamesSection({
  studentId,
  studentName = "Student",
  studentGrade,
  isBlocked = false,
}: PaidStudentEduGamesSectionProps) {
  const [games, setGames] = useState<EduGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionNotice, setActionNotice] = useState("");

  // Isolated in-memory bridge auth for Paid Academy students (never touches userSession or Free EduGames storage)
  const [paidEduToken, setPaidEduToken] = useState<string>("");
  const [paidEduUserId, setPaidEduUserId] = useState<string>("");

  // Filters
  const [selectedGrade, setSelectedGrade] = useState<string>(normalizeGrade(studentGrade));
  const [selectedSubject, setSelectedSubject] = useState<string>("All");
  const [sectionFilter, setSectionFilter] = useState<PaidSectionFilter>("all");
  const [sortBy, setSortBy] = useState<PaidSortOption>("popular");
  const [searchQuery, setSearchQuery] = useState("");

  // Play modal & Creator modal
  const [activeGame, setActiveGame] = useState<EduGame | null>(null);
  const [playKey, setPlayKey] = useState(0);
  const [liveScore, setLiveScore] = useState(0);
  const [liveCorrect, setLiveCorrect] = useState(0);
  const [liveIncorrect, setLiveIncorrect] = useState(0);
  const [liveProgress, setLiveProgress] = useState(0);
  const [completed, setCompleted] = useState(false);

  const [showCreatorModal, setShowCreatorModal] = useState(false);
  const [editingGame, setEditingGame] = useState<EduGame | null>(null);
  const [deletingGameId, setDeletingGameId] = useState<string | null>(null);

  const initBridgeAndLoad = async () => {
    setLoading(true);
    setLoadError("");
    try {
      let tokenToUse = paidEduToken;
      if (!tokenToUse && studentName && studentName.trim().length >= 2) {
        try {
          const bridgeRes = await eduApi<{
            success: boolean;
            token: string;
            user: { id: string };
          }>("/auth/paid-student-bridge", {
            method: "POST",
            skipAuth: true,
            body: {
              studentId: studentId || "",
              studentName: studentName.trim(),
              grade: studentGrade || "Grade 06",
            },
          });
          if (bridgeRes?.token) {
            tokenToUse = bridgeRes.token;
            setPaidEduToken(bridgeRes.token);
            setPaidEduUserId(bridgeRes.user?.id || "");
          }
        } catch {
          // Graceful fallback: games still load even if bridge retries
        }
      }

      const res = await eduApi<{ games: EduGame[] }>("/games?paidStudent=true", {
        skipAuth: !tokenToUse,
        authToken: tokenToUse || undefined,
      });
      setGames(res.games || []);
    } catch (err: any) {
      setLoadError(err?.message || "விளையாட்டுகளைப் பெறுவதில் பிழை ஏற்பட்டது.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isBlocked) {
      initBridgeAndLoad();
    } else {
      setLoading(false);
    }
  }, [isBlocked, studentId, studentName]);

  const gradeOptions = useMemo(() => {
    const set = new Set<string>(EDU_GRADES as unknown as string[]);
    for (const g of games) {
      if (g.grade) set.add(normalizeGameGrade(g.grade));
      if (Array.isArray(g.grades)) {
        for (const gr of g.grades) if (gr) set.add(normalizeGameGrade(gr));
      }
    }
    return Array.from(set);
  }, [games]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const g of games) {
      if (gameMatchesGrade(g, selectedGrade)) set.add(getGameSubject(g));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [games, selectedGrade]);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return games.filter((g) => {
      if (g.visibility === "SCHOOL") return false;
      if (!gameMatchesGrade(g, selectedGrade)) return false;
      if (selectedSubject !== "All" && getGameSubject(g) !== selectedSubject) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        (g.gameCode || "").toLowerCase().includes(q) ||
        (g.description || "").toLowerCase().includes(q) ||
        getGameSubject(g).toLowerCase().includes(q) ||
        (g.ownerName || "").toLowerCase().includes(q)
      );
    });
  }, [games, selectedGrade, selectedSubject, searchQuery]);

  // Strict Section Ordering:
  // 1. Official Admin & Paid Course Games FIRST (PAID_STUDENTS + Admin PUBLIC)
  const academyOfficialGames = useMemo(() => {
    const list = filteredGames.filter(
      (g) => g.visibility === "PAID_STUDENTS" || g.ownerRole === "admin" || !g.ownerRole
    );
    // Keep Paid VIP games first when sorting by popular/recent
    const sorted = sortPaidGames(list, sortBy);
    if (sortBy === "popular" || sortBy === "recent") {
      return [
        ...sorted.filter((g) => g.visibility === "PAID_STUDENTS"),
        ...sorted.filter((g) => g.visibility !== "PAID_STUDENTS"),
      ];
    }
    return sorted;
  }, [filteredGames, sortBy]);

  // 2. Paid Student's Own Created Games
  const myCreatedGames = useMemo(() => {
    if (!paidEduUserId) return [];
    const list = filteredGames.filter((g) => String(g.ownerId) === String(paidEduUserId));
    return sortPaidGames(list, sortBy);
  }, [filteredGames, paidEduUserId, sortBy]);

  // 3. Sri Lanka General Community Games (Approved Teachers & Students across Sri Lanka)
  const communityPublicGames = useMemo(() => {
    const list = filteredGames.filter(
      (g) =>
        g.visibility === "PUBLIC" &&
        g.ownerRole !== "admin" &&
        Boolean(g.ownerRole) &&
        (!paidEduUserId || String(g.ownerId) !== String(paidEduUserId))
    );
    return sortPaidGames(list, sortBy);
  }, [filteredGames, paidEduUserId, sortBy]);

  const totalVisible =
    (sectionFilter === "all" || sectionFilter === "academy" ? academyOfficialGames.length : 0) +
    (sectionFilter === "all" || sectionFilter === "mine" ? myCreatedGames.length : 0) +
    (sectionFilter === "all" || sectionFilter === "community" ? communityPublicGames.length : 0);

  const handleStartGame = (g: EduGame) => {
    setActiveGame(g);
    setPlayKey(Date.now());
    setLiveScore(0);
    setLiveCorrect(0);
    setLiveIncorrect(0);
    setLiveProgress(0);
    setCompleted(false);
  };

  const handleProgress = (p: EduGameProgressPayload) => {
    setLiveScore(p.score);
    setLiveCorrect(p.correctAnswers);
    setLiveIncorrect(p.incorrectAnswers);
    setLiveProgress(p.progressPct);
  };

  const handleFinish = async (p: EduGameFinishPayload) => {
    setLiveScore(p.score);
    setLiveCorrect(p.correctAnswers);
    setLiveIncorrect(p.incorrectAnswers);
    setLiveProgress(100);
    setCompleted(true);

    if (paidEduToken && activeGame) {
      try {
        await eduApi("/results", {
          method: "POST",
          authToken: paidEduToken,
          body: {
            gameId: activeGame.id,
            mode: "practice",
            score: p.score,
            correctAnswers: p.correctAnswers,
            incorrectAnswers: p.incorrectAnswers,
            timeTakenSec: p.timeTakenSec,
          },
        });
        setGames((prev) =>
          prev.map((g) =>
            g.id === activeGame.id ? { ...g, playCount: (Number(g.playCount) || 0) + 1 } : g
          )
        );
      } catch {
        // Score still shown in completion modal
      }
    }
  };

  const handleSocialCountsUpdated = (gameId: string, patch: SocialCountPatch) => {
    setGames((prev) => prev.map((g) => (g.id === gameId ? { ...g, ...patch } : g)));
    setActiveGame((prev) => (prev && prev.id === gameId ? { ...prev, ...patch } : prev));
  };

  const handleSaveStudentGame = async (payload: {
    id?: string;
    title: string;
    description: string;
    grade: string;
    subject?: string;
    topic?: string;
    educationLevel?: string;
    gameStyle?: string;
    gameData?: EduGameStructuredData | null;
    thumbnail: string;
    htmlCode: string;
    cssCode: string;
    jsCode: string;
    mode: EduGameMode;
    visibility: EduGameVisibility;
    targetSchoolId?: string;
    status: "draft" | "published";
    durationSec: number;
  }) => {
    if (!paidEduToken) {
      throw new Error("மாணவர் அமர்வு தயாராக இல்லை. தயவுசெய்து Refresh செய்யவும்.");
    }
    if (payload.id) {
      await eduApi(`/games/${encodeURIComponent(payload.id)}`, {
        method: "PUT",
        authToken: paidEduToken,
        body: payload,
      });
      setActionNotice("உங்கள் விளையாட்டு வெற்றிகரமாகப் புதுப்பிக்கப்பட்டது!");
    } else {
      await eduApi("/games", {
        method: "POST",
        authToken: paidEduToken,
        body: payload,
      });
      setActionNotice("புதிய கல்வி விளையாட்டு வெற்றிகரமாக உருவாக்கப்பட்டது! கீழே விளையாடிப் பகிரலாம்.");
    }
    setEditingGame(null);
    await initBridgeAndLoad();
  };

  const handleDeleteOwnGame = async (game: EduGame) => {
    if (!paidEduToken || deletingGameId) return;
    setDeletingGameId(game.id);
    try {
      await eduApi(`/games/${encodeURIComponent(game.id)}`, {
        method: "DELETE",
        authToken: paidEduToken,
      });
      setGames((prev) => prev.filter((g) => g.id !== game.id));
      setActionNotice(`"${game.title}" விளையாட்டு நீக்கப்பட்டது.`);
    } catch (err: any) {
      setActionNotice(err?.message || "விளையாட்டை நீக்க முடியவில்லை.");
    } finally {
      setDeletingGameId(null);
    }
  };

  if (isBlocked) {
    return (
      <div className="bg-rose-50 border border-rose-200 rounded-2xl p-8 text-center space-y-3">
        <Lock size={32} className="mx-auto text-rose-500" />
        <h3 className="text-lg font-bold text-rose-900">EDU GAMES Access Paused</h3>
        <p className="text-sm text-rose-700 max-w-md mx-auto">
          கட்டண நிலுவை காரணமாக கல்வி விளையாட்டுப் பகுதி தற்காலிகமாக நிறுத்தப்பட்டுள்ளது. கட்டணத்தைச் செலுத்தியதும் தானாகத் திறக்கப்படும்.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Premium Paid Academy EDU GAMES Hero */}
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-900 text-white rounded-3xl p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-300 uppercase tracking-wide">
              <Crown size={14} /> Agaram Dhines Online Academy · Paid Student Arena
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
              <Gamepad2 size={28} className="text-amber-400 shrink-0" />
              AGARAM DHINES EDU GAMES
            </h2>
            <p className="text-sm text-indigo-100 leading-relaxed">
              அகரம் தினேஸ் அகாடமியின் சிறப்புக் கல்வி விளையாட்டுகள், இலங்கை முழுவதும் உருவாக்கப்பட்ட பொதுக் கல்வி விளையாட்டுகளை விளையாடுங்கள் — மேலும் உங்கள் சொந்தக் கல்வி விளையாட்டுகளையும் PDF, படம், உரை அல்லது YouTube / Facebook வீடியோ இணைப்பு மூலம் உருவாக்கிப் பகிருங்கள்!
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingGame(null);
                setShowCreatorModal(true);
              }}
              disabled={!paidEduToken}
              className="min-h-[46px] px-5 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus size={18} /> Create Game (விளையாட்டு உருவாக்கு)
            </button>

            <button
              type="button"
              onClick={initBridgeAndLoad}
              className="min-h-[46px] px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
          </div>
        </div>
      </div>

      {actionNotice && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-center justify-between gap-3">
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice("")}
            className="p-1 rounded-lg hover:bg-emerald-100 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {loadError && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-800 flex items-center justify-between gap-3">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={initBridgeAndLoad}
            className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Filters Toolbar */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              setSelectedGrade("All");
              setSelectedSubject("All");
            }}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              selectedGrade === "All"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            All Grades
          </button>
          {gradeOptions.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => {
                setSelectedGrade(g);
                setSelectedSubject("All");
              }}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                selectedGrade === g
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100">
          <div className="relative md:col-span-6">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="விளையாட்டுப் பெயர், பாடம் அல்லது Game Code தேடவும்..."
              className="w-full min-h-[44px] pl-10 pr-9 py-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="md:col-span-3 relative">
            <ArrowUpDown size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <select
              aria-label="Sort games"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PaidSortOption)}
              className="w-full min-h-[44px] pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="popular">Sort: Popular</option>
              <option value="recent">Sort: Recently Added</option>
              <option value="played">Sort: Most Played</option>
              <option value="liked">Sort: Most Liked</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filter by subject"
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="All">All Subjects ({subjectOptions.length})</option>
              {subjectOptions.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Section Filter Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setSectionFilter("all")}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              sectionFilter === "all"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            All Games ({academyOfficialGames.length + myCreatedGames.length + communityPublicGames.length})
          </button>
          <button
            type="button"
            onClick={() => setSectionFilter("academy")}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              sectionFilter === "academy"
                ? "bg-amber-600 text-white"
                : "bg-amber-50 text-amber-800 hover:bg-amber-100"
            }`}
          >
            Agaram Official &amp; VIP ({academyOfficialGames.length})
          </button>
          {myCreatedGames.length > 0 && (
            <button
              type="button"
              onClick={() => setSectionFilter("mine")}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                sectionFilter === "mine"
                  ? "bg-violet-600 text-white"
                  : "bg-violet-50 text-violet-800 hover:bg-violet-100"
              }`}
            >
              My Created Games ({myCreatedGames.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setSectionFilter("community")}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              sectionFilter === "community"
                ? "bg-sky-600 text-white"
                : "bg-sky-50 text-sky-800 hover:bg-sky-100"
            }`}
          >
            Sri Lanka General Games ({communityPublicGames.length})
          </button>
        </div>
      </section>

      {/* Main Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div key={idx} className="bg-white rounded-2xl border border-slate-200 overflow-hidden animate-pulse">
              <div className="h-40 bg-slate-200" />
              <div className="p-5 space-y-3">
                <div className="h-3 w-1/2 bg-slate-200 rounded" />
                <div className="h-5 w-4/5 bg-slate-200 rounded" />
                <div className="h-11 w-full bg-slate-200 rounded-xl mt-4" />
              </div>
            </div>
          ))}
        </div>
      ) : totalVisible === 0 ? (
        <section className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
            <Sparkles size={26} />
          </div>
          <h3 className="text-lg font-bold text-slate-900">
            இந்தத் தேடலில் விளையாட்டுகள் இல்லை (No games found)
          </h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            All Grades தேர்வு செய்து பாருங்கள் அல்லது "Create Game" பொத்தானை அழுத்தி உங்கள் சொந்த விளையாட்டை உருவாக்குங்கள்!
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedGrade("All");
                setSelectedSubject("All");
                setSectionFilter("all");
                setSearchQuery("");
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw size={15} /> Show All Games
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingGame(null);
                setShowCreatorModal(true);
              }}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus size={16} /> Create Game
            </button>
          </div>
        </section>
      ) : (
        <div className="space-y-10">
          {/* ===============================================================
              SECTION 1 (ALWAYS FIRST): AGARAM DHINES ACADEMY OFFICIAL & VIP GAMES
             =============================================================== */}
          {(sectionFilter === "all" || sectionFilter === "academy") && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-amber-200">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-amber-700 inline-flex items-center gap-1.5">
                    <Crown size={15} /> Section 01 · Official Academy &amp; Paid Course Games
                  </div>
                  <h3 className="text-xl font-bold text-slate-900">
                    Agaram Dhines Academy Official Games
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600">
                    அகரம் தினேஸ் ஆன்லைன் அகாடமி மாணவர்களுக்காக அட்மின் உருவாக்கிய சிறப்பு VIP மற்றும் அதிகாரப்பூர்வ விளையாட்டுகள்.
                  </p>
                </div>
                <span className="text-xs font-semibold text-amber-800 tabular-nums">
                  {academyOfficialGames.length} {academyOfficialGames.length === 1 ? "game" : "games"}
                </span>
              </div>

              {academyOfficialGames.length === 0 ? (
                <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-6 text-sm text-amber-900">
                  {selectedGrade === "All"
                    ? "அதிகாரப்பூர்வ அகாடமி விளையாட்டுகள் விரைவில் சேர்க்கப்படும்."
                    : `${selectedGrade} தரத்திற்கான அகாடமி விளையாட்டுகள் இன்னும் இல்லை. "All Grades" தேர்வு செய்து பார்க்கலாம்.`}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {academyOfficialGames.map((game) => (
                    <div key={game.id}>
                      <PaidStudentGameCard
                        game={game}
                        accent="amber"
                        sectionLabel={
                          game.visibility === "PAID_STUDENTS"
                            ? "Academy VIP Game"
                            : "Agaram Official"
                        }
                        authToken={paidEduToken}
                        onPlay={handleStartGame}
                        onSocialUpdated={handleSocialCountsUpdated}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ===============================================================
              SECTION 2: MY CREATED GAMES (Paid Student Creator Studio)
             =============================================================== */}
          {myCreatedGames.length > 0 && (sectionFilter === "all" || sectionFilter === "mine") && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-violet-200">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-violet-700 inline-flex items-center gap-1.5">
                    <UserCheck size={15} /> Section 02 · Student Creator Studio
                  </div>
                  <h3 className="text-xl font-bold text-slate-900">
                    My Created Games (நான் உருவாக்கிய விளையாட்டுகள்)
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600">
                    நீங்கள் உருவாக்கிய கல்வி விளையாட்டுகள் — எப்போது வேண்டுமானாலும் திருத்தலாம், விளையாடலாம் மற்றும் நண்பர்களுடன் பகிரலாம்.
                  </p>
                </div>
                <span className="text-xs font-semibold text-violet-800 tabular-nums">
                  {myCreatedGames.length} {myCreatedGames.length === 1 ? "game" : "games"}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {myCreatedGames.map((game) => (
                  <div key={game.id}>
                    <PaidStudentGameCard
                      game={game}
                      accent="violet"
                      sectionLabel={game.status === "draft" ? "My Draft Game" : "My Created Game"}
                      authToken={paidEduToken}
                      isOwnGame
                      onPlay={handleStartGame}
                      onEdit={(g) => {
                        setEditingGame(g);
                        setShowCreatorModal(true);
                      }}
                      onDelete={handleDeleteOwnGame}
                      onSocialUpdated={handleSocialCountsUpdated}
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ===============================================================
              SECTION 3: SRI LANKA GENERAL COMMUNITY GAMES
             =============================================================== */}
          {(sectionFilter === "all" || sectionFilter === "community") && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-sky-200">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-sky-700 inline-flex items-center gap-1.5">
                    <Globe size={15} /> {myCreatedGames.length > 0 ? "Section 03" : "Section 02"} · Sri Lanka Public Community
                  </div>
                  <h3 className="text-xl font-bold text-slate-900">
                    Sri Lanka General Community Games
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600">
                    இலங்கை முழுவதும் உள்ள ஆசிரியர்கள் மற்றும் மாணவர்கள் உருவாக்கிப் பகிர்ந்த பொதுக் கல்வி விளையாட்டுகள்.
                  </p>
                </div>
                <span className="text-xs font-semibold text-sky-800 tabular-nums">
                  {communityPublicGames.length} {communityPublicGames.length === 1 ? "game" : "games"}
                </span>
              </div>

              {communityPublicGames.length === 0 ? (
                <div className="bg-sky-50/70 rounded-2xl border border-sky-200 p-6 text-sm text-sky-900">
                  {selectedGrade === "All"
                    ? "இலங்கை பொது சமூக விளையாட்டுகள் இன்னும் சேர்க்கப்படவில்லை — முதலில் நீங்களே ஒன்றை உருவாக்கித் தொடங்குங்கள்!"
                    : `${selectedGrade} தரத்திற்கான பொது சமூக விளையாட்டுகள் இன்னும் இல்லை. "All Grades" தேர்வு செய்து பார்க்கலாம்.`}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {communityPublicGames.map((game) => (
                    <div key={game.id}>
                      <PaidStudentGameCard
                        game={game}
                        accent="sky"
                        sectionLabel={
                          game.ownerRole === "student" ? "Student Community Game" : "Teacher Public Game"
                        }
                        authToken={paidEduToken}
                        onPlay={handleStartGame}
                        onSocialUpdated={handleSocialCountsUpdated}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Fullscreen Sandboxed Solo Game Player Modal with Mandatory Like / Comment / Share */}
      {activeGame && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col">
          <div className="bg-slate-900 border-b border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-white">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                <Gamepad2 size={18} />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm sm:text-base truncate">{activeGame.title}</div>
                <div className="text-xs text-slate-400">
                  {activeGame.grade} · {studentName} · Progress: {liveProgress}%
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-3 bg-slate-800 px-3.5 py-1.5 rounded-xl text-xs font-bold tabular-nums">
                <span className="text-amber-400 flex items-center gap-1">
                  <Trophy size={14} /> {liveScore}
                </span>
                <span className="text-emerald-400">✓ {liveCorrect}</span>
                <span className="text-rose-400">✕ {liveIncorrect}</span>
              </div>

              <GameSocialBar
                game={{
                  id: activeGame.id,
                  gameCode: activeGame.gameCode,
                  title: activeGame.title,
                  grade: activeGame.grade,
                  subject: getGameSubject(activeGame),
                  visibility: activeGame.visibility,
                  likeCount: activeGame.likeCount,
                  commentCount: activeGame.commentCount,
                  shareCount: activeGame.shareCount,
                  viewerHasLiked: activeGame.viewerHasLiked,
                  sharingSuspended: activeGame.moderationStatus === "sharing_suspended",
                }}
                isAuthenticated={Boolean(paidEduToken)}
                authToken={paidEduToken}
                variant="dark"
                onCountsUpdated={handleSocialCountsUpdated}
              />

              <button
                type="button"
                onClick={() => handleStartGame(activeGame)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw size={14} /> Replay
              </button>

              <button
                type="button"
                onClick={() => setActiveGame(null)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <X size={14} /> Close
              </button>
            </div>
          </div>

          <div className="flex-1 p-3 sm:p-5 overflow-hidden flex items-center justify-center relative">
            <div className="w-full h-full max-w-5xl rounded-2xl overflow-hidden border border-slate-800 bg-white shadow-2xl">
              <div key={playKey} className="w-full h-full">
                <SandboxedGamePlayer
                  htmlCode={activeGame.htmlCode}
                  cssCode={activeGame.cssCode}
                  jsCode={activeGame.jsCode}
                  title={activeGame.title}
                  onProgress={handleProgress}
                  onFinish={handleFinish}
                />
              </div>
            </div>

            {completed && (
              <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white rounded-3xl max-w-md w-full p-7 text-center space-y-5 shadow-2xl">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 size={34} />
                  </div>
                  <div>
                    <h3 className="text-2xl font-bold text-slate-900">விளையாட்டு நிறைவடைந்தது!</h3>
                    <p className="text-sm text-slate-500 mt-1">{activeGame.title}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-3 bg-slate-50 rounded-2xl p-4">
                    <div>
                      <div className="text-xs text-slate-500">Score</div>
                      <div className="text-xl font-bold text-indigo-700 tabular-nums">{liveScore}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Correct</div>
                      <div className="text-xl font-bold text-emerald-600 tabular-nums">{liveCorrect}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Wrong</div>
                      <div className="text-xl font-bold text-rose-600 tabular-nums">{liveIncorrect}</div>
                    </div>
                  </div>

                  <div className="pt-1">
                    <GameSocialBar
                      game={{
                        id: activeGame.id,
                        gameCode: activeGame.gameCode,
                        title: activeGame.title,
                        grade: activeGame.grade,
                        subject: getGameSubject(activeGame),
                        visibility: activeGame.visibility,
                        likeCount: activeGame.likeCount,
                        commentCount: activeGame.commentCount,
                        shareCount: activeGame.shareCount,
                        viewerHasLiked: activeGame.viewerHasLiked,
                        sharingSuspended: activeGame.moderationStatus === "sharing_suspended",
                      }}
                      isAuthenticated={Boolean(paidEduToken)}
                      authToken={paidEduToken}
                      variant="play"
                      onCountsUpdated={handleSocialCountsUpdated}
                    />
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => handleStartGame(activeGame)}
                      className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm cursor-pointer inline-flex items-center justify-center gap-1.5"
                    >
                      <Award size={16} /> Play Again
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveGame(null)}
                      className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm cursor-pointer"
                    >
                      Back to Games
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Paid Student Game Creator Modal (Structured 26-Engine Studio + Video Link) */}
      {showCreatorModal && (
        <GameEditorModal
          role="student"
          initialGame={editingGame}
          authToken={paidEduToken}
          hasVerifiedSchool={false}
          defaultGrade={normalizeGrade(studentGrade) === "All" ? "Grade 06" : normalizeGrade(studentGrade)}
          onClose={() => {
            setShowCreatorModal(false);
            setEditingGame(null);
          }}
          onSave={handleSaveStudentGame}
        />
      )}
    </div>
  );
}
