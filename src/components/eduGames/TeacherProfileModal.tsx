import React, { useState } from "react";
import {
  Camera,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Save,
  School,
  ShieldCheck,
  Trash2,
  User,
  X,
} from "lucide-react";
import { eduApi, EduGamesSession, saveEduGamesSession } from "../../lib/eduGamesApi";

interface TeacherProfileModalProps {
  session: EduGamesSession;
  onClose: () => void;
  onProfileUpdated: (updatedSession: EduGamesSession) => void;
}

export default function TeacherProfileModal({
  session,
  onClose,
  onProfileUpdated,
}: TeacherProfileModalProps) {
  const [teacherName, setTeacherName] = useState(session.user.teacherName || "");
  const [schoolName, setSchoolName] = useState(session.user.schoolName || "");
  const [subject, setSubject] = useState(session.user.subject || "");
  const [phone, setPhone] = useState(session.user.phone || "");
  const [bio, setBio] = useState(session.user.bio || "");
  const [avatar, setAvatar] = useState(session.user.avatar || "");

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Copy feedback
  const [copiedField, setCopiedField] = useState<"" | "username" | "code">("");

  // Secure Change Password section
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwText, setShowPwText] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProfileMsg(null);

    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!allowed.includes(file.type.toLowerCase())) {
      setProfileMsg({ type: "err", text: "PNG, JPG அல்லது WEBP படத்தை மட்டும் தேர்ந்தெடுக்கவும்." });
      return;
    }
    if (file.size > 300 * 1024) {
      setProfileMsg({ type: "err", text: "படத்தின் அளவு 300KB-க்கு குறைவாக இருக்க வேண்டும்." });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setAvatar(String(reader.result || ""));
    };
    reader.readAsDataURL(file);
  };

  const handleCopy = async (value: string, field: "username" | "code") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(""), 2000);
    } catch (_) {}
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    if (!teacherName.trim() || !schoolName.trim()) {
      setProfileMsg({ type: "err", text: "ஆசிரியர் பெயர் மற்றும் பாடசாலைப் பெயரை உள்ளிடவும்." });
      return;
    }

    setSavingProfile(true);
    try {
      const res = await eduApi<{ success: boolean; token: string; user: EduGamesSession["user"] }>(
        "/teacher/profile",
        {
          method: "PUT",
          body: {
            teacherName: teacherName.trim(),
            schoolName: schoolName.trim(),
            subject: subject.trim(),
            phone: phone.trim(),
            bio: bio.trim(),
            avatar,
          },
        }
      );

      const nextSession: EduGamesSession = {
        token: res.token || session.token,
        role: "teacher",
        user: {
          ...session.user,
          ...res.user,
        },
      };
      saveEduGamesSession(nextSession);
      onProfileUpdated(nextSession);
      setProfileMsg({ type: "ok", text: "உங்கள் ப்ரொஃபைல் வெற்றிகரமாகச் சேமிக்கப்பட்டது!" });
    } catch (err: any) {
      setProfileMsg({ type: "err", text: err?.message || "ப்ரொஃபைலைச் சேமிப்பதில் பிழை ஏற்பட்டது." });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (!currentPassword || !newPassword) {
      setPasswordMsg({ type: "err", text: "தற்போதைய மற்றும் புதிய கடவுச்சொற்களை உள்ளிடவும்." });
      return;
    }
    if (newPassword.length < 6) {
      setPasswordMsg({ type: "err", text: "புதிய கடவுச்சொல் குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும்." });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: "err", text: "புதிய கடவுச்சொற்கள் பொருந்தவில்லை." });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await eduApi<{ success: boolean; message?: string }>("/teacher/change-password", {
        method: "POST",
        body: { currentPassword, newPassword, confirmPassword },
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMsg({
        type: "ok",
        text: res.message || "கடவுச்சொல் பாதுகாப்பாக மாற்றப்பட்டது!",
      });
    } catch (err: any) {
      setPasswordMsg({ type: "err", text: err?.message || "கடவுச்சொல்லை மாற்றுவதில் பிழை." });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center shrink-0">
              <User size={20} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold">ஆசிரியர் ப்ரொஃபைல் (Teacher Profile)</h2>
              <p className="text-xs text-slate-300">
                புகைப்படம், விவரங்கள் மற்றும் கணக்குப் பாதுகாப்பு அமைப்புகள்
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Close profile"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* 1. Profile Photo & Details Form */}
          <form onSubmit={handleSaveProfile} className="space-y-5">
            {profileMsg && (
              <div
                className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold border ${
                  profileMsg.type === "ok"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-rose-50 border-rose-200 text-rose-800"
                }`}
              >
                {profileMsg.text}
              </div>
            )}

            {/* Avatar Upload Row */}
            <div className="flex flex-col sm:flex-row items-center gap-4 pb-5 border-b border-slate-100">
              <div className="relative">
                {avatar ? (
                  <img
                    src={avatar}
                    alt={teacherName || "Teacher avatar"}
                    className="w-24 h-24 rounded-2xl object-cover border-2 border-emerald-200 shadow-sm"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-2xl bg-emerald-50 border-2 border-emerald-100 text-emerald-700 flex items-center justify-center text-3xl font-black">
                    {(teacherName || session.user.username || "T").slice(0, 1).toUpperCase()}
                  </div>
                )}
              </div>

              <div className="text-center sm:text-left space-y-2">
                <div className="text-sm font-bold text-slate-900">
                  ப்ரொஃபைல் படம் (Profile Photo)
                </div>
                <p className="text-xs text-slate-500">
                  PNG, JPG அல்லது WEBP (அதிகபட்சம் 300KB)
                </p>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <label className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                    <Camera size={14} /> {avatar ? "படம் மாற்று" : "படம் பதிவேற்று"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </label>
                  {avatar && (
                    <button
                      type="button"
                      onClick={() => setAvatar("")}
                      className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 size={14} /> நீக்கு
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Profile Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  ஆசிரியர் பெயர் (Teacher Name) *
                </label>
                <input
                  type="text"
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  பாடசாலைப் பெயர் (School Name) *
                </label>
                <input
                  type="text"
                  value={schoolName}
                  onChange={(e) => setSchoolName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  கற்பிக்கும் பாடம் (Subject)
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="எ.கா: தமிழ் மொழியும் இலக்கியமும்"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  தொலைபேசி எண் (Phone — விருப்பம்)
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="எ.கா: 077 123 4567"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                சுருக்கக் குறிப்பு (Short Bio)
              </label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="உங்களைப் பற்றியும் உங்கள் வகுப்புகளைப் பற்றியும் சுருக்கமாக..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Save size={15} /> {savingProfile ? "சேமிக்கிறது..." : "ப்ரொஃபைலைச் சேமி"}
              </button>
            </div>
          </form>

          {/* 2. Account Credentials & Safe Password Controls */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShieldCheck size={17} className="text-indigo-600" />
              உள்நுழைவு &amp; பள்ளி விவரங்கள் (Login &amp; School Credentials)
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Username Box */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-500">
                    ஆசிரியர் Username
                  </div>
                  <div className="text-sm font-mono font-bold text-slate-900 truncate mt-0.5">
                    {session.user.username}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(session.user.username, "username")}
                  className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0"
                  title="Copy Username"
                >
                  {copiedField === "username" ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                </button>
              </div>

              {/* 6-Digit School Code Box */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                    <School size={12} /> 6-இலக்க School Code
                  </div>
                  <div className="text-sm font-mono font-extrabold text-indigo-700 tracking-wider mt-0.5">
                    {session.user.schoolCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(session.user.schoolCode, "code")}
                  className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer shrink-0"
                  title="Copy School Code"
                >
                  {copiedField === "code" ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                </button>
              </div>
            </div>

            {/* Password Security Row */}
            <div className="rounded-2xl bg-indigo-50/60 border border-indigo-100 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <Lock size={14} className="text-indigo-600" />
                    கடவுச்சொல் பாதுகாப்பு (Password Security)
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    உங்கள் பாதுகாப்பிற்காக கடவுச்சொல் மறைகுறியாக்கப்பட்டு (Encrypted) சேமிக்கப்பட்டுள்ளது; எனவே அதைப் பார்க்க முடியாது. தேவைப்பட்டால் புதிய கடவுச்சொல்லை உடனே மாற்றிக்கொள்ளலாம்.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordForm((p) => !p);
                    setPasswordMsg(null);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white border border-indigo-200 hover:bg-indigo-600 hover:text-white text-indigo-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <KeyRound size={14} /> {showPasswordForm ? "மூடு" : "கடவுச்சொல் மாற்று"}
                </button>
              </div>

              {showPasswordForm && (
                <form onSubmit={handleChangePassword} className="pt-3 border-t border-indigo-100 space-y-3">
                  {passwordMsg && (
                    <div
                      className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold border ${
                        passwordMsg.type === "ok"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                          : "bg-rose-50 border-rose-200 text-rose-800"
                      }`}
                    >
                      {passwordMsg.text}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type={showPwText ? "text" : "password"}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="தற்போதைய கடவுச்சொல்"
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input
                      type={showPwText ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="புதிய கடவுச்சொல் (6+)"
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <input
                      type={showPwText ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="மீண்டும் உள்ளிடவும்"
                      className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowPwText((p) => !p)}
                      className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      {showPwText ? <EyeOff size={14} /> : <Eye size={14} />}
                      {showPwText ? "மறை" : "தட்டச்சு செய்வதைக் காட்டு"}
                    </button>
                    <button
                      type="submit"
                      disabled={savingPassword}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                    >
                      {savingPassword ? "மாற்றுகிறது..." : "புதிய கடவுச்சொல்லைச் சேமி"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
