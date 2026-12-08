import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronRight,
  Copy,
  Edit3,
  Eye,
  Gamepad2,
  GraduationCap,
  KeyRound,
  Radio,
  RefreshCw,
  School,
  Search,
  ShieldCheck,
  StopCircle,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  EDU_GRADES,
  eduApi,
  EduGame,
  EduLiveSession,
  EduResult,
  EduSchedule,
  formatOrdinalPlace,
} from "../../lib/eduGamesApi";
import GameEditorModal from "../../components/eduGames/GameEditorModal";
import SandboxedGamePlayer from "../../components/eduGames/SandboxedGamePlayer";
import TeacherLiveMonitor from "../../components/eduGames/TeacherLiveMonitor";

interface EnrichedSchool {
  id: string;
  schoolName: string;
  schoolCode: string;
  teacherId: string;
  teacherName: string;
  teacherUsername: string;
  teacherCreatedAt?: string;
  createdAt: string;
  studentCount: number;
  gameCount: number;
  publishedGameCount: number;
  liveSessionCount: number;
  activeLiveSessionCount: number;
  scheduleCount: number;
  resultsCount: number;
}

interface EnrichedStudent {
  id: string;
  role: "student";
  studentName: string;
  username: string;
  grade: string;
  schoolId: string;
  schoolCode: string;
  schoolName: string;
  playsCount: number;
  bestScore: number;
  lastPlayedAt?: string;
  createdAt: string;
}

interface EnrichedTeacher {
  id: string;
  role: "teacher";
  teacherName: string;
  username: string;
  schoolId: string;
  schoolCode: string;
  schoolName: string;
  studentCount: number;
  gameCount: number;
  createdAt: string;
}

interface SchoolDetailsPayload {
  school: EnrichedSchool;
  students: EnrichedStudent[];
  games: EduGame[];
  liveSessions: EduLiveSession[];
  schedules: EduSchedule[];
  results: EduResult[];
}

