import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { db } from "./firebase";

// ============================================================================
// AGARAM DHINES EDU GAMES — ISOLATED CLIENT API, SESSION & REAL-TIME LISTENERS
// Uses completely independent localStorage key (`agaram_edu_games_session`) so
// it NEVER interferes with Paid Student / Admin / Staff `userSession`.
// ============================================================================

export const EDU_GRADES = [
  "Grade 06",
  "Grade 07",
  "Grade 08",
  "Grade 09",
  "Grade 10",
  "Grade 11",
] as const;

export const EDU_EDUCATION_LEVEL_PRESETS = [
  "Primary (Grades 1–5)",
  "Grade 06",
  "Grade 07",
  "Grade 08",
  "Grade 09",
  "Grade 10",
  "Grade 11",
  "G.C.E. O/L",
  "G.C.E. A/L",
  "Grade 12",
  "Grade 13",
  "University / Higher Ed",
  "General / Any Level",
] as const;

export const AGARAM_PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.agaram.dhines.online.academy&pcampaignid=web_share";

export const AGARAM_CANONICAL_ORIGIN = "https://agaramdhines.lk";

export const buildGameShareUrl = (gameCode: string, useCurrentOrigin = false): string => {
  const cleanCode = encodeURIComponent(String(gameCode || "").trim().toUpperCase());
  const origin =
    useCurrentOrigin && typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : AGARAM_CANONICAL_ORIGIN;
  return `${origin}/edu-games/play/${cleanCode}`;
};

export type EduGrade = (typeof EDU_GRADES)[number];
export type EduGameVisibility = "PUBLIC" | "SCHOOL" | "PAID_STUDENTS";
export type EduGameMode = "live" | "scheduled" | "both";
export type EduStudentAccountType = "school" | "general";
export type EduShareChannel = "whatsapp" | "facebook" | "copy_link" | "native_share";

export interface EduGameQuestionItem {
  prompt: string;
  options: string[];
  correctIndex: number;
  matchLeft: string;
  matchRight: string;
  scrambleWord: string;
  clue: string;
  explanation: string;
}

export interface EduGameStructuredData {
  title: string;
  description: string;
  howToPlay: string;
  grade: string;
  subject?: string;
  topic?: string;
  educationLevel?: string;
  gameStyle: string;
  items: EduGameQuestionItem[];
}

export interface EduGamesSession {
  token: string;
  role: "teacher" | "student";
  user: {
    id: string;
    role: "teacher" | "student";
    accountType?: EduStudentAccountType;
    username: string;
    teacherName?: string;
    studentName?: string;
    grade?: string;
    schoolId: string;
    schoolCode: string;
    schoolName: string;
    teacherId?: string;
    teacherNameRef?: string;
    avatar?: string;
    subject?: string;
    phone?: string;
    bio?: string;
    createdAt?: string;
  };
}

export interface EduSchool {
  id: string;
  schoolName: string;
  schoolCode: string;
  teacherId: string;
  teacherName: string;
  studentCount?: number;
  gameCount?: number;
  createdAt: string;
}

