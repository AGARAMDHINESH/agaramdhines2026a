import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Play,
  RefreshCw,
  StopCircle,
  Trophy,
  Users,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  eduApi,
  EduLiveSession,
  EduParticipant,
  formatOrdinalPlace,
  subscribeLiveSessionDoc,
  subscribeLiveSessionParticipants,
} from "../../lib/eduGamesApi";

interface TeacherLiveMonitorProps {
  session: EduLiveSession;
  isAdmin?: boolean;
  onClose: () => void;
  onSessionEnded?: () => void;
}

const sortLeaderboard = (list: EduParticipant[]): EduParticipant[] => {
  const sorted = [...list].sort((a, b) => {
    const corrDiff = (Number(b.correctAnswers) || 0) - (Number(a.correctAnswers) || 0);
    if (corrDiff !== 0) return corrDiff;
    const scoreDiff = (Number(b.score) || 0) - (Number(a.score) || 0);
    if (scoreDiff !== 0) return scoreDiff;
    const aT = Number(a.timeTakenSec) > 0 ? Number(a.timeTakenSec) : Number.MAX_SAFE_INTEGER;
    const bT = Number(b.timeTakenSec) > 0 ? Number(b.timeTakenSec) : Number.MAX_SAFE_INTEGER;
    if (aT !== bT) return aT - bT;
    return String(a.completedAt || "z").localeCompare(String(b.completedAt || "z"));
  });
  return sorted.map((item, i) => ({ ...item, rank: i + 1 }));
};

