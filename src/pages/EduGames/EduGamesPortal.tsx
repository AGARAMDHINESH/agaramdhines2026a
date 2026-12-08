import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Gamepad2,
  GraduationCap,
  KeyRound,
  Lock,
  School,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import {
  EDU_GRADES,
  eduApi,
  getEduGamesSession,
  saveEduGamesSession,
} from "../../lib/eduGamesApi";

export default function EduGamesPortal() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Separate top-level role section: Student vs Teacher
  const [roleSection, setRoleSection] = useState<"student" | "teacher">(
    searchParams.get("role") === "teacher" ? "teacher" : "student"
  );
  const [studentMode, setStudentMode] = useState<"login" | "register">("login");
  const [teacherMode, setTeacherMode] = useState<"login" | "register">("login");

  // Student fields
  const [stuName, setStuName] = useState("");
  const [stuUsername, setStuUsername] = useState("");
  const [stuPassword, setStuPassword] = useState("");
  const [stuConfirm, setStuConfirm] = useState("");
  const [stuSchoolCode, setStuSchoolCode] = useState("");
  const [stuGrade, setStuGrade] = useState<string>("Grade 06");

  // Teacher fields
  const [tchName, setTchName] = useState("");
  const [tchSchoolName, setTchSchoolName] = useState("");
  const [tchUsername, setTchUsername] = useState("");
  const [tchPassword, setTchPassword] = useState("");
  const [tchConfirm, setTchConfirm] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const existing = getEduGamesSession();
    if (existing?.role === "teacher") {
      navigate("/edu-games/teacher", { replace: true });
    } else if (existing?.role === "student") {
      navigate("/edu-games/student", { replace: true });
    }
  }, [navigate]);

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);
    try {
      const endpoint = studentMode === "register" ? "/auth/register-student" : "/auth/login-student";
      const trimmedCode = stuSchoolCode.trim();
      const payload =
        studentMode === "register"
          ? {
              studentName: stuName.trim(),
              username: stuUsername.trim(),
              password: stuPassword,
              confirmPassword: stuConfirm,
              ...(trimmedCode ? { schoolCode: trimmedCode } : {}),
              grade: stuGrade,
            }
          : {
              username: stuUsername.trim(),
              password: stuPassword,
              ...(trimmedCode ? { schoolCode: trimmedCode } : {}),
            };

      const res = await eduApi<{ token: string; user: any }>(endpoint, {
        method: "POST",
        body: payload,
        skipAuth: true,
      });

      saveEduGamesSession({
        token: res.token,
        role: "student",
        user: res.user,
      });

      const nextPath = searchParams.get("next") || "";
      const safeNext = nextPath.startsWith("/edu-games") && !nextPath.startsWith("//") ? nextPath : "/edu-games/student";
      navigate(safeNext, { replace: true });
    } catch (err: any) {
      setErrorMsg(err?.message || "உள்நுழைவில் பிழை ஏற்பட்டது.");
    } finally {
      setLoading(false);
    }
  };

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);
    try {
      const endpoint = teacherMode === "register" ? "/auth/register-teacher" : "/auth/login-teacher";
      const payload =
        teacherMode === "register"
          ? {
              teacherName: tchName.trim(),
              schoolName: tchSchoolName.trim(),
              username: tchUsername.trim(),
              password: tchPassword,
              confirmPassword: tchConfirm,
            }
          : {
              username: tchUsername.trim(),
              password: tchPassword,
            };

      const res = await eduApi<{ token: string; user: any }>(endpoint, {
        method: "POST",
        body: payload,
        skipAuth: true,
      });

      saveEduGamesSession({
        token: res.token,
        role: "teacher",
        user: res.user,
      });
      navigate("/edu-games/teacher", { replace: true });
    } catch (err: any) {
      setErrorMsg(err?.message || "ஆசிரியர் உள்நுழைவில் பிழை ஏற்பட்டது.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean Top Bar */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Gamepad2 size={20} />
            </div>
            <span className="font-bold text-slate-900 text-sm sm:text-base truncate whitespace-nowrap">
              AGARAM DHINES EDU GAMES
            </span>
          </div>

          <Link
            to="/"
            className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <ArrowLeft size={15} /> Back to Academy
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 py-8 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Intro Heading */}
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <p className="text-xs font-semibold text-indigo-600">
              Free Users Educational Gaming Platform · Grades 06 – 11
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              AGARAM DHINES EDU GAMES Portal
            </h1>
            <p className="text-sm text-slate-600">
              இலங்கை முழுவதும் உள்ள மாணவர்கள் இலவசமாகப் பதிவு செய்து கல்வி விளையாட்டுகளில் பங்கேற்கலாம். பாடசாலைக் குறியீடு (School Code) இருந்தால் அதையும் இணைத்துக்கொள்ளலாம்.
            </p>
          </div>

          {/* Role Switcher (Independent Student vs Teacher Portals) */}
          <div className="max-w-md mx-auto grid grid-cols-2 gap-1.5 p-1.5 bg-slate-200/80 rounded-2xl">
            <button
              type="button"
              onClick={() => {
                setRoleSection("student");
                setErrorMsg("");
              }}
              className={`py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                roleSection === "student"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <GraduationCap size={17} /> Student Portal
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleSection("teacher");
                setErrorMsg("");
              }}
              className={`py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                roleSection === "teacher"
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Users size={17} /> Teacher Portal
            </button>
          </div>

          {/* Auth Card */}
          <div className="max-w-lg mx-auto bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            {roleSection === "student" ? (
              <div className="p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {studentMode === "login"
                        ? "மாணவர் உள்நுழைவு (Student Login)"
                        : "புதிய மாணவர் பதிவு (Student Registration)"}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {studentMode === "login"
                        ? "School Code கட்டாயம் இல்லை (Optional) — இல்லாமலும் உள்ளே நுழையலாம்"
                        : "School Code விருப்பமானது (Optional) — இல்லாமலும் பதிவு செய்யலாம்"}
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setStudentMode("login");
                        setErrorMsg("");
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        studentMode === "login" ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600"
                      }`}
                    >
                      Login
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStudentMode("register");
                        setErrorMsg("");
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        studentMode === "register" ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600"
                      }`}
                    >
                      Register
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-800">
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handleStudentSubmit} className="space-y-4">
                  {studentMode === "register" && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        மாணவர் பெயர் (Student Name) *
                      </label>
                      <div className="relative">
                        <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          required
                          value={stuName}
                          onChange={(e) => setStuName(e.target.value)}
                          placeholder="எ.கா: Kumar"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                      </div>
                    </div>
                  )}

                  {studentMode === "register" && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        தரம் (Grade 06–11) *
                      </label>
                      <select
                        value={stuGrade}
                        onChange={(e) => setStuGrade(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {EDU_GRADES.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Optional 6-Digit School Code available on BOTH Login and Registration */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-bold text-slate-700">
                        6-இலக்க School Code
                      </label>
                      <span className="text-[11px] font-medium text-slate-500">
                        கட்டாயம் இல்லை (Optional)
                      </span>
                    </div>
                    <div className="relative">
                      <KeyRound size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        maxLength={6}
                        inputMode="numeric"
                        value={stuSchoolCode}
                        onChange={(e) => setStuSchoolCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        placeholder="பாடசாலைக் குறியீடு இருந்தால் மட்டும் (எ.கா: 582641)"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm font-mono tracking-widest outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                      {studentMode === "login"
                        ? "Free / General மாணவர்கள் இதை காலியாக விட்டு உள்நுழையலாம். School Code கொடுத்தால் உங்கள் பாடசாலையின் My School Only விளையாட்டுகள் பிரத்யேகமாகக் காட்டும்."
                        : "School Code இல்லையென்றால் காலியாக விட்டு பதிவு செய்யலாம் — நீங்கள் General Games மற்றும் Admin Games அனைத்தையும் விளையாடலாம்."}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Username *
                    </label>
                    <input
                      type="text"
                      required
                      value={stuUsername}
                      onChange={(e) => setStuUsername(e.target.value)}
                      placeholder="எ.கா: kumar2026"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Password *
                    </label>
                    <div className="relative">
                      <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        value={stuPassword}
                        onChange={(e) => setStuPassword(e.target.value)}
                        placeholder="குறைந்தது 6 எழுத்துகள்"
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>

                  {studentMode === "register" && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Confirm Password *
                      </label>
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        value={stuConfirm}
                        onChange={(e) => setStuConfirm(e.target.value)}
                        placeholder="மீண்டும் கடவுச்சொல்லை உள்ளிடவும்"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {studentMode === "register" ? <UserPlus size={17} /> : <Gamepad2 size={17} />}
                    {loading
                      ? "Please wait..."
                      : studentMode === "register"
                      ? "Create Free Student Account"
                      : "Login to EDU GAMES"}
                  </button>
                </form>
              </div>
            ) : (
              <div className="p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {teacherMode === "login"
                        ? "ஆசிரியர் உள்நுழைவு (Teacher Login)"
                        : "ஆசிரியர் பதிவு & பாடசாலை உருவாக்கம்"}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      பதிவு செய்தவுடன் 6-இலக்க School Code தானாக உருவாகும்
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setTeacherMode("login");
                        setErrorMsg("");
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        teacherMode === "login" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-600"
                      }`}
                    >
                      Login
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTeacherMode("register");
                        setErrorMsg("");
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        teacherMode === "register" ? "bg-white text-emerald-700 shadow-xs" : "text-slate-600"
                      }`}
                    >
                      Register
                    </button>
                  </div>
                </div>

                {errorMsg && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-800">
                    {errorMsg}
                  </div>
                )}

                <form onSubmit={handleTeacherSubmit} className="space-y-4">
                  {teacherMode === "register" && (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          ஆசிரியர் பெயர் (Teacher Name) *
                        </label>
                        <div className="relative">
                          <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            required
                            value={tchName}
                            onChange={(e) => setTchName(e.target.value)}
                            placeholder="எ.கா: திரு. கார்த்திக்"
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          பாடசாலைப் பெயர் (School Name) *
                        </label>
                        <div className="relative">
                          <School size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            required
                            value={tchSchoolName}
                            onChange={(e) => setTchSchoolName(e.target.value)}
                            placeholder="எ.கா: Bharathi Tamil Vidyalaya"
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Username *
                    </label>
                    <input
                      type="text"
                      required
                      value={tchUsername}
                      onChange={(e) => setTchUsername(e.target.value)}
                      placeholder="எ.கா: teacher_bharathi"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Password *
                    </label>
                    <div className="relative">
                      <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        value={tchPassword}
                        onChange={(e) => setTchPassword(e.target.value)}
                        placeholder="குறைந்தது 6 எழுத்துகள்"
                        className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>

                  {teacherMode === "register" && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        Confirm Password *
                      </label>
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        value={tchConfirm}
                        onChange={(e) => setTchConfirm(e.target.value)}
                        placeholder="மீண்டும் கடவுச்சொல்லை உள்ளிடவும்"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {teacherMode === "register" ? <School size={17} /> : <Users size={17} />}
                    {loading
                      ? "Please wait..."
                      : teacherMode === "register"
                      ? "Register & Generate 6-Digit School Code"
                      : "Login to Teacher Dashboard"}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
