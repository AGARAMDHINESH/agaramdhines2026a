import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Gamepad2,
  Globe,
  Lock,
  LogIn,
  MessageCircle,
  Play,
  RotateCcw,
  School,
  Smartphone,
  UserCheck,
} from "lucide-react";
import {
  AGARAM_PLAY_STORE_URL,
  eduApi,
  EduPublicGamePreview,
  getEduGamesSession,
} from "../../lib/eduGamesApi";
import SandboxedGamePlayer, {
  EduGameFinishPayload,
  EduGameProgressPayload,
} from "../../components/eduGames/SandboxedGamePlayer";
import GameSocialBar, {
  GameCommentsPanel,
  SocialCountPatch,
} from "../../components/eduGames/GameSocialBar";

interface PlayablePayload {
  id: string;
  title: string;
  htmlCode: string;
  cssCode: string;
  jsCode: string;
  durationSec: number;
  grade: string;
  gameCode: string;
}

export default function SharedGamePlayPage() {
  const { gameCode = "" } = useParams<{ gameCode: string }>();
  const navigate = useNavigate();
  const commentsRef = useRef<HTMLDivElement | null>(null);

  const session = getEduGamesSession();
  const isAuthenticated = Boolean(session?.token);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [accessRequired, setAccessRequired] = useState<string | null>(null);
  const [preview, setPreview] = useState<EduPublicGamePreview | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  // Active play state
  const [startingPlay, setStartingPlay] = useState(false);
  const [playable, setPlayable] = useState<PlayablePayload | null>(null);
  const [playKey, setPlayKey] = useState(0);
  const [score, setScore] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [incorrect, setIncorrect] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [timeTakenSec, setTimeTakenSec] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [scoreSaved, setScoreSaved] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);

  // Optional PWA install prompt fallback
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  const loadPreview = async () => {
    if (!gameCode.trim()) {
      setErrorMsg("சரியான விளையாட்டு இணைப்பு இல்லை (Invalid game link).");
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg("");
    setAccessRequired(null);
    try {
      const res = await eduApi<{
        visibility: string;
        accessRequired: string | null;
        game: EduPublicGamePreview | null;
      }>(`/public/games/${encodeURIComponent(gameCode.trim())}`, {
        skipAuth: !isAuthenticated,
      });

      if (res.accessRequired) {
        setAccessRequired(res.accessRequired);
        setPreview(null);
      } else if (res.game) {
        setPreview(res.game);
        document.title = `${res.game.title} — AGARAM DHINES EDU GAMES`;
      } else {
        setErrorMsg("இந்த விளையாட்டு கிடைக்கவில்லை (Game not found).");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "விளையாட்டை ஏற்ற முடியவில்லை.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPlayable(null);
    setCompleted(false);
    loadPreview();
  }, [gameCode]);

  useEffect(() => {
    if (!playable || completed) return;
    const endMs = Date.now() + (playable.durationSec || 300) * 1000;
    const tick = () => {
      setRemainingSec(Math.max(0, Math.floor((endMs - Date.now()) / 1000)));
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [playable?.id, playKey, completed]);

  const handleRedirectToLogin = () => {
    const target = `/edu-games/play/${encodeURIComponent(gameCode)}`;
    navigate(`/edu-games?next=${encodeURIComponent(target)}`);
  };

  const handleStartPlay = async () => {
    if (!preview) return;
    setStartingPlay(true);
    setErrorMsg("");
    try {
      const res = await eduApi<{ isGuest: boolean; game: PlayablePayload }>(
        `/games/${encodeURIComponent(preview.gameCode || preview.id)}/play`,
        { skipAuth: !isAuthenticated }
      );
      setPlayable(res.game);
      setPlayKey(Date.now());
      setScore(0);
      setCorrect(0);
      setIncorrect(0);
      setProgressPct(0);
      setTimeTakenSec(0);
      setCompleted(false);
      setScoreSaved(false);
    } catch (err: any) {
      setErrorMsg(err?.message || "விளையாட்டைத் தொடங்க முடியவில்லை.");
    } finally {
      setStartingPlay(false);
    }
  };

  const handleReplay = () => {
    setPlayKey(Date.now());
    setScore(0);
    setCorrect(0);
    setIncorrect(0);
    setProgressPct(0);
    setTimeTakenSec(0);
    setCompleted(false);
    setScoreSaved(false);
  };

  const handleProgress = (payload: EduGameProgressPayload) => {
    setScore(payload.score);
    setCorrect(payload.correctAnswers);
    setIncorrect(payload.incorrectAnswers);
    setProgressPct(payload.progressPct);
  };

  const handleFinish = async (payload: EduGameFinishPayload) => {
    if (completed) return;
    setScore(payload.score);
    setCorrect(payload.correctAnswers);
    setIncorrect(payload.incorrectAnswers);
    setProgressPct(100);
    setTimeTakenSec(payload.timeTakenSec);
    setCompleted(true);

    if (isAuthenticated && session?.role === "student" && playable) {
      try {
        await eduApi("/results", {
          method: "POST",
          body: {
            gameId: playable.id,
            mode: "practice",
            score: payload.score,
            correctAnswers: payload.correctAnswers,
            incorrectAnswers: payload.incorrectAnswers,
            timeTakenSec: payload.timeTakenSec,
          },
        });
        setScoreSaved(true);
      } catch {
        // Non-blocking
      }
    }
  };

  const handleCountsUpdated = (_gameId: string, patch: SocialCountPatch) => {
    setPreview((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleInstallClick = async () => {
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        setDeferredInstallPrompt(null);
      } catch {
        // Fallback link remains available
      }
    }
  };

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-6">
          <Link
            to="/edu-games"
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Gamepad2 size={20} />
            </div>
            <span className="font-bold text-slate-900 text-sm sm:text-base tracking-tight whitespace-nowrap">
              AGARAM DHINES EDU GAMES
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600">
            <Link to="/edu-games" className="hover:text-slate-900 whitespace-nowrap shrink-0">
              Edu Games Portal
            </Link>
            <a
              href={AGARAM_PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-indigo-700 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <Smartphone size={15} /> Install App
            </a>
          </nav>

          {isAuthenticated ? (
            <Link
              to={session?.role === "teacher" ? "/edu-games/teacher" : "/edu-games/student"}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft size={15} /> My Dashboard
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleRedirectToLogin}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <LogIn size={15} /> Student Login
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {loading ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-8 animate-pulse space-y-4">
            <div className="h-56 bg-slate-200 rounded-2xl" />
            <div className="h-7 w-2/3 bg-slate-200 rounded" />
            <div className="h-4 w-full bg-slate-100 rounded" />
            <div className="h-12 w-48 bg-slate-200 rounded-xl" />
          </div>
        ) : accessRequired ? (
          /* STRICT SCHOOL-ONLY PRIVACY GATE — ZERO PRIVATE DATA EXPOSED */
          <section className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 p-8 sm:p-10 text-center space-y-5">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
              <Lock size={28} />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold text-emerald-700">
                My School Only · Verified Access Required
              </p>
              <h1 className="text-2xl font-bold text-slate-900">
                இது பாடசாலை மாணவர்களுக்கான விளையாட்டு
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {accessRequired === "SCHOOL_LOGIN"
                  ? "இந்த விளையாட்டைப் பார்க்கவும் விளையாடவும் உங்கள் பாடசாலை மாணவர் கணக்கில் உள்நுழையவும் (Login with your verified school account)."
                  : "இந்த விளையாட்டு குறிப்பிட்ட பாடசாலை மாணவர்களுக்கு மட்டுமே. உங்கள் ஆசிரியர் வழங்கிய 6-இலக்க School Code-ஐ உங்கள் Student Dashboard-இல் உள்ளிட்டு இணையலாம்."}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {accessRequired === "SCHOOL_LOGIN" ? (
                <button
                  type="button"
                  onClick={handleRedirectToLogin}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <LogIn size={16} /> Student Login to Play
                </button>
              ) : (
                <Link
                  to="/edu-games/student"
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-2"
                >
                  <School size={16} /> Open My Dashboard
                </Link>
              )}
              <a
                href={AGARAM_PLAY_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[46px] px-5 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-800 text-sm font-bold inline-flex items-center gap-2"
              >
                <Smartphone size={16} /> Install My App
              </a>
            </div>
          </section>
        ) : errorMsg || !preview ? (
          <section className="max-w-xl mx-auto bg-white rounded-3xl border border-slate-200 p-8 sm:p-10 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Gamepad2 size={26} />
            </div>
            <h1 className="text-xl font-bold text-slate-900">விளையாட்டு கிடைக்கவில்லை</h1>
            <p className="text-sm text-slate-600">{errorMsg || "The shared game link could not be found."}</p>
            <div className="pt-2">
              <Link
                to="/edu-games"
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold inline-flex items-center gap-2"
              >
                <ArrowLeft size={15} /> Explore EDU GAMES
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* GAME PREVIEW HERO CARD */}
            <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                {/* Visual Artwork */}
                <div className="lg:col-span-5 min-h-[220px] bg-slate-900 relative overflow-hidden">
                  {preview.thumbnail && !imgFailed ? (
                    <>
                      <img
                        src={preview.thumbnail}
                        alt={preview.title}
                        referrerPolicy="no-referrer"
                        onError={() => setImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                    </>
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-indigo-600 via-sky-600 to-teal-500 p-6 flex flex-col justify-between text-white">
                      <div className="flex items-center justify-between">
                        <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">
                          <BookOpen size={24} />
                        </div>
                        <span className="font-mono text-xs font-bold">{preview.gameCode}</span>
                      </div>
                      <div>
                        <div className="text-xs text-sky-100">{preview.subject || "Educational Game"}</div>
                        <div className="text-lg font-bold mt-0.5">{preview.grade}</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Metadata, Primary Play CTA, Install App CTA, and Mandatory Social Bar */}
                <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-slate-500">
                      <span className="text-indigo-700 inline-flex items-center gap-1">
                        {preview.visibility === "SCHOOL" ? <School size={13} /> : <Globe size={13} />}
                        {preview.visibility === "SCHOOL" ? "My School Only" : "General Game · Sri Lanka"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{preview.grade}</span>
                      {preview.subject && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{preview.subject}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {Math.max(1, Math.round((preview.durationSec || 300) / 60))} min
                      </span>
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                      {preview.title}
                    </h1>

                    <p className="text-sm text-slate-600 leading-relaxed">
                      {preview.description ||
                        "இலங்கை பாடசாலை மாணவர்களுக்கான சுவாரஸ்யமான கல்வி விளையாட்டு."}
                    </p>

                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                      <span className="font-semibold text-slate-700">
                        By {preview.ownerName || "Agaram Dhines Academy"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{preview.playCount} plays</span>
                    </div>
                  </div>

                  {/* Primary Action Row: PLAY GAME + INSTALL MY APP */}
                  <div className="space-y-4 pt-3 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleStartPlay}
                        disabled={startingPlay}
                        className="min-h-[48px] px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                      >
                        <Play size={18} />
                        {startingPlay ? "Loading Game..." : playable ? "Restart Game" : "Play Game"}
                      </button>

                      {deferredInstallPrompt ? (
                        <button
                          type="button"
                          onClick={handleInstallClick}
                          className="min-h-[48px] px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                        >
                          <Smartphone size={17} /> Install My App
                        </button>
                      ) : (
                        <a
                          href={AGARAM_PLAY_STORE_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[48px] px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-sm font-bold inline-flex items-center gap-2 transition-colors"
                        >
                          <Smartphone size={17} /> Install My App
                        </a>
                      )}
                    </div>

                    {!isAuthenticated && preview.allowGuestPlay && (
                      <p className="text-xs text-slate-500">
                        விருந்தினராக (Guest) உடனே விளையாடலாம். மதிப்பெண் சேமிக்க, Like மற்றும் Comment செய்ய மாணவர் கணக்கில் உள்நுழையவும்.
                      </p>
                    )}

                    {/* MANDATORY PER-GAME LIKE, COMMENT & SHARE BAR */}
                    <GameSocialBar
                      game={preview}
                      isAuthenticated={isAuthenticated}
                      variant="play"
                      onRequireLogin={handleRedirectToLogin}
                      onCountsUpdated={handleCountsUpdated}
                      onOpenInlineComments={() =>
                        commentsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                      }
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* INLINE SANDBOXED GAME STAGE (Untouched Phase 0 SandboxedGamePlayer) */}
            {playable && (
              <section className="rounded-3xl bg-slate-950 border border-slate-800 overflow-hidden shadow-lg">
                <div className="px-4 sm:px-6 py-3 bg-slate-900 border-b border-slate-800 text-white flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm font-bold truncate">{playable.title}</div>
                  <div className="flex items-center gap-2.5 text-xs sm:text-sm tabular-nums">
                    <div className="px-3 py-1.5 rounded-xl bg-slate-800 font-mono font-bold flex items-center gap-1.5">
                      <Clock size={14} className="text-emerald-400" />
                      {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-slate-800 font-bold">
                      Score: <span className="text-emerald-400">{score}</span>
                    </div>
                  </div>
                </div>

                <div className="h-1.5 bg-slate-900">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${Math.min(100, progressPct)}%` }}
                  />
                </div>

                <div className="p-3 sm:p-5">
                  {completed ? (
                    <div className="max-w-md mx-auto bg-slate-900 border border-slate-700 rounded-3xl p-6 sm:p-8 text-center text-white space-y-5 my-4">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
                        <CheckCircle2 size={30} />
                      </div>
                      <div>
                        <h2 className="text-xl font-bold">விளையாட்டு நிறைவடைந்தது!</h2>
                        <p className="text-xs text-slate-300 mt-1">
                          {scoreSaved
                            ? "உங்கள் மதிப்பெண் உங்கள் மாணவர் கணக்கில் சேமிக்கப்பட்டது."
                            : "விருந்தினராக (Guest) விளையாடினீர்கள் — மதிப்பெண் சேமிக்க உள்நுழையவும்."}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-left">
                        <div className="bg-slate-800 rounded-2xl p-3.5">
                          <div className="text-[11px] text-slate-400">Final Score</div>
                          <div className="text-2xl font-bold text-emerald-400 tabular-nums mt-0.5">
                            {score}
                          </div>
                        </div>
                        <div className="bg-slate-800 rounded-2xl p-3.5">
                          <div className="text-[11px] text-slate-400">Accuracy</div>
                          <div className="text-xl font-bold text-sky-300 tabular-nums mt-0.5">
                            {correct} / {correct + incorrect}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-center gap-2 text-xs text-slate-300 tabular-nums">
                        <Award size={14} className="text-amber-400" />
                        Completed in {timeTakenSec || 1}s
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={handleReplay}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw size={15} /> Play Again
                        </button>
                        {!isAuthenticated && (
                          <button
                            type="button"
                            onClick={handleRedirectToLogin}
                            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <UserCheck size={15} /> Login to Save Score
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div key={playKey} className="w-full min-h-[520px]">
                      <SandboxedGamePlayer
                        title={playable.title}
                        htmlCode={playable.htmlCode}
                        cssCode={playable.cssCode}
                        jsCode={playable.jsCode}
                        onProgress={handleProgress}
                        onFinish={handleFinish}
                        className="w-full min-h-[520px]"
                      />
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* DEDICATED PER-GAME COMMENT SECTION */}
            <section
              ref={commentsRef}
              className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <MessageCircle size={19} className="text-indigo-600" />
                  Comments ({preview.commentCount})
                </h2>
                <span className="text-xs text-slate-500">Safe Student Community</span>
              </div>

              <GameCommentsPanel
                game={preview}
                isAuthenticated={isAuthenticated}
                onRequireLogin={handleRedirectToLogin}
                onCommentCountChange={(nextCount) =>
                  setPreview((prev) => (prev ? { ...prev, commentCount: nextCount } : prev))
                }
              />
            </section>
          </>
        )}
      </main>
    </div>
  );
}
