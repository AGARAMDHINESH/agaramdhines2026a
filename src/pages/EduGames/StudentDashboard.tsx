import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpDown,
  Award,
  BookOpen,
  Calculator,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Cpu,
  Edit3,
  FlaskConical,
  Gamepad2,
  Globe,
  Heart,
  History,
  KeyRound,
  Languages,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  School,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  X,
} from "lucide-react";
import {
  AGARAM_PLAY_STORE_URL,
  clearEduGamesSession,
  EDU_GRADES,
  eduApi,
  EduGame,
  EduGameMode,
  EduGameStructuredData,
  EduGameVisibility,
  EduResult,
  EduSchedule,
  getEduGamesSession,
  saveEduGamesSession,
} from "../../lib/eduGamesApi";
import SandboxedGamePlayer, {
  EduGameFinishPayload,
  EduGameProgressPayload,
} from "../../components/eduGames/SandboxedGamePlayer";
import GameSocialBar, { SocialCountPatch } from "../../components/eduGames/GameSocialBar";
import GameEditorModal from "../../components/eduGames/GameEditorModal";

type DashboardView = "discover" | "scheduled" | "history";
type SectionFilter = "all" | "mine" | "school" | "teacher" | "admin";
type SortOption = "popular" | "liked" | "played" | "recent";

interface ActiveSoloPlay {
  mode: "practice" | "scheduled";
  game: EduGame;
  schedule?: EduSchedule;
  ownScore: number;
  ownCorrect: number;
  ownIncorrect: number;
  ownProgress: number;
  timeTakenSec: number;
  completed: boolean;
  playKey: number;
}

interface StudentAccessMeta {
  accountType: "school" | "general";
  hasVerifiedSchool: boolean;
  schoolName: string;
}

const normalizeGradeValue = (raw?: string): string => {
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
  const target = normalizeGradeValue(selectedGrade).toLowerCase();
  const candidates: string[] = [];
  if (Array.isArray(game.grades) && game.grades.length > 0) {
    candidates.push(...game.grades);
  }
  if (game.grade) candidates.push(game.grade);
  if (game.educationLevel) candidates.push(game.educationLevel);
  if (game.gameData?.grade) candidates.push(game.gameData.grade);

  return candidates.some((c) => {
    const norm = normalizeGradeValue(c).toLowerCase();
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
    return { icon: Calculator, gradient: "from-blue-600 via-indigo-600 to-violet-600", tint: "text-blue-700" };
  }
  if (s.includes("sci") || s.includes("bio") || s.includes("chem") || s.includes("phys") || s.includes("விஞ்ஞா")) {
    return { icon: FlaskConical, gradient: "from-emerald-600 via-teal-600 to-cyan-600", tint: "text-emerald-700" };
  }
  if (s.includes("tamil") || s.includes("தமிழ்") || s.includes("eng") || s.includes("sinhala") || s.includes("lang")) {
    return { icon: Languages, gradient: "from-orange-500 via-rose-500 to-pink-600", tint: "text-orange-700" };
  }
  if (s.includes("ict") || s.includes("comp") || s.includes("tech")) {
    return { icon: Cpu, gradient: "from-cyan-600 via-sky-600 to-indigo-600", tint: "text-cyan-700" };
  }
  if (s.includes("hist") || s.includes("geo") || s.includes("வரலா")) {
    return { icon: Compass, gradient: "from-amber-500 via-orange-600 to-red-600", tint: "text-amber-700" };
  }
  return { icon: BookOpen, gradient: "from-indigo-600 via-sky-600 to-teal-500", tint: "text-indigo-700" };
};

const computePopularityScore = (game: EduGame): number => {
  const likes = Number(game.verifiedLikeScore ?? game.likeCount) || 0;
  const plays = Number(game.playCount) || 0;
  const shares = Number(game.shareCount) || 0;
  const createdMs = new Date(game.createdAt || game.updatedAt || Date.now()).getTime();
  const ageDays = Math.max(0, (Date.now() - (Number.isFinite(createdMs) ? createdMs : Date.now())) / 86400000);
  // Fair decay formula: keeps fresh games discoverable alongside high-engagement favorites
  return (likes * 3 + plays + shares * 2 + 1) / Math.pow(ageDays + 2, 1.2);
};

const sortGameList = (list: EduGame[], sortBy: SortOption): EduGame[] => {
  const copy = [...list];
  copy.sort((a, b) => {
    if (sortBy === "liked") {
      const diff =
        (Number(b.verifiedLikeScore ?? b.likeCount) || 0) -
        (Number(a.verifiedLikeScore ?? a.likeCount) || 0);
      if (diff !== 0) return diff;
    } else if (sortBy === "played") {
      const diff = (Number(b.playCount) || 0) - (Number(a.playCount) || 0);
      if (diff !== 0) return diff;
    } else if (sortBy === "popular") {
      const diff = computePopularityScore(b) - computePopularityScore(a);
      if (Math.abs(diff) > 0.0001) return diff;
    }
    return String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""));
  });
  return copy;
};