export interface EduGame {
  id: string;
  gameCode: string;
  title: string;
  description: string;
  grade: string;
  grades?: string[];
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
  status: "draft" | "published";
  approvalStatus?: "approved" | "pending_review" | "rejected";
  moderationStatus?: "active" | "hidden" | "sharing_suspended";
  playCount?: number;
  likeCount?: number;
  commentCount?: number;
  shareCount?: number;
  verifiedLikeScore?: number;
  viewerHasLiked?: boolean;
  durationSec: number;
  ownerRole: "admin" | "teacher" | "student";
  ownerId: string;
  ownerName?: string;
  schoolId: string;
  schoolName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EduGameComment {
  id: string;
  gameId: string;
  authorDisplayName: string;
  authorRole: "student" | "teacher" | "admin";
  body: string;
  createdAt: string;
  canDelete?: boolean;
  canModerate?: boolean;
}

export interface EduPublicGamePreview {
  id: string;
  gameCode: string;
  title: string;
  description: string;
  grade: string;
  grades?: string[];
  subject?: string;
  topic?: string;
  educationLevel?: string;
  gameStyle?: string;
  thumbnail: string;
  visibility: EduGameVisibility;
  ownerRole: "admin" | "teacher" | "student";
  ownerName?: string;
  schoolName?: string;
  durationSec: number;
  playCount: number;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  viewerHasLiked?: boolean;
  allowGuestPlay?: boolean;
  sharingSuspended?: boolean;
}

export interface EduLiveSession {
  id: string;
  sessionCode: string;
  gameId: string;
  gameCode?: string;
  gameTitle: string;
  grade: string;
  visibility: "PUBLIC" | "SCHOOL";
  schoolId: string;
  schoolName?: string;
  hostId: string;
  hostRole: "admin" | "teacher";
  hostName?: string;
  status: "waiting" | "active" | "ended";
  durationSec: number;
  maxParticipants: number;
  startedAt: string;
  endsAt: string;
  endedAt?: string;
  participantCount?: number;
  completedCount?: number;
}

export interface EduParticipant {
  id: string;
  sessionId: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  grade: string;
  status: "joined" | "playing" | "completed";
  score: number;
  correctAnswers: number;
  incorrectAnswers: number;
  progressPct: number;
  timeTakenSec: number;
  rank: number;
  joinedAt: string;
  completedAt?: string;
  updatedAt: string;
}

export interface EduSchedule {
  id: string;
  gameId: string;
  gameCode?: string;
  gameTitle: string;
  grade: string;
  visibility: "PUBLIC" | "SCHOOL";
  schoolId: string;
  schoolName?: string;
  hostId: string;
  hostRole: "admin" | "teacher";
  hostName?: string;
  startTime: string;
  endTime: string;
  durationSec: number;
  status: "scheduled" | "active" | "closed";
  createdAt: string;
}

export interface EduResult {
  id: string;
  gameId: string;
  gameTitle: string;
  mode: "live" | "scheduled" | "practice";
  sessionId?: string;
  scheduleId?: string;
  schoolId: string;
  schoolName?: string;
  studentId: string;
  studentName: string;
  grade: string;
  score: number;
  correctAnswers: number;
  incorrectAnswers: number;
  timeTakenSec: number;
  rank?: number | null;
  totalParticipants?: number;
  submittedAt: string;
}

// ---------------- Isolated EDU GAMES Session Storage ----------------
const EDU_SESSION_KEY = "agaram_edu_games_session_v1";

export const getEduGamesSession = (): EduGamesSession | null => {
  try {
    const raw = localStorage.getItem(EDU_SESSION_KEY) || sessionStorage.getItem(EDU_SESSION_KEY);
    if (!raw || raw === "null" || raw === "undefined") return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.token && parsed.role && parsed.user) return parsed;
  } catch (_) {}
  return null;
};

export const saveEduGamesSession = (session: EduGamesSession) => {
  try {
    const raw = JSON.stringify(session);
    localStorage.setItem(EDU_SESSION_KEY, raw);
    sessionStorage.setItem(EDU_SESSION_KEY, raw);
  } catch (_) {}
};

export const clearEduGamesSession = () => {
  try {
    localStorage.removeItem(EDU_SESSION_KEY);
    sessionStorage.removeItem(EDU_SESSION_KEY);
  } catch (_) {}
};

// ---------------- Fetch Helper ----------------
interface ApiOptions {
  method?: string;
  body?: any;
  isAdmin?: boolean;
  skipAuth?: boolean;
  authToken?: string;
}

export const eduApi = async <T = any>(endpoint: string, options: ApiOptions = {}): Promise<T> => {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (options.isAdmin) {
    headers["x-edu-admin-key"] = "AGARAM_MAIN_ADMIN_PORTAL";
  } else if (options.authToken) {
    headers["Authorization"] = `Bearer ${options.authToken}`;
  } else if (!options.skipAuth) {
    const session = getEduGamesSession();
    if (session?.token) {
      headers["Authorization"] = `Bearer ${session.token}`;
    }
  }

  const res = await fetch(`/api/edu-games${endpoint}`, {
    method: options.method || "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
};

// ---------------- Real-Time Firestore onSnapshot Listeners ----------------
export const subscribeLiveSessionDoc = (
  sessionId: string,
  onChange: (session: EduLiveSession | null) => void
) => {
  try {
    const ref = doc(db, "eduGamesLiveSessions", sessionId);
    return onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          onChange({ id: snap.id, ...(snap.data() as any) });
        }
      },
      (err) => {
        console.warn("[EduGames] Session snapshot notice:", err?.message);
      }
    );
  } catch {
    return () => {};
  }
};

