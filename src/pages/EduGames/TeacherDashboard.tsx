import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Calendar,
  Check,
  Copy,
  Edit3,
  Eye,
  Gamepad2,
  LogOut,
  Play,
  Plus,
  Radio,
  School,
  Share2,
  Trash2,
  Trophy,
  User,
  Users,
  X,
} from "lucide-react";
import {
  clearEduGamesSession,
  eduApi,
  EduGame,
  EduGamesSession,
  EduLiveSession,
  EduResult,
  EduSchedule,
  formatOrdinalPlace,
  getEduGamesSession,
  saveEduGamesSession,
} from "../../lib/eduGamesApi";
import GameEditorModal from "../../components/eduGames/GameEditorModal";
import SandboxedGamePlayer from "../../components/eduGames/SandboxedGamePlayer";
import TeacherLiveMonitor from "../../components/eduGames/TeacherLiveMonitor";
import TeacherProfileModal from "../../components/eduGames/TeacherProfileModal";

export default function TeacherDashboard() {
  const navigate = useNavigate();
  const [session, setSession] = useState<EduGamesSession | null>(() => getEduGamesSession());
  const [showProfileModal, setShowProfileModal] = useState(false);

  const [activeTab, setActiveTab] = useState<"games" | "live" | "scheduled" | "results" | "students">("games");
  const [games, setGames] = useState<EduGame[]>([]);
  const [sessions, setSessions] = useState<EduLiveSession[]>([]);
  const [schedules, setSchedules] = useState<EduSchedule[]>([]);
  const [results, setResults] = useState<EduResult[]>([]);
  const [schoolStudents, setSchoolStudents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [copiedCode, setCopiedCode] = useState(false);
  const [sharedCode, setSharedCode] = useState(false);
  const [toast, setToast] = useState<string>("");

  // Modals
  const [editorGame, setEditorGame] = useState<EduGame | null | undefined>(undefined);
  const [previewGame, setPreviewGame] = useState<EduGame | null>(null);
  const [activeMonitorSession, setActiveMonitorSession] = useState<EduLiveSession | null>(null);

  // Start Live Session form
  const [liveGameId, setLiveGameId] = useState("");
  const [liveDurationMin, setLiveDurationMin] = useState(5);
  const [liveMaxParticipants, setLiveMaxParticipants] = useState(10); // Default 10
  const [startingLive, setStartingLive] = useState(false);

  // Schedule Game form
  const [schedGameId, setSchedGameId] = useState("");
  const [schedStart, setSchedStart] = useState(() => new Date().toISOString().slice(0, 16));
  const [schedEnd, setSchedEnd] = useState(() =>
    new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString().slice(0, 16)
  );
  const [schedDurationMin, setSchedDurationMin] = useState(10);
  const [creatingSched, setCreatingSched] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? "" : prev)), 3500);
  };

  useEffect(() => {
    if (!session || session.role !== "teacher") {
      navigate("/edu-games", { replace: true });
      return;
    }
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const [meRes, gamesRes, sessRes, schedRes, resultsRes] = await Promise.all([
        eduApi<{ user?: EduGamesSession["user"]; students: any[]; totalStudents: number }>("/auth/me"),
        eduApi<{ games: EduGame[] }>("/games"),
        eduApi<{ sessions: EduLiveSession[] }>("/sessions"),
        eduApi<{ schedules: EduSchedule[] }>("/schedules"),
        eduApi<{ results: EduResult[] }>("/results"),
      ]);
      if (meRes.user && session) {
        const refreshed: EduGamesSession = {
          ...session,
          user: { ...session.user, ...meRes.user },
        };
        setSession(refreshed);
        saveEduGamesSession(refreshed);
      }
      setSchoolStudents(meRes.students || []);
      const gList = gamesRes.games || [];
      setGames(gList);
      setSessions(sessRes.sessions || []);
      setSchedules(schedRes.schedules || []);
      setResults(resultsRes.results || []);

      const firstPublished = gList.find((g) => g.status === "published") || gList[0];
      if (firstPublished) {
        setLiveGameId((prev) => prev || firstPublished.id);
        setSchedGameId((prev) => prev || firstPublished.id);
      }
    } catch (err: any) {
      if (String(err?.message || "").toLowerCase().includes("unauthorized")) {
        clearEduGamesSession();
        navigate("/edu-games", { replace: true });
      }
    } finally {
      setLoading(false);
    }
  };

  if (!session || session.role !== "teacher") return null;

  const schoolCode = session.user.schoolCode || "";
  const schoolName = session.user.schoolName || "";
  const teacherName = session.user.teacherName || session.user.username;
  const teacherAvatar = session.user.avatar || "";

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(schoolCode);
      setCopiedCode(true);
      showToast(`School Code ${schoolCode} copied!`);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {}
  };

  const handleShareCode = async () => {
    const shareText = `AGARAM DHINES EDU GAMES\nSchool: ${schoolName}\nTeacher: ${teacherName}\n6-Digit School Code: ${schoolCode}\nJoin here: ${window.location.origin}/edu-games`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${schoolName} — EDU GAMES`, text: shareText });
      } else {
        await navigator.clipboard.writeText(shareText);
      }
      setSharedCode(true);
      showToast("School Code invite message ready to share!");
      setTimeout(() => setSharedCode(false), 2500);
    } catch {}
  };

  const handleSaveGame = async (payload: any) => {
    if (payload.id) {
      await eduApi(`/games/${payload.id}`, { method: "PUT", body: payload });
      showToast("Game updated successfully.");
    } else {
      await eduApi("/games", { method: "POST", body: payload });
      showToast(payload.status === "published" ? "Game published for your school!" : "Game saved as draft.");
    }
    await loadDashboardData();
  };

  const handleDeleteGame = async (game: EduGame) => {
    await eduApi(`/games/${game.id}`, { method: "DELETE" });
    showToast(`Deleted "${game.title}".`);
    await loadDashboardData();
  };

  const handleStartLive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveGameId) return;
    setStartingLive(true);
    try {
      const res = await eduApi<{ session: EduLiveSession }>("/sessions", {
        method: "POST",
        body: {
          gameId: liveGameId,
          durationSec: Math.max(30, liveDurationMin * 60),
          maxParticipants: Math.max(2, liveMaxParticipants || 10),
        },
      });
      await loadDashboardData();
      setActiveMonitorSession(res.session);
    } catch (err: any) {
      showToast(err?.message || "Could not start live game.");
    } finally {
      setStartingLive(false);
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedGameId) return;
    setCreatingSched(true);
    try {
      await eduApi("/schedules", {
        method: "POST",
        body: {
          gameId: schedGameId,
          startTime: new Date(schedStart).toISOString(),
          endTime: new Date(schedEnd).toISOString(),
          durationSec: Math.max(60, schedDurationMin * 60),
        },
      });
      showToast("Scheduled game created!");
      await loadDashboardData();
    } catch (err: any) {
      showToast(err?.message || "Failed to schedule game.");
    } finally {
      setCreatingSched(false);
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    await eduApi(`/schedules/${id}`, { method: "DELETE" });
    showToast("Schedule removed.");
    await loadDashboardData();
  };

  const handleLogout = () => {
    clearEduGamesSession();
    navigate("/edu-games", { replace: true });
  };

  const publishedGames = games.filter((g) => g.status === "published");

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold shadow-xl">
          {toast}
        </div>
      )}

      {/* Clean 3-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <School size={19} />
            </div>
            <span className="font-bold text-slate-900 text-sm sm:text-base truncate whitespace-nowrap">
              AGARAM DHINES EDU GAMES
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab("games")}
              className={`whitespace-nowrap cursor-pointer ${activeTab === "games" ? "text-indigo-700 font-bold" : "hover:text-slate-900"}`}
            >
              My Games
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("live")}
              className={`whitespace-nowrap cursor-pointer ${activeTab === "live" ? "text-indigo-700 font-bold" : "hover:text-slate-900"}`}
            >
              Live Control
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("scheduled")}
              className={`whitespace-nowrap cursor-pointer ${activeTab === "scheduled" ? "text-indigo-700 font-bold" : "hover:text-slate-900"}`}
            >
              Scheduled Games
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("results")}
              className={`whitespace-nowrap cursor-pointer ${activeTab === "results" ? "text-indigo-700 font-bold" : "hover:text-slate-900"}`}
            >
              Results
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("students")}
              className={`whitespace-nowrap cursor-pointer ${activeTab === "students" ? "text-indigo-700 font-bold" : "hover:text-slate-900"}`}
            >
              Students
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowProfileModal(true)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 text-slate-700 text-xs sm:text-sm font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              {teacherAvatar ? (
                <img
                  src={teacherAvatar}
                  alt={teacherName}
                  className="w-6 h-6 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <User size={15} />
              )}
              <span>Profile</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-700 text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogOut size={15} /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* A. School Information & 6-Digit School Code Hero Card */}
        <section className="bg-slate-900 text-white rounded-3xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            {teacherAvatar && (
              <img
                src={teacherAvatar}
                alt={teacherName}
                className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-400/50 shrink-0"
              />
            )}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-emerald-300">
                Teacher Dashboard · Isolated School Space
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{schoolName}</h1>
              <div className="text-sm text-slate-300 flex flex-wrap items-center gap-2">
                <span>Teacher: {teacherName}</span>
                <span>·</span>
                <span className="tabular-nums">Total Registered Students: {schoolStudents.length}</span>
                <span>·</span>
                <span className="tabular-nums">Games: {games.length}</span>
              </div>
            </div>
          </div>

          <div className="bg-slate-800/90 border border-slate-700 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div>
              <div className="text-[11px] font-semibold text-slate-400">6-Digit School Code</div>
              <div className="text-3xl font-mono font-bold tracking-[0.2em] text-emerald-300 tabular-nums mt-0.5">
                {schoolCode}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="px-3.5 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {copiedCode ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                {copiedCode ? "Copied" : "Copy Code"}
              </button>
              <button
                type="button"
                onClick={handleShareCode}
                className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {sharedCode ? <Check size={14} /> : <Share2 size={14} />}
                Share Code
              </button>
            </div>
          </div>
        </section>

        {/* Mobile Tab Selector */}
        <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ["games", "My Games"],
              ["live", "Live Control"],
              ["scheduled", "Scheduled"],
              ["results", "Results"],
              ["students", "Students"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                activeTab === id
                  ? "bg-indigo-600 text-white"
                  : "bg-white border border-slate-200 text-slate-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* TAB 1: GAME MANAGEMENT */}
        {activeTab === "games" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">School Game Management</h2>
                <p className="text-xs text-slate-500">
                  Games published here are exclusively visible to students registered with your School Code ({schoolCode}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorGame(null)}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={16} /> Create New Game
              </button>
            </div>

            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500">Loading your school games...</div>
            ) : games.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
                <Gamepad2 size={32} className="mx-auto text-slate-400" />
                <h3 className="text-base font-bold text-slate-800">No games created yet</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Create your first Tamil HTML/CSS/JS educational game using the built-in editor and starter templates.
                </p>
                <button
                  type="button"
                  onClick={() => setEditorGame(null)}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  Create First Game
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {games.map((game) => (
                  <div
                    key={game.id}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col"
                  >
                    <div className="h-36 bg-slate-900 relative overflow-hidden flex items-center justify-center">
                      {game.thumbnail ? (
                        <img
                          src={game.thumbnail}
                          alt={game.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="text-center px-4">
                          <Gamepad2 size={28} className="mx-auto text-indigo-400 mb-1.5" />
                          <div className="text-xs font-mono text-slate-300">{game.gameCode}</div>
                        </div>
                      )}
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <div className="text-xs text-slate-500 flex items-center gap-1.5">
                          <span>{game.grade}</span>
                          <span>·</span>
                          <span className="font-mono">{game.gameCode}</span>
                          <span>·</span>
                          <span className={game.status === "published" ? "text-emerald-700 font-semibold" : "text-amber-700 font-semibold"}>
                            {game.status === "published" ? "Published" : "Draft"}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 mt-1 line-clamp-1">
                          {game.title}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                          {game.description || "Custom HTML/CSS/JS educational game"}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setPreviewGame(game)}
                          className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Eye size={14} /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditorGame(game)}
                          className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 cursor-pointer"
                          title="Edit Game"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteGame(game)}
                          className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                          title="Delete Game"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: LIVE GAME CONTROL */}
        {activeTab === "live" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleStartLive}
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Radio size={18} className="text-emerald-600" /> Start Live Multiplayer Session
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Students from {schoolName} join simultaneously and compete in real time.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Select Published Game *</label>
                <select
                  required
                  value={liveGameId}
                  onChange={(e) => setLiveGameId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select a game...</option>
                  {publishedGames.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title} ({g.grade} · {g.gameCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Duration (Minutes)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={liveDurationMin}
                    onChange={(e) => setLiveDurationMin(Math.max(1, Number(e.target.value) || 5))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Max Participants</label>
                  <input
                    type="number"
                    min={2}
                    max={200}
                    value={liveMaxParticipants}
                    onChange={(e) => setLiveMaxParticipants(Math.max(2, Number(e.target.value) || 10))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={startingLive || publishedGames.length === 0}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play size={16} /> {startingLive ? "Starting..." : "START LIVE GAME"}
              </button>
            </form>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <h3 className="text-base font-bold text-slate-900">Your School Live Sessions ({sessions.length})</h3>
              {sessions.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">No live sessions started yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {sessions.map((s) => (
                    <div key={s.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs text-slate-500 flex items-center gap-1.5">
                          <span className={s.status === "active" ? "text-emerald-700 font-bold" : "text-slate-500 font-semibold"}>
                            {s.status === "active" ? "LIVE ACTIVE" : "ENDED"}
                          </span>
                          <span>·</span>
                          <span className="font-mono">Code {s.sessionCode}</span>
                          <span>·</span>
                          <span className="tabular-nums">
                            {s.participantCount || 0}/{s.maxParticipants} students
                          </span>
                        </div>
                        <div className="font-bold text-slate-900 text-sm truncate mt-0.5">{s.gameTitle}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveMonitorSession(s)}
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                      >
                        {s.status === "active" ? "Open Live Monitor" : "View Final Results"}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 3: SCHEDULED / INDIVIDUAL GAMES */}
        {activeTab === "scheduled" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateSchedule}
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit"
            >
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Calendar size={18} className="text-amber-600" /> Schedule Individual Game
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Students play independently within this time window (separate from Live Multiplayer).
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Select Published Game *</label>
                <select
                  required
                  value={schedGameId}
                  onChange={(e) => setSchedGameId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Select a game...</option>
                  {publishedGames.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title} ({g.grade})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Start Time</label>
                <input
                  type="datetime-local"
                  required
                  value={schedStart}
                  onChange={(e) => setSchedStart(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">End Time</label>
                <input
                  type="datetime-local"
                  required
                  value={schedEnd}
                  onChange={(e) => setSchedEnd(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Play Duration (Minutes)</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={schedDurationMin}
                  onChange={(e) => setSchedDurationMin(Math.max(1, Number(e.target.value) || 10))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={creatingSched || publishedGames.length === 0}
                className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold text-sm cursor-pointer"
              >
                {creatingSched ? "Scheduling..." : "Schedule Game"}
              </button>
            </form>

            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <h3 className="text-base font-bold text-slate-900">Scheduled Individual Games ({schedules.length})</h3>
              {schedules.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">No scheduled games yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {schedules.map((sc) => (
                    <div key={sc.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-sm">{sc.gameTitle}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {sc.grade} · {new Date(sc.startTime).toLocaleString()} → {new Date(sc.endTime).toLocaleString()}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteSchedule(sc.id)}
                        className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                        title="Delete Schedule"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 4: RESULTS */}
        {activeTab === "results" && (
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Trophy size={18} className="text-amber-500" /> School Game Results ({results.length})
              </h2>
            </div>
            {results.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">No completed student results yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 text-xs font-bold border-b border-slate-200">
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Game</th>
                      <th className="px-4 py-3">Mode</th>
                      <th className="px-4 py-3 text-center">Score</th>
                      <th className="px-4 py-3 text-center">Correct / Wrong</th>
                      <th className="px-4 py-3 text-center">Time</th>
                      <th className="px-4 py-3 text-center">Rank</th>
                      <th className="px-4 py-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {results.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3 font-semibold text-slate-900">{r.studentName}</td>
                        <td className="px-4 py-3 text-slate-700">{r.gameTitle}</td>
                        <td className="px-4 py-3 text-xs font-semibold capitalize text-slate-600">{r.mode}</td>
                        <td className="px-4 py-3 text-center font-bold text-indigo-700 tabular-nums">{r.score}</td>
                        <td className="px-4 py-3 text-center tabular-nums">
                          <span className="text-emerald-700 font-semibold">{r.correctAnswers}</span> /{" "}
                          <span className="text-rose-600 font-semibold">{r.incorrectAnswers}</span>
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-xs tabular-nums">{r.timeTakenSec}s</td>
                        <td className="px-4 py-3 text-center text-xs font-bold">
                          {r.rank ? formatOrdinalPlace(r.rank) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-slate-500">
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

        {/* TAB 5: SCHOOL STUDENTS ROSTER */}
        {activeTab === "students" && (
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Users size={18} className="text-indigo-600" /> Registered Students ({schoolStudents.length})
              </h2>
              <span className="text-xs text-slate-500 font-mono">School Code: {schoolCode}</span>
            </div>
            {schoolStudents.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Share your School Code <strong className="font-mono">{schoolCode}</strong> with students so they can join your school space.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 text-xs font-bold border-b border-slate-200">
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Student Name</th>
                      <th className="px-4 py-3">Username</th>
                      <th className="px-4 py-3">Grade</th>
                      <th className="px-4 py-3 text-right">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {schoolStudents.map((st, idx) => (
                      <tr key={st.id}>
                        <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                        <td className="px-4 py-3 font-semibold text-slate-900">{st.studentName}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">@{st.username}</td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-700">{st.grade}</td>
                        <td className="px-4 py-3 text-right text-xs text-slate-500">
                          {st.createdAt ? new Date(st.createdAt).toLocaleDateString() : "—"}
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

      {/* Modals */}
      {editorGame !== undefined && (
        <GameEditorModal
          role="teacher"
          initialGame={editorGame}
          onClose={() => setEditorGame(undefined)}
          onSave={handleSaveGame}
        />
      )}

      {previewGame && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-4xl overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="font-bold text-sm truncate">Preview: {previewGame.title}</div>
              <button
                type="button"
                onClick={() => setPreviewGame(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-4">
              <SandboxedGamePlayer
                title={previewGame.title}
                htmlCode={previewGame.htmlCode}
                cssCode={previewGame.cssCode}
                jsCode={previewGame.jsCode}
                className="w-full h-[540px]"
              />
            </div>
          </div>
        </div>
      )}

      {activeMonitorSession && (
        <TeacherLiveMonitor
          session={activeMonitorSession}
          onClose={() => setActiveMonitorSession(null)}
          onSessionEnded={loadDashboardData}
        />
      )}

      {showProfileModal && session && (
        <TeacherProfileModal
          session={session}
          onClose={() => setShowProfileModal(false)}
          onProfileUpdated={(updated) => {
            setSession(updated);
            showToast("ப்ரொஃபைல் வெற்றிகரமாகப் புதுப்பிக்கப்பட்டது!");
          }}
        />
      )}
    </div>
  );
}