const formatEngineLabel = (style?: string): string => {
  if (!style) return "Interactive Game";
  return style
    .split("_")
    .map((w) => (w === "3d" ? "3D" : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
};

interface GameCardProps {
  game: EduGame;
  accent: "emerald" | "sky" | "indigo" | "violet";
  sectionLabel: string;
  isOwnGame?: boolean;
  onPlay: (game: EduGame) => void;
  onEdit?: (game: EduGame) => void;
  onDelete?: (game: EduGame) => void;
  onSocialUpdated: (gameId: string, patch: SocialCountPatch) => void;
}

function StudentGameCard({
  game,
  accent,
  sectionLabel,
  isOwnGame = false,
  onPlay,
  onEdit,
  onDelete,
  onSocialUpdated,
}: GameCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const subject = getGameSubject(game);
  const subjectVisual = getSubjectVisual(subject);
  const SubjectIcon = subjectVisual.icon;

  const buttonClass =
    accent === "emerald"
      ? "bg-emerald-600 hover:bg-emerald-700 focus-visible:ring-emerald-500"
      : accent === "sky"
      ? "bg-sky-600 hover:bg-sky-700 focus-visible:ring-sky-500"
      : accent === "violet"
      ? "bg-violet-600 hover:bg-violet-700 focus-visible:ring-violet-500"
      : "bg-indigo-600 hover:bg-indigo-700 focus-visible:ring-indigo-500";

  const labelColor =
    accent === "emerald"
      ? "text-emerald-700"
      : accent === "sky"
      ? "text-sky-700"
      : accent === "violet"
      ? "text-violet-700"
      : "text-indigo-700";

  const creatorLabel =
    game.ownerRole === "admin"
      ? "Agaram Dhines Academy"
      : game.ownerRole === "student"
      ? `${game.ownerName || "Student"} · Student Creator`
      : game.ownerName || game.schoolName || "Teacher";

  const durationMin = Math.max(1, Math.round((game.durationSec || 300) / 60));

  return (
    <article className="group bg-white rounded-2xl border border-slate-200 hover:border-slate-300 shadow-xs hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col">
      {/* Visual Thumbnail / Domain-Authentic Artwork Fallback */}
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
              <span className="font-mono text-xs font-semibold text-white/85 tabular-nums">
                {game.gameCode}
              </span>
            </div>
            <div className="text-white/95 text-xs font-semibold tracking-wide truncate">
              {formatEngineLabel(game.gameStyle)}
            </div>
          </div>
        )}

        <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between text-[11px] font-semibold text-white/95 pointer-events-none">
          <span className="truncate">{game.grade}</span>
          <span className="font-mono tabular-nums shrink-0 ml-2">{durationMin} min</span>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-500">
            <span className={`font-semibold ${labelColor}`}>{sectionLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{subject}</span>
          </div>

          <h3 className="text-base font-bold text-slate-900 leading-snug line-clamp-2">
            {game.title}
          </h3>

          <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
            {game.description || "Interactive educational challenge designed for Sri Lankan school students."}
          </p>
        </div>

        <div className="space-y-3 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="truncate font-medium text-slate-600">{creatorLabel}</span>
            <span className="inline-flex items-center gap-1 shrink-0 tabular-nums" title="Total Plays">
              <Play size={12} className="text-slate-400" />
              {Number(game.playCount) || 0} plays
            </span>
          </div>

          {/* MANDATORY PER-GAME LIKE, COMMENT & SHARE CONTROLS */}
          <GameSocialBar
            game={game}
            isAuthenticated
            variant="card"
            onCountsUpdated={onSocialUpdated}
          />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPlay(game)}
              className={`flex-1 min-h-[44px] py-2.5 px-4 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 cursor-pointer ${buttonClass}`}
            >
              <Play size={16} />
              Play Game
            </button>
            {isOwnGame && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(game)}
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer"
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
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-600 flex items-center justify-center cursor-pointer"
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

export default function StudentDashboard() {
  const navigate = useNavigate();
  const [session, setSession] = useState(() => getEduGamesSession());

  const [games, setGames] = useState<EduGame[]>([]);
  const [schedules, setSchedules] = useState<EduSchedule[]>([]);
  const [myResults, setMyResults] = useState<EduResult[]>([]);
  const [studentAccess, setStudentAccess] = useState<StudentAccessMeta>(() => {
    const hasSchool = Boolean(session?.user?.schoolId);
    return {
      accountType: hasSchool ? "school" : "general",
      hasVerifiedSchool: hasSchool,
      schoolName: session?.user?.schoolName || "",
    };
  });

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionBanner, setActionBanner] = useState("");

  // Join My School (Optional 6-Digit School Code inside Student Dashboard)
  const [joinSchoolCode, setJoinSchoolCode] = useState("");
  const [joiningSchool, setJoiningSchool] = useState(false);
  const [joinSchoolError, setJoinSchoolError] = useState("");
  const [joinSchoolSuccess, setJoinSchoolSuccess] = useState("");

  // Discovery controls
  const [activeView, setActiveView] = useState<DashboardView>("discover");
  const [selectedGrade, setSelectedGrade] = useState<string>(() =>
    normalizeGradeValue(session?.user?.grade || "All")
  );
  const [selectedSubject, setSelectedSubject] = useState<string>("All");
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("popular");
  const [searchQuery, setSearchQuery] = useState("");

  // Solo Game Arena state
  const [activePlay, setActivePlay] = useState<ActiveSoloPlay | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(0);

  // Student Game Creator Modal state
  const [showCreatorModal, setShowCreatorModal] = useState(false);
  const [editingGame, setEditingGame] = useState<EduGame | null>(null);
  const [deletingGameId, setDeletingGameId] = useState<string | null>(null);

  useEffect(() => {
    const current = getEduGamesSession();
    if (!current || current.role !== "student") {
      navigate("/edu-games", { replace: true });
      return;
    }
    loadStudentData();
  }, []);

  const loadStudentData = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [meRes, gRes, scRes, rRes] = await Promise.all([
        eduApi<{ user: any }>("/auth/me").catch(() => null),
        eduApi<{ games: EduGame[]; studentAccess?: StudentAccessMeta }>("/games"),
        eduApi<{ schedules: EduSchedule[] }>("/schedules"),
        eduApi<{ results: EduResult[] }>("/results"),
      ]);

      if (meRes?.user) {
        const current = getEduGamesSession();
        if (current) {
          const updatedSession = { ...current, user: { ...current.user, ...meRes.user } };
          saveEduGamesSession(updatedSession);
          setSession(updatedSession);
        }
      }

      setGames(gRes.games || []);
      setSchedules(scRes.schedules || []);
      setMyResults(rRes.results || []);

      if (gRes.studentAccess) {
        setStudentAccess(gRes.studentAccess);
      } else if (meRes?.user) {
        const hasSchool = Boolean(meRes.user.schoolId);
        setStudentAccess({
          accountType: hasSchool ? "school" : "general",
          hasVerifiedSchool: hasSchool,
          schoolName: meRes.user.schoolName || "",
        });
      }
    } catch (err: any) {
      const msg = String(err?.message || "Failed to load games.");
      if (msg.toLowerCase().includes("unauthorized")) {
        clearEduGamesSession();
        navigate("/edu-games", { replace: true });
        return;
      }
      setLoadError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Countdown timer while playing a solo game
  useEffect(() => {
    if (!activePlay || activePlay.completed) return;
    const endTargetMs = Date.now() + (activePlay.game.durationSec || 300) * 1000;
    const tick = () => {
      const diff = Math.max(0, Math.floor((endTargetMs - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activePlay?.game.id, activePlay?.playKey, activePlay?.completed]);

  const gradeOptions = useMemo(() => {
    const set = new Set<string>(EDU_GRADES as unknown as string[]);
    for (const g of games) {
      if (g.grade) set.add(normalizeGradeValue(g.grade));
      if (Array.isArray(g.grades)) {
        for (const gr of g.grades) {
          if (gr) set.add(normalizeGradeValue(gr));
        }
      }
    }
    return Array.from(set);
  }, [games]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const g of games) {
      if (gameMatchesGrade(g, selectedGrade)) {
        set.add(getGameSubject(g));
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [games, selectedGrade]);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return games.filter((g) => {
      if (!gameMatchesGrade(g, selectedGrade)) return false;
      if (selectedSubject !== "All" && getGameSubject(g) !== selectedSubject) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        (g.gameCode || "").toLowerCase().includes(q) ||
        (g.description || "").toLowerCase().includes(q) ||
        getGameSubject(g).toLowerCase().includes(q) ||
        (g.ownerName || "").toLowerCase().includes(q) ||
        (g.schoolName || "").toLowerCase().includes(q)
      );
    });
  }, [games, selectedGrade, selectedSubject, searchQuery]);

  // Partition into clean discovery sections + My Created Games
  const myCreatedGames = useMemo(() => {
    const uid = session?.user?.id;
    if (!uid) return [];
    const list = filteredGames.filter((g) => String(g.ownerId) === String(uid));
    return sortGameList(list, sortBy);
  }, [filteredGames, session?.user?.id, sortBy]);

  const schoolGames = useMemo(() => {
    if (!studentAccess.hasVerifiedSchool) return [];
    const uid = session?.user?.id;
    const list = filteredGames.filter(
      (g) => g.visibility === "SCHOOL" && String(g.ownerId) !== String(uid)
    );
    return sortGameList(list, sortBy);
  }, [filteredGames, studentAccess.hasVerifiedSchool, session?.user?.id, sortBy]);

  const generalTeacherGames = useMemo(() => {
    const uid = session?.user?.id;
    const list = filteredGames.filter(
      (g) =>
        g.visibility === "PUBLIC" &&
        (g.ownerRole === "teacher" || g.ownerRole === "student") &&
        String(g.ownerId) !== String(uid)
    );
    return sortGameList(list, sortBy);
  }, [filteredGames, session?.user?.id, sortBy]);

  const adminGames = useMemo(() => {
    const list = filteredGames.filter(
      (g) => g.visibility === "PUBLIC" && (g.ownerRole === "admin" || !g.ownerRole)
    );
    return sortGameList(list, sortBy);
  }, [filteredGames, sortBy]);

  const totalVisibleInSections =
    (sectionFilter === "all" || sectionFilter === "mine" ? myCreatedGames.length : 0) +
    (sectionFilter === "all" || sectionFilter === "school" ? schoolGames.length : 0) +
    (sectionFilter === "all" || sectionFilter === "teacher" ? generalTeacherGames.length : 0) +
    (sectionFilter === "all" || sectionFilter === "admin" ? adminGames.length : 0);

  const bestScore = useMemo(() => {
    return myResults.reduce((max, r) => Math.max(max, Number(r.score) || 0), 0);
  }, [myResults]);

  const handleStartSoloGame = (game: EduGame, schedule?: EduSchedule) => {
    setActionBanner("");
    if (schedule) {
      const now = Date.now();
      if (now < new Date(schedule.startTime).getTime()) {
        setActionBanner("இந்த விளையாட்டு இன்னும் தொடங்கவில்லை (Scheduled window not open yet).");
        return;
      }
      if (now > new Date(schedule.endTime).getTime()) {
        setActionBanner("இந்த திட்டமிட்ட விளையாட்டுக்கான நேரம் முடிந்துவிட்டது (Scheduled window closed).");
        return;
      }
    }

    setActivePlay({
      mode: schedule ? "scheduled" : "practice",
      game,
      schedule,
      ownScore: 0,
      ownCorrect: 0,
      ownIncorrect: 0,
      ownProgress: 0,
      timeTakenSec: 0,
      completed: false,
      playKey: Date.now(),
    });
  };

  const handleReplayActiveGame = () => {
    if (!activePlay) return;
    setActivePlay({
      ...activePlay,
      ownScore: 0,
      ownCorrect: 0,
      ownIncorrect: 0,
      ownProgress: 0,
      timeTakenSec: 0,
      completed: false,
      playKey: Date.now(),
    });
  };

  const handleGameProgress = (payload: EduGameProgressPayload) => {
    setActivePlay((prev) =>
      prev
        ? {
            ...prev,
            ownScore: payload.score,
            ownCorrect: payload.correctAnswers,
            ownIncorrect: payload.incorrectAnswers,
            ownProgress: payload.progressPct,
          }
        : null
    );
  };

  const handleGameFinish = async (payload: EduGameFinishPayload) => {
    if (!activePlay || activePlay.completed) return;
    setActivePlay((prev) =>
      prev
        ? {
            ...prev,
            ownScore: payload.score,
            ownCorrect: payload.correctAnswers,
            ownIncorrect: payload.incorrectAnswers,
            ownProgress: 100,
            timeTakenSec: payload.timeTakenSec,
            completed: true,
          }
        : null
    );

    try {
      await eduApi("/results", {
        method: "POST",
        body: {
          gameId: activePlay.game.id,
          scheduleId: activePlay.schedule?.id || "",
          mode: activePlay.mode,
          score: payload.score,
          correctAnswers: payload.correctAnswers,
          incorrectAnswers: payload.incorrectAnswers,
          timeTakenSec: payload.timeTakenSec,
        },
      });
      loadStudentData();
    } catch {
      // Score shown in completion summary even if network retries later
    }
  };

  const handleSocialCountsUpdated = (gameId: string, patch: SocialCountPatch) => {
    setGames((prev) =>
      prev.map((g) => (g.id === gameId ? { ...g, ...patch } : g))
    );
    setActivePlay((prev) =>
      prev && prev.game.id === gameId
        ? { ...prev, game: { ...prev.game, ...patch } }
        : prev
    );
  };

  const handleJoinSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinSchoolError("");
    setJoinSchoolSuccess("");
    const clean = joinSchoolCode.replace(/\D/g, "").slice(0, 6);
    if (clean.length !== 6) {
      setJoinSchoolError("சரியான 6-இலக்க School Code-ஐ உள்ளிடவும்.");
      return;
    }
    setJoiningSchool(true);
    try {
      const res = await eduApi<{
        token: string;
        user: any;
        school: any;
        message?: string;
      }>("/student/join-school", {
        method: "POST",
        body: { schoolCode: clean },
      });
      const updatedSession = {
        token: res.token,
        role: "student" as const,
        user: res.user,
      };
      saveEduGamesSession(updatedSession);
      setSession(updatedSession);
      setJoinSchoolCode("");
      setJoinSchoolSuccess(
        res.message || `"${res.user?.schoolName || "My School"}" பாடசாலையில் வெற்றிகரமாக இணைந்தீர்கள்!`
      );
      await loadStudentData();
    } catch (err: any) {
      setJoinSchoolError(err?.message || "பாடசாலையை இணைக்க முடியவில்லை.");
    } finally {
      setJoiningSchool(false);
    }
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
    if (payload.id) {
      await eduApi(`/games/${encodeURIComponent(payload.id)}`, {
        method: "PUT",
        body: payload,
      });
      setActionBanner("உங்கள் விளையாட்டு வெற்றிகரமாகப் புதுப்பிக்கப்பட்டது!");
    } else {
      await eduApi("/games", {
        method: "POST",
        body: payload,
      });
      setActionBanner("புதிய கல்வி விளையாட்டு வெற்றிகரமாக உருவாக்கப்பட்டது! கீழே விளையாடிப் பகிரலாம்.");
    }
    setEditingGame(null);
    await loadStudentData();
  };

  const handleDeleteOwnGame = async (game: EduGame) => {
    if (deletingGameId) return;
    setDeletingGameId(game.id);
    try {
      await eduApi(`/games/${encodeURIComponent(game.id)}`, { method: "DELETE" });
      setGames((prev) => prev.filter((g) => g.id !== game.id));
      setActionBanner(`"${game.title}" விளையாட்டு நீக்கப்பட்டது.`);
    } catch (err: any) {
      setActionBanner(err?.message || "விளையாட்டை நீக்க முடியவில்லை.");
    } finally {
      setDeletingGameId(null);
    }
  };

  const handleResetFilters = () => {
    setSelectedGrade("All");
    setSelectedSubject("All");
    setSectionFilter("all");
    setSearchQuery("");
  };

  const handleLogout = () => {
    clearEduGamesSession();
    navigate("/edu-games", { replace: true });
  };

  if (!session || session.role !== "student") return null;

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveView("discover")}
            className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0"
          >
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Gamepad2 size={20} />
            </div>
            <span className="font-bold text-slate-900 text-sm sm:text-base tracking-tight whitespace-nowrap">
              AGARAM DHINES EDU GAMES
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600">
            <button
              type="button"
              onClick={() => setActiveView("discover")}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === "discover"
                  ? "text-indigo-700 underline underline-offset-8 decoration-2"
                  : "hover:text-slate-900"
              }`}
            >
              Discover Games
            </button>
            <button
              type="button"
              onClick={() => setActiveView("scheduled")}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === "scheduled"
                  ? "text-indigo-700 underline underline-offset-8 decoration-2"
                  : "hover:text-slate-900"
              }`}
            >
              Scheduled ({schedules.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveView("history")}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeView === "history"
                  ? "text-indigo-700 underline underline-offset-8 decoration-2"
                  : "hover:text-slate-900"
              }`}
            >
              My Scores ({myResults.length})
            </button>
            <a
              href={AGARAM_PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="py-1 whitespace-nowrap shrink-0 hover:text-indigo-700 transition-colors inline-flex items-center gap-1.5"
            >
              <Smartphone size={15} /> Install App
            </a>
          </nav>

          {/* Zone 3: Single Primary Header Action */}
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <LogOut size={15} /> Logout
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {/* Vibrant Student Welcome Hero Banner */}
        <section className="rounded-3xl bg-gradient-to-br from-indigo-700 via-blue-700 to-cyan-600 text-white p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-semibold text-sky-100">
                <span>
                  {studentAccess.hasVerifiedSchool
                    ? "Verified School Student"
                    : "General Student · Sri Lanka"}
                </span>
                <span aria-hidden="true">·</span>
                <span>{session.user.grade || "Grade 06"}</span>
                {studentAccess.hasVerifiedSchool && studentAccess.schoolName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-white">
                      <School size={14} /> {studentAccess.schoolName}
                    </span>
                  </>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                வணக்கம், {session.user.studentName || session.user.username}!
              </h1>

              <p className="text-sm text-sky-100 leading-relaxed">
                {studentAccess.hasVerifiedSchool
                  ? "உங்கள் பாடசாலை விளையாட்டுகள், இலங்கை ஆசிரியர்கள் மற்றும் மாணவர்களின் பொது விளையாட்டுகள், அகரம் தினேஸ் அகாடமி விளையாட்டுகளை விளையாடுங்கள் — உங்கள் சொந்தக் கல்வி விளையாட்டுகளையும் உருவாக்குங்கள்!"
                  : "இலங்கை முழுவதும் உள்ள ஆசிரியர்கள், மாணவர்கள் மற்றும் அகரம் தினேஸ் அகாடமி உருவாக்கிய கல்வி விளையாட்டுகளை விளையாடுங்கள் — உங்கள் சொந்தக் கல்வி விளையாட்டுகளையும் உருவாக்குங்கள்!"}
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setEditingGame(null);
                    setShowCreatorModal(true);
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  <Plus size={18} /> Create Game (விளையாட்டு உருவாக்கு)
                </button>
              </div>
            </div>

            {/* Clean Tabular Metrics */}
            <div className="grid grid-cols-3 gap-4 sm:gap-6 bg-white/10 backdrop-blur-xs rounded-2xl px-5 py-4 border border-white/15 shrink-0">
              <div>
                <div className="text-xs text-sky-100">Available</div>
                <div className="text-2xl font-bold tabular-nums mt-0.5">{games.length}</div>
              </div>
              <div>
                <div className="text-xs text-sky-100">Played</div>
                <div className="text-2xl font-bold text-amber-300 tabular-nums mt-0.5">
                  {myResults.length}
                </div>
              </div>
              <div>
                <div className="text-xs text-sky-100">Best Score</div>
                <div className="text-2xl font-bold text-emerald-300 tabular-nums mt-0.5">
                  {bestScore}
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Quick View Switcher */}
          <div className="mt-5 pt-4 border-t border-white/15 flex md:hidden items-center gap-2 overflow-x-auto pb-0.5">
            {(
              [
                ["discover", "Discover"],
                ["scheduled", `Scheduled (${schedules.length})`],
                ["history", `My Scores (${myResults.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveView(id)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeView === id
                    ? "bg-white text-indigo-700"
                    : "bg-white/10 text-white hover:bg-white/20"
                }`}
              >
                {label}
              </button>
            ))}
            <a
              href={AGARAM_PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 bg-amber-400 text-slate-950 inline-flex items-center gap-1.5"
            >
              <Smartphone size={14} /> Install App
            </a>
          </div>
        </section>

        {/* Error & Action Banners */}
        {loadError && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-rose-800">
            <span className="font-semibold">{loadError}</span>
            <button
              type="button"
              onClick={loadStudentData}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={14} /> Retry
            </button>
          </div>
        )}

        {actionBanner && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm font-semibold text-amber-900 flex items-center justify-between gap-3">
            <span>{actionBanner}</span>
            <button
              type="button"
              onClick={() => setActionBanner("")}
              className="p-1.5 rounded-lg hover:bg-amber-100 cursor-pointer"
              aria-label="Dismiss notice"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* VIEW 1: DISCOVER GAMES (Grade-Based 3-Section Discovery) */}
        {activeView === "discover" && (
          <div className="space-y-8">
            {/* Grade Selector + Search + Subject + Sort Controls */}
            <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
              {/* Step 1: Grade Selection */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-800">
                    1. உங்கள் தரத்தைத் தேர்ந்தெடுக்கவும் (Select Grade)
                  </h2>
                  <button
                    type="button"
                    onClick={loadStudentData}
                    className="text-xs font-semibold text-indigo-700 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
                  </button>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGrade("All");
                      setSelectedSubject("All");
                    }}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedGrade === "All"
                        ? "bg-slate-900 text-white shadow-xs"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    All Grades
                  </button>
                  {gradeOptions.map((grade) => (
                    <button
                      key={grade}
                      type="button"
                      onClick={() => {
                        setSelectedGrade(grade);
                        setSelectedSubject("All");
                      }}
                      className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        selectedGrade === grade
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {grade}
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 2: Search, Sort & Section Switcher */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-slate-100">
                <div className="relative md:col-span-6">
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="விளையாட்டுப் பெயர், பாடம் அல்லது Game Code தேடவும் (e.g., AG7429)..."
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

                <div className="md:col-span-3">
                  <div className="relative">
                    <ArrowUpDown size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <select
                      aria-label="Sort games"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortOption)}
                      className="w-full min-h-[44px] pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="popular">Sort: Popular</option>
                      <option value="recent">Sort: Recently Added</option>
                      <option value="played">Sort: Most Played</option>
                      <option value="liked">Sort: Most Liked</option>
                    </select>
                  </div>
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

              {/* Section Focus Filter Buttons */}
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
                  All Sections ({myCreatedGames.length + schoolGames.length + generalTeacherGames.length + adminGames.length})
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
                {studentAccess.hasVerifiedSchool && (
                  <button
                    type="button"
                    onClick={() => setSectionFilter("school")}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      sectionFilter === "school"
                        ? "bg-emerald-600 text-white"
                        : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    }`}
                  >
                    My School Only ({schoolGames.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSectionFilter("teacher")}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    sectionFilter === "teacher"
                      ? "bg-sky-600 text-white"
                      : "bg-sky-50 text-sky-800 hover:bg-sky-100"
                  }`}
                >
                  General Community ({generalTeacherGames.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSectionFilter("admin")}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    sectionFilter === "admin"
                      ? "bg-indigo-600 text-white"
                      : "bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
                  }`}
                >
                  Admin Games ({adminGames.length})
                </button>
              </div>
            </section>

            {/* LOADING SKELETONS */}
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[1, 2, 3, 4, 5, 6].map((idx) => (
                  <div
                    key={idx}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden animate-pulse"
                  >
                    <div className="h-40 bg-slate-200" />
                    <div className="p-5 space-y-3">
                      <div className="h-3 w-1/2 bg-slate-200 rounded" />
                      <div className="h-5 w-4/5 bg-slate-200 rounded" />
                      <div className="h-3 w-full bg-slate-100 rounded" />
                      <div className="h-11 w-full bg-slate-200 rounded-xl mt-4" />
                    </div>
                  </div>
                ))}
              </div>
            ) : totalVisibleInSections === 0 ? (
              /* GLOBAL EMPTY STATE */
              <section className="bg-white rounded-3xl border border-slate-200 p-10 sm:p-14 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                  <Sparkles size={26} />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  இந்தத் தேடலில் விளையாட்டுகள் இல்லை (No matching games found)
                </h3>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  வேறு தரம் (Grade) அல்லது All Grades தேர்ந்தெடுத்துப் பாருங்கள், அல்லது தேடல் சொல்லை நீக்குங்கள்.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <RotateCcw size={15} /> Show All Grades &amp; Games
                  </button>
                </div>
              </section>
            ) : (
              <div className="space-y-10">
                {/* =========================================================
                    MY CREATED GAMES (Student Game Creator Section)
                   ========================================================= */}
                {myCreatedGames.length > 0 &&
                  (sectionFilter === "all" || sectionFilter === "mine") && (
                    <section className="space-y-4">
                      <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-violet-200">
                        <div className="space-y-1">
                          <div className="text-xs font-bold text-violet-700 inline-flex items-center gap-1.5">
                            <UserCheck size={15} /> Student Creator Studio
                          </div>
                          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                            My Created Games (நான் உருவாக்கிய விளையாட்டுகள்)
                          </h2>
                          <p className="text-xs sm:text-sm text-slate-600">
                            நீங்கள் உருவாக்கிய கல்வி விளையாட்டுகள் — திருத்தலாம், விளையாடலாம் மற்றும் நண்பர்களுடன் பகிரலாம்.
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-violet-800 tabular-nums">
                          {myCreatedGames.length} {myCreatedGames.length === 1 ? "game" : "games"}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        {myCreatedGames.map((game) => (
                          <div key={game.id}>
                            <StudentGameCard
                              game={game}
                              accent="violet"
                              sectionLabel={
                                game.status === "draft"
                                  ? "My Draft Game"
                                  : game.visibility === "SCHOOL"
                                  ? "My School Game"
                                  : "My Created Game"
                              }
                              isOwnGame
                              onPlay={(g) => handleStartSoloGame(g)}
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

                {/* =========================================================
                    SECTION 1 — MY SCHOOL ONLY (Always First for School Users)
                   ========================================================= */}
                {studentAccess.hasVerifiedSchool &&
                  (sectionFilter === "all" || sectionFilter === "school") && (
                    <section className="space-y-4">
                      <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-emerald-200">
                        <div className="space-y-1">
                          <div className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1.5">
                            <School size={15} /> Section 01 · Verified School Access
                          </div>
                          <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                            My School Only — {studentAccess.schoolName}
                          </h2>
                          <p className="text-xs sm:text-sm text-slate-600">
                            உங்கள் பாடசாலை ஆசிரியர்களால் உங்கள் பாடசாலை மாணவர்களுக்கென உருவாக்கப்பட்ட விளையாட்டுகள்.
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-emerald-800 tabular-nums">
                          {schoolGames.length} {schoolGames.length === 1 ? "game" : "games"}
                        </span>
                      </div>

                      {schoolGames.length === 0 ? (
                        <div className="bg-emerald-50/60 rounded-2xl border border-emerald-200 p-6 text-sm text-emerald-900">
                          {selectedGrade === "All"
                            ? "உங்கள் பாடசாலை ஆசிரியர் இன்னும் பாடசாலை விளையாட்டுகளை வெளியிடவில்லை."
                            : `${selectedGrade} தரத்திற்கான பாடசாலை விளையாட்டுகள் இன்னும் இல்லை. "All Grades" தேர்வு செய்து பார்க்கலாம்.`}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                          {schoolGames.map((game) => (
                            <div key={game.id}>
                              <StudentGameCard
                                game={game}
                                accent="emerald"
                                sectionLabel="My School Only"
                                onPlay={(g) => handleStartSoloGame(g)}
                                onSocialUpdated={handleSocialCountsUpdated}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                {joinSchoolSuccess && (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-5 py-3.5 text-sm font-semibold text-emerald-900 flex items-center justify-between gap-3">
                    <span>{joinSchoolSuccess}</span>
                    <button
                      type="button"
                      onClick={() => setJoinSchoolSuccess("")}
                      className="p-1 rounded-lg hover:bg-emerald-100 cursor-pointer"
                      aria-label="Dismiss success notice"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}

                {/* JOIN MY SCHOOL CARD (For General Students — Optional 6-Digit School Code Inside Dashboard) */}
                {!studentAccess.hasVerifiedSchool && sectionFilter === "all" && (
                  <section className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-3 max-w-xl">
                        <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                          <School size={20} />
                        </div>
                        <div className="space-y-1">
                          <h2 className="text-base font-bold text-slate-900">
                            My School இணைப்பு — 6-இலக்க School Code உள்ளிடவும் (Optional)
                          </h2>
                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                            உங்கள் பாடசாலை ஆசிரியர் 6-இலக்க School Code கொடுத்திருந்தால் இங்கே உள்ளிட்டு உங்கள் பாடசாலையின் <strong>My School Only</strong> விளையாட்டுகளைத் திறந்துகொள்ளலாம். இல்லையென்றால் கீழேயுள்ள General &amp; Admin விளையாட்டுகளைத் தொடர்ந்து இலவசமாக விளையாடலாம்.
                          </p>
                        </div>
                      </div>

                      <form
                        onSubmit={handleJoinSchool}
                        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0"
                      >
                        <div className="relative">
                          <KeyRound
                            size={15}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                          />
                          <input
                            type="text"
                            maxLength={6}
                            inputMode="numeric"
                            value={joinSchoolCode}
                            onChange={(e) => {
                              setJoinSchoolCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                              setJoinSchoolError("");
                            }}
                            placeholder="6-Digit Code"
                            aria-label="6-Digit School Code"
                            className="w-full sm:w-44 min-h-[44px] pl-10 pr-3 py-2 rounded-xl border border-emerald-300 bg-white text-sm font-mono tracking-widest text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={joiningSchool || joinSchoolCode.length !== 6}
                          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors"
                        >
                          {joiningSchool ? "Connecting..." : "Join My School"}
                        </button>
                      </form>
                    </div>

                    {joinSchoolError && (
                      <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-800">
                        {joinSchoolError}
                      </div>
                    )}
                  </section>
                )}

                {/* =========================================================
                    SECTION 2 — GENERAL COMMUNITY GAMES (Teachers & Students Across Sri Lanka)
                   ========================================================= */}
                {(sectionFilter === "all" || sectionFilter === "teacher") && (
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-sky-200">
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-sky-700 inline-flex items-center gap-1.5">
                          <Globe size={15} /> {studentAccess.hasVerifiedSchool ? "Section 02" : "Section 01"} · Sri Lanka General Community
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                          General Community Games (Teachers &amp; Students)
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-600">
                          இலங்கை முழுவதும் உள்ள ஆசிரியர்கள் மற்றும் மாணவர்கள் பொதுவாக உருவாக்கி வெளியிட்ட கல்வி விளையாட்டுகள்.
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-sky-800 tabular-nums">
                        {generalTeacherGames.length} {generalTeacherGames.length === 1 ? "game" : "games"}
                      </span>
                    </div>

                    {generalTeacherGames.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-600">
                        {selectedGrade === "All"
                          ? "பொது சமூக விளையாட்டுகள் விரைவில் சேர்க்கப்படும் — முதலில் நீங்களே ஒன்றை உருவாக்கித் தொடங்குங்கள்!"
                          : `${selectedGrade} தரத்திற்கான பொது சமூக விளையாட்டுகள் இன்னும் இல்லை.`}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        {generalTeacherGames.map((game) => (
                          <div key={game.id}>
                            <StudentGameCard
                              game={game}
                              accent="sky"
                              sectionLabel={
                                game.ownerRole === "student" ? "Student Creator" : "General Teacher"
                              }
                              onPlay={(g) => handleStartSoloGame(g)}
                              onSocialUpdated={handleSocialCountsUpdated}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* =========================================================
                    SECTION 3 — ADMIN GAMES (Official Agaram Dhines Academy)
                   ========================================================= */}
                {(sectionFilter === "all" || sectionFilter === "admin") && (
                  <section className="space-y-4">
                    <div className="flex flex-wrap items-end justify-between gap-3 pb-3 border-b border-indigo-200">
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-indigo-700 inline-flex items-center gap-1.5">
                          <ShieldCheck size={15} /> {studentAccess.hasVerifiedSchool ? "Section 03" : "Section 02"} · Official Academy Collection
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                          Admin Games — Agaram Dhines Academy
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-600">
                          அகரம் தினேஸ் ஆன்லைன் அகாடமியின் அதிகாரப்பூர்வத் தமிழ் மற்றும் பாடத்திட்டக் கல்வி விளையாட்டுகள்.
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-indigo-800 tabular-nums">
                        {adminGames.length} {adminGames.length === 1 ? "game" : "games"}
                      </span>
                    </div>

                    {adminGames.length === 0 ? (
                      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-600">
                        {selectedGrade === "All"
                          ? "அதிகாரப்பூர்வ அகாடமி விளையாட்டுகள் எதுவும் இப்போது இல்லை."
                          : `${selectedGrade} தரத்திற்கான அகாடமி விளையாட்டுகள் எதுவும் இல்லை. "All Grades" தேர்வு செய்து பார்க்கலாம்.`}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                        {adminGames.map((game) => (
                          <div key={game.id}>
                            <StudentGameCard
                              game={game}
                              accent="indigo"
                              sectionLabel="Official Admin Game"
                              onPlay={(g) => handleStartSoloGame(g)}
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
          </div>
        )}

        {/* VIEW 2: SCHEDULED SOLO GAMES */}
        {activeView === "scheduled" && (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                  <Calendar size={20} className="text-amber-600" /> Scheduled Individual Games
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  ஆசிரியர் அல்லது அகாடமி நிர்ணயித்த நேரத்திற்குள் விளையாடும் கல்விப் போட்டிகள்.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView("discover")}
                className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
              >
                Back to Discover
              </button>
            </div>

            {schedules.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-sm text-slate-500">
                தற்போது திட்டமிட்ட விளையாட்டுகள் எதுவும் இல்லை (No scheduled games available right now).
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {schedules.map((sc) => {
                  const gameObj = games.find((g) => g.id === sc.gameId);
                  const now = Date.now();
                  const startMs = new Date(sc.startTime).getTime();
                  const endMs = new Date(sc.endTime).getTime();
                  const isOpen = now >= startMs && now <= endMs;
                  const statusText = now < startMs ? "Upcoming" : now > endMs ? "Closed" : "Open Now";

                  return (
                    <div
                      key={sc.id}
                      className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-amber-700 flex items-center gap-1.5">
                          <Calendar size={14} /> {statusText} · {sc.grade}
                        </div>
                        <h3 className="text-base font-bold text-slate-900">{sc.gameTitle}</h3>
                        <p className="text-xs text-slate-500 leading-relaxed">
                          {new Date(sc.startTime).toLocaleString()} – {new Date(sc.endTime).toLocaleString()}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!gameObj || !isOpen}
                        onClick={() => gameObj && handleStartSoloGame(gameObj, sc)}
                        className="w-full min-h-[44px] py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-bold transition-colors cursor-pointer"
                      >
                        {isOpen ? "Play Scheduled Game" : statusText}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* VIEW 3: MY PERSONAL SCORES & HISTORY */}
        {activeView === "history" && (
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <History size={18} className="text-indigo-600" /> My Personal Scores &amp; History
              </h2>
              <button
                type="button"
                onClick={() => setActiveView("discover")}
                className="text-xs font-bold text-indigo-700 hover:underline cursor-pointer"
              >
                Discover More Games
              </button>
            </div>
            {myResults.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-3">
                <Trophy size={32} className="mx-auto text-slate-300" />
                <p className="text-sm text-slate-600">
                  நீங்கள் இன்னும் எந்த விளையாட்டையும் முடிக்கவில்லை. ஒரு விளையாட்டைத் தொடங்கி உங்கள் மதிப்பெண்ணைப் பதிவு செய்யுங்கள்!
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 text-xs font-bold border-b border-slate-200">
                      <th className="px-4 py-3">Game</th>
                      <th className="px-4 py-3">Mode</th>
                      <th className="px-4 py-3 text-center">Score</th>
                      <th className="px-4 py-3 text-center">Correct / Wrong</th>
                      <th className="px-4 py-3 text-center">Time</th>
                      <th className="px-4 py-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {myResults.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-slate-900">{r.gameTitle}</td>
                        <td className="px-4 py-3 text-xs capitalize text-slate-600">{r.mode}</td>
                        <td className="px-4 py-3 text-center font-bold text-indigo-700 tabular-nums">
                          {r.score}
                        </td>
                        <td className="px-4 py-3 text-center tabular-nums">
                          <span className="text-emerald-700 font-semibold">{r.correctAnswers}</span> /{" "}
                          <span className="text-rose-600 font-semibold">{r.incorrectAnswers}</span>
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-xs tabular-nums">
                          {r.timeTakenSec}s
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-slate-500 tabular-nums">
                          {new Date(r.submittedAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {/* FULLSCREEN SOLO GAME ARENA (Preserves Protected SandboxedGamePlayer & All 26 Engines) */}
      {activePlay && (
        <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col">
          {/* Arena Header */}
          <div className="px-4 sm:px-6 py-3 bg-slate-900 border-b border-slate-800 text-white flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-slate-400 flex items-center gap-2">
                <span>{activePlay.mode === "scheduled" ? "Scheduled Solo Game" : "Solo Practice"}</span>
                <span aria-hidden="true">·</span>
                <span>{activePlay.game.grade}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{activePlay.game.gameCode}</span>
              </div>
              <h2 className="text-sm sm:text-base font-bold truncate">{activePlay.game.title}</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
              <GameSocialBar
                game={activePlay.game}
                isAuthenticated
                variant="dark"
                onCountsUpdated={handleSocialCountsUpdated}
              />

              <div className="px-3 py-1.5 rounded-xl bg-slate-800 font-mono font-bold tabular-nums flex items-center gap-1.5">
                <Clock size={14} className="text-emerald-400" />
                {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
              </div>

              <div className="px-3 py-1.5 rounded-xl bg-slate-800 font-bold tabular-nums">
                Score: <span className="text-emerald-400">{activePlay.ownScore}</span>
              </div>

              <button
                type="button"
                onClick={() => setActivePlay(null)}
                className="min-h-[40px] min-w-[40px] p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
                aria-label="Exit game"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="h-1.5 bg-slate-900">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${Math.min(100, activePlay.ownProgress)}%` }}
            />
          </div>

          {/* Sandboxed Stage or Completion Summary */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-5 flex flex-col items-center justify-center">
            {activePlay.completed ? (
              <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-3xl p-6 sm:p-8 text-center text-white space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 size={30} />
                </div>
                <div>
                  <h3 className="text-xl font-bold">விளையாட்டு நிறைவடைந்தது!</h3>
                  <p className="text-xs text-slate-300 mt-1">
                    Your score has been securely saved to your account.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-left">
                  <div className="bg-slate-800 rounded-2xl p-3.5">
                    <div className="text-[11px] text-slate-400">Your Final Score</div>
                    <div className="text-2xl font-bold text-emerald-400 tabular-nums mt-0.5">
                      {activePlay.ownScore}
                    </div>
                  </div>
                  <div className="bg-slate-800 rounded-2xl p-3.5">
                    <div className="text-[11px] text-slate-400">Accuracy</div>
                    <div className="text-xl font-bold text-sky-300 tabular-nums mt-0.5">
                      {activePlay.ownCorrect} / {activePlay.ownCorrect + activePlay.ownIncorrect}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-2 text-xs text-slate-300 tabular-nums">
                  <Award size={14} className="text-amber-400" />
                  Completed in {activePlay.timeTakenSec || 1}s
                </div>

                <div className="pt-2 border-t border-slate-800 flex justify-center">
                  <GameSocialBar
                    game={activePlay.game}
                    isAuthenticated
                    variant="dark"
                    onCountsUpdated={handleSocialCountsUpdated}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={handleReplayActiveGame}
                    className="min-h-[44px] py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw size={15} /> Play Again
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePlay(null)}
                    className="min-h-[44px] py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm cursor-pointer"
                  >
                    Back to Dashboard
                  </button>
                </div>
              </div>
            ) : (
              <div key={activePlay.playKey} className="w-full max-w-5xl flex-1 flex flex-col">
                <SandboxedGamePlayer
                  title={activePlay.game.title}
                  htmlCode={activePlay.game.htmlCode}
                  cssCode={activePlay.game.cssCode}
                  jsCode={activePlay.game.jsCode}
                  onProgress={handleGameProgress}
                  onFinish={handleGameFinish}
                  className="w-full flex-1 min-h-[500px]"
                />
              </div>
            )}
          </div>
        </div>
      )}
      {/* STUDENT GAME CREATOR MODAL (Safe Structured 26-Engine Studio + Video Link) */}
      {showCreatorModal && (
        <GameEditorModal
          role="student"
          initialGame={editingGame}
          hasVerifiedSchool={studentAccess.hasVerifiedSchool}
          defaultGrade={session.user.grade || "Grade 06"}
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
