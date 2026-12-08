import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Award,
  Calendar,
  Edit3,
  Eye,
  Gamepad2,
  Globe,
  Play,
  Plus,
  Radio,
  School,
  ShieldCheck,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import {
  eduApi,
  EduGame,
  EduLiveSession,
  EduResult,
  EduSchedule,
  EduSchool,
  formatOrdinalPlace,
} from "../../lib/eduGamesApi";
import GameEditorModal from "../../components/eduGames/GameEditorModal";
import SandboxedGamePlayer from "../../components/eduGames/SandboxedGamePlayer";
import TeacherLiveMonitor from "../../components/eduGames/TeacherLiveMonitor";

export default function EduGamesAdmin() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"games" | "live" | "scheduled" | "schools" | "results">("games");
  const [stats, setStats] = useState<any>({});
  const [games, setGames] = useState<EduGame[]>([]);
  const [schools, setSchools] = useState<EduSchool[]>([]);
  const [sessions, setSessions] = useState<EduLiveSession[]>([]);
  const [schedules, setSchedules] = useState<EduSchedule[]>([]);
  const [results, setResults] = useState<EduResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");

  // Modals
  const [editorGame, setEditorGame] = useState<EduGame | null | undefined>(undefined);
  const [previewGame, setPreviewGame] = useState<EduGame | null>(null);
  const [monitorSession, setMonitorSession] = useState<EduLiveSession | null>(null);

  // Live Launcher State
  const [liveGameId, setLiveGameId] = useState("");
  const [liveDurationMin, setLiveDurationMin] = useState(5);
  const [liveMaxParticipants, setLiveMaxParticipants] = useState(10);
  const [liveVisibility, setLiveVisibility] = useState<"PUBLIC" | "SCHOOL">("PUBLIC");
  const [liveSchoolId, setLiveSchoolId] = useState("");

  // Schedule Launcher State
  const [schedGameId, setSchedGameId] = useState("");
  const [schedStart, setSchedStart] = useState(() => new Date().toISOString().slice(0, 16));
  const [schedEnd, setSchedEnd] = useState(() =>
    new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString().slice(0, 16)
  );
  const [schedVisibility, setSchedVisibility] = useState<"PUBLIC" | "SCHOOL">("PUBLIC");
  const [schedSchoolId, setSchedSchoolId] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((p) => (p === msg ? "" : p)), 3500);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [stRes, gRes, schRes, sessRes, schedRes, resRes] = await Promise.all([
        eduApi<{ stats: any }>("/stats", { isAdmin: true }),
        eduApi<{ games: EduGame[] }>("/games", { isAdmin: true }),
        eduApi<{ schools: EduSchool[] }>("/schools", { isAdmin: true }),
        eduApi<{ sessions: EduLiveSession[] }>("/sessions", { isAdmin: true }),
        eduApi<{ schedules: EduSchedule[] }>("/schedules", { isAdmin: true }),
        eduApi<{ results: EduResult[] }>("/results", { isAdmin: true }),
      ]);
      setStats(stRes.stats || {});
      const gList = gRes.games || [];
      setGames(gList);
      setSchools(schRes.schools || []);
      setSessions(sessRes.sessions || []);
      setSchedules(schedRes.schedules || []);
      setResults(resRes.results || []);

      const firstPub = gList.find((g) => g.status === "published") || gList[0];
      if (firstPub) {
        setLiveGameId((p) => p || firstPub.id);
        setSchedGameId((p) => p || firstPub.id);
      }
    } catch (err: any) {
      showToast(err?.message || "Failed to load EDU GAMES admin data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveGame = async (payload: any) => {
    if (payload.id) {
      await eduApi(`/games/${payload.id}`, { method: "PUT", body: payload, isAdmin: true });
      showToast("Game updated successfully.");
    } else {
      await eduApi("/games", { method: "POST", body: payload, isAdmin: true });
      showToast("Game saved successfully!");
    }
    await loadAll();
  };

  const handleDeleteGame = async (game: EduGame) => {
    await eduApi(`/games/${game.id}`, { method: "DELETE", isAdmin: true });
    showToast(`Deleted "${game.title}".`);
    await loadAll();
  };

  const handleStartLive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveGameId) return;
    const res = await eduApi<{ session: EduLiveSession }>("/sessions", {
      method: "POST",
      isAdmin: true,
      body: {
        gameId: liveGameId,
        durationSec: Math.max(30, liveDurationMin * 60),
        maxParticipants: Math.max(2, liveMaxParticipants || 10),
        visibility: liveVisibility,
        targetSchoolId: liveVisibility === "SCHOOL" ? liveSchoolId : undefined,
      },
    });
    await loadAll();
    setMonitorSession(res.session);
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedGameId) return;
    await eduApi("/schedules", {
      method: "POST",
      isAdmin: true,
      body: {
        gameId: schedGameId,
        startTime: new Date(schedStart).toISOString(),
        endTime: new Date(schedEnd).toISOString(),
        visibility: schedVisibility,
        targetSchoolId: schedVisibility === "SCHOOL" ? schedSchoolId : undefined,
      },
    });
    showToast("Game scheduled!");
    await loadAll();
  };

  const publishedGames = games.filter((g) => g.status === "published");

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold shadow-xl">
          {toast}
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center">
              <Gamepad2 size={22} />
            </span>
            AGARAM DHINES EDU GAMES
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Platform Owner Control Center · Publish PUBLIC, SCHOOL, and PAID STUDENTS educational games &amp; monitor live sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate("/admin/edu-games-users")}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <School size={17} /> Free Users &amp; பள்ளிகள்
          </button>
          <button
            type="button"
            onClick={() => setEditorGame(null)}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus size={17} /> Create New Game
          </button>
        </div>
      </div>

      {/* Global Platform KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <School size={14} className="text-emerald-600" /> Schools &amp; Teachers
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {stats.totalSchools || 0}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <Users size={14} className="text-indigo-600" /> Free Students
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {stats.totalStudents || 0}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <Gamepad2 size={14} className="text-indigo-600" /> Total Games
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {stats.totalGames || 0}{" "}
            <span className="text-xs font-normal text-slate-500">({stats.publishedGames || 0} published)</span>
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <Trophy size={14} className="text-amber-500" /> Completed Plays
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {stats.totalPlays || 0}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-2xl w-fit overflow-x-auto max-w-full">
        {(
          [
            ["games", `All Games (${games.length})`],
            ["live", `Live Sessions (${sessions.length})`],
            ["scheduled", `Scheduled (${schedules.length})`],
            ["schools", `Schools (${schools.length})`],
            ["results", `Results (${results.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
              activeTab === id ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB: ALL GAMES */}
      {activeTab === "games" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {loading ? (
            <div className="col-span-full py-12 text-center text-sm text-slate-500">Loading games...</div>
          ) : games.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <Gamepad2 size={32} className="mx-auto text-slate-400" />
              <div className="font-bold text-slate-800">No EDU GAMES created yet</div>
              <p className="text-xs text-slate-500">
                Publish a PUBLIC game to make it automatically appear for all Free Students, or choose PAID STUDENTS for your existing academy portal.
              </p>
            </div>
          ) : (
            games.map((game) => (
              <div key={game.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col">
                <div className="h-36 bg-slate-900 flex items-center justify-center overflow-hidden">
                  {game.thumbnail ? (
                    <img
                      src={game.thumbnail}
                      alt={game.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center">
                      <Gamepad2 size={28} className="mx-auto text-indigo-400 mb-1" />
                      <div className="text-xs font-mono text-slate-300">{game.gameCode}</div>
                    </div>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                      <span>{game.grade}</span>
                      <span>·</span>
                      <span className="font-semibold text-indigo-700">
                        {game.visibility === "PUBLIC"
                          ? "PUBLIC"
                          : game.visibility === "PAID_STUDENTS"
                          ? "PAID STUDENTS"
                          : `SCHOOL (${game.schoolName || "Private"})`}
                      </span>
                      <span>·</span>
                      <span>{game.status === "published" ? "Published" : "Draft"}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-1 line-clamp-1">{game.title}</h3>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{game.description}</p>
                    <div className="text-[11px] text-slate-400 mt-2">
                      Code: <span className="font-mono">{game.gameCode}</span> · Owner: {game.ownerName || game.ownerRole}
                    </div>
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
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteGame(game)}
                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: LIVE SESSIONS */}
      {activeTab === "live" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleStartLive} className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Radio size={18} className="text-emerald-600" /> Launch Admin Live Session
            </h2>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Select Published Game *</label>
              <select
                required
                value={liveGameId}
                onChange={(e) => setLiveGameId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="">Select game...</option>
                {publishedGames.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title} ({g.grade})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Duration (Min)</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={liveDurationMin}
                  onChange={(e) => setLiveDurationMin(Number(e.target.value) || 5)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Max Participants</label>
                <input
                  type="number"
                  min={2}
                  max={200}
                  value={liveMaxParticipants}
                  onChange={(e) => setLiveMaxParticipants(Number(e.target.value) || 10)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Audience</label>
              <select
                value={liveVisibility}
                onChange={(e) => setLiveVisibility(e.target.value as any)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="PUBLIC">PUBLIC (All Free Students)</option>
                <option value="SCHOOL">Selected School Only</option>
              </select>
            </div>
            {liveVisibility === "SCHOOL" && (
              <select
                required
                value={liveSchoolId}
                onChange={(e) => setLiveSchoolId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="">Select school...</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.schoolName} ({s.schoolCode})
                  </option>
                ))}
              </select>
            )}
            <button
              type="submit"
              disabled={publishedGames.length === 0}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Play size={16} /> START LIVE GAME
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">All Live Sessions ({sessions.length})</h3>
            {sessions.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">No live sessions recorded yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <div key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs text-slate-500">
                        <span className={s.status === "active" ? "text-emerald-700 font-bold" : "font-semibold"}>
                          {s.status.toUpperCase()}
                        </span>{" "}
                        · {s.schoolName || "Public"} · {s.participantCount || 0}/{s.maxParticipants} joined
                      </div>
                      <div className="font-bold text-slate-900 text-sm">{s.gameTitle}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMonitorSession(s)}
                      className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Monitor / Results
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: SCHEDULED */}
      {activeTab === "scheduled" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateSchedule} className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4 h-fit">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Calendar size={18} className="text-amber-600" /> Schedule Individual Game
            </h2>
            <select
              required
              value={schedGameId}
              onChange={(e) => setSchedGameId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="">Select published game...</option>
              {publishedGames.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title} ({g.grade})
                </option>
              ))}
            </select>
            <input
              type="datetime-local"
              required
              value={schedStart}
              onChange={(e) => setSchedStart(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <input
              type="datetime-local"
              required
              value={schedEnd}
              onChange={(e) => setSchedEnd(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <select
              value={schedVisibility}
              onChange={(e) => setSchedVisibility(e.target.value as any)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="PUBLIC">PUBLIC (All Free Students)</option>
              <option value="SCHOOL">Selected School</option>
            </select>
            {schedVisibility === "SCHOOL" && (
              <select
                required
                value={schedSchoolId}
                onChange={(e) => setSchedSchoolId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="">Select school...</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.schoolName} ({s.schoolCode})
                  </option>
                ))}
              </select>
            )}
            <button
              type="submit"
              disabled={publishedGames.length === 0}
              className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-sm cursor-pointer"
            >
              Create Schedule
            </button>
          </form>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Scheduled Games ({schedules.length})</h3>
            {schedules.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">No schedules yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {schedules.map((sc) => (
                  <div key={sc.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{sc.gameTitle}</div>
                      <div className="text-xs text-slate-500">
                        {sc.visibility} · {new Date(sc.startTime).toLocaleString()} → {new Date(sc.endTime).toLocaleString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await eduApi(`/schedules/${sc.id}`, { method: "DELETE", isAdmin: true });
                        loadAll();
                      }}
                      className="p-2 rounded-xl bg-rose-50 text-rose-600 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: REGISTERED SCHOOLS */}
      {activeTab === "schools" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900">Registered Schools &amp; Teachers ({schools.length})</h2>
          </div>
          {schools.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">No free teacher schools registered yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 text-xs font-bold border-b border-slate-200">
                    <th className="px-4 py-3">School Name</th>
                    <th className="px-4 py-3">School Code</th>
                    <th className="px-4 py-3">Teacher</th>
                    <th className="px-4 py-3 text-center">Students</th>
                    <th className="px-4 py-3 text-center">Games</th>
                    <th className="px-4 py-3 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {schools.map((sch) => (
                    <tr
                      key={sch.id}
                      onClick={() => navigate(`/admin/edu-games-users?schoolId=${sch.id}`)}
                      className="hover:bg-indigo-50/50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-semibold text-indigo-700 hover:underline">{sch.schoolName}</td>
                      <td className="px-4 py-3 font-mono font-bold text-indigo-700">{sch.schoolCode}</td>
                      <td className="px-4 py-3 text-slate-700">{sch.teacherName}</td>
                      <td className="px-4 py-3 text-center font-bold tabular-nums">{sch.studentCount || 0}</td>
                      <td className="px-4 py-3 text-center font-bold tabular-nums">{sch.gameCount || 0}</td>
                      <td className="px-4 py-3 text-right">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold">
                          <Eye size={13} /> உள்ளே பார்
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB: RESULTS & RANKINGS */}
      {activeTab === "results" && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900">All Game Results &amp; Rankings ({results.length})</h2>
          </div>
          {results.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">No game results submitted yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 text-xs font-bold border-b border-slate-200">
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">School</th>
                    <th className="px-4 py-3">Game</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3 text-center">Score</th>
                    <th className="px-4 py-3 text-center">Rank</th>
                    <th className="px-4 py-3 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {results.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{r.studentName}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{r.schoolName || "Public"}</td>
                      <td className="px-4 py-3 text-slate-700">{r.gameTitle}</td>
                      <td className="px-4 py-3 text-xs capitalize text-slate-600">{r.mode}</td>
                      <td className="px-4 py-3 text-center font-bold text-indigo-700 tabular-nums">{r.score}</td>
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
        </div>
      )}

      {/* Modals */}
      {editorGame !== undefined && (
        <GameEditorModal
          role="admin"
          initialGame={editorGame}
          schools={schools}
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

      {monitorSession && (
        <TeacherLiveMonitor
          session={monitorSession}
          isAdmin
          onClose={() => setMonitorSession(null)}
          onSessionEnded={loadAll}
        />
      )}
    </div>
  );
}