export const subscribeLiveSessionParticipants = (
  sessionId: string,
  onChange: (participants: EduParticipant[]) => void
) => {
  try {
    const q = query(collection(db, "eduGamesParticipants"), where("sessionId", "==", sessionId));
    return onSnapshot(
      q,
      (snap) => {
        const list: EduParticipant[] = [];
        snap.forEach((d) => {
          list.push({ id: d.id, ...(d.data() as any) });
        });
        onChange(list);
      },
      (err) => {
        console.warn("[EduGames] Participants snapshot notice:", err?.message);
      }
    );
  } catch {
    return () => {};
  }
};

// ---------------- Ordinal Formatter (1st Place, 2nd Place, 3rd Place) ----------------
export const formatOrdinalPlace = (rank: number | null | undefined): string => {
  if (!rank || rank < 1) return "—";
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${rank}th Place`;
  switch (rank % 10) {
    case 1:
      return `${rank}st Place`;
    case 2:
      return `${rank}nd Place`;
    case 3:
      return `${rank}rd Place`;
    default:
      return `${rank}th Place`;
  }
};

// ---------------- Starter Tamil Educational HTML/CSS/JS Templates ----------------
export const STARTER_GAME_TEMPLATES = [
  {
    id: "tamil_grammar_quiz",
    label: "தமிழ் இலக்கண வினாடி வினா (Tamil Grammar Quiz)",
    title: "தமிழ் இலக்கண வினாடி வினா",
    description: "தரம் 06–11 மாணவர்களுக்கான தமிழ் இலக்கணம் மற்றும் இலக்கிய பல்தேர்வு விளையாட்டு.",
    htmlCode: `<div class="quiz-wrap">
  <div class="quiz-header">
    <div class="badge" id="qCount">வினா 1 / 5</div>
    <div class="score-pill">புள்ளிகள்: <span id="scoreVal">0</span></div>
  </div>
  <div class="progress-track"><div class="progress-bar" id="progBar"></div></div>
  <h2 id="questionText" class="q-title"></h2>
  <div id="optionsGrid" class="options-grid"></div>
  <div id="feedback" class="feedback"></div>
</div>`,
    cssCode: `body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #f8fafc; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box; }
.quiz-wrap { width: 100%; max-width: 560px; background: #1e293b; border: 1px solid #334155; border-radius: 20px; padding: 24px; box-shadow: 0 20px 40px rgba(0,0,0,0.35); }
.quiz-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; font-size: 14px; font-weight: 700; }
.badge { color: #94a3b8; }
.score-pill { color: #34d399; font-variant-numeric: tabular-nums; }
.progress-track { height: 8px; background: #0f172a; border-radius: 99px; overflow: hidden; margin-bottom: 20px; }
.progress-bar { height: 100%; width: 0%; background: linear-gradient(90deg, #4f46e5, #10b981); transition: width 0.3s ease; }
.q-title { font-size: 20px; line-height: 1.5; margin: 0 0 20px; color: #ffffff; }
.options-grid { display: grid; gap: 12px; }
.opt-btn { width: 100%; text-align: left; padding: 14px 16px; border-radius: 14px; border: 1px solid #475569; background: #0f172a; color: #f1f5f9; font-size: 15px; font-weight: 600; cursor: pointer; transition: transform 0.15s, border-color 0.15s, background 0.15s; }
.opt-btn:hover:not(:disabled) { border-color: #6366f1; background: #1e1b4b; transform: translateY(-1px); }
.opt-btn.correct { background: #064e3b; border-color: #10b981; color: #ecfdf5; }
.opt-btn.wrong { background: #7f1d1d; border-color: #ef4444; color: #fef2f2; }
.feedback { min-height: 28px; margin-top: 16px; font-weight: 700; font-size: 14px; text-align: center; }`,
    jsCode: `const questions = [
  { q: "தமிழ் மொழியில் உள்ள உயிரெழுத்துகள் எத்தனை?", opts: ["10", "12", "18", "247"], ans: 1 },
  { q: "திருக்குறளை இயற்றியவர் யார்?", opts: ["ஔவையார்", "கம்பர்", "திருவள்ளுவர்", "பாரதியார்"], ans: 2 },
  { q: "மெய்யெழுத்துகள் எத்தனை வகைப்படும்?", opts: ["2", "3", "4", "5"], ans: 1 },
  { q: "'யாதும் ஊரே யாவரும் கேளிர்' என்ற பாடலைப் பாடியவர்?", opts: ["கணியன் பூங்குன்றனார்", "இளங்கோவடிகள்", "நக்கீரர்", "கபிலர்"], ans: 0 },
  { q: "ஐம்பெருங்காப்பியங்களில் ஒன்று எது?", opts: ["நன்னூல்", "சிலப்பதிகாரம்", "தொல்காப்பியம்", "நாலடியார்"], ans: 1 }
];
let idx = 0, score = 0, correct = 0, incorrect = 0;
const startTs = Date.now();
function render() {
  if (idx >= questions.length) {
    const timeTakenSec = Math.max(1, Math.round((Date.now() - startTs) / 1000));
    document.querySelector(".quiz-wrap").innerHTML =
      '<div style="text-align:center;padding:24px 8px;">' +
      '<h2 style="color:#34d399;margin:0 0 10px;">விளையாட்டு முடிந்தது!</h2>' +
      '<p style="font-size:18px;font-weight:800;margin:8px 0;">மதிப்பெண்: ' + score + ' / ' + (questions.length * 20) + '</p>' +
      '<p style="color:#94a3b8;font-size:14px;">சரியான விடைகள்: ' + correct + ' · தவறானவை: ' + incorrect + ' · நேரம்: ' + timeTakenSec + 's</p>' +
      '</div>';
    if (window.EduGameBridge) {
      window.EduGameBridge.finishGame({ score, correctAnswers: correct, incorrectAnswers: incorrect, timeTakenSec });
    }
    return;
  }
  const item = questions[idx];
  document.getElementById("qCount").textContent = "வினா " + (idx + 1) + " / " + questions.length;
  document.getElementById("scoreVal").textContent = score;
  document.getElementById("progBar").style.width = Math.round((idx / questions.length) * 100) + "%";
  document.getElementById("questionText").textContent = item.q;
  document.getElementById("feedback").textContent = "";
  const grid = document.getElementById("optionsGrid");
  grid.innerHTML = "";
  item.opts.forEach((opt, i) => {
    const btn = document.createElement("button");
    btn.className = "opt-btn";
    btn.textContent = opt;
    btn.onclick = () => selectOption(i, btn);
    grid.appendChild(btn);
  });
}
function selectOption(choice, btn) {
  const item = questions[idx];
  const all = document.querySelectorAll(".opt-btn");
  all.forEach(b => b.disabled = true);
  if (choice === item.ans) {
    btn.classList.add("correct");
    score += 20;
    correct++;
    document.getElementById("feedback").innerHTML = '<span style="color:#34d399;">சரியான விடை! +20 புள்ளிகள்</span>';
  } else {
    btn.classList.add("wrong");
    all[item.ans].classList.add("correct");
    incorrect++;
    document.getElementById("feedback").innerHTML = '<span style="color:#fb7185;">தவறான விடை — சரியான விடை பச்சையில் காட்டப்பட்டுள்ளது</span>';
  }
  const pct = Math.round(((idx + 1) / questions.length) * 100);
  if (window.EduGameBridge) {
    window.EduGameBridge.reportProgress({ score, correctAnswers: correct, incorrectAnswers: incorrect, progressPct: pct });
  }
  idx++;
  setTimeout(render, 950);
}
render();`,
  },
  {
    id: "tamil_word_match",
    label: "எதிர்ச்சொல் பொருத்தம் (Tamil Antonym Match)",
    title: "தமிழ் எதிர்ச்சொல் விளையாட்டு",
    description: "கொடுக்கப்பட்ட தமிழ்ச் சொல்லுக்குச் சரியான எதிர்ச்சொல்லைத் தேர்ந்தெடுக்கும் வேக விளையாட்டு.",
    htmlCode: `<div class="card">
  <div class="top">
    <span id="step">1 / 5</span>
    <span id="pts">0 புள்ளிகள்</span>
  </div>
  <div class="prompt-label">சரியான எதிர்ச்சொல்லைத் தேர்ந்தெடுக்கவும்</div>
  <div class="word-box" id="wordBox"></div>
  <div class="choices" id="choices"></div>
</div>`,
    cssCode: `body { margin:0; font-family: system-ui, sans-serif; background:#0f172a; color:#f8fafc; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:16px; box-sizing:border-box; }
.card { width:100%; max-width:520px; background:#1e293b; border:1px solid #334155; border-radius:20px; padding:24px; text-align:center; }
.top { display:flex; justify-content:space-between; font-size:13px; font-weight:700; color:#94a3b8; margin-bottom:18px; }
.prompt-label { font-size:13px; color:#cbd5e1; margin-bottom:8px; }
.word-box { font-size:28px; font-weight:800; color:#f8fafc; background:#0f172a; border:1px solid #475569; border-radius:16px; padding:20px; margin-bottom:20px; }
.choices { display:grid; grid-template-columns: 1fr 1fr; gap:12px; }
.ch-btn { padding:14px; border-radius:14px; border:1px solid #475569; background:#0f172a; color:#f8fafc; font-size:16px; font-weight:700; cursor:pointer; }
.ch-btn.ok { background:#065f46; border-color:#10b981; }
.ch-btn.no { background:#881337; border-color:#f43f5e; }`,
    jsCode: `const pairs = [
  { w: "வெற்றி", opts: ["தோல்வி", "மகிழ்ச்சி", "அறிவு", "ஒளி"], a: 0 },
  { w: "இன்பம்", opts: ["வளமை", "துன்பம்", "நன்மை", "அமைதி"], a: 1 },
  { w: "ஒளி", opts: ["காலை", "வானம்", "இருள்", "நிலவு"], a: 2 },
  { w: "நன்மை", opts: ["அன்பு", "பண்பு", "உண்மை", "தீமை"], a: 3 },
  { w: "பழையது", opts: ["புதியது", "சிறியது", "பெரியது", "உயர்ந்தது"], a: 0 }
];
let i = 0, score = 0, c = 0, w = 0; const t0 = Date.now();
function draw() {
  if (i >= pairs.length) {
    const sec = Math.max(1, Math.round((Date.now() - t0) / 1000));
    document.querySelector(".card").innerHTML = '<h2 style="color:#34d399;">சிறப்பாக முடித்தீர்கள்!</h2><p style="font-size:20px;font-weight:800;">' + score + ' புள்ளிகள்</p><p style="color:#94a3b8;">சரி: ' + c + ' · தவறு: ' + w + ' · ' + sec + 's</p>';
    window.EduGameBridge && window.EduGameBridge.finishGame({ score, correctAnswers: c, incorrectAnswers: w, timeTakenSec: sec });
    return;
  }
  const p = pairs[i];
  document.getElementById("step").textContent = (i + 1) + " / " + pairs.length;
  document.getElementById("pts").textContent = score + " புள்ளிகள்";
  document.getElementById("wordBox").textContent = p.w;
  const ch = document.getElementById("choices"); ch.innerHTML = "";
  p.opts.forEach((o, idx) => {
    const b = document.createElement("button"); b.className = "ch-btn"; b.textContent = o;
    b.onclick = () => {
      document.querySelectorAll(".ch-btn").forEach(x => x.disabled = true);
      if (idx === p.a) { b.classList.add("ok"); score += 20; c++; }
      else { b.classList.add("no"); document.querySelectorAll(".ch-btn")[p.a].classList.add("ok"); w++; }
      window.EduGameBridge && window.EduGameBridge.reportProgress({ score, correctAnswers: c, incorrectAnswers: w, progressPct: Math.round(((i + 1) / pairs.length) * 100) });
      i++; setTimeout(draw, 850);
    };
    ch.appendChild(b);
  });
}
draw();`,
  },
];