export default function TeacherLiveMonitor({
  session: initialSession,
  isAdmin = false,
  onClose,
  onSessionEnded,
}: TeacherLiveMonitorProps) {
  const [session, setSession] = useState<EduLiveSession>(initialSession);
  const [participants, setParticipants] = useState<EduParticipant[]>([]);
  const [remainingSec, setRemainingSec] = useState<number>(initialSession.durationSec || 300);
  const [ending, setEnding] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const fetchMonitorSnapshot = async () => {
    setSyncing(true);
    try {
      const res = await eduApi<{
        session: EduLiveSession;
        participants: EduParticipant[];
      }>(`/sessions/${initialSession.id}/monitor`, { isAdmin });
      if (res.session) setSession(res.session);
      if (Array.isArray(res.participants)) setParticipants(sortLeaderboard(res.participants));
    } catch (err) {
      console.warn("Monitor fetch notice:", (err as Error)?.message);
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    fetchMonitorSnapshot();

    // Real-time Firestore onSnapshot listeners for instant cross-device updates
    const unsubSession = subscribeLiveSessionDoc(initialSession.id, (updated) => {
      if (updated) setSession(updated);
    });
    const unsubParts = subscribeLiveSessionParticipants(initialSession.id, (list) => {
      if (list.length > 0) setParticipants(sortLeaderboard(list));
    });

    // Periodic server reconciliation every 4s for complete reliability
    const poll = setInterval(() => {
      fetchMonitorSnapshot();
    }, 4000);

    return () => {
      unsubSession();
      unsubParts();
      clearInterval(poll);
    };
  }, [initialSession.id]);

  // Countdown timer
  useEffect(() => {
    const updateClock = () => {
      if (session.status === "ended") {
        setRemainingSec(0);
        return;
      }
      if (!session.endsAt) return;
      const diff = Math.max(0, Math.floor((new Date(session.endsAt).getTime() - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, [session.endsAt, session.status]);

  const handleEndSession = async () => {
    setEnding(true);
    try {
      const res = await eduApi<{
        session: EduLiveSession;
        leaderboard: EduParticipant[];
      }>(`/sessions/${session.id}/end`, { method: "POST", isAdmin });
      if (res.session) setSession(res.session);
      if (Array.isArray(res.leaderboard)) setParticipants(res.leaderboard);
      if (onSessionEnded) onSessionEnded();
    } catch (err) {
      console.error("End session failed:", err);
    } finally {
      setEnding(false);
    }
  };

  const ranked = useMemo(() => sortLeaderboard(participants), [participants]);
  const completedCount = ranked.filter((p) => p.status === "completed").length;
  const activePlayingCount = ranked.length - completedCount;
  const leader = ranked[0] || null;
  const podium = ranked.slice(0, 3);

  const barData = useMemo(
    () =>
      ranked.slice(0, 12).map((p) => ({
        name: p.studentName.length > 12 ? `${p.studentName.slice(0, 11)}…` : p.studentName,
        Score: p.score,
        Correct: p.correctAnswers,
        Incorrect: p.incorrectAnswers,
      })),
    [ranked]
  );

  const pieData = useMemo(
    () => [
      { name: "Completed", value: completedCount, color: "#059669" },
      { name: "Playing", value: activePlayingCount, color: "#4f46e5" },
    ],
    [completedCount, activePlayingCount]
  );

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-slate-50 rounded-3xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[95vh] flex flex-col overflow-hidden">
        {/* Top Live Header */}
        <div className="px-5 sm:px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-300">
              {session.status === "ended" ? (
                <span className="text-amber-400 font-bold">SESSION ENDED</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  LIVE MULTIPLAYER MONITOR
                </span>
              )}
              <span>·</span>
              <span className="font-mono">Session Code: {session.sessionCode}</span>
              <span>·</span>
              <span>{session.grade}</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-white truncate mt-0.5">
              {session.gameTitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 font-mono text-sm font-bold tabular-nums flex items-center gap-2">
              <Clock size={15} className={remainingSec <= 30 && session.status !== "ended" ? "text-rose-400" : "text-emerald-400"} />
              {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
            </div>

            <button
              type="button"
              onClick={fetchMonitorSnapshot}
              className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              title="Refresh live data"
            >
              <RefreshCw size={16} className={syncing ? "animate-spin" : ""} />
            </button>

            {session.status !== "ended" && (
              <button
                type="button"
                disabled={ending}
                onClick={handleEndSession}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <StopCircle size={16} /> {ending ? "Ending..." : "End Live Session"}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close monitor"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Users size={14} className="text-indigo-600" /> Total Participants
              </div>
              <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {ranked.length}{" "}
                <span className="text-sm font-medium text-slate-400">/ {session.maxParticipants}</span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Play size={14} className="text-indigo-600" /> Currently Playing
              </div>
              <div className="text-2xl font-bold text-indigo-700 tabular-nums mt-1">
                {activePlayingCount}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-emerald-600" /> Completed
              </div>
              <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                {completedCount}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Crown size={14} className="text-amber-500" /> Current Leader
              </div>
              <div className="text-base font-bold text-slate-900 truncate mt-1">
                {leader ? leader.studentName : "Waiting for students..."}
              </div>
              {leader && (
                <div className="text-xs text-slate-500 tabular-nums">
                  {leader.score} pts · {leader.correctAnswers} correct
                </div>
              )}
            </div>
          </div>

          {/* Final Winners Podium (highlighted prominently when session ends, or top 3 live preview) */}
          {podium.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Trophy size={18} className="text-amber-500" />
                  {session.status === "ended"
                    ? "Final Winners — இறுதி வெற்றியாளர்கள்"
                    : "Live Top 3 Standings — நேரடி முன்னிலை"}
                </h3>
                <span className="text-xs text-slate-500">
                  Ranked by Correct Answers → Score → Shortest Time
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {podium.map((winner, index) => {
                  const labels = ["1st Place — Winner", "2nd Place — Runner-up", "3rd Place"];
                  const styles = [
                    "bg-amber-50 border-amber-300 text-amber-950",
                    "bg-slate-50 border-slate-300 text-slate-900",
                    "bg-orange-50/70 border-orange-200 text-orange-950",
                  ];
                  return (
                    <div
                      key={winner.id}
                      className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${styles[index]}`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold opacity-80">{labels[index]}</div>
                        <div className="text-lg font-bold truncate mt-0.5">{winner.studentName}</div>
                        <div className="text-xs opacity-75 tabular-nums mt-1">
                          {winner.correctAnswers} correct · {winner.incorrectAnswers} wrong · {winner.timeTakenSec}s
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-2xl font-bold tabular-nums">{winner.score}</div>
                        <div className="text-[11px] font-semibold opacity-70">PTS</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Charts Row (Recharts) */}
          {ranked.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-5">
                <h3 className="text-sm font-bold text-slate-900 mb-3">
                  Student Scores &amp; Correct Answers (Real-Time Performance)
                </h3>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={barData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
                      <Tooltip />
                      <Bar dataKey="Score" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Correct" fill="#059669" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col">
                <h3 className="text-sm font-bold text-slate-900 mb-3">Completion Breakdown</h3>
                <div className="h-48 w-full flex-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={44}
                        outerRadius={72}
                        paddingAngle={4}
                      >
                        {pieData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex items-center justify-center gap-5 text-xs font-semibold text-slate-600 pt-2">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" /> Completed ({completedCount})
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-indigo-600" /> Playing ({activePlayingCount})
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Full Real-Time Leaderboard Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Award size={17} className="text-indigo-600" />
                Live Leaderboard &amp; Student Progress ({ranked.length})
              </h3>
              <span className="text-xs text-slate-500">
                Private view — Students only see their own rank
              </span>
            </div>

            {ranked.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                மாணவர்கள் இணைவதற்காகக் காத்திருக்கிறது... (Waiting for students from your school to join this live session)
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 text-xs font-bold border-b border-slate-200">
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Student Name</th>
                      <th className="px-4 py-3 text-center">Correct</th>
                      <th className="px-4 py-3 text-center">Incorrect</th>
                      <th className="px-4 py-3 text-center">Score</th>
                      <th className="px-4 py-3">Progress</th>
                      <th className="px-4 py-3 text-center">Time</th>
                      <th className="px-4 py-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ranked.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatOrdinalPlace(p.rank)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{p.studentName}</div>
                          <div className="text-xs text-slate-500">{p.grade}</div>
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-emerald-700 tabular-nums">
                          {p.correctAnswers}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-rose-600 tabular-nums">
                          {p.incorrectAnswers}
                        </td>
                        <td className="px-4 py-3 text-center font-bold text-indigo-700 tabular-nums">
                          {p.score}
                        </td>
                        <td className="px-4 py-3 min-w-[140px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  p.status === "completed" ? "bg-emerald-600" : "bg-indigo-600"
                                }`}
                                style={{ width: `${Math.min(100, p.progressPct || 0)}%` }}
                              />
                            </div>
                            <span className="text-xs font-mono tabular-nums text-slate-600 w-9 text-right">
                              {p.progressPct || 0}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center font-mono text-xs text-slate-600 tabular-nums">
                          {p.timeTakenSec ? `${p.timeTakenSec}s` : "—"}
                        </td>
                        <td className="px-4 py-3 text-right text-xs font-semibold">
                          {p.status === "completed" ? (
                            <span className="text-emerald-700">Completed</span>
                          ) : (
                            <span className="text-indigo-700">Playing</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