export default function EduGamesFreeUsersAdmin() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [copiedCode, setCopiedCode] = useState("");

  // Overview Data
  const [totals, setTotals] = useState({
    totalFreeUsers: 0,
    totalSchools: 0,
    totalTeachers: 0,
    totalStudents: 0,
    totalGames: 0,
    totalLiveSessions: 0,
    activeLiveSessions: 0,
    totalSchedules: 0,
    totalResults: 0,
  });
  const [schools, setSchools] = useState<EnrichedSchool[]>([]);
  const [teachers, setTeachers] = useState<EnrichedTeacher[]>([]);
  const [students, setStudents] = useState<EnrichedStudent[]>([]);

  // Overview Tabs & Filters
  const [mainTab, setMainTab] = useState<"schools" | "users">("schools");
  const [schoolSearch, setSchoolSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<"all" | "teacher" | "student">("all");
  const [userGradeFilter, setUserGradeFilter] = useState<string>("ALL");

  // School Drill-Down State
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(
    () => searchParams.get("schoolId")
  );
  const [schoolDetails, setSchoolDetails] = useState<SchoolDetailsPayload | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<"students" | "games" | "plans" | "results">("students");

  // Inline confirmation & modals
  const [confirmDeleteSchoolId, setConfirmDeleteSchoolId] = useState<string | null>(null);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);
  const [showResetPw, setShowResetPw] = useState(false);
  const [newTeacherPw, setNewTeacherPw] = useState("");
  const [resettingPw, setResettingPw] = useState(false);
  const [previewGame, setPreviewGame] = useState<EduGame | null>(null);
  const [editorGame, setEditorGame] = useState<EduGame | null | undefined>(undefined);
  const [monitorSession, setMonitorSession] = useState<EduLiveSession | null>(null);

  const handleResetTeacherPassword = async (teacherId: string) => {
    if (newTeacherPw.trim().length < 6) {
      showToast("புதிய கடவுச்சொல் குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும்.");
      return;
    }
    setResettingPw(true);
    try {
      await eduApi(`/admin/teachers/${teacherId}/reset-password`, {
        method: "POST",
        isAdmin: true,
        body: { newPassword: newTeacherPw.trim() },
      });
      setNewTeacherPw("");
      setShowResetPw(false);
      showToast("ஆசிரியரின் கடவுச்சொல் பாதுகாப்பாக மாற்றப்பட்டது!");
    } catch (err: any) {
      showToast(err?.message || "Failed to reset password");
    } finally {
      setResettingPw(false);
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((p) => (p === msg ? "" : p)), 3500);
  };

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await eduApi<{
        totals: typeof totals;
        schools: EnrichedSchool[];
        teachers: EnrichedTeacher[];
        students: EnrichedStudent[];
      }>("/admin/overview", { isAdmin: true });
      setTotals(res.totals || totals);
      setSchools(res.schools || []);
      setTeachers(res.teachers || []);
      setStudents(res.students || []);
    } catch (err: any) {
      showToast(err?.message || "தரவுகளை ஏற்றுவதில் பிழை (Failed to load overview).");
    } finally {
      setLoading(false);
    }
  };

  const loadSchoolDetails = async (schoolId: string) => {
    setDetailsLoading(true);
    try {
      const res = await eduApi<SchoolDetailsPayload>(`/admin/schools/${schoolId}/details`, {
        isAdmin: true,
      });
      setSchoolDetails(res);
    } catch (err: any) {
      showToast(err?.message || "பள்ளி விவரங்களை ஏற்றுவதில் பிழை.");
      setSelectedSchoolId(null);
      setSearchParams({});
    } finally {
      setDetailsLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    if (selectedSchoolId) {
      loadSchoolDetails(selectedSchoolId);
    } else {
      setSchoolDetails(null);
    }
  }, [selectedSchoolId]);

  const openSchoolInspector = (schoolId: string) => {
    setDetailTab("students");
    setSelectedSchoolId(schoolId);
    setSearchParams({ schoolId });
  };

  const closeSchoolInspector = () => {
    setSelectedSchoolId(null);
    setSchoolDetails(null);
    setConfirmDeleteSchoolId(null);
    setSearchParams({});
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      showToast(`School Code ${code} நகலெடுக்கப்பட்டது!`);
      setTimeout(() => setCopiedCode(""), 2000);
    } catch (_) {}
  };

  // Admin Control Actions
  const handleRemoveStudent = async (studentId: string) => {
    try {
      await eduApi(`/admin/students/${studentId}`, { method: "DELETE", isAdmin: true });
      setConfirmDeleteStudentId(null);
      showToast("மாணவர் கணக்கு நீக்கப்பட்டது (Student removed).");
      await loadOverview();
      if (selectedSchoolId) await loadSchoolDetails(selectedSchoolId);
    } catch (err: any) {
      showToast(err?.message || "Failed to remove student");
    }
  };

  const handleDeleteSchool = async (schoolId: string) => {
    try {
      await eduApi(`/admin/schools/${schoolId}`, { method: "DELETE", isAdmin: true });
      showToast("பள்ளி மற்றும் அதன் EDU GAMES தரவுகள் நீக்கப்பட்டன.");
      closeSchoolInspector();
      await loadOverview();
    } catch (err: any) {
      showToast(err?.message || "Failed to delete school");
    }
  };

  const handleToggleGamePublish = async (game: EduGame) => {
    const nextStatus = game.status === "published" ? "draft" : "published";
    await eduApi(`/games/${game.id}`, {
      method: "PUT",
      isAdmin: true,
      body: { status: nextStatus },
    });
    showToast(nextStatus === "published" ? "கேம் வெளியிடப்பட்டது (Published)." : "கேம் வரைவாக மாற்றப்பட்டது (Draft).");
    await loadOverview();
    if (selectedSchoolId) await loadSchoolDetails(selectedSchoolId);
  };

  const handleSaveEditedGame = async (payload: any) => {
    if (payload.id) {
      await eduApi(`/games/${payload.id}`, { method: "PUT", body: payload, isAdmin: true });
      showToast("கேம் புதுப்பிக்கப்பட்டது.");
    } else {
      await eduApi("/games", { method: "POST", body: payload, isAdmin: true });
      showToast("புதிய கேம் சேமிக்கப்பட்டது.");
    }
    await loadOverview();
    if (selectedSchoolId) await loadSchoolDetails(selectedSchoolId);
  };

  const handleDeleteGame = async (game: EduGame) => {
    await eduApi(`/games/${game.id}`, { method: "DELETE", isAdmin: true });
    showToast(`"${game.title}" நீக்கப்பட்டது.`);
    await loadOverview();
    if (selectedSchoolId) await loadSchoolDetails(selectedSchoolId);
  };

  const handleEndLiveSession = async (sessionId: string) => {
    await eduApi(`/sessions/${sessionId}/end`, { method: "POST", isAdmin: true });
    showToast("Live Session முடிவுக்குக் கொண்டுவரப்பட்டது.");
    await loadOverview();
    if (selectedSchoolId) await loadSchoolDetails(selectedSchoolId);
  };

  const handleDeleteSchedule = async (scheduleId: string) => {
    await eduApi(`/schedules/${scheduleId}`, { method: "DELETE", isAdmin: true });
    showToast("திட்டமிடப்பட்ட கேம் (Schedule) நீக்கப்பட்டது.");
    await loadOverview();
    if (selectedSchoolId) await loadSchoolDetails(selectedSchoolId);
  };

  // Filtered Lists
  const filteredSchools = useMemo(() => {
    const q = schoolSearch.trim().toLowerCase();
    if (!q) return schools;
    return schools.filter(
      (s) =>
        s.schoolName.toLowerCase().includes(q) ||
        s.schoolCode.toLowerCase().includes(q) ||
        s.teacherName.toLowerCase().includes(q) ||
        (s.teacherUsername || "").toLowerCase().includes(q)
    );
  }, [schools, schoolSearch]);

  const combinedUsers = useMemo(() => {
    const list: Array<{
      id: string;
      name: string;
      username: string;
      role: "teacher" | "student";
      schoolId: string;
      schoolName: string;
      schoolCode: string;
      grade?: string;
      metricLabel: string;
      createdAt: string;
    }> = [];

    if (userRoleFilter === "all" || userRoleFilter === "teacher") {
      teachers.forEach((t) => {
        list.push({
          id: t.id,
          name: t.teacherName || t.username,
          username: t.username,
          role: "teacher",
          schoolId: t.schoolId,
          schoolName: t.schoolName,
          schoolCode: t.schoolCode,
          grade: "Teacher",
          metricLabel: `${t.studentCount} மாணவர்கள் · ${t.gameCount} கேம்ஸ்`,
          createdAt: t.createdAt,
        });
      });
    }

    if (userRoleFilter === "all" || userRoleFilter === "student") {
      students.forEach((s) => {
        if (userGradeFilter !== "ALL" && s.grade !== userGradeFilter) return;
        list.push({
          id: s.id,
          name: s.studentName || s.username,
          username: s.username,
          role: "student",
          schoolId: s.schoolId,
          schoolName: s.schoolName,
          schoolCode: s.schoolCode,
          grade: s.grade,
          metricLabel: `${s.playsCount} Plays · Best ${s.bestScore}`,
          createdAt: s.createdAt,
        });
      });
    }

    const q = userSearch.trim().toLowerCase();
    return list
      .filter((u) => {
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.schoolName.toLowerCase().includes(q) ||
          u.schoolCode.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }, [teachers, students, userRoleFilter, userGradeFilter, userSearch]);

  const formatDate = (iso?: string) => {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold shadow-xl">
          {toast}
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 mb-1">
            <ShieldCheck size={14} /> AGARAM DHINES EDU GAMES · MAIN ADMIN TOOL
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-sm">
              <School size={22} />
            </span>
            Free Users &amp; பள்ளிகள் கட்டுப்பாட்டு மையம்
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            இணைந்த பள்ளிகள், ஆசிரியர்கள், மாணவர்கள் மற்றும் ஒவ்வொரு பள்ளியும் உருவாக்கிய கேம் திட்டங்களைப் பார்வையிட்டு கட்டுப்படுத்தவும்.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate("/admin/edu-games")}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Gamepad2 size={16} /> கேம்ஸ் &amp; Live கட்டுப்பாடு
          </button>
          <button
            type="button"
            onClick={() => {
              loadOverview();
              if (selectedSchoolId) loadSchoolDetails(selectedSchoolId);
            }}
            className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={15} className={loading || detailsLoading ? "animate-spin" : ""} /> Refresh
          </button>
        </div>
      </div>

      {/* Platform Free Users KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
            <Users size={15} className="text-amber-600" /> மொத்த Free Users
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums mt-1">
            {totals.totalFreeUsers}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {totals.totalTeachers} ஆசிரியர்கள் · {totals.totalStudents} மாணவர்கள்
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
            <School size={15} className="text-emerald-600" /> இணைந்த பள்ளிகள் (Schools)
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-700 tabular-nums mt-1">
            {totals.totalSchools}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Click any school to inspect</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
            <GraduationCap size={15} className="text-indigo-600" /> இணைந்த பிள்ளைகள் (Students)
          </div>
          <div className="text-2xl sm:text-3xl font-black text-indigo-700 tabular-nums mt-1">
            {totals.totalStudents}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Grade 06 – Grade 11 Free Users</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
            <Gamepad2 size={15} className="text-violet-600" /> உருவாக்கப்பட்ட திட்டங்கள்
          </div>
          <div className="text-2xl sm:text-3xl font-black text-violet-700 tabular-nums mt-1">
            {totals.totalGames + totals.totalLiveSessions + totals.totalSchedules}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {totals.totalGames} Games · {totals.totalLiveSessions} Live · {totals.totalSchedules} Scheduled
          </div>
        </div>
      </div>

      {/* =====================================================================
          MODE A: CLICKED SCHOOL DRILL-DOWN INSPECTOR
         ===================================================================== */}
      {selectedSchoolId ? (
        <div className="space-y-5">
          {/* Back Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={closeSchoolInspector}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <ArrowLeft size={16} /> அனைத்துப் பள்ளிகளுக்கும் திரும்பு (Back to All Schools)
            </button>

            {schoolDetails && (
              <div className="flex flex-wrap items-center gap-2">
                {showResetPw ? (
                  <div className="flex items-center gap-2 bg-indigo-50 border border-indigo-200 px-3 py-1.5 rounded-xl">
                    <input
                      type="text"
                      value={newTeacherPw}
                      onChange={(e) => setNewTeacherPw(e.target.value)}
                      placeholder="புதிய கடவுச்சொல் (6+)"
                      className="px-2.5 py-1 rounded-lg border border-indigo-200 bg-white text-xs w-40 outline-none"
                    />
                    <button
                      type="button"
                      disabled={resettingPw}
                      onClick={() => handleResetTeacherPassword(schoolDetails.school.teacherId)}
                      className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                    >
                      {resettingPw ? "..." : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowResetPw(false);
                        setNewTeacherPw("");
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      ரத்து
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowResetPw(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold cursor-pointer"
                  >
                    <KeyRound size={14} /> கடவுச்சொல் மீட்டமை (Reset Password)
                  </button>
                )}

                {confirmDeleteSchoolId === schoolDetails.school.id ? (
                  <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-xl">
                    <span className="text-xs font-bold text-rose-800">
                      இந்தப் பள்ளி &amp; அதன் Free Users-ஐ நிரந்தரமாக நீக்கவா?
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteSchool(schoolDetails.school.id)}
                      className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                    >
                      ஆம், நீக்கு
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSchoolId(null)}
                      className="px-3 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      ரத்து
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSchoolId(schoolDetails.school.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
                  >
                    <Trash2 size={14} /> பள்ளியை நீக்கு (Delete School)
                  </button>
                )}
              </div>
            )}
          </div>

          {detailsLoading || !schoolDetails ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500 font-medium">
              பள்ளி விவரங்கள் ஏற்றப்படுகின்றன...
            </div>
          ) : (
            <>
              {/* School Profile Banner */}
              <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-6 text-white shadow-md">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/30 text-amber-300 text-[11px] font-bold uppercase">
                      School Space Inspector
                    </div>
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                      {schoolDetails.school.schoolName}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <UserCheck size={15} className="text-emerald-400" />
                        ஆசிரியர்: <strong className="text-white">{schoolDetails.school.teacherName}</strong>
                        {schoolDetails.school.teacherUsername && (
                          <span className="text-slate-400">(@{schoolDetails.school.teacherUsername})</span>
                        )}
                      </span>
                      <span>இணைந்த தேதி: {formatDate(schoolDetails.school.createdAt)}</span>
                    </div>
                  </div>

                  <div className="bg-white/10 border border-white/15 rounded-2xl px-4 py-3 flex items-center gap-3 w-fit">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">
                        6-Digit School Code
                      </div>
                      <div className="text-2xl font-mono font-black tracking-widest text-amber-300">
                        {schoolDetails.school.schoolCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyCode(schoolDetails.school.schoolCode)}
                      className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                      title="Copy School Code"
                    >
                      {copiedCode === schoolDetails.school.schoolCode ? <Check size={16} /> : <Copy size={16} />}
                    </button>
                  </div>
                </div>

                {/* School Specific Counts */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-5 border-t border-white/10">
                  <div className="bg-white/5 rounded-xl p-3">
                    <div className="text-[11px] text-slate-300 font-semibold">இணைந்த பிள்ளைகள்</div>
                    <div className="text-2xl font-black text-white tabular-nums mt-0.5">
                      {schoolDetails.students.length}
                    </div>
                  </div>
                  <div className="bg-white/5 rounded-xl p-3">
                    <div className="text-[11px] text-slate-300 font-semibold">உருவாக்கிய கேம்ஸ்</div>
                    <div className="text-2xl font-black text-amber-300 tabular-nums mt-0.5">
                      {schoolDetails.games.length}
                    </div>
                  </div>
                  <div className="bg-white/5 rounded-xl p-3">
                    <div className="text-[11px] text-slate-300 font-semibold">Live Sessions</div>
                    <div className="text-2xl font-black text-emerald-300 tabular-nums mt-0.5">
                      {schoolDetails.liveSessions.length}
                    </div>
                  </div>
                  <div className="bg-white/5 rounded-xl p-3">
                    <div className="text-[11px] text-slate-300 font-semibold">Scheduled திட்டங்கள்</div>
                    <div className="text-2xl font-black text-sky-300 tabular-nums mt-0.5">
                      {schoolDetails.schedules.length}
                    </div>
                  </div>
                </div>
              </div>

              {/* Drill-Down Tabs */}
              <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-2xl w-fit overflow-x-auto max-w-full">
                {(
                  [
                    ["students", `இணைந்த பிள்ளைகள் (${schoolDetails.students.length})`],
                    ["games", `உருவாக்கிய கேம்ஸ் (${schoolDetails.games.length})`],
                    [
                      "plans",
                      `Live & Scheduled திட்டங்கள் (${schoolDetails.liveSessions.length + schoolDetails.schedules.length})`,
                    ],
                    ["results", `முடிவுகள் & மதிப்பெண்கள் (${schoolDetails.results.length})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDetailTab(id)}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      detailTab === id ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* DRILL-DOWN TAB 1: STUDENTS IN THIS SCHOOL */}
              {detailTab === "students" && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-900">
                      இந்தப் பள்ளியில் இணைந்த பிள்ளைகள் ({schoolDetails.students.length})
                    </h3>
                  </div>
                  {schoolDetails.students.length === 0 ? (
                    <div className="py-12 text-center text-sm text-slate-500">
                      இந்தப் பள்ளியில் இதுவரை எந்த மாணவரும் இணையவில்லை.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="bg-slate-50 text-slate-600 text-xs font-bold border-b border-slate-200">
                            <th className="px-4 py-3">#</th>
                            <th className="px-4 py-3">மாணவர் பெயர் (Student Name)</th>
                            <th className="px-4 py-3">Username</th>
                            <th className="px-4 py-3">தரம் (Grade)</th>
                            <th className="px-4 py-3 text-center">விளையாடியவை</th>
                            <th className="px-4 py-3 text-center">உயர் மதிப்பெண்</th>
                            <th className="px-4 py-3">இணைந்த தேதி</th>
                            <th className="px-4 py-3 text-right">கட்டுப்பாடு</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {schoolDetails.students.map((st, idx) => (
                            <tr key={st.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3 text-xs text-slate-400 font-bold">{idx + 1}</td>
                              <td className="px-4 py-3 font-bold text-slate-900">{st.studentName}</td>
                              <td className="px-4 py-3 font-mono text-xs text-slate-600">@{st.username}</td>
                              <td className="px-4 py-3">
                                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold">
                                  {st.grade}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-center font-bold tabular-nums text-slate-700">
                                {st.playsCount}
                              </td>
                              <td className="px-4 py-3 text-center font-bold tabular-nums text-emerald-700">
                                {st.bestScore}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500">{formatDate(st.createdAt)}</td>
                              <td className="px-4 py-3 text-right">
                                {confirmDeleteStudentId === st.id ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveStudent(st.id)}
                                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteStudentId(null)}
                                      className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteStudentId(st.id)}
                                    className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                    title="Remove student"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* DRILL-DOWN TAB 2: GAMES CREATED BY THIS SCHOOL */}
              {detailTab === "games" && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h3 className="text-base font-bold text-slate-900">
                      இந்தப் பள்ளி உருவாக்கிய கேம்ஸ் ({schoolDetails.games.length})
                    </h3>
                  </div>
                  {schoolDetails.games.length === 0 ? (
                    <div className="py-12 text-center text-sm text-slate-500">
                      இந்தப் பள்ளியின் ஆசிரியர் இதுவரை எந்த கேமும் உருவாக்கவில்லை.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {schoolDetails.games.map((g) => (
                        <div
                          key={g.id}
                          className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-900">{g.title}</span>
                              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                {g.gameCode}
                              </span>
                              <span className="text-xs font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                {g.grade}
                              </span>
                              <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                                  g.status === "published"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                {g.status === "published" ? "Published" : "Draft"}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                              {g.description || "No description"} · Updated {formatDate(g.updatedAt)}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPreviewGame(g)}
                              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Eye size={13} /> Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditorGame(g)}
                              className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleGamePublish(g)}
                              className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold cursor-pointer"
                            >
                              {g.status === "published" ? "Unpublish" : "Publish"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteGame(g)}
                              className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                              title="Delete Game"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* DRILL-DOWN TAB 3: LIVE SESSIONS & SCHEDULED PLANS */}
              {detailTab === "plans" && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {/* Live Sessions */}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
                      <Radio size={16} className="text-rose-600" />
                      <h3 className="text-base font-bold text-slate-900">
                        Live Sessions ({schoolDetails.liveSessions.length})
                      </h3>
                    </div>
                    {schoolDetails.liveSessions.length === 0 ? (
                      <div className="py-10 text-center text-sm text-slate-500">
                        இந்தப் பள்ளியில் Live Sessions எதுவும் நடத்தப்படவில்லை.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {schoolDetails.liveSessions.map((ls) => (
                          <div key={ls.id} className="p-4 flex items-center justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900 text-sm">{ls.gameTitle}</span>
                                <span
                                  className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${
                                    ls.status === "active"
                                      ? "bg-rose-100 text-rose-700"
                                      : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {ls.status}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 mt-1">
                                Code: <span className="font-mono font-bold">{ls.sessionCode}</span> ·{" "}
                                {ls.participantCount || 0}/{ls.maxParticipants} students · {formatDate(ls.startedAt)}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setMonitorSession(ls)}
                                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                              >
                                Monitor
                              </button>
                              {ls.status === "active" && (
                                <button
                                  type="button"
                                  onClick={() => handleEndLiveSession(ls.id)}
                                  className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                  title="Force End Session"
                                >
                                  <StopCircle size={15} />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Scheduled Plans */}
                  <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
                      <Calendar size={16} className="text-indigo-600" />
                      <h3 className="text-base font-bold text-slate-900">
                        Scheduled திட்டங்கள் ({schoolDetails.schedules.length})
                      </h3>
                    </div>
                    {schoolDetails.schedules.length === 0 ? (
                      <div className="py-10 text-center text-sm text-slate-500">
                        திட்டமிடப்பட்ட கேம்ஸ் எதுவும் இல்லை.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {schoolDetails.schedules.map((sc) => (
                          <div key={sc.id} className="p-4 flex items-center justify-between gap-3">
                            <div>
                              <div className="font-bold text-slate-900 text-sm">{sc.gameTitle}</div>
                              <div className="text-xs text-slate-500 mt-1">
                                {sc.grade} · {formatDate(sc.startTime)} → {formatDate(sc.endTime)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteSchedule(sc.id)}
                              className="p-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                              title="Delete Schedule"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* DRILL-DOWN TAB 4: SCHOOL RESULTS */}
              {detailTab === "results" && (
                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
                    <Trophy size={16} className="text-amber-500" />
                    <h3 className="text-base font-bold text-slate-900">
                      பள்ளி முடிவுகள் &amp; தரவரிசை ({schoolDetails.results.length})
                    </h3>
                  </div>
                  {schoolDetails.results.length === 0 ? (
                    <div className="py-12 text-center text-sm text-slate-500">
                      இந்தப் பள்ளியின் மாணவர்கள் இன்னும் விளையாட்டு முடிவுகளைப் பதிவு செய்யவில்லை.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="bg-slate-50 text-slate-600 text-xs font-bold border-b border-slate-200">
                            <th className="px-4 py-3">மாணவர்</th>
                            <th className="px-4 py-3">கேம்</th>
                            <th className="px-4 py-3">வகை</th>
                            <th className="px-4 py-3 text-center">மதிப்பெண்</th>
                            <th className="px-4 py-3 text-center">தரவரிசை</th>
                            <th className="px-4 py-3 text-right">தேதி</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {schoolDetails.results.map((r) => (
                            <tr key={r.id}>
                              <td className="px-4 py-3 font-bold text-slate-900">{r.studentName}</td>
                              <td className="px-4 py-3 text-slate-700">{r.gameTitle}</td>
                              <td className="px-4 py-3 text-xs capitalize text-slate-500">{r.mode}</td>
                              <td className="px-4 py-3 text-center font-bold text-indigo-700 tabular-nums">
                                {r.score}
                              </td>
                              <td className="px-4 py-3 text-center text-xs font-bold">
                                {r.rank ? formatOrdinalPlace(r.rank) : "—"}
                              </td>
                              <td className="px-4 py-3 text-right text-xs text-slate-500">
                                {formatDate(r.submittedAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* =====================================================================
           MODE B: MAIN OVERVIEW — SCHOOLS DIRECTORY & ALL JOINED FREE USERS
           ===================================================================== */
        <div className="space-y-5">
          {/* Switch Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-2xl w-fit">
            <button
              type="button"
              onClick={() => setMainTab("schools")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                mainTab === "schools" ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              இணைந்த பள்ளிகள் ({schools.length})
            </button>
            <button
              type="button"
              onClick={() => setMainTab("users")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                mainTab === "users" ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              அனைத்து Free Users ({totals.totalFreeUsers})
            </button>
          </div>

          {/* MAIN TAB 1: CLICKABLE SCHOOLS DIRECTORY */}
          {mainTab === "schools" && (
            <div className="space-y-4">
              <div className="relative max-w-md">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={schoolSearch}
                  onChange={(e) => setSchoolSearch(e.target.value)}
                  placeholder="பள்ளி பெயர், 6-இலக்க Code அல்லது ஆசிரியர் பெயரைத் தேடு..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-44 rounded-2xl bg-slate-100 animate-pulse" />
                  ))}
                </div>
              ) : filteredSchools.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
                  <School size={40} className="mx-auto text-slate-300 mb-3" />
                  <h3 className="font-bold text-slate-700">இணைந்த பள்ளிகள் எதுவும் இல்லை</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Free Users போர்ட்டலில் ஆசிரியர்கள் பதிவு செய்தவுடன் அவர்களது பள்ளிகள் இங்கு தோன்றும்.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredSchools.map((sch) => (
                    <div
                      key={sch.id}
                      onClick={() => openSchoolInspector(sch.id)}
                      className="bg-white rounded-2xl border border-slate-200 hover:border-indigo-400 hover:shadow-md transition-all p-5 flex flex-col justify-between cursor-pointer group"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                            <School size={22} />
                          </div>
                          <span className="font-mono text-xs font-black px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                            Code: {sch.schoolCode}
                          </span>
                        </div>

                        <h3 className="text-lg font-black text-slate-900 mt-3 line-clamp-1 group-hover:text-indigo-700 transition-colors">
                          {sch.schoolName}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          ஆசிரியர்: <strong className="text-slate-700">{sch.teacherName}</strong>
                          {sch.teacherUsername ? ` (@${sch.teacherUsername})` : ""}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100">
                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="bg-slate-50 rounded-xl py-2">
                            <div className="text-base font-black text-indigo-700 tabular-nums">
                              {sch.studentCount}
                            </div>
                            <div className="text-[10px] font-bold text-slate-500">பிள்ளைகள்</div>
                          </div>
                          <div className="bg-slate-50 rounded-xl py-2">
                            <div className="text-base font-black text-amber-700 tabular-nums">
                              {sch.gameCount}
                            </div>
                            <div className="text-[10px] font-bold text-slate-500">கேம்ஸ்</div>
                          </div>
                          <div className="bg-slate-50 rounded-xl py-2">
                            <div className="text-base font-black text-emerald-700 tabular-nums">
                              {sch.liveSessionCount + sch.scheduleCount}
                            </div>
                            <div className="text-[10px] font-bold text-slate-500">திட்டங்கள்</div>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between text-xs font-bold text-indigo-600 group-hover:text-indigo-800">
                          <span>உள்ளே பார் &amp; கட்டுப்படுத்து</span>
                          <ChevronRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MAIN TAB 2: ALL JOINED FREE USERS */}
          {mainTab === "users" && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="பெயர், Username, பள்ளி பெயர் அல்லது School Code..."
                    className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ["all", `அனைவரும் (${totals.totalFreeUsers})`],
                      ["teacher", `ஆசிரியர்கள் (${totals.totalTeachers})`],
                      ["student", `மாணவர்கள் (${totals.totalStudents})`],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setUserRoleFilter(val)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        userRoleFilter === val
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {label}
                    </button>
                  ))}

                  {userRoleFilter !== "teacher" && (
                    <select
                      value={userGradeFilter}
                      onChange={(e) => setUserGradeFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700"
                    >
                      <option value="ALL">All Grades</option>
                      {EDU_GRADES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {combinedUsers.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  பொருந்தும் Free Users யாரும் இல்லை.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 text-xs font-bold border-b border-slate-200">
                        <th className="px-4 py-3">பெயர் &amp; Username</th>
                        <th className="px-4 py-3">பதவி / தரம்</th>
                        <th className="px-4 py-3">பள்ளி (Click to Inspect)</th>
                        <th className="px-4 py-3">School Code</th>
                        <th className="px-4 py-3">செயல்பாடு</th>
                        <th className="px-4 py-3">இணைந்த தேதி</th>
                        <th className="px-4 py-3 text-right">நடவடிக்கை</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {combinedUsers.map((u) => (
                        <tr key={`${u.role}_${u.id}`} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900">{u.name}</div>
                            <div className="text-xs font-mono text-slate-500">@{u.username}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                                u.role === "teacher"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-indigo-50 text-indigo-700"
                              }`}
                            >
                              {u.role === "teacher" ? "ஆசிரியர் (Teacher)" : u.grade || "Student"}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => u.schoolId && openSchoolInspector(u.schoolId)}
                              className="font-semibold text-indigo-700 hover:underline text-left cursor-pointer"
                            >
                              {u.schoolName || "—"}
                            </button>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-bold text-amber-800">
                            {u.schoolCode || "—"}
                          </td>
                          <td className="px-4 py-3 text-xs font-semibold text-slate-600">{u.metricLabel}</td>
                          <td className="px-4 py-3 text-xs text-slate-500">{formatDate(u.createdAt)}</td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {u.schoolId && (
                                <button
                                  type="button"
                                  onClick={() => openSchoolInspector(u.schoolId)}
                                  className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold cursor-pointer"
                                >
                                  பள்ளி பார்
                                </button>
                              )}
                              {u.role === "student" && (
                                confirmDeleteStudentId === u.id ? (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveStudent(u.id)}
                                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteStudentId(u.id)}
                                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                                    title="Remove student"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Preview Modal */}
      {previewGame && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white rounded-2xl w-full max-w-4xl overflow-hidden shadow-2xl border border-slate-200">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm sm:text-base">{previewGame.title}</h3>
                <p className="text-xs text-slate-300">
                  {previewGame.grade} · {previewGame.schoolName} · Code: {previewGame.gameCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewGame(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-3 bg-slate-100">
              <SandboxedGamePlayer
                title={previewGame.title}
                htmlCode={previewGame.htmlCode}
                cssCode={previewGame.cssCode}
                jsCode={previewGame.jsCode}
                className="w-full h-[65vh] rounded-xl bg-white"
              />
            </div>
          </div>
        </div>
      )}

      {/* Edit Game Modal */}
      {editorGame !== undefined && (
        <GameEditorModal
          role="admin"
          initialGame={editorGame}
          schools={schools as any}
          onClose={() => setEditorGame(undefined)}
          onSave={handleSaveEditedGame}
        />
      )}

      {/* Live Monitor Modal */}
      {monitorSession && (
        <TeacherLiveMonitor
          session={monitorSession}
          isAdmin={true}
          onClose={() => setMonitorSession(null)}
          onSessionEnded={() => {
            loadOverview();
            if (selectedSchoolId) loadSchoolDetails(selectedSchoolId);
          }}
        />
      )}
    </div>
  );
}
