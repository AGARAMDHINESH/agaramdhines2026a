import express, { Request, Response } from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { GoogleGenAI, MediaResolution, Type } from "@google/genai";
import { GeneratedGameItem } from "./eduGameEngines";
import {
  compileRegisteredGameEngine,
  ExtendedEduGameStyle,
  GAME_STYLE_CATALOG,
  isValidGameStyle,
} from "./engines/registry";
import { ExtendedGamePayload } from "./engines/batchAEngines";
import { stripGameAnswerKeysForStudent } from "./engines/liveSanitizer";

const router = express.Router();

// ============================================================================
// AGARAM DHINES EDU GAMES — ISOLATED BACKEND ENGINE
// Completely isolated from existing academy collections & paid student auth.
// Uses dedicated Firestore collections (`eduGames*`) via Firestore REST API
// with local resilient disk cache fallback + salted scrypt password hashing
// + HMAC-SHA256 signed session tokens + authoritative ranking/privacy engine.
// ============================================================================

const FIREBASE_PROJECT_ID = "agaram-dhines-online-academy";
const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;
const TOKEN_SECRET =
  process.env.EDU_GAMES_SECRET ||
  process.env.GEMINI_API_KEY ||
  "agaram-dhines-edu-games-hmac-secret-2026-isolated";

const STORE_FILE = path.join(process.cwd(), "tmp", "edu-games-store.json");

const COLLECTIONS = {
  schools: "eduGamesSchools",
  teachers: "eduGamesTeachers",
  students: "eduGamesStudents",
  games: "eduGames",
  liveSessions: "eduGamesLiveSessions",
  participants: "eduGamesParticipants",
  results: "eduGamesResults",
  schedules: "eduGamesSchedules",
  gameLikes: "eduGamesGameLikes",
  gameComments: "eduGamesGameComments",
  gameShares: "eduGamesGameShares",
  contentReports: "eduGamesContentReports",
  moderationLog: "eduGamesModerationLog",
} as const;

type CollectionKey = keyof typeof COLLECTIONS;

interface LocalStore {
  schools: Record<string, any>;
  teachers: Record<string, any>;
  students: Record<string, any>;
  games: Record<string, any>;
  liveSessions: Record<string, any>;
  participants: Record<string, any>;
  results: Record<string, any>;
  schedules: Record<string, any>;
  gameLikes: Record<string, any>;
  gameComments: Record<string, any>;
  gameShares: Record<string, any>;
  contentReports: Record<string, any>;
  moderationLog: Record<string, any>;
}

const emptyStore = (): LocalStore => ({
  schools: {},
  teachers: {},
  students: {},
  games: {},
  liveSessions: {},
  participants: {},
  results: {},
  schedules: {},
  gameLikes: {},
  gameComments: {},
  gameShares: {},
  contentReports: {},
  moderationLog: {},
});

let memoryStore: LocalStore = emptyStore();
let storeLoadedFromDisk = false;

const loadDiskStore = () => {
  if (storeLoadedFromDisk) return;
  storeLoadedFromDisk = true;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, "utf8");
      const parsed = JSON.parse(raw);
      memoryStore = { ...emptyStore(), ...parsed };
    }
  } catch (err) {
    console.warn("[EduGames] Disk cache load notice:", (err as Error)?.message);
  }
};

const saveDiskStore = () => {
  try {
    const dir = path.dirname(STORE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(STORE_FILE, JSON.stringify(memoryStore, null, 2), "utf8");
  } catch (err) {
    console.warn("[EduGames] Disk cache write notice:", (err as Error)?.message);
  }
};

// ---------------- Firestore REST Value Converters ----------------
const toFirestoreValue = (val: any): any => {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === "boolean") return { booleanValue: val };
  if (typeof val === "number") {
    if (Number.isInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === "string") return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((v) => toFirestoreValue(v)) } };
  }
  if (typeof val === "object") {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
};

const fromFirestoreValue = (val: any): any => {
  if (!val || typeof val !== "object") return null;
  if ("nullValue" in val) return null;
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("stringValue" in val) return String(val.stringValue);
  if ("timestampValue" in val) return String(val.timestampValue);
  if ("arrayValue" in val) {
    return Array.isArray(val.arrayValue?.values)
      ? val.arrayValue.values.map(fromFirestoreValue)
      : [];
  }
  if ("mapValue" in val) {
    const out: Record<string, any> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
};

const toFirestoreDoc = (obj: Record<string, any>) => {
  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = toFirestoreValue(v);
  }
  return { fields };
};

const fromFirestoreDoc = (docObj: any): Record<string, any> | null => {
  if (!docObj || !docObj.fields) return null;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(docObj.fields)) {
    out[k] = fromFirestoreValue(v);
  }
  if (!out.id && docObj.name) {
    const parts = String(docObj.name).split("/");
    out.id = parts[parts.length - 1];
  }
  return out;
};

// ---------------- Isolated Firestore + Resilient Local Store CRUD ----------------
const fetchWithTimeout = async (url: string, options: RequestInit = {}, timeoutMs = 4500) => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(id);
  }
};

const listCollection = async (key: CollectionKey): Promise<any[]> => {
  loadDiskStore();
  const colName = COLLECTIONS[key];
  try {
    const map: Record<string, any> = {};
    let pageToken = "";
    let fetchedAny = false;
    for (let page = 0; page < 20; page++) {
      const qs = pageToken
        ? `?pageSize=500&pageToken=${encodeURIComponent(pageToken)}`
        : "?pageSize=500";
      const res = await fetchWithTimeout(`${FIRESTORE_BASE}/${colName}${qs}`);
      if (!res.ok) break;
      fetchedAny = true;
      const data: any = await res.json();
      const docs = Array.isArray(data?.documents) ? data.documents : [];
      for (const d of docs) {
        const parsed = fromFirestoreDoc(d);
        if (parsed && parsed.id) map[parsed.id] = parsed;
      }
      if (!data?.nextPageToken) break;
      pageToken = String(data.nextPageToken);
    }
    if (fetchedAny) {
      // Merge Firestore docs with any local-only records that haven't flushed
      memoryStore[key] = { ...memoryStore[key], ...map };
      saveDiskStore();
      return Object.values(memoryStore[key]);
    }
  } catch (err) {
    console.warn(`[EduGames] Firestore list fallback (${colName}):`, (err as Error)?.message);
  }
  return Object.values(memoryStore[key]);
};

const getDocById = async (key: CollectionKey, id: string): Promise<any | null> => {
  loadDiskStore();
  if (!id) return null;
  const colName = COLLECTIONS[key];
  try {
    const res = await fetchWithTimeout(`${FIRESTORE_BASE}/${colName}/${encodeURIComponent(id)}`);
    if (res.ok) {
      const parsed = fromFirestoreDoc(await res.json());
      if (parsed) {
        memoryStore[key][id] = parsed;
        saveDiskStore();
        return parsed;
      }
    }
  } catch (_) {}
  return memoryStore[key][id] || null;
};

const setDocById = async (key: CollectionKey, id: string, data: Record<string, any>): Promise<any> => {
  loadDiskStore();
  const colName = COLLECTIONS[key];
  const record = { ...data, id };
  memoryStore[key][id] = record;
  saveDiskStore();

  try {
    await fetchWithTimeout(
      `${FIRESTORE_BASE}/${colName}/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toFirestoreDoc(record)),
      },
      5000
    );
  } catch (err) {
    console.warn(`[EduGames] Firestore write queued locally (${colName}/${id}):`, (err as Error)?.message);
  }
  return record;
};

const deleteDocById = async (key: CollectionKey, id: string): Promise<void> => {
  loadDiskStore();
  const colName = COLLECTIONS[key];
  delete memoryStore[key][id];
  saveDiskStore();
  try {
    await fetchWithTimeout(
      `${FIRESTORE_BASE}/${colName}/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      4500
    );
  } catch (_) {}
};

// ---------------- Password Hashing (Salted scrypt) & Signed Session Tokens ----------------
const hashPassword = (plain: string): string => {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain, salt, 64).toString("hex");
  return `${salt}:${derived}`;
};

const verifyPassword = (plain: string, storedHash: string): boolean => {
  if (!plain || !storedHash || !storedHash.includes(":")) return false;
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
};

interface TokenPayload {
  id: string;
  role: "teacher" | "student" | "admin";
  accountType?: "school" | "general" | "paid";
  username: string;
  name: string;
  schoolId?: string;
  schoolCode?: string;
  schoolName?: string;
  grade?: string;
  exp: number;
}

const signToken = (payload: Omit<TokenPayload, "exp">): string => {
  const full: TokenPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 30, // 30 days
  };
  const body = Buffer.from(JSON.stringify(full)).toString("base64url");
  const sig = crypto.createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
};

const verifyToken = (token: string | undefined): TokenPayload | null => {
  if (!token || !token.includes(".")) return null;
  try {
    const [body, sig] = token.split(".");
    const expected = crypto.createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
};

const extractAuth = (req: Request): TokenPayload | null => {
  const adminHeader = req.headers["x-edu-admin-key"];
  if (adminHeader === "AGARAM_MAIN_ADMIN_PORTAL") {
    return {
      id: "main_admin",
      role: "admin",
      username: "Admin",
      name: "Main Admin",
      exp: Date.now() + 3600000,
    };
  }
  const authHeader = String(req.headers.authorization || "");
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  return verifyToken(token);
};

export const extractEduGamesAuth = extractAuth;
export const signEduGamesToken = signToken;

const sanitizeUser = (u: any) => {
  if (!u) return null;
  const { passwordHash, ...safe } = u;
  return safe;
};

const generateUniqueSixDigitCode = async (): Promise<string> => {
  const schools = await listCollection("schools");
  const existing = new Set(schools.map((s) => String(s.schoolCode || "")));
  for (let i = 0; i < 60; i++) {
    const code = String(crypto.randomInt(100000, 999999));
    if (!existing.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
};

const generateUniqueGameCode = async (): Promise<string> => {
  const games = await listCollection("games");
  const existing = new Set(games.map((g) => String(g.gameCode || "").toUpperCase()));
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = "AG";
    for (let i = 0; i < 4; i++) {
      code += chars[crypto.randomInt(0, chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `AG${String(Date.now()).slice(-4)}`;
};

// ---------------- Deterministic Ranking Logic ----------------
// 1. Highest number of correct answers
// 2. Highest total score
// 3. Shortest completion time (when completed or > 0)
// 4. Consistent tie-breaker: earliest completedAt / joinedAt timestamp
const rankParticipants = (participants: any[]): any[] => {
  const sorted = [...participants].sort((a, b) => {
    const corrDiff = (Number(b.correctAnswers) || 0) - (Number(a.correctAnswers) || 0);
    if (corrDiff !== 0) return corrDiff;

    const scoreDiff = (Number(b.score) || 0) - (Number(a.score) || 0);
    if (scoreDiff !== 0) return scoreDiff;

    const aTime = Number(a.timeTakenSec) > 0 ? Number(a.timeTakenSec) : Number.MAX_SAFE_INTEGER;
    const bTime = Number(b.timeTakenSec) > 0 ? Number(b.timeTakenSec) : Number.MAX_SAFE_INTEGER;
    if (aTime !== bTime) return aTime - bTime;

    const aComp = a.completedAt ? new Date(a.completedAt).getTime() : Number.MAX_SAFE_INTEGER;
    const bComp = b.completedAt ? new Date(b.completedAt).getTime() : Number.MAX_SAFE_INTEGER;
    if (aComp !== bComp) return aComp - bComp;

    return String(a.joinedAt || "").localeCompare(String(b.joinedAt || ""));
  });

  return sorted.map((p, idx) => ({
    ...p,
    rank: idx + 1,
  }));
};

// ============================================================================
// 1. AUTHENTICATION & SCHOOL CODE ENDPOINTS
// ============================================================================

router.post("/auth/register-teacher", async (req: Request, res: Response) => {
  try {
    const { teacherName, schoolName, username, password, confirmPassword } = req.body || {};

    if (!teacherName?.trim() || !schoolName?.trim() || !username?.trim() || !password) {
      return res.status(400).json({ error: "அனைத்து விவரங்களையும் நிரப்பவும் (All fields are required)." });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: "கடவுச்சொல் குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும் (Password must be at least 6 characters)." });
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({ error: "கடவுச்சொற்கள் பொருந்தவில்லை (Passwords do not match)." });
    }

    const cleanUsername = String(username).trim().toLowerCase().replace(/\s+/g, "");
    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
      return res.status(400).json({ error: "Username 3–32 எழுத்துகள் (letters, numbers, ., _, -) மட்டுமே இருக்க வேண்டும்." });
    }

    const teachers = await listCollection("teachers");
    if (teachers.some((t) => String(t.username || "").toLowerCase() === cleanUsername)) {
      return res.status(409).json({ error: "இந்த Username ஏற்கனவே பயன்பாட்டில் உள்ளது (Username already taken)." });
    }

    const schoolCode = await generateUniqueSixDigitCode();
    const now = new Date().toISOString();
    const teacherId = `edu_tch_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const schoolId = `edu_sch_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

    const schoolDoc = {
      id: schoolId,
      schoolName: String(schoolName).trim(),
      schoolCode,
      teacherId,
      teacherName: String(teacherName).trim(),
      createdAt: now,
    };

    const teacherDoc = {
      id: teacherId,
      role: "teacher",
      teacherName: String(teacherName).trim(),
      username: cleanUsername,
      passwordHash: hashPassword(String(password)),
      schoolId,
      schoolName: String(schoolName).trim(),
      schoolCode,
      createdAt: now,
    };

    await setDocById("schools", schoolId, schoolDoc);
    await setDocById("teachers", teacherId, teacherDoc);

    const token = signToken({
      id: teacherId,
      role: "teacher",
      username: cleanUsername,
      name: teacherDoc.teacherName,
      schoolId,
      schoolCode,
      schoolName: schoolDoc.schoolName,
    });

    return res.status(201).json({
      success: true,
      token,
      user: sanitizeUser(teacherDoc),
      school: schoolDoc,
    });
  } catch (err: any) {
    console.error("[EduGames] register-teacher error:", err);
    return res.status(500).json({ error: "ஆசிரியர் பதிவில் பிழை ஏற்பட்டது." });
  }
});

router.post("/auth/login-teacher", async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body || {};
    if (!username?.trim() || !password) {
      return res.status(400).json({ error: "Username மற்றும் Password உள்ளிடவும்." });
    }
    const cleanUsername = String(username).trim().toLowerCase();
    const teachers = await listCollection("teachers");
    const teacher = teachers.find((t) => String(t.username || "").toLowerCase() === cleanUsername);

    if (!teacher || !verifyPassword(String(password), String(teacher.passwordHash || ""))) {
      return res.status(401).json({ error: "Username அல்லது Password தவறானது (Invalid teacher credentials)." });
    }

    const school = await getDocById("schools", teacher.schoolId);
    const token = signToken({
      id: teacher.id,
      role: "teacher",
      username: teacher.username,
      name: teacher.teacherName,
      schoolId: teacher.schoolId,
      schoolCode: teacher.schoolCode,
      schoolName: teacher.schoolName,
    });

    return res.json({
      success: true,
      token,
      user: sanitizeUser(teacher),
      school,
    });
  } catch (err: any) {
    console.error("[EduGames] login-teacher error:", err);
    return res.status(500).json({ error: "உள்நுழைவில் பிழை ஏற்பட்டது." });
  }
});

// Helper: resolve authoritative live student school membership from database (never trust client input alone)
const resolveVerifiedStudentSchool = async (studentId: string, fallbackSchoolId = "") => {
  const student = await getDocById("students", studentId);
  if (!student) {
    return { student: null, schoolId: "", schoolCode: "", schoolName: "", accountType: "general" as const };
  }
  const rawSchoolId = String(student.schoolId || "").trim();
  if (!rawSchoolId) {
    return { student, schoolId: "", schoolCode: "", schoolName: "", accountType: "general" as const };
  }
  const school = await getDocById("schools", rawSchoolId);
  if (school) {
    return {
      student,
      schoolId: String(school.id),
      schoolCode: String(school.schoolCode || student.schoolCode || ""),
      schoolName: String(school.schoolName || student.schoolName || ""),
      accountType: "school" as const,
    };
  }
  // Preserve existing legacy student record if school doc lookup temporarily unavailable while fallback matches
  if (fallbackSchoolId && rawSchoolId === fallbackSchoolId) {
    return {
      student,
      schoolId: rawSchoolId,
      schoolCode: String(student.schoolCode || ""),
      schoolName: String(student.schoolName || ""),
      accountType: "school" as const,
    };
  }
  return { student, schoolId: "", schoolCode: "", schoolName: "", accountType: "general" as const };
};

router.post("/auth/register-student", async (req: Request, res: Response) => {
  try {
    const { studentName, username, password, confirmPassword, schoolCode, grade } = req.body || {};

    if (!studentName?.trim() || !username?.trim() || !password) {
      return res.status(400).json({ error: "மாணவர் பெயர், Username மற்றும் Password அவசியம் (Name, Username, and Password are required)." });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: "கடவுச்சொல் குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும் (Password must be at least 6 characters)." });
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      return res.status(400).json({ error: "கடவுச்சொற்கள் பொருந்தவில்லை (Passwords do not match)." });
    }

    // Optional School Code: if provided, MUST be verified strictly on the server
    const rawSchoolCode = String(schoolCode || "").trim();
    let verifiedSchool: any = null;
    if (rawSchoolCode.length > 0) {
      const cleanCode = rawSchoolCode.replace(/\D/g, "");
      if (cleanCode.length !== 6) {
        return res.status(400).json({ error: "சரியான 6-இலக்க School Code-ஐ உள்ளிடவும் அல்லது காலியாக விடவும் (Enter a valid 6-digit School Code or leave blank)." });
      }
      const schools = await listCollection("schools");
      verifiedSchool = schools.find((s) => String(s.schoolCode || "") === cleanCode) || null;
      if (!verifiedSchool) {
        return res.status(404).json({
          error: "தவறான School Code! உங்கள் ஆசிரியரிடம் சரியான 6-இலக்க பாடசாலைக் குறியீட்டைப் பெறவும் அல்லது School Code இன்றி General Student ஆகப் பதிவு செய்யவும்.",
        });
      }
    }

    const cleanUsername = String(username).trim().toLowerCase().replace(/\s+/g, "");
    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
      return res.status(400).json({ error: "Username 3–32 எழுத்துகள் (letters, numbers, ., _, -) மட்டுமே இருக்க வேண்டும்." });
    }

    const students = await listCollection("students");
    if (students.some((s) => String(s.username || "").toLowerCase() === cleanUsername)) {
      return res.status(409).json({ error: "இந்த Username ஏற்கனவே பயன்பாட்டில் உள்ளது (Username already taken)." });
    }

    const allowedGrades = [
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
      "General / Any Level",
    ];
    const resolvedGrade = allowedGrades.includes(String(grade)) ? String(grade) : "Grade 06";

    const now = new Date().toISOString();
    const studentId = `edu_stu_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const accountType: "school" | "general" = verifiedSchool ? "school" : "general";

    const studentDoc = {
      id: studentId,
      role: "student",
      accountType,
      studentName: String(studentName).trim().slice(0, 80),
      username: cleanUsername,
      passwordHash: hashPassword(String(password)),
      grade: resolvedGrade,
      schoolId: verifiedSchool ? verifiedSchool.id : "",
      schoolCode: verifiedSchool ? verifiedSchool.schoolCode : "",
      schoolName: verifiedSchool ? verifiedSchool.schoolName : "",
      teacherId: verifiedSchool ? verifiedSchool.teacherId : "",
      teacherName: verifiedSchool ? verifiedSchool.teacherName : "",
      createdAt: now,
    };

    await setDocById("students", studentId, studentDoc);

    const token = signToken({
      id: studentId,
      role: "student",
      username: cleanUsername,
      name: studentDoc.studentName,
      schoolId: studentDoc.schoolId,
      schoolCode: studentDoc.schoolCode,
      schoolName: studentDoc.schoolName,
      grade: resolvedGrade,
    });

    return res.status(201).json({
      success: true,
      token,
      user: sanitizeUser(studentDoc),
      school: verifiedSchool,
    });
  } catch (err: any) {
    console.error("[EduGames] register-student error:", err);
    return res.status(500).json({ error: "மாணவர் பதிவில் பிழை ஏற்பட்டது." });
  }
});

router.post("/auth/login-student", async (req: Request, res: Response) => {
  try {
    const { username, password, schoolCode } = req.body || {};
    if (!username?.trim() || !password) {
      return res.status(400).json({ error: "Username மற்றும் Password உள்ளிடவும் (Username and Password are required)." });
    }

    const cleanUsername = String(username).trim().toLowerCase();
    const students = await listCollection("students");
    const student = students.find((s) => String(s.username || "").toLowerCase() === cleanUsername);

    if (!student || !verifyPassword(String(password), String(student.passwordHash || ""))) {
      return res.status(401).json({ error: "Username அல்லது Password தவறானது (Invalid credentials)." });
    }

    // Load authoritative verified school membership from the database
    let verifiedSchool: any = null;
    let verifiedSchoolId = "";
    let verifiedSchoolCode = "";
    let verifiedSchoolName = "";

    if (student.schoolId) {
      verifiedSchool = await getDocById("schools", String(student.schoolId));
      if (verifiedSchool) {
        verifiedSchoolId = String(verifiedSchool.id);
        verifiedSchoolCode = String(verifiedSchool.schoolCode || student.schoolCode || "");
        verifiedSchoolName = String(verifiedSchool.schoolName || student.schoolName || "");
      } else if (student.schoolCode) {
        const schools = await listCollection("schools");
        verifiedSchool = schools.find((s) => String(s.schoolCode || "") === String(student.schoolCode)) || null;
        if (verifiedSchool) {
          verifiedSchoolId = String(verifiedSchool.id);
          verifiedSchoolCode = String(verifiedSchool.schoolCode);
          verifiedSchoolName = String(verifiedSchool.schoolName);
        }
      }
    }

    // Optional School Code during login: allows General Students to securely link their school
    // while preventing existing school students from switching into another school's private games.
    const rawOptionalCode = String(schoolCode || "").trim();
    let updatedStudentDoc = student;
    if (rawOptionalCode.length > 0) {
      const cleanCode = rawOptionalCode.replace(/\D/g, "");
      if (cleanCode.length !== 6) {
        return res.status(400).json({
          error: "சரியான 6-இலக்க School Code-ஐ உள்ளிடவும் அல்லது காலியாக விட்டு உள்நுழையவும் (Enter a valid 6-digit School Code or leave blank).",
        });
      }
      const schools = await listCollection("schools");
      const matchedSchool = schools.find((s) => String(s.schoolCode || "") === cleanCode) || null;
      if (!matchedSchool) {
        return res.status(404).json({
          error: "தவறான School Code! சரியான 6-இலக்க பாடசாலைக் குறியீட்டை உள்ளிடவும் அல்லது அதைக் காலியாக விட்டு General Student ஆக உள்நுழையவும்.",
        });
      }
      if (verifiedSchoolId && verifiedSchoolId !== String(matchedSchool.id)) {
        return res.status(403).json({
          error: `உங்கள் கணக்கு ஏற்கனவே "${verifiedSchoolName}" பாடசாலையுடன் இணைக்கப்பட்டுள்ளது. School Code-ஐக் காலியாக விட்டு உள்நுழையவும்.`,
        });
      }
      if (!verifiedSchoolId) {
        verifiedSchool = matchedSchool;
        verifiedSchoolId = String(matchedSchool.id);
        verifiedSchoolCode = String(matchedSchool.schoolCode);
        verifiedSchoolName = String(matchedSchool.schoolName);
        updatedStudentDoc = {
          ...student,
          accountType: "school",
          schoolId: verifiedSchoolId,
          schoolCode: verifiedSchoolCode,
          schoolName: verifiedSchoolName,
          teacherId: String(matchedSchool.teacherId || ""),
          teacherName: String(matchedSchool.teacherName || ""),
          updatedAt: new Date().toISOString(),
        };
        await setDocById("students", student.id, updatedStudentDoc);
      }
    }

    const accountType: "school" | "general" = verifiedSchoolId ? "school" : "general";
    const safeUser = sanitizeUser({
      ...updatedStudentDoc,
      accountType,
      schoolId: verifiedSchoolId,
      schoolCode: verifiedSchoolCode,
      schoolName: verifiedSchoolName,
    });

    const token = signToken({
      id: student.id,
      role: "student",
      username: student.username,
      name: student.studentName,
      schoolId: verifiedSchoolId,
      schoolCode: verifiedSchoolCode,
      schoolName: verifiedSchoolName,
      grade: student.grade || "Grade 06",
    });

    return res.json({
      success: true,
      token,
      user: safeUser,
      school: verifiedSchool,
    });
  } catch (err: any) {
    console.error("[EduGames] login-student error:", err);
    return res.status(500).json({ error: "மாணவர் உள்நுழைவில் பிழை ஏற்பட்டது." });
  }
});

// Authenticated Student Endpoint: Join My School from inside Student Dashboard using 6-digit School Code
router.post("/student/join-school", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "student") {
      return res.status(401).json({ error: "மாணவர் உள்நுழைவு அவசியம் (Student login required)." });
    }

    const rawCode = String(req.body?.schoolCode || "").trim();
    const cleanCode = rawCode.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      return res.status(400).json({
        error: "சரியான 6-இலக்க School Code-ஐ உள்ளிடவும் (Please enter a valid 6-digit School Code).",
      });
    }

    const verified = await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");
    if (!verified.student) {
      return res.status(404).json({ error: "மாணவர் கணக்கு கிடைக்கவில்லை." });
    }

    const schools = await listCollection("schools");
    const matchedSchool = schools.find((s) => String(s.schoolCode || "") === cleanCode) || null;
    if (!matchedSchool) {
      return res.status(404).json({
        error: "தவறான School Code! உங்கள் ஆசிரியரிடம் சரியான 6-இலக்க பாடசாலைக் குறியீட்டைப் பெறவும்.",
      });
    }

    if (verified.schoolId && verified.schoolId !== String(matchedSchool.id)) {
      return res.status(409).json({
        error: `உங்கள் கணக்கு ஏற்கனவே "${verified.schoolName}" பாடசாலையுடன் இணைக்கப்பட்டுள்ளது.`,
      });
    }

    const updatedStudent = {
      ...verified.student,
      accountType: "school",
      schoolId: String(matchedSchool.id),
      schoolCode: String(matchedSchool.schoolCode),
      schoolName: String(matchedSchool.schoolName),
      teacherId: String(matchedSchool.teacherId || ""),
      teacherName: String(matchedSchool.teacherName || ""),
      updatedAt: new Date().toISOString(),
    };

    await setDocById("students", verified.student.id, updatedStudent);

    const token = signToken({
      id: updatedStudent.id,
      role: "student",
      username: updatedStudent.username,
      name: updatedStudent.studentName,
      schoolId: updatedStudent.schoolId,
      schoolCode: updatedStudent.schoolCode,
      schoolName: updatedStudent.schoolName,
      grade: updatedStudent.grade || "Grade 06",
    });

    return res.json({
      success: true,
      token,
      user: sanitizeUser(updatedStudent),
      school: matchedSchool,
      message: `"${matchedSchool.schoolName}" பாடசாலையில் வெற்றிகரமாக இணைந்தீர்கள்!`,
    });
  } catch (err: any) {
    console.error("[EduGames] POST /student/join-school error:", err);
    return res.status(500).json({ error: "பாடசாலையை இணைப்பதில் பிழை ஏற்பட்டது." });
  }
});

// Isolated Paid Academy Student Bridge: issues a scoped in-memory EDU GAMES token
// so Paid Academy students can Like, Comment, Share, Save Scores, and Create Games
// without modifying Paid Academy auth/userSession or Paid Academy Firestore collections.
router.post("/auth/paid-student-bridge", async (req: Request, res: Response) => {
  try {
    const rawStudentId = String(req.body?.studentId || "").trim();
    const rawName = String(req.body?.studentName || "").trim();
    const rawGrade = String(req.body?.grade || "Grade 06").trim();

    if (rawName.length < 2) {
      return res.status(400).json({ error: "Valid studentName is required." });
    }

    const cleanName = rawName.replace(/<[^>]*>/g, "").slice(0, 80);
    const cleanGrade = rawGrade.replace(/<[^>]*>/g, "").slice(0, 60) || "Grade 06";
    const idSeed = rawStudentId || `${cleanName.toLowerCase()}|${cleanGrade.toLowerCase()}`;
    const safeHash = crypto.createHash("sha256").update(idSeed).digest("hex").slice(0, 16);
    const paidEduId = `paid_stu_${safeHash}`;

    const token = signToken({
      id: paidEduId,
      role: "student",
      accountType: "paid",
      username: cleanName,
      name: cleanName,
      schoolId: "",
      schoolCode: "",
      schoolName: "Agaram Dhines Online Academy",
      grade: cleanGrade,
    });

    return res.json({
      success: true,
      token,
      user: {
        id: paidEduId,
        role: "student",
        accountType: "paid",
        studentName: cleanName,
        username: cleanName,
        grade: cleanGrade,
        schoolId: "",
        schoolCode: "",
        schoolName: "Agaram Dhines Online Academy",
      },
    });
  } catch (err) {
    console.error("[EduGames] POST /auth/paid-student-bridge error:", err);
    return res.status(500).json({ error: "Paid student bridge initialization failed." });
  }
});

router.get("/auth/me", async (req: Request, res: Response) => {
  const auth = extractAuth(req);
  if (!auth) return res.status(401).json({ error: "Unauthorized" });

  if (auth.role === "teacher") {
    const teacher = await getDocById("teachers", auth.id);
    if (!teacher) return res.status(404).json({ error: "Teacher not found" });
    const students = await listCollection("students");
    const schoolStudents = students
      .filter((s) => s.schoolId === teacher.schoolId)
      .map(sanitizeUser);
    return res.json({
      success: true,
      user: sanitizeUser(teacher),
      totalStudents: schoolStudents.length,
      students: schoolStudents,
    });
  }

  if (auth.role === "student") {
    const verified = await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");
    if (!verified.student) return res.status(404).json({ error: "Student not found" });
    return res.json({
      success: true,
      user: sanitizeUser({
        ...verified.student,
        accountType: verified.accountType,
        schoolId: verified.schoolId,
        schoolCode: verified.schoolCode,
        schoolName: verified.schoolName,
      }),
    });
  }

  return res.json({ success: true, user: auth });
});

const SAFE_AVATAR_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

router.put("/teacher/profile", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "teacher") {
      return res.status(403).json({ error: "ஆசிரியர் உள்நுழைவு அவசியம் (Teacher auth required)." });
    }

    const teacher = await getDocById("teachers", auth.id);
    if (!teacher) return res.status(404).json({ error: "ஆசிரியர் கணக்கு கிடைக்கவில்லை." });

    const body = req.body || {};
    const nextTeacherName =
      body.teacherName !== undefined ? String(body.teacherName).trim().slice(0, 80) : teacher.teacherName;
    const nextSchoolName =
      body.schoolName !== undefined ? String(body.schoolName).trim().slice(0, 120) : teacher.schoolName;
    const nextSubject =
      body.subject !== undefined ? String(body.subject).trim().slice(0, 80) : teacher.subject || "";
    const nextPhone =
      body.phone !== undefined ? String(body.phone).trim().slice(0, 24) : teacher.phone || "";
    const nextBio =
      body.bio !== undefined ? String(body.bio).trim().slice(0, 260) : teacher.bio || "";

    if (!nextTeacherName || !nextSchoolName) {
      return res.status(400).json({ error: "ஆசிரியர் பெயர் மற்றும் பாடசாலைப் பெயர் அவசியம்." });
    }

    let nextAvatar = teacher.avatar || "";
    if (body.avatar !== undefined) {
      const rawAvatar = String(body.avatar || "").trim();
      if (rawAvatar === "") {
        nextAvatar = "";
      } else {
        if (rawAvatar.length > 450000 || !SAFE_AVATAR_DATA_URL_RE.test(rawAvatar)) {
          return res.status(400).json({
            error: "சரியான PNG, JPG அல்லது WEBP படத்தை மட்டும் (300KB-க்குள்) பதிவேற்றவும்.",
          });
        }
        nextAvatar = rawAvatar;
      }
    }

    const now = new Date().toISOString();
    const updatedTeacher = {
      ...teacher,
      teacherName: nextTeacherName,
      schoolName: nextSchoolName,
      subject: nextSubject,
      phone: nextPhone,
      bio: nextBio,
      avatar: nextAvatar,
      updatedAt: now,
    };

    await setDocById("teachers", teacher.id, updatedTeacher);

    if (teacher.schoolId) {
      const school = await getDocById("schools", teacher.schoolId);
      if (school) {
        await setDocById("schools", school.id, {
          ...school,
          schoolName: nextSchoolName,
          teacherName: nextTeacherName,
          updatedAt: now,
        });
      }
    }

    const freshToken = signToken({
      id: updatedTeacher.id,
      role: "teacher",
      username: updatedTeacher.username,
      name: updatedTeacher.teacherName,
      schoolId: updatedTeacher.schoolId,
      schoolCode: updatedTeacher.schoolCode,
      schoolName: updatedTeacher.schoolName,
    });

    return res.json({
      success: true,
      token: freshToken,
      user: sanitizeUser(updatedTeacher),
    });
  } catch (err) {
    console.error("[EduGames] PUT /teacher/profile error:", err);
    return res.status(500).json({ error: "ப்ரொஃபைலைச் சேமிப்பதில் பிழை ஏற்பட்டது." });
  }
});

router.post("/teacher/change-password", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "teacher") {
      return res.status(403).json({ error: "ஆசிரியர் உள்நுழைவு அவசியம்." });
    }

    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "தற்போதைய கடவுச்சொல் மற்றும் புதிய கடவுச்சொல்லை உள்ளிடவும்." });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ error: "புதிய கடவுச்சொல் குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும்." });
    }
    if (confirmPassword !== undefined && String(newPassword) !== String(confirmPassword)) {
      return res.status(400).json({ error: "புதிய கடவுச்சொற்கள் பொருந்தவில்லை." });
    }

    const teacher = await getDocById("teachers", auth.id);
    if (!teacher) return res.status(404).json({ error: "ஆசிரியர் கணக்கு கிடைக்கவில்லை." });

    if (!verifyPassword(String(currentPassword), String(teacher.passwordHash || ""))) {
      return res.status(401).json({ error: "தற்போதைய கடவுச்சொல் தவறானது (Current password is incorrect)." });
    }

    await setDocById("teachers", teacher.id, {
      ...teacher,
      passwordHash: hashPassword(String(newPassword)),
      updatedAt: new Date().toISOString(),
    });

    return res.json({
      success: true,
      message: "கடவுச்சொல் பாதுகாப்பாக மாற்றப்பட்டது (Password updated securely).",
    });
  } catch (err) {
    console.error("[EduGames] POST /teacher/change-password error:", err);
    return res.status(500).json({ error: "கடவுச்சொல்லை மாற்றுவதில் பிழை ஏற்பட்டது." });
  }
});

router.post("/admin/teachers/:id/reset-password", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }
    const { newPassword } = req.body || {};
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: "புதிய கடவுச்சொல் குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும்." });
    }
    const teacher = await getDocById("teachers", req.params.id);
    if (!teacher) return res.status(404).json({ error: "Teacher not found" });

    await setDocById("teachers", teacher.id, {
      ...teacher,
      passwordHash: hashPassword(String(newPassword)),
      updatedAt: new Date().toISOString(),
    });
    return res.json({ success: true });
  } catch (err) {
    console.error("[EduGames] POST /admin/teachers/:id/reset-password error:", err);
    return res.status(500).json({ error: "Failed to reset teacher password" });
  }
});

router.get("/schools", async (req: Request, res: Response) => {
  const auth = extractAuth(req);
  if (!auth) return res.status(401).json({ error: "Unauthorized" });

  const [schools, students, games] = await Promise.all([
    listCollection("schools"),
    listCollection("students"),
    listCollection("games"),
  ]);

  if (auth.role === "admin") {
    const enriched = schools.map((sch) => ({
      ...sch,
      studentCount: students.filter((s) => s.schoolId === sch.id).length,
      gameCount: games.filter((g) => g.schoolId === sch.id).length,
    }));
    return res.json({ success: true, schools: enriched });
  }

  if (auth.role === "teacher") {
    const ownSchool = schools.find((s) => s.id === auth.schoolId);
    const ownStudents = students.filter((s) => s.schoolId === auth.schoolId).map(sanitizeUser);
    return res.json({
      success: true,
      school: ownSchool || null,
      students: ownStudents,
      studentCount: ownStudents.length,
    });
  }

  return res.status(403).json({ error: "Forbidden" });
});

// ============================================================================
// 2. GAME MANAGEMENT ENDPOINTS (Admin + Teacher + Student + Paid Student)
// ============================================================================

// ---------------- Social Engagement & Access Control Helpers ----------------

const likeRateBucket = new Map<string, number[]>();
const commentCooldownMap = new Map<string, number>();

const isLikeRateLimited = (userId: string): boolean => {
  const now = Date.now();
  const windowMs = 60_000;
  const history = (likeRateBucket.get(userId) || []).filter((ts) => now - ts < windowMs);
  if (history.length >= 30) return true;
  history.push(now);
  likeRateBucket.set(userId, history);
  return false;
};

const isGamePubliclyApproved = (game: any): boolean => {
  if (!game || game.status !== "published" || game.moderationStatus === "hidden") return false;
  if (game.visibility !== "PUBLIC") return false;
  if (
    (game.ownerRole === "teacher" || game.ownerRole === "student") &&
    game.approvalStatus &&
    game.approvalStatus !== "approved"
  ) {
    return false;
  }
  return true;
};

const canUserAccessGame = (
  game: any,
  auth: TokenPayload | null,
  verifiedSchoolId = ""
): boolean => {
  if (!game) return false;
  if (auth?.role === "admin") return true;
  if (game.moderationStatus === "hidden") return false;
  if (auth && game.ownerId && String(game.ownerId) === String(auth.id)) {
    return true;
  }
  if (auth?.role === "teacher" && auth.schoolId && String(game.schoolId || "") === String(auth.schoolId)) {
    return true;
  }
  if (game.status !== "published") return false;
  if (game.visibility === "PAID_STUDENTS") {
    return Boolean(auth?.role === "student" && auth.accountType === "paid");
  }
  if (game.visibility === "PUBLIC") {
    return isGamePubliclyApproved(game);
  }
  if (game.visibility === "SCHOOL") {
    if (auth?.accountType === "paid") return false;
    return Boolean(verifiedSchoolId && game.schoolId && String(game.schoolId) === String(verifiedSchoolId));
  }
  return false;
};

const buildEngagementMaps = async (viewerUserId?: string) => {
  const [allResults, allLikes, allComments, allShares] = await Promise.all([
    listCollection("results"),
    listCollection("gameLikes"),
    listCollection("gameComments"),
    listCollection("gameShares"),
  ]);

  const playCounts = new Map<string, number>();
  for (const r of allResults) {
    if (r?.gameId) {
      const gid = String(r.gameId);
      playCounts.set(gid, (playCounts.get(gid) || 0) + 1);
    }
  }

  const likeCounts = new Map<string, number>();
  const likedByOwnerCounts = new Map<string, Set<string>>();
  const viewerLikedSet = new Set<string>();
  for (const lk of allLikes) {
    if (!lk?.gameId || !lk?.userId) continue;
    const gid = String(lk.gameId);
    const uid = String(lk.userId);
    likeCounts.set(gid, (likeCounts.get(gid) || 0) + 1);
    if (!likedByOwnerCounts.has(gid)) likedByOwnerCounts.set(gid, new Set());
    likedByOwnerCounts.get(gid)!.add(uid);
    if (viewerUserId && uid === viewerUserId) {
      viewerLikedSet.add(gid);
    }
  }

  const commentCounts = new Map<string, number>();
  for (const cm of allComments) {
    if (!cm?.gameId) continue;
    if (cm.status && cm.status !== "active") continue;
    const gid = String(cm.gameId);
    commentCounts.set(gid, (commentCounts.get(gid) || 0) + 1);
  }

  const shareCounts = new Map<string, number>();
  for (const sh of allShares) {
    if (!sh?.gameId) continue;
    const gid = String(sh.gameId);
    shareCounts.set(gid, (shareCounts.get(gid) || 0) + 1);
  }

  const enrich = (g: any) => {
    const gid = String(g.id);
    const totalLikes = likeCounts.get(gid) ?? (Number(g.likeCount) || 0);
    const likers = likedByOwnerCounts.get(gid);
    const selfLiked = Boolean(likers && g.ownerId && likers.has(String(g.ownerId)));
    const verifiedLikeScore = Math.max(0, totalLikes - (selfLiked ? 1 : 0));
    return {
      ...g,
      playCount: Math.max(Number(g.playCount) || 0, playCounts.get(gid) || 0),
      likeCount: totalLikes,
      commentCount: commentCounts.get(gid) ?? (Number(g.commentCount) || 0),
      shareCount: shareCounts.get(gid) ?? (Number(g.shareCount) || 0),
      verifiedLikeScore,
      viewerHasLiked: viewerLikedSet.has(gid),
    };
  };

  return { enrich, likeCounts, commentCounts, shareCounts, playCounts, viewerLikedSet };
};

const findGameByIdOrCode = async (identifier: string) => {
  const clean = String(identifier || "").trim();
  if (!clean) return null;
  const direct = await getDocById("games", clean);
  if (direct) return direct;
  const upper = clean.toUpperCase();
  const allGames = await listCollection("games");
  return (
    allGames.find(
      (g) => String(g.gameCode || "").trim().toUpperCase() === upper || String(g.id) === clean
    ) || null
  );
};

// Exported helper for server.ts OpenGraph metadata on /edu-games/play/:gameCode
// Strictly returns safe metadata ONLY for approved PUBLIC games (never leaks SCHOOL game details).
export const lookupPublicGamePreviewForOg = async (identifier: string) => {
  try {
    const game = await findGameByIdOrCode(identifier);
    if (!game || !isGamePubliclyApproved(game)) return null;
    return {
      gameCode: String(game.gameCode || ""),
      title: String(game.title || "AGARAM DHINES EDU GAMES"),
      description: String(
        game.description ||
          `${game.grade || "Grade 06–11"} ${game.subject || "Educational"} interactive game on AGARAM DHINES EDU GAMES.`
      ).slice(0, 220),
      grade: String(game.grade || ""),
      subject: String(game.subject || ""),
    };
  } catch {
    return null;
  }
};

router.get("/games", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    const isPaidStudentReq = req.query.paidStudent === "true" || auth?.accountType === "paid";
    const allGames = await listCollection("games");

    // Paid Academy Student Portal: Official Admin (PAID_STUDENTS + Admin PUBLIC) FIRST,
    // followed by General Sri Lanka Approved PUBLIC games + student's own created games.
    // Strictly ZERO private SCHOOL games.
    if (isPaidStudentReq) {
      const { enrich } = await buildEngagementMaps(auth?.id);
      const paidVisible = allGames
        .filter((g) => {
          if (g.moderationStatus === "hidden") return false;
          if (g.visibility === "SCHOOL") return false;
          if (auth && g.ownerId && String(g.ownerId) === String(auth.id)) return true;
          if (g.status !== "published") return false;
          return g.visibility === "PAID_STUDENTS" || isGamePubliclyApproved(g);
        })
        .map(enrich)
        .sort((a, b) => {
          const priority = (g: any) => {
            if (g.visibility === "PAID_STUDENTS") return 0;
            if (g.ownerRole === "admin" || !g.ownerRole) return 1;
            if (auth && String(g.ownerId) === String(auth.id)) return 2;
            return 3;
          };
          const diff = priority(a) - priority(b);
          if (diff !== 0) return diff;
          return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
        });
      return res.json({ success: true, games: paidVisible });
    }

    if (!auth) return res.status(401).json({ error: "Unauthorized" });

    const { enrich } = await buildEngagementMaps(auth.id);

    if (auth.role === "admin") {
      const sorted = [...allGames]
        .map(enrich)
        .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
      return res.json({ success: true, games: sorted });
    }

    if (auth.role === "teacher") {
      // Teacher manages ONLY their own school's games (never other teachers' private games)
      const ownGames = allGames
        .filter((g) => g.schoolId === auth.schoolId)
        .map(enrich)
        .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
      return res.json({ success: true, games: ownGames });
    }

    // Free Student: strictly verify live school membership from DB (General Students get zero SCHOOL games)
    const verified = await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");

    const visibleGames = allGames
      .filter((g) => canUserAccessGame(g, auth, verified.schoolId))
      .map(enrich)
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));

    return res.json({
      success: true,
      games: visibleGames,
      studentAccess: {
        accountType: verified.accountType,
        hasVerifiedSchool: Boolean(verified.schoolId),
        schoolName: verified.schoolName,
      },
    });
  } catch (err) {
    console.error("[EduGames] GET /games error:", err);
    return res.status(500).json({ error: "விளையாட்டுகளைப் பெறுவதில் பிழை." });
  }
});

const sanitizeTextField = (val: any, maxLen = 80): string =>
  String(val || "").trim().slice(0, maxLen);

const sanitizeStoredGameData = (raw: any): any => {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.items)) return null;
  const items = normalizeGeneratedItems(raw.items, 30);
  if (items.length === 0) return null;
  return {
    title: sanitizeTextField(raw.title, 160),
    description: sanitizeTextField(raw.description, 400),
    howToPlay: sanitizeTextField(raw.howToPlay, 400),
    grade: sanitizeTextField(raw.grade || raw.educationLevel || "General", 60),
    subject: sanitizeTextField(raw.subject, 80),
    topic: sanitizeTextField(raw.topic, 120),
    educationLevel: sanitizeTextField(raw.educationLevel || raw.grade || "General", 60),
    gameStyle: sanitizeTextField(raw.gameStyle || "car_race", 40),
    items,
  };
};

const screenStudentGameContent = (title: string, description: string, items: GeneratedGameItem[]): string | null => {
  const combinedHeader = `${title} ${description}`;
  if (/(https?:\/\/|www\.|bit\.ly|t\.me|wa\.me|chat\.whatsapp)/i.test(combinedHeader)) {
    return "விளையாட்டுத் தலைப்பு அல்லது விளக்கத்தில் இணைய இணைப்புகள் (Links) அனுமதிக்கப்படவில்லை.";
  }
  if (/(?:\+?\d[\s-]?){9,}/.test(combinedHeader)) {
    return "பாதுகாப்புக் காரணமாக தொலைபேசி எண்களை விளையாட்டுத் தலைப்பில் பகிர வேண்டாம்.";
  }
  const abusePattern = /\b(fuck|shit|bitch|bastard|porn|sex)\b/i;
  if (abusePattern.test(combinedHeader)) {
    return "மரியாதையான கல்வி உள்ளடக்கத்தை மட்டும் பயன்படுத்தவும் (Please keep game content respectful).";
  }
  for (const item of items) {
    const qText = `${item.prompt} ${(item.options || []).join(" ")} ${item.explanation || ""}`;
    if (abusePattern.test(qText)) {
      return "வினாக்களில் பொருத்தமற்ற வார்த்தைகள் உள்ளன. தயவுசெய்து அவற்றைத் திருத்தவும்.";
    }
  }
  return null;
};

router.post("/games", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || !["admin", "teacher", "student"].includes(auth.role)) {
      return res.status(403).json({ error: "Please login to create a game." });
    }

    const {
      title,
      description,
      grade,
      subject,
      topic,
      educationLevel,
      gameStyle,
      gameData,
      thumbnail,
      htmlCode,
      cssCode,
      jsCode,
      mode,
      visibility,
      targetSchoolId,
      status,
      durationSec,
    } = req.body || {};

    if (!title?.trim()) {
      return res.status(400).json({ error: "விளையாட்டின் தலைப்பை உள்ளிடவும் (Game title is required)." });
    }

    // Universal educational level support (preserves Grade 06–11 and supports any custom level)
    const resolvedGrade =
      sanitizeTextField(grade || educationLevel, 60) || "Grade 06";
    const resolvedEducationLevel =
      sanitizeTextField(educationLevel || grade, 60) || resolvedGrade;
    const resolvedSubject = sanitizeTextField(subject, 80);
    const resolvedTopic = sanitizeTextField(topic, 120);
    const resolvedGameStyle = sanitizeTextField(gameStyle, 40);
    const sanitizedGameData = gameData ? sanitizeStoredGameData(gameData) : null;

    // Enforce visibility, school isolation & student engine-only safety on backend
    let resolvedVisibility: "PUBLIC" | "SCHOOL" | "PAID_STUDENTS" = "SCHOOL";
    let resolvedSchoolId = auth.schoolId || "";
    let resolvedSchoolName = auth.schoolName || "";
    let resolvedApprovalStatus: "approved" | "pending_review" | "rejected" = "approved";
    let finalHtmlCode = String(htmlCode || "");
    let finalCssCode = String(cssCode || "");
    let finalJsCode = String(jsCode || "");
    let finalGameStyle = resolvedGameStyle;
    let finalGameData = sanitizedGameData;

    if (auth.role === "admin") {
      if (["PUBLIC", "SCHOOL", "PAID_STUDENTS"].includes(String(visibility))) {
        resolvedVisibility = visibility;
      } else {
        resolvedVisibility = "PUBLIC";
      }
      if (resolvedVisibility === "SCHOOL") {
        resolvedSchoolId = String(targetSchoolId || "");
        if (resolvedSchoolId) {
          const sch = await getDocById("schools", resolvedSchoolId);
          resolvedSchoolName = sch?.schoolName || "";
        }
      } else {
        resolvedSchoolId = "";
        resolvedSchoolName = resolvedVisibility === "PUBLIC" ? "All Free Schools (Public)" : "Paid Academy Students";
      }
      resolvedApprovalStatus = "approved";
    } else if (auth.role === "teacher") {
      // Decision 2B: Teachers can publish My School Only immediately, OR submit General/Public for Admin approval.
      // Teachers can NEVER target PAID_STUDENTS.
      resolvedVisibility = String(visibility) === "PUBLIC" ? "PUBLIC" : "SCHOOL";
      resolvedSchoolId = auth.schoolId || "";
      resolvedSchoolName = auth.schoolName || "";
      resolvedApprovalStatus = resolvedVisibility === "PUBLIC" ? "pending_review" : "approved";
    } else {
      // Student Game Creator: strictly require structured gameData + server-side compiled engine
      // (blocks raw HTML/JS script injection completely and never allows PAID_STUDENTS).
      if (!sanitizedGameData || sanitizedGameData.items.length === 0) {
        return res.status(400).json({
          error: "மாணவர்கள் குறைந்தது 1 வினாவுடன் File / Text / Video Link Studio மூலம் மட்டுமே விளையாட்டை உருவாக்க முடியும்.",
        });
      }
      const safetyIssue = screenStudentGameContent(
        String(title).trim(),
        String(description || "").trim(),
        sanitizedGameData.items
      );
      if (safetyIssue) {
        return res.status(400).json({ error: safetyIssue });
      }
      const safeStyle: ExtendedEduGameStyle = isValidGameStyle(resolvedGameStyle || sanitizedGameData.gameStyle)
        ? ((resolvedGameStyle || sanitizedGameData.gameStyle) as ExtendedEduGameStyle)
        : "car_race";
      const styleInfo = GAME_STYLE_CATALOG[safeStyle];
      const studentPayload: ExtendedGamePayload = {
        title: String(title).trim().slice(0, 160),
        description: String(description || "").trim().slice(0, 400),
        howToPlay: sanitizedGameData.howToPlay || styleInfo.defaultHowToPlay,
        grade: resolvedGrade,
        educationLevel: resolvedEducationLevel,
        subject: resolvedSubject || sanitizedGameData.subject || "",
        topic: resolvedTopic || sanitizedGameData.topic || "",
        gameStyle: safeStyle,
        items: sanitizedGameData.items,
      };
      const compiled = compileRegisteredGameEngine(safeStyle, studentPayload);
      finalHtmlCode = compiled.htmlCode;
      finalCssCode = compiled.cssCode;
      finalJsCode = compiled.jsCode;
      finalGameStyle = safeStyle;
      finalGameData = studentPayload;

      if (auth.accountType === "paid") {
        resolvedVisibility = "PUBLIC";
        resolvedSchoolId = "";
        resolvedSchoolName = "Agaram Dhines Online Academy (Student)";
      } else {
        const verified = await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");
        if (String(visibility) === "SCHOOL" && verified.schoolId) {
          resolvedVisibility = "SCHOOL";
          resolvedSchoolId = verified.schoolId;
          resolvedSchoolName = verified.schoolName || "";
        } else {
          resolvedVisibility = "PUBLIC";
          resolvedSchoolId = "";
          resolvedSchoolName = verified.schoolName
            ? `${verified.schoolName} (Student)`
            : "Sri Lanka Student Creator";
        }
      }
      resolvedApprovalStatus = "approved";
    }

    const now = new Date().toISOString();
    const id = `edu_game_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const gameCode = await generateUniqueGameCode();

    const gameDoc: Record<string, any> = {
      id,
      gameCode,
      title: String(title).trim(),
      description: String(description || "").trim(),
      grade: resolvedGrade,
      thumbnail: String(thumbnail || "").slice(0, 350000),
      htmlCode: finalHtmlCode,
      cssCode: finalCssCode,
      jsCode: finalJsCode,
      mode: ["live", "scheduled", "both"].includes(String(mode)) ? mode : "both",
      visibility: resolvedVisibility,
      status: status === "draft" ? "draft" : "published",
      approvalStatus: resolvedApprovalStatus,
      moderationStatus: "active",
      likeCount: 0,
      commentCount: 0,
      shareCount: 0,
      playCount: 0,
      durationSec: Math.max(30, Math.min(7200, Number(durationSec) || 300)),
      ownerRole: auth.role,
      ownerId: auth.id,
      ownerName: auth.name,
      schoolId: resolvedSchoolId,
      schoolName: resolvedSchoolName,
      createdAt: now,
      updatedAt: now,
    };

    if (resolvedSubject) gameDoc.subject = resolvedSubject;
    if (resolvedTopic) gameDoc.topic = resolvedTopic;
    if (resolvedEducationLevel) gameDoc.educationLevel = resolvedEducationLevel;
    if (finalGameStyle) gameDoc.gameStyle = finalGameStyle;
    if (finalGameData) gameDoc.gameData = finalGameData;

    await setDocById("games", id, gameDoc);
    return res.status(201).json({ success: true, game: gameDoc });
  } catch (err) {
    console.error("[EduGames] POST /games error:", err);
    return res.status(500).json({ error: "விளையாட்டைச் சேமிப்பதில் பிழை." });
  }
});

router.put("/games/:id", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || !["admin", "teacher", "student"].includes(auth.role)) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const existing = await getDocById("games", req.params.id);
    if (!existing) return res.status(404).json({ error: "Game not found" });

    // Teachers can only edit their own school's games; students can only edit their own games
    if (auth.role === "teacher" && existing.schoolId !== auth.schoolId) {
      return res.status(403).json({ error: "You can only edit games belonging to your own school." });
    }
    if (auth.role === "student" && String(existing.ownerId) !== String(auth.id)) {
      return res.status(403).json({ error: "நீங்கள் உருவாக்கிய விளையாட்டுகளை மட்டுமே திருத்த முடியும்." });
    }

    const body = req.body || {};
    let resolvedVisibility = existing.visibility;
    let resolvedSchoolId = existing.schoolId;
    let resolvedSchoolName = existing.schoolName;
    let resolvedApprovalStatus = existing.approvalStatus || "approved";

    if (auth.role === "admin") {
      if (body.visibility) {
        resolvedVisibility = ["PUBLIC", "SCHOOL", "PAID_STUDENTS"].includes(body.visibility)
          ? body.visibility
          : existing.visibility;
        if (resolvedVisibility === "SCHOOL") {
          resolvedSchoolId = String(body.targetSchoolId ?? existing.schoolId ?? "");
          if (resolvedSchoolId) {
            const sch = await getDocById("schools", resolvedSchoolId);
            resolvedSchoolName = sch?.schoolName || "";
          }
        } else {
          resolvedSchoolId = "";
          resolvedSchoolName = resolvedVisibility === "PUBLIC" ? "All Free Schools (Public)" : "Paid Academy Students";
        }
      }
      if (body.approvalStatus && ["approved", "pending_review", "rejected"].includes(body.approvalStatus)) {
        resolvedApprovalStatus = body.approvalStatus;
      }
    } else if (auth.role === "teacher" && body.visibility) {
      // Teacher can switch between SCHOOL (instant) and PUBLIC (pending Admin review unless already approved and unchanged)
      const requested = String(body.visibility) === "PUBLIC" ? "PUBLIC" : "SCHOOL";
      resolvedVisibility = requested;
      if (requested === "SCHOOL") {
        resolvedApprovalStatus = "approved";
      } else if (existing.visibility !== "PUBLIC" || existing.approvalStatus === "rejected") {
        resolvedApprovalStatus = "pending_review";
      }
    } else if (auth.role === "student") {
      if (auth.accountType === "paid") {
        resolvedVisibility = "PUBLIC";
        resolvedSchoolId = "";
        resolvedSchoolName = "Agaram Dhines Online Academy (Student)";
      } else {
        const verified = await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");
        if (String(body.visibility || existing.visibility) === "SCHOOL" && verified.schoolId) {
          resolvedVisibility = "SCHOOL";
          resolvedSchoolId = verified.schoolId;
          resolvedSchoolName = verified.schoolName || "";
        } else {
          resolvedVisibility = "PUBLIC";
          resolvedSchoolId = "";
          resolvedSchoolName = verified.schoolName
            ? `${verified.schoolName} (Student)`
            : "Sri Lanka Student Creator";
        }
      }
    }

    let nextHtmlCode = body.htmlCode !== undefined ? String(body.htmlCode) : existing.htmlCode;
    let nextCssCode = body.cssCode !== undefined ? String(body.cssCode) : existing.cssCode;
    let nextJsCode = body.jsCode !== undefined ? String(body.jsCode) : existing.jsCode;
    let nextGameStyle = body.gameStyle !== undefined ? sanitizeTextField(body.gameStyle, 40) : existing.gameStyle;
    let nextGameData = existing.gameData;

    if (auth.role === "student") {
      const candidateData = body.gameData ? sanitizeStoredGameData(body.gameData) : sanitizeStoredGameData(existing.gameData);
      if (!candidateData || candidateData.items.length === 0) {
        return res.status(400).json({ error: "குறைந்தது 1 சரியான வினா அவசியம்." });
      }
      const nextTitle = body.title !== undefined ? String(body.title).trim() : existing.title;
      const nextDesc = body.description !== undefined ? String(body.description).trim() : existing.description;
      const safetyIssue = screenStudentGameContent(nextTitle, nextDesc, candidateData.items);
      if (safetyIssue) {
        return res.status(400).json({ error: safetyIssue });
      }
      const safeStyle: ExtendedEduGameStyle = isValidGameStyle(nextGameStyle || candidateData.gameStyle)
        ? ((nextGameStyle || candidateData.gameStyle) as ExtendedEduGameStyle)
        : "car_race";
      const styleInfo = GAME_STYLE_CATALOG[safeStyle];
      const studentPayload: ExtendedGamePayload = {
        title: nextTitle.slice(0, 160),
        description: nextDesc.slice(0, 400),
        howToPlay: candidateData.howToPlay || styleInfo.defaultHowToPlay,
        grade: sanitizeTextField(body.grade ?? existing.grade, 60) || "Grade 06",
        educationLevel: sanitizeTextField(body.educationLevel ?? body.grade ?? existing.educationLevel ?? existing.grade, 60) || "Grade 06",
        subject: sanitizeTextField(body.subject ?? existing.subject ?? candidateData.subject, 80),
        topic: sanitizeTextField(body.topic ?? existing.topic ?? candidateData.topic, 120),
        gameStyle: safeStyle,
        items: candidateData.items,
      };
      const compiled = compileRegisteredGameEngine(safeStyle, studentPayload);
      nextHtmlCode = compiled.htmlCode;
      nextCssCode = compiled.cssCode;
      nextJsCode = compiled.jsCode;
      nextGameStyle = safeStyle;
      nextGameData = studentPayload;
    } else if (body.gameData !== undefined) {
      const cleaned = body.gameData ? sanitizeStoredGameData(body.gameData) : null;
      if (cleaned) nextGameData = cleaned;
    }

    const updated: Record<string, any> = {
      ...existing,
      title: body.title !== undefined ? String(body.title).trim() : existing.title,
      description: body.description !== undefined ? String(body.description).trim() : existing.description,
      grade:
        body.grade !== undefined
          ? sanitizeTextField(body.grade, 60) || existing.grade
          : existing.grade,
      thumbnail: body.thumbnail !== undefined ? String(body.thumbnail).slice(0, 350000) : existing.thumbnail,
      htmlCode: nextHtmlCode,
      cssCode: nextCssCode,
      jsCode: nextJsCode,
      mode: body.mode && ["live", "scheduled", "both"].includes(body.mode) ? body.mode : existing.mode,
      visibility: resolvedVisibility,
      approvalStatus: resolvedApprovalStatus,
      schoolId: resolvedSchoolId,
      schoolName: resolvedSchoolName,
      status: body.status === "draft" || body.status === "published" ? body.status : existing.status,
      durationSec: body.durationSec !== undefined ? Math.max(30, Math.min(7200, Number(body.durationSec) || 300)) : existing.durationSec,
      updatedAt: new Date().toISOString(),
    };

    if (body.subject !== undefined) updated.subject = sanitizeTextField(body.subject, 80);
    if (body.topic !== undefined) updated.topic = sanitizeTextField(body.topic, 120);
    if (body.educationLevel !== undefined) {
      updated.educationLevel = sanitizeTextField(body.educationLevel, 60) || updated.grade;
    }
    if (nextGameStyle) updated.gameStyle = nextGameStyle;
    if (nextGameData) updated.gameData = nextGameData;

    await setDocById("games", existing.id, updated);
    return res.json({ success: true, game: updated });
  } catch (err) {
    console.error("[EduGames] PUT /games/:id error:", err);
    return res.status(500).json({ error: "Failed to update game" });
  }
});

router.delete("/games/:id", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || !["admin", "teacher", "student"].includes(auth.role)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    const existing = await getDocById("games", req.params.id);
    if (!existing) return res.status(404).json({ error: "Game not found" });

    if (auth.role === "teacher" && existing.schoolId !== auth.schoolId) {
      return res.status(403).json({ error: "You can only delete your own school's games." });
    }
    if (auth.role === "student" && String(existing.ownerId) !== String(auth.id)) {
      return res.status(403).json({ error: "நீங்கள் உருவாக்கிய விளையாட்டுகளை மட்டுமே நீக்க முடியும்." });
    }

    await deleteDocById("games", existing.id);
    return res.json({ success: true });
  } catch (err) {
    console.error("[EduGames] DELETE /games/:id error:", err);
    return res.status(500).json({ error: "Failed to delete game" });
  }
});

// ============================================================================
// 3. LIVE MULTIPLAYER GAME SESSIONS (Authoritative + Real-Time + Privacy Safe)
// ============================================================================

router.get("/sessions", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth) return res.status(401).json({ error: "Unauthorized" });

    const [allSessions, allParticipants] = await Promise.all([
      listCollection("liveSessions"),
      listCollection("participants"),
    ]);

    let visible = allSessions;
    if (auth.role === "teacher") {
      visible = allSessions.filter((s) => s.schoolId === auth.schoolId);
    } else if (auth.role === "student") {
      // Students ONLY see active/waiting sessions for their own school OR public admin sessions
      visible = allSessions.filter(
        (s) =>
          (s.status === "active" || s.status === "waiting") &&
          (s.visibility === "PUBLIC" || (s.schoolId && s.schoolId === auth.schoolId))
      );
    }

    const enriched = visible
      .sort((a, b) => String(b.startedAt || "").localeCompare(String(a.startedAt || "")))
      .map((s) => {
        const parts = allParticipants.filter((p) => p.sessionId === s.id);
        return {
          ...s,
          participantCount: parts.length,
          completedCount: parts.filter((p) => p.status === "completed").length,
        };
      });

    return res.json({ success: true, sessions: enriched });
  } catch (err) {
    console.error("[EduGames] GET /sessions error:", err);
    return res.status(500).json({ error: "Failed to load live sessions" });
  }
});

router.post("/sessions", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || (auth.role !== "admin" && auth.role !== "teacher")) {
      return res.status(403).json({ error: "Only Admin or Teachers can start live sessions." });
    }

    const { gameId, durationSec, maxParticipants, visibility, targetSchoolId } = req.body || {};
    if (!gameId) return res.status(400).json({ error: "Please select a game to start a live session." });

    const game = await getDocById("games", String(gameId));
    if (!game) return res.status(404).json({ error: "Selected game not found." });

    if (auth.role === "teacher" && game.schoolId !== auth.schoolId) {
      return res.status(403).json({ error: "You can only start live sessions for your own school's games." });
    }

    const resolvedDuration = Math.max(30, Math.min(3600, Number(durationSec) || Number(game.durationSec) || 300));
    const resolvedMax = Math.max(2, Math.min(200, Number(maxParticipants) || 10)); // Default 10
    const nowMs = Date.now();
    const sessionId = `edu_live_${nowMs}_${crypto.randomBytes(3).toString("hex")}`;
    const sessionCode = String(crypto.randomInt(100000, 999999));

    let sessionVisibility: "PUBLIC" | "SCHOOL" = "SCHOOL";
    let sessionSchoolId = auth.schoolId || "";
    let sessionSchoolName = auth.schoolName || "";

    if (auth.role === "admin") {
      if (visibility === "SCHOOL" && targetSchoolId) {
        sessionVisibility = "SCHOOL";
        sessionSchoolId = String(targetSchoolId);
        const sch = await getDocById("schools", sessionSchoolId);
        sessionSchoolName = sch?.schoolName || "";
      } else {
        sessionVisibility = "PUBLIC";
        sessionSchoolId = "";
        sessionSchoolName = "All Free Schools (Public Live)";
      }
    }

    const sessionDoc = {
      id: sessionId,
      sessionCode,
      gameId: game.id,
      gameCode: game.gameCode,
      gameTitle: game.title,
      grade: game.grade,
      visibility: sessionVisibility,
      schoolId: sessionSchoolId,
      schoolName: sessionSchoolName,
      hostId: auth.id,
      hostRole: auth.role,
      hostName: auth.name,
      status: "active",
      durationSec: resolvedDuration,
      maxParticipants: resolvedMax,
      startedAt: new Date(nowMs).toISOString(),
      endsAt: new Date(nowMs + resolvedDuration * 1000).toISOString(),
      endedAt: "",
    };

    await setDocById("liveSessions", sessionId, sessionDoc);
    return res.status(201).json({ success: true, session: sessionDoc });
  } catch (err) {
    console.error("[EduGames] POST /sessions error:", err);
    return res.status(500).json({ error: "Failed to start live session" });
  }
});

router.post("/sessions/:id/join", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "student") {
      return res.status(403).json({ error: "Only logged-in Free Students can join live sessions." });
    }

    const session = await getDocById("liveSessions", req.params.id);
    if (!session) return res.status(404).json({ error: "Live session not found." });

    if (session.status === "ended") {
      return res.status(400).json({ error: "இந்த Live Game முடிவடைந்துவிட்டது (Live session has ended)." });
    }

    // Strict school-based access restriction
    if (session.visibility === "SCHOOL" && session.schoolId && session.schoolId !== auth.schoolId) {
      return res.status(403).json({
        error: "மற்ற பாடசாலையின் தனிப்பட்ட Live Session-இல் இணைய முடியாது (Private school session).",
      });
    }

    const allParts = await listCollection("participants");
    const sessionParts = allParts.filter((p) => p.sessionId === session.id);

    // Prevent duplicate participation using deterministic composite key
    const participantId = `${session.id}_${auth.id}`;
    const existing = sessionParts.find((p) => p.id === participantId || p.studentId === auth.id);

    if (existing) {
      const ranked = rankParticipants(sessionParts);
      const mine = ranked.find((p) => p.id === existing.id) || existing;
      const game = stripGameAnswerKeysForStudent(
        await getDocById("games", session.gameId),
        session.id
      );
      return res.json({
        success: true,
        session,
        game,
        ownParticipant: mine,
        ownRank: mine.rank || 1,
        totalParticipants: ranked.length,
      });
    }

    // Enforce maxParticipants cap (default 10)
    const maxCap = Number(session.maxParticipants) || 10;
    if (sessionParts.length >= maxCap) {
      return res.status(409).json({
        error: `அதிகபட்ச மாணவர் எண்ணிக்கை (${maxCap}) நிரம்பிவிட்டது (Session is full).`,
      });
    }

    const now = new Date().toISOString();
    const newParticipant = {
      id: participantId,
      sessionId: session.id,
      schoolId: auth.schoolId || "",
      studentId: auth.id,
      studentName: auth.name,
      grade: auth.grade || "Grade 06",
      status: "playing",
      score: 0,
      correctAnswers: 0,
      incorrectAnswers: 0,
      progressPct: 0,
      timeTakenSec: 0,
      rank: sessionParts.length + 1,
      joinedAt: now,
      completedAt: "",
      updatedAt: now,
    };

    await setDocById("participants", participantId, newParticipant);

    const ranked = rankParticipants([...sessionParts, newParticipant]);
    const mine = ranked.find((p) => p.id === participantId) || newParticipant;
    const game = stripGameAnswerKeysForStudent(
      await getDocById("games", session.gameId),
      session.id
    );

    return res.json({
      success: true,
      session,
      game,
      ownParticipant: mine,
      ownRank: mine.rank,
      totalParticipants: ranked.length,
    });
  } catch (err) {
    console.error("[EduGames] POST /sessions/:id/join error:", err);
    return res.status(500).json({ error: "Failed to join live session" });
  }
});

router.post("/sessions/:id/progress", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "student") {
      return res.status(403).json({ error: "Forbidden" });
    }

    const session = await getDocById("liveSessions", req.params.id);
    if (!session) return res.status(404).json({ error: "Live session not found" });

    if (session.visibility === "SCHOOL" && session.schoolId && session.schoolId !== auth.schoolId) {
      return res.status(403).json({ error: "Unauthorized school session" });
    }

    const participantId = `${session.id}_${auth.id}`;
    const existing = await getDocById("participants", participantId);
    if (!existing) {
      return res.status(404).json({ error: "You have not joined this live session." });
    }

    // Never allow tampering after already completed or session ended
    if (existing.status === "completed") {
      const allParts = await listCollection("participants");
      const ranked = rankParticipants(allParts.filter((p) => p.sessionId === session.id));
      const mine = ranked.find((p) => p.id === participantId) || existing;
      return res.json({
        success: true,
        alreadyCompleted: true,
        ownParticipant: mine,
        ownRank: mine.rank,
        totalParticipants: ranked.length,
        sessionStatus: session.status,
      });
    }

    const { score, correctAnswers, incorrectAnswers, progressPct, completed } = req.body || {};

    // Server-side validation & clamping (never blindly trust raw client values)
    const validatedCorrect = Math.max(0, Math.min(500, Math.floor(Number(correctAnswers) || 0)));
    const validatedIncorrect = Math.max(0, Math.min(500, Math.floor(Number(incorrectAnswers) || 0)));
    const validatedScore = Math.max(0, Math.min(100000, Math.round(Number(score) || validatedCorrect * 10)));
    const validatedProgress = completed
      ? 100
      : Math.max(0, Math.min(100, Math.round(Number(progressPct) || 0)));

    // Server-computed elapsed time from actual join timestamp
    const joinedMs = existing.joinedAt ? new Date(existing.joinedAt).getTime() : Date.now();
    const serverElapsedSec = Math.max(1, Math.min(Number(session.durationSec) || 3600, Math.round((Date.now() - joinedMs) / 1000)));
    const now = new Date().toISOString();

    const updatedPart = {
      ...existing,
      score: Math.max(Number(existing.score) || 0, validatedScore),
      correctAnswers: Math.max(Number(existing.correctAnswers) || 0, validatedCorrect),
      incorrectAnswers: Math.max(Number(existing.incorrectAnswers) || 0, validatedIncorrect),
      progressPct: Math.max(Number(existing.progressPct) || 0, validatedProgress),
      timeTakenSec: serverElapsedSec,
      status: completed || session.status === "ended" ? "completed" : "playing",
      completedAt: completed || session.status === "ended" ? now : existing.completedAt || "",
      updatedAt: now,
    };

    await setDocById("participants", participantId, updatedPart);

    // Recompute authoritative rankings across session
    const allParts = await listCollection("participants");
    const sessionParts = allParts
      .filter((p) => p.sessionId === session.id)
      .map((p) => (p.id === participantId ? updatedPart : p));
    const ranked = rankParticipants(sessionParts);

    // Persist updated ranks so teacher & Firestore listeners stay in sync
    await Promise.all(
      ranked.map((rp) => {
        if (rp.rank !== (sessionParts.find((sp) => sp.id === rp.id)?.rank || 0) || rp.id === participantId) {
          return setDocById("participants", rp.id, rp);
        }
        return Promise.resolve();
      })
    );

    const mine = ranked.find((p) => p.id === participantId) || updatedPart;

    // Record final result in eduGamesResults when completed
    if (mine.status === "completed") {
      const resultId = `res_live_${session.id}_${auth.id}`;
      await setDocById("results", resultId, {
        id: resultId,
        gameId: session.gameId,
        gameTitle: session.gameTitle,
        mode: "live",
        sessionId: session.id,
        scheduleId: "",
        schoolId: auth.schoolId || "",
        schoolName: auth.schoolName || "",
        studentId: auth.id,
        studentName: auth.name,
        grade: auth.grade || session.grade || "Grade 06",
        score: mine.score,
        correctAnswers: mine.correctAnswers,
        incorrectAnswers: mine.incorrectAnswers,
        timeTakenSec: mine.timeTakenSec,
        rank: mine.rank,
        totalParticipants: ranked.length,
        submittedAt: now,
      });
    }

    // PRIVACY GUARANTEE: Return ONLY student's own stats and own rank (ZERO peer details)
    return res.json({
      success: true,
      ownParticipant: mine,
      ownRank: mine.rank,
      totalParticipants: ranked.length,
      sessionStatus: session.status,
    });
  } catch (err) {
    console.error("[EduGames] POST /sessions/:id/progress error:", err);
    return res.status(500).json({ error: "Failed to save live progress" });
  }
});

// Privacy-filtered Student Live State endpoint (NEVER leaks peer names/answers/scores)
router.get("/sessions/:id/student-state", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "student") {
      return res.status(403).json({ error: "Forbidden" });
    }

    const session = await getDocById("liveSessions", req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });

    if (session.visibility === "SCHOOL" && session.schoolId && session.schoolId !== auth.schoolId) {
      return res.status(403).json({ error: "Unauthorized school session" });
    }

    const allParts = await listCollection("participants");
    const ranked = rankParticipants(allParts.filter((p) => p.sessionId === session.id));
    const mine = ranked.find((p) => p.studentId === auth.id) || null;

    return res.json({
      success: true,
      sessionStatus: session.status,
      endsAt: session.endsAt,
      ownParticipant: mine,
      ownRank: mine ? mine.rank : null,
      totalParticipants: ranked.length,
    });
  } catch (err) {
    console.error("[EduGames] GET /sessions/:id/student-state error:", err);
    return res.status(500).json({ error: "Failed to load student session state" });
  }
});

// Teacher / Admin Full Live Monitoring Dashboard endpoint
router.get("/sessions/:id/monitor", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || (auth.role !== "admin" && auth.role !== "teacher")) {
      return res.status(403).json({ error: "Only Teachers and Admin can monitor live sessions." });
    }

    const session = await getDocById("liveSessions", req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });

    if (auth.role === "teacher" && session.schoolId !== auth.schoolId) {
      return res.status(403).json({ error: "You cannot monitor another school's private session." });
    }

    const allParts = await listCollection("participants");
    const ranked = rankParticipants(allParts.filter((p) => p.sessionId === session.id));

    const completedCount = ranked.filter((p) => p.status === "completed").length;
    const playingCount = ranked.length - completedCount;

    return res.json({
      success: true,
      session,
      participants: ranked,
      stats: {
        totalParticipants: ranked.length,
        activePlaying: playingCount,
        completed: completedCount,
        leader: ranked[0] || null,
        podium: ranked.slice(0, 3),
      },
    });
  } catch (err) {
    console.error("[EduGames] GET /sessions/:id/monitor error:", err);
    return res.status(500).json({ error: "Failed to load monitor data" });
  }
});

router.post("/sessions/:id/end", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || (auth.role !== "admin" && auth.role !== "teacher")) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const session = await getDocById("liveSessions", req.params.id);
    if (!session) return res.status(404).json({ error: "Session not found" });

    if (auth.role === "teacher" && session.schoolId !== auth.schoolId) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const now = new Date().toISOString();
    const updatedSession = {
      ...session,
      status: "ended",
      endedAt: now,
    };
    await setDocById("liveSessions", session.id, updatedSession);

    const allParts = await listCollection("participants");
    const sessionParts = allParts
      .filter((p) => p.sessionId === session.id)
      .map((p) => ({
        ...p,
        status: "completed",
        completedAt: p.completedAt || now,
        updatedAt: now,
      }));

    const ranked = rankParticipants(sessionParts);

    await Promise.all(
      ranked.map(async (rp) => {
        await setDocById("participants", rp.id, rp);
        const resultId = `res_live_${session.id}_${rp.studentId}`;
        await setDocById("results", resultId, {
          id: resultId,
          gameId: session.gameId,
          gameTitle: session.gameTitle,
          mode: "live",
          sessionId: session.id,
          scheduleId: "",
          schoolId: rp.schoolId || session.schoolId || "",
          schoolName: session.schoolName || "",
          studentId: rp.studentId,
          studentName: rp.studentName,
          grade: rp.grade || session.grade || "Grade 06",
          score: rp.score,
          correctAnswers: rp.correctAnswers,
          incorrectAnswers: rp.incorrectAnswers,
          timeTakenSec: rp.timeTakenSec,
          rank: rp.rank,
          totalParticipants: ranked.length,
          submittedAt: rp.completedAt || now,
        });
      })
    );

    return res.json({
      success: true,
      session: updatedSession,
      leaderboard: ranked,
      podium: ranked.slice(0, 3),
    });
  } catch (err) {
    console.error("[EduGames] POST /sessions/:id/end error:", err);
    return res.status(500).json({ error: "Failed to end session" });
  }
});

// ============================================================================
// 4. SCHEDULED / INDIVIDUAL GAMES (Separate from Live Multiplayer)
// ============================================================================

router.get("/schedules", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth) return res.status(401).json({ error: "Unauthorized" });

    const allSchedules = await listCollection("schedules");
    let visible = allSchedules;

    if (auth.role === "teacher") {
      visible = allSchedules.filter((s) => s.schoolId === auth.schoolId);
    } else if (auth.role === "student") {
      const verified = await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");
      visible = allSchedules.filter(
        (s) =>
          s.visibility === "PUBLIC" ||
          (s.visibility === "SCHOOL" && verified.schoolId && s.schoolId && String(s.schoolId) === verified.schoolId)
      );
    }

    const sorted = [...visible].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    return res.json({ success: true, schedules: sorted });
  } catch (err) {
    console.error("[EduGames] GET /schedules error:", err);
    return res.status(500).json({ error: "Failed to fetch schedules" });
  }
});

router.post("/schedules", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || (auth.role !== "admin" && auth.role !== "teacher")) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const { gameId, startTime, endTime, durationSec, visibility, targetSchoolId } = req.body || {};
    if (!gameId || !startTime || !endTime) {
      return res.status(400).json({ error: "விளையாட்டு, தொடக்க நேரம் மற்றும் முடிவு நேரத்தைத் தேர்ந்தெடுக்கவும்." });
    }

    const game = await getDocById("games", String(gameId));
    if (!game) return res.status(404).json({ error: "Game not found" });

    if (auth.role === "teacher" && game.schoolId !== auth.schoolId) {
      return res.status(403).json({ error: "You can only schedule your own school's games." });
    }

    let resolvedVis: "PUBLIC" | "SCHOOL" = "SCHOOL";
    let resolvedSchoolId = auth.schoolId || "";
    let resolvedSchoolName = auth.schoolName || "";

    if (auth.role === "admin") {
      if (visibility === "SCHOOL" && targetSchoolId) {
        resolvedVis = "SCHOOL";
        resolvedSchoolId = String(targetSchoolId);
        const sch = await getDocById("schools", resolvedSchoolId);
        resolvedSchoolName = sch?.schoolName || "";
      } else {
        resolvedVis = "PUBLIC";
        resolvedSchoolId = "";
        resolvedSchoolName = "All Free Schools (Public)";
      }
    }

    const id = `edu_sched_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const scheduleDoc = {
      id,
      gameId: game.id,
      gameCode: game.gameCode,
      gameTitle: game.title,
      grade: game.grade,
      visibility: resolvedVis,
      schoolId: resolvedSchoolId,
      schoolName: resolvedSchoolName,
      hostId: auth.id,
      hostRole: auth.role,
      hostName: auth.name,
      startTime: new Date(startTime).toISOString(),
      endTime: new Date(endTime).toISOString(),
      durationSec: Math.max(30, Math.min(7200, Number(durationSec) || Number(game.durationSec) || 300)),
      status: "scheduled",
      createdAt: new Date().toISOString(),
    };

    await setDocById("schedules", id, scheduleDoc);
    return res.status(201).json({ success: true, schedule: scheduleDoc });
  } catch (err) {
    console.error("[EduGames] POST /schedules error:", err);
    return res.status(500).json({ error: "Failed to create schedule" });
  }
});

router.delete("/schedules/:id", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || (auth.role !== "admin" && auth.role !== "teacher")) {
      return res.status(403).json({ error: "Forbidden" });
    }
    const existing = await getDocById("schedules", req.params.id);
    if (!existing) return res.status(404).json({ error: "Schedule not found" });
    if (auth.role === "teacher" && existing.schoolId !== auth.schoolId) {
      return res.status(403).json({ error: "Forbidden" });
    }
    await deleteDocById("schedules", existing.id);
    return res.json({ success: true });
  } catch (err) {
    console.error("[EduGames] DELETE /schedules/:id error:", err);
    return res.status(500).json({ error: "Failed to delete schedule" });
  }
});

// ============================================================================
// 5. INDIVIDUAL / SCHEDULED RESULTS & ANALYTICS
// ============================================================================

router.post("/results", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "student") {
      return res.status(403).json({ error: "Only logged-in Free Students can submit scores." });
    }

    const { gameId, scheduleId, mode, score, correctAnswers, incorrectAnswers, timeTakenSec } = req.body || {};
    if (!gameId) return res.status(400).json({ error: "gameId is required" });

    const game = await getDocById("games", String(gameId));
    if (!game) return res.status(404).json({ error: "Game not found" });

    // Live verified school access validation (blocks General/Paid Students & other schools from SCHOOL games)
    const isPaidStudent = auth.accountType === "paid";
    const verified = isPaidStudent
      ? { accountType: "general" as const, schoolId: "", schoolName: auth.schoolName || "Agaram Dhines Online Academy", student: null }
      : await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");
    if (game.visibility === "SCHOOL") {
      if (isPaidStudent || !verified.schoolId || !game.schoolId || String(game.schoolId) !== verified.schoolId) {
        return res.status(403).json({ error: "You cannot submit scores for another school's private game." });
      }
    } else if (game.visibility === "PAID_STUDENTS" && !isPaidStudent) {
      return res.status(403).json({ error: "This game is restricted to Paid Academy students." });
    }

    // If scheduled mode, validate schedule window on backend
    if (scheduleId) {
      const sched = await getDocById("schedules", String(scheduleId));
      if (!sched) return res.status(404).json({ error: "Schedule not found" });
      if (sched.visibility === "SCHOOL" && (!verified.schoolId || String(sched.schoolId) !== verified.schoolId)) {
        return res.status(403).json({ error: "You are not authorized for this school's scheduled game." });
      }
      const nowMs = Date.now();
      const startMs = new Date(sched.startTime).getTime();
      const endMs = new Date(sched.endTime).getTime();
      if (nowMs < startMs) {
        return res.status(400).json({ error: "இந்த விளையாட்டு இன்னும் தொடங்கவில்லை (Scheduled window has not started yet)." });
      }
      if (nowMs > endMs) {
        return res.status(400).json({ error: "இந்த விளையாட்டுக்கான நேரம் முடிவடைந்துவிட்டது (Scheduled window has ended)." });
      }
    }

    const validatedCorrect = Math.max(0, Math.min(500, Math.floor(Number(correctAnswers) || 0)));
    const validatedIncorrect = Math.max(0, Math.min(500, Math.floor(Number(incorrectAnswers) || 0)));
    const validatedScore = Math.max(0, Math.min(100000, Math.round(Number(score) || validatedCorrect * 10)));
    const validatedTime = Math.max(1, Math.min(7200, Math.round(Number(timeTakenSec) || 1)));

    const now = new Date().toISOString();
    const id = `res_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

    const resultDoc = {
      id,
      gameId: game.id,
      gameTitle: game.title,
      mode: scheduleId ? "scheduled" : mode === "scheduled" ? "scheduled" : "practice",
      sessionId: "",
      scheduleId: scheduleId ? String(scheduleId) : "",
      schoolId: verified.schoolId || "",
      schoolName: verified.schoolName || "",
      studentId: auth.id,
      studentName: auth.name,
      grade: auth.grade || game.grade || "Grade 06",
      score: validatedScore,
      correctAnswers: validatedCorrect,
      incorrectAnswers: validatedIncorrect,
      timeTakenSec: validatedTime,
      rank: null,
      submittedAt: now,
    };

    await setDocById("results", id, resultDoc);
    return res.status(201).json({ success: true, result: resultDoc });
  } catch (err) {
    console.error("[EduGames] POST /results error:", err);
    return res.status(500).json({ error: "Failed to save game result" });
  }
});

router.get("/results", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth) return res.status(401).json({ error: "Unauthorized" });

    const allResults = await listCollection("results");
    let visible = allResults;

    if (auth.role === "student") {
      // Students strictly see ONLY their own results
      visible = allResults.filter((r) => r.studentId === auth.id);
    } else if (auth.role === "teacher") {
      // Teachers strictly see ONLY their own school's results
      visible = allResults.filter((r) => r.schoolId === auth.schoolId);
    }

    const sorted = [...visible].sort((a, b) => String(b.submittedAt || "").localeCompare(String(a.submittedAt || "")));
    return res.json({ success: true, results: sorted });
  } catch (err) {
    console.error("[EduGames] GET /results error:", err);
    return res.status(500).json({ error: "Failed to load results" });
  }
});

router.get("/stats", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const [schools, teachers, students, games, sessions, results] = await Promise.all([
      listCollection("schools"),
      listCollection("teachers"),
      listCollection("students"),
      listCollection("games"),
      listCollection("liveSessions"),
      listCollection("results"),
    ]);

    return res.json({
      success: true,
      stats: {
        totalSchools: schools.length,
        totalTeachers: teachers.length,
        totalStudents: students.length,
        totalGames: games.length,
        publishedGames: games.filter((g) => g.status === "published").length,
        activeLiveSessions: sessions.filter((s) => s.status === "active").length,
        totalLiveSessions: sessions.length,
        totalPlays: results.length,
      },
    });
  } catch (err) {
    console.error("[EduGames] GET /stats error:", err);
    return res.status(500).json({ error: "Failed to load admin stats" });
  }
});

// ============================================================================
// 6. MAIN ADMIN — FREE USERS & SCHOOLS DRILL-DOWN OVERVIEW & CONTROLS
// ============================================================================

router.get("/admin/overview", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const [schools, teachers, students, games, sessions, schedules, results] = await Promise.all([
      listCollection("schools"),
      listCollection("teachers"),
      listCollection("students"),
      listCollection("games"),
      listCollection("liveSessions"),
      listCollection("schedules"),
      listCollection("results"),
    ]);

    const teacherBySchool = new Map<string, any>();
    teachers.forEach((t) => {
      if (t.schoolId) teacherBySchool.set(t.schoolId, sanitizeUser(t));
    });

    const enrichedSchools = schools
      .map((sch) => {
        const schStudents = students.filter((s) => s.schoolId === sch.id);
        const schGames = games.filter((g) => g.schoolId === sch.id);
        const schSessions = sessions.filter((ls) => ls.schoolId === sch.id);
        const schSchedules = schedules.filter((sc) => sc.schoolId === sch.id);
        const schResults = results.filter((r) => r.schoolId === sch.id);
        const tch = teacherBySchool.get(sch.id);
        return {
          ...sch,
          teacherUsername: tch?.username || "",
          teacherCreatedAt: tch?.createdAt || sch.createdAt,
          studentCount: schStudents.length,
          gameCount: schGames.length,
          publishedGameCount: schGames.filter((g) => g.status === "published").length,
          liveSessionCount: schSessions.length,
          activeLiveSessionCount: schSessions.filter((ls) => ls.status === "active").length,
          scheduleCount: schSchedules.length,
          resultsCount: schResults.length,
        };
      })
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    const enrichedStudents = students
      .map((st) => {
        const safe = sanitizeUser(st);
        const stResults = results.filter((r) => r.studentId === st.id);
        const bestScore = stResults.reduce((max, r) => Math.max(max, Number(r.score) || 0), 0);
        return {
          ...safe,
          playsCount: stResults.length,
          bestScore,
        };
      })
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    const enrichedTeachers = teachers
      .map((t) => {
        const safe = sanitizeUser(t);
        return {
          ...safe,
          studentCount: students.filter((s) => s.schoolId === t.schoolId).length,
          gameCount: games.filter((g) => g.schoolId === t.schoolId).length,
        };
      })
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    return res.json({
      success: true,
      totals: {
        totalFreeUsers: teachers.length + students.length,
        totalSchools: schools.length,
        totalTeachers: teachers.length,
        totalStudents: students.length,
        totalGames: games.length,
        totalLiveSessions: sessions.length,
        activeLiveSessions: sessions.filter((s) => s.status === "active").length,
        totalSchedules: schedules.length,
        totalResults: results.length,
      },
      schools: enrichedSchools,
      teachers: enrichedTeachers,
      students: enrichedStudents,
    });
  } catch (err) {
    console.error("[EduGames] GET /admin/overview error:", err);
    return res.status(500).json({ error: "Failed to load Free Users & Schools overview" });
  }
});

router.get("/admin/schools/:schoolId/details", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }

    const schoolId = req.params.schoolId;
    const school = await getDocById("schools", schoolId);
    if (!school) {
      return res.status(404).json({ error: "School not found" });
    }

    const [teachers, students, games, sessions, participants, schedules, results] = await Promise.all([
      listCollection("teachers"),
      listCollection("students"),
      listCollection("games"),
      listCollection("liveSessions"),
      listCollection("participants"),
      listCollection("schedules"),
      listCollection("results"),
    ]);

    const teacher = teachers.find((t) => t.schoolId === schoolId || t.id === school.teacherId);
    const schoolResults = results
      .filter((r) => r.schoolId === schoolId)
      .sort((a, b) => String(b.submittedAt || "").localeCompare(String(a.submittedAt || "")));

    const schoolStudents = students
      .filter((s) => s.schoolId === schoolId)
      .map((s) => {
        const safe = sanitizeUser(s);
        const stRes = schoolResults.filter((r) => r.studentId === s.id);
        return {
          ...safe,
          playsCount: stRes.length,
          bestScore: stRes.reduce((max, r) => Math.max(max, Number(r.score) || 0), 0),
          lastPlayedAt: stRes[0]?.submittedAt || "",
        };
      })
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    const schoolGames = games
      .filter((g) => g.schoolId === schoolId)
      .sort((a, b) => String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || "")));

    const schoolSessions = sessions
      .filter((ls) => ls.schoolId === schoolId)
      .map((ls) => {
        const parts = participants.filter((p) => p.sessionId === ls.id);
        return {
          ...ls,
          participantCount: parts.length,
          completedCount: parts.filter((p) => p.status === "completed").length,
        };
      })
      .sort((a, b) => String(b.startedAt || "").localeCompare(String(a.startedAt || "")));

    const schoolSchedules = schedules
      .filter((sc) => sc.schoolId === schoolId)
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    return res.json({
      success: true,
      school: {
        ...school,
        teacherUsername: teacher ? teacher.username : "",
        teacherName: teacher?.teacherName || school.teacherName,
        teacherCreatedAt: teacher?.createdAt || school.createdAt,
      },
      students: schoolStudents,
      games: schoolGames,
      liveSessions: schoolSessions,
      schedules: schoolSchedules,
      results: schoolResults,
    });
  } catch (err) {
    console.error("[EduGames] GET /admin/schools/:schoolId/details error:", err);
    return res.status(500).json({ error: "Failed to load school details" });
  }
});

router.delete("/admin/students/:id", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }
    const existing = await getDocById("students", req.params.id);
    if (!existing) return res.status(404).json({ error: "Student not found" });
    await deleteDocById("students", existing.id);
    return res.json({ success: true });
  } catch (err) {
    console.error("[EduGames] DELETE /admin/students/:id error:", err);
    return res.status(500).json({ error: "Failed to remove student" });
  }
});

router.delete("/admin/schools/:schoolId", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || auth.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }
    const schoolId = req.params.schoolId;
    const school = await getDocById("schools", schoolId);
    if (!school) return res.status(404).json({ error: "School not found" });

    const [teachers, students, games, schedules, sessions] = await Promise.all([
      listCollection("teachers"),
      listCollection("students"),
      listCollection("games"),
      listCollection("schedules"),
      listCollection("liveSessions"),
    ]);

    await Promise.all([
      deleteDocById("schools", schoolId),
      ...teachers.filter((t) => t.schoolId === schoolId).map((t) => deleteDocById("teachers", t.id)),
      ...students.filter((s) => s.schoolId === schoolId).map((s) => deleteDocById("students", s.id)),
      ...games.filter((g) => g.schoolId === schoolId).map((g) => deleteDocById("games", g.id)),
      ...schedules.filter((sc) => sc.schoolId === schoolId).map((sc) => deleteDocById("schedules", sc.id)),
      ...sessions.filter((ls) => ls.schoolId === schoolId).map((ls) => deleteDocById("liveSessions", ls.id)),
    ]);

    return res.json({ success: true });
  } catch (err) {
    console.error("[EduGames] DELETE /admin/schools/:schoolId error:", err);
    return res.status(500).json({ error: "Failed to delete school" });
  }
});

// ============================================================================
// 7. SMART FILE-TO-GAME GENERATOR (PDF / IMAGE / TEXT -> PLAYABLE GAMES)
// Server-side multimodal extraction + modular engine registry compiler.
// ============================================================================

const ALLOWED_UPLOAD_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

function normalizeGeneratedItems(rawItems: any[], targetCount: number): GeneratedGameItem[] {
  const cleaned: GeneratedGameItem[] = [];
  for (const raw of Array.isArray(rawItems) ? rawItems : []) {
    const prompt = String(raw?.prompt || raw?.question || raw?.q || "").trim();
    const optionSource = raw?.options ?? raw?.choices ?? raw?.opts;
    let rawOpts: string[] = [];
    if (Array.isArray(optionSource)) {
      rawOpts = optionSource.map((o: any) => String(o || "").trim()).filter(Boolean);
    } else if (optionSource && typeof optionSource === "object") {
      rawOpts = Object.values(optionSource)
        .map((o: any) => String(o || "").trim())
        .filter(Boolean);
    }

    if (!prompt || rawOpts.length < 2) continue;
    while (rawOpts.length < 4) {
      rawOpts.push(`விருப்பம் ${rawOpts.length + 1}`);
    }
    const options = rawOpts.slice(0, 4);
    const rawCorrect = raw?.correctIndex ?? raw?.answerIndex ?? raw?.correctOption ?? 0;
    let correctIndex = Math.floor(Number(rawCorrect) || 0);
    if (correctIndex < 0 || correctIndex >= options.length) correctIndex = 0;

    const correctAnswer = options[correctIndex];
    const matchLeft = String(raw?.matchLeft || prompt).trim().slice(0, 120);
    const matchRight = String(raw?.matchRight || correctAnswer).trim().slice(0, 120);
    const scrambleWord = String(raw?.scrambleWord || correctAnswer)
      .trim()
      .replace(/[.,!?;:()[\]"']/g, "")
      .slice(0, 32);
    const clue = String(raw?.clue || prompt).trim();
    const explanation = String(raw?.explanation || "").trim();

    cleaned.push({
      prompt,
      options,
      correctIndex,
      matchLeft,
      matchRight,
      scrambleWord: scrambleWord.length >= 2 ? scrambleWord : correctAnswer,
      clue,
      explanation,
    });

    if (cleaned.length >= targetCount) break;
  }
  return cleaned;
}

const FIXED_LAST_OPT_RE =
  /^(?:all of the above|none of the above|both a and b|both [ab] and [bc]|அனைத்தும்|இவை அனைத்தும்|மேற்கூறிய அனைத்தும்|இவற்றில் எதுவுமில்லை|எதுவுமில்லை)/i;

function balanceAndShuffleGeneratedOptions(items: GeneratedGameItem[]): GeneratedGameItem[] {
  if (items.length === 0) return items;

  const shuffleInPlace = <T,>(arr: T[]): T[] => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  // Build balanced A/B/C/D target slots so every generated set spreads answers evenly across 0, 1, 2, 3
  const targetSlots: number[] = [];
  while (targetSlots.length < items.length) {
    targetSlots.push(...shuffleInPlace([0, 1, 2, 3]));
  }

  return items.map((item, idx) => {
    const opts = item.options.slice(0, 4);
    if (opts.length < 4) return item;

    const correctOpt = opts[item.correctIndex] ?? opts[0];
    const distractors = opts.filter((_, i) => i !== item.correctIndex);
    shuffleInPlace(distractors);

    const fixedLastIdx = opts.findIndex((o) => FIXED_LAST_OPT_RE.test(String(o).trim()));
    if (fixedLastIdx !== -1) {
      const fixedLastOpt = opts[fixedLastIdx];
      const remaining = opts.filter((_, i) => i !== fixedLastIdx);
      shuffleInPlace(remaining);
      const nextOpts = [...remaining, fixedLastOpt];
      const nextCorrect = nextOpts.indexOf(correctOpt);
      return {
        ...item,
        options: nextOpts,
        correctIndex: nextCorrect >= 0 ? nextCorrect : item.correctIndex,
      };
    }

    const targetPos = targetSlots[idx] % 4;
    const nextOpts = new Array<string>(4);
    nextOpts[targetPos] = correctOpt;
    let dPtr = 0;
    for (let slot = 0; slot < 4; slot++) {
      if (slot !== targetPos) {
        nextOpts[slot] = distractors[dPtr++] ?? "";
      }
    }

    return {
      ...item,
      options: nextOpts,
      correctIndex: targetPos,
    };
  });
}

// ---------------- SSRF-Safe YouTube & Facebook Video URL Validation ----------------
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
]);

const FACEBOOK_HOSTS = new Set([
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
  "web.facebook.com",
  "fb.watch",
]);

interface ValidatedVideoLink {
  platform: "youtube" | "facebook";
  canonicalUrl: string;
  youtubeId?: string;
}

const validateAndNormalizeVideoUrl = (rawInput: string): ValidatedVideoLink | null => {
  const trimmed = String(rawInput || "").trim();
  if (!trimmed || trimmed.length > 500) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port && parsed.port !== "443" && parsed.port !== "80") return null;

  const host = parsed.hostname.toLowerCase();
  if (YOUTUBE_HOSTS.has(host)) {
    let videoId = "";
    if (host === "youtu.be") {
      videoId = parsed.pathname.replace(/^\/+/, "").split("/")[0] || "";
    } else if (parsed.pathname.startsWith("/watch")) {
      videoId = parsed.searchParams.get("v") || "";
    } else {
      const match = parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/);
      if (match) videoId = match[1];
    }
    if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
    return {
      platform: "youtube",
      youtubeId: videoId,
      canonicalUrl: `https://www.youtube.com/watch?v=${videoId}`,
    };
  }

  if (FACEBOOK_HOSTS.has(host)) {
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    if (!cleanPath || cleanPath === "/") return null;
    parsed.protocol = "https:";
    return {
      platform: "facebook",
      canonicalUrl: parsed.toString(),
    };
  }

  return null;
};

const fetchYoutubeOembedMeta = async (canonicalUrl: string): Promise<{ title: string; author: string }> => {
  try {
    const resp = await fetchWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`,
      { method: "GET" },
      4500
    );
    if (!resp.ok) return { title: "", author: "" };
    const data = await resp.json().catch(() => null);
    return {
      title: sanitizeTextField(data?.title, 200),
      author: sanitizeTextField(data?.author_name, 120),
    };
  } catch {
    return { title: "", author: "" };
  }
};

const decodeBasicHtmlEntities = (str: string): string =>
  str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    });

const fetchSafeFacebookPublicMeta = async (
  initialUrl: string
): Promise<{ title: string; description: string; loginWallDetected: boolean }> => {
  try {
    let currentUrl = initialUrl;
    let finalResp: globalThis.Response | null = null;
    for (let hops = 0; hops < 3; hops++) {
      const resp = await fetchWithTimeout(
        currentUrl,
        {
          method: "GET",
          redirect: "manual",
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; AgaramEduBot/1.0)",
            "Accept-Language": "ta,en;q=0.9",
          },
        },
        4500
      );
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get("location");
        if (!loc) break;
        const nextUrl = new URL(loc, currentUrl).toString();
        const checked = validateAndNormalizeVideoUrl(nextUrl);
        if (!checked || checked.platform !== "facebook") {
          return { title: "", description: "", loginWallDetected: true };
        }
        currentUrl = checked.canonicalUrl;
        continue;
      }
      finalResp = resp;
      break;
    }
    if (!finalResp || !finalResp.ok) {
      return { title: "", description: "", loginWallDetected: true };
    }
    const html = (await finalResp.text()).slice(0, 180_000);
    const extractMeta = (prop: string): string => {
      const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, "i");
      const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, "i");
      const m = html.match(re1) || html.match(re2);
      return m ? decodeBasicHtmlEntities(m[1]).trim() : "";
    };
    const ogTitle = extractMeta("og:title");
    const ogDesc = extractMeta("og:description") || extractMeta("description");
    const pageTitle = (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || "").trim();
    const title = (ogTitle || decodeBasicHtmlEntities(pageTitle)).slice(0, 220);
    const description = ogDesc.slice(0, 1200);
    const isGenericLogin =
      /log in|login|sign up|facebook\s*[-–—]\s*log in/i.test(title) ||
      (!title && !description) ||
      (title.toLowerCase() === "facebook" && description.length < 30);
    return {
      title: isGenericLogin ? "" : title,
      description: isGenericLogin ? "" : description,
      loginWallDetected: isGenericLogin,
    };
  } catch {
    return { title: "", description: "", loginWallDetected: true };
  }
};

const studentGenerationBucket = new Map<string, number[]>();
const isStudentGenerationRateLimited = (userId: string): boolean => {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const recent = (studentGenerationBucket.get(userId) || []).filter((ts) => now - ts < windowMs);
  studentGenerationBucket.set(userId, recent);
  return recent.length >= 25;
};
const recordStudentGenerationSuccess = (userId: string): void => {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const recent = (studentGenerationBucket.get(userId) || []).filter((ts) => now - ts < windowMs);
  recent.push(now);
  studentGenerationBucket.set(userId, recent);
};

router.post("/generate-from-material", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || !["admin", "teacher", "student"].includes(auth.role)) {
      return res.status(403).json({ error: "புதிய விளையாட்டை உருவாக்க உள்நுழையவும் (Please login to create a game)." });
    }

    if (auth.role === "student" && isStudentGenerationRateLimited(auth.id)) {
      return res.status(429).json({
        error: "ஒரு மணி நேரத்தில் அதிகபட்ச விளையாட்டு உருவாக்க வரம்பை எட்டிவிட்டீர்கள். சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும்.",
      });
    }

    const {
      sourceType,
      fileBase64,
      mimeType,
      fileName,
      textContent,
      videoUrl,
      videoNotes,
      questionCount,
      gameStyle,
      grade,
      subject,
      topic,
      educationLevel,
      customTitle,
      variationSeed,
    } = req.body || {};

    const resolvedStyle: ExtendedEduGameStyle = isValidGameStyle(gameStyle)
      ? gameStyle
      : "car_race";
    const resolvedCount = Math.max(3, Math.min(30, Math.floor(Number(questionCount) || 8)));
    const resolvedGrade = sanitizeTextField(educationLevel || grade, 60) || "General / Any Level";
    const resolvedSubject = sanitizeTextField(subject, 80);
    const resolvedTopic = sanitizeTextField(topic, 120);
    const styleInfo = GAME_STYLE_CATALOG[resolvedStyle];

    const parts: any[] = [];
    let validatedVideo: ValidatedVideoLink | null = null;
    let videoContextSummary = "";
    const cleanVideoNotes = String(videoNotes || "").trim().slice(0, 12000);

    if (sourceType === "pdf" || sourceType === "image") {
      if (!fileBase64 || typeof fileBase64 !== "string") {
        return res.status(400).json({ error: "தயவுசெய்து PDF அல்லது Image கோப்பைப் பதிவேற்றவும்." });
      }
      const cleanBase64 = fileBase64.includes(",") ? fileBase64.split(",").pop() || "" : fileBase64;
      const resolvedMime = String(mimeType || (sourceType === "pdf" ? "application/pdf" : "image/png")).toLowerCase();
      if (!ALLOWED_UPLOAD_MIMES.has(resolvedMime)) {
        return res.status(400).json({ error: "ஆதரிக்கப்படும் கோப்புகள்: PDF, PNG, JPG, WEBP மட்டுமே." });
      }
      // ~12MB base64 ceiling check
      if (cleanBase64.length > 16 * 1024 * 1024) {
        return res.status(400).json({ error: "கோப்பின் அளவு 10MB-க்கு மிகாமல் இருக்க வேண்டும்." });
      }
      parts.push({
        inlineData: {
          mimeType: resolvedMime === "image/jpg" ? "image/jpeg" : resolvedMime,
          data: cleanBase64,
        },
      });
    } else if (sourceType === "video_link") {
      validatedVideo = validateAndNormalizeVideoUrl(String(videoUrl || ""));
      if (!validatedVideo) {
        return res.status(400).json({
          error: "சரியான YouTube அல்லது Facebook வீடியோ இணைப்பை மட்டும் உள்ளிடவும் (Please enter a valid YouTube or Facebook video URL).",
        });
      }
      if (validatedVideo.platform === "youtube") {
        const ytMeta = await fetchYoutubeOembedMeta(validatedVideo.canonicalUrl);
        videoContextSummary = [
          `Video Platform: YouTube`,
          `Video URL: ${validatedVideo.canonicalUrl}`,
          ytMeta.title ? `Video Title: ${ytMeta.title}` : "",
          ytMeta.author ? `Channel / Creator: ${ytMeta.author}` : "",
          cleanVideoNotes ? `Additional Lesson Notes from Creator:\n${cleanVideoNotes}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      } else {
        const fbMeta = await fetchSafeFacebookPublicMeta(validatedVideo.canonicalUrl);
        videoContextSummary = [
          `Video Platform: Facebook`,
          `Video URL: ${validatedVideo.canonicalUrl}`,
          fbMeta.title ? `Public Post/Video Title: ${fbMeta.title}` : "",
          fbMeta.description ? `Public Description: ${fbMeta.description}` : "",
          cleanVideoNotes ? `Additional Lesson Notes from Creator:\n${cleanVideoNotes}` : "",
        ]
          .filter(Boolean)
          .join("\n");
        if (fbMeta.loginWallDetected && !fbMeta.title && !fbMeta.description && cleanVideoNotes.length < 20) {
          // Still let Gemini try URL context / Google Search grounding in case it is indexed publicly;
          // if Gemini cannot verify content it will return insufficientContent: true -> honest 422.
          videoContextSummary += "\nNote: Direct metadata fetch hit a Facebook login/privacy wall. Only generate questions if you can genuinely read educational content from the URL or search results; otherwise set insufficientContent to true.";
        }
      }
    } else {
      const cleanText = String(textContent || "").trim();
      if (cleanText.length < 15) {
        return res.status(400).json({ error: "விளையாட்டு உருவாக்கக் குறைந்தது ஒரு பத்தி பாடப்பகுதியை உள்ளிடவும்." });
      }
      parts.push({
        text: `UPLOADED LESSON MATERIAL:\n${cleanText.slice(0, 40000)}`,
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        error: "விளையாட்டு உருவாக்கச் சேவை தற்போது தயாராக இல்லை. நிர்வாகியைத் தொடர்பு கொள்ளவும்.",
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });

    const contextDetails = [
      `Educational Level: ${resolvedGrade}`,
      resolvedSubject ? `Subject: ${resolvedSubject}` : "Subject: Auto-detect from uploaded material",
      resolvedTopic ? `Topic/Lesson: ${resolvedTopic}` : "Topic: Auto-detect from uploaded material",
      validatedVideo
        ? `Source: ${validatedVideo.platform.toUpperCase()} Educational Video (${validatedVideo.canonicalUrl})`
        : fileName
        ? `Source File: ${fileName}`
        : "Source: Study notes / text",
    ].join(" | ");

    const promptInstruction = `You are a universal educational game designer supporting ANY subject, ANY topic, ANY language, and ANY educational level.
Context: ${contextDetails}.
Analyze the provided educational material carefully (it may be a PDF document, textbook page image, question paper, study guide, lesson notes, or educational video).
Create EXACTLY ${resolvedCount} accurate, engaging, age-appropriate educational game challenges strictly grounded in the provided material — never invent unrelated topics or fabricate facts if the source cannot be accessed.
- Strictly match the primary language of the provided material (e.g., Tamil Unicode if Tamil, English if English, Sinhala if Sinhala, etc.) across title, description, howToPlay, prompts, options, matchLeft, matchRight, scrambleWord, clue, and explanation.
- Target game style: ${styleInfo.nameEn} (${styleInfo.nameTa}).
- Also detect concise "detectedSubject" and "detectedTopic" from the material if not provided.
- For EVERY item provide ALL fields so the game works smoothly across all game styles:
  1. prompt: Clear, concise question grounded strictly in the lesson material.
  2. options: Array of EXACTLY 4 distinct answer choices (1 correct + 3 plausible distractors). Vary option order randomly.
  3. correctIndex: 0-based integer index (0, 1, 2, or 3) of the correct option — distribute answers evenly across A (0), B (1), C (2), and D (3) across questions, never putting all answers at 0.
  4. matchLeft: Concise term/question snippet (max 60 chars) for match games.
  5. matchRight: Concise matching concept/answer (max 60 chars) for match games.
  6. scrambleWord: A single key vocabulary term or short answer from the material (3–18 chars) suitable for word scramble / word building.
  7. clue: A helpful clue describing scrambleWord without giving away the answer itself.
  8. explanation: Short 1-sentence learning reinforcement explaining the correct answer.
- ${variationSeed ? `Variation request #${variationSeed}: Generate fresh, diverse questions covering different parts/angles of the lesson compared to previous rounds.` : "Cover key concepts evenly across the lesson."}
- Never mention AI, Gemini, LLM, or any external tool in title, description, or howToPlay.`;

    const generationConfig: Record<string, any> = {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          insufficientContent: { type: Type.BOOLEAN },
          reason: { type: Type.STRING },
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          howToPlay: { type: Type.STRING },
          detectedSubject: { type: Type.STRING },
          detectedTopic: { type: Type.STRING },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                prompt: { type: Type.STRING },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                correctIndex: { type: Type.INTEGER },
                matchLeft: { type: Type.STRING },
                matchRight: { type: Type.STRING },
                scrambleWord: { type: Type.STRING },
                clue: { type: Type.STRING },
                explanation: { type: Type.STRING },
              },
              required: [
                "prompt",
                "options",
                "correctIndex",
                "matchLeft",
                "matchRight",
                "scrambleWord",
                "clue",
                "explanation",
              ],
            },
          },
        },
        required: ["title", "description", "howToPlay", "items"],
      },
      httpOptions: { timeout: 32_000 },
    };

    const videoCandidateModels = [
      "gemini-3.6-flash",
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.1-flash-lite",
      "gemini-4-hydrogen",
    ] as const;
    const materialCandidateModels = [
      "gemini-3.5-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.6-flash",
      "gemini-3.1-flash-lite",
      "gemini-4-hydrogen",
    ] as const;
    const parseErrStatus = (err: any) => {
      const msg = String(err?.message || "");
      return (
        Number(err?.status || err?.code || 0) ||
        (/429|RESOURCE_EXHAUSTED/i.test(msg) ? 429 : /503|504|UNAVAILABLE|TIMEOUT/i.test(msg) ? 503 : 0)
      );
    };

    let rawText = "";
    let lastGenErr: any = null;
    let ytPrimaryErr: any = null;

    if (sourceType === "video_link" && validatedVideo) {
      // Pass 1 (YouTube only): Native multimodal video understanding with token-safe low resolution
      // Windowed sampling (0-720s at 0.25 fps, then 0-300s on 429) prevents multi-minute hangs and >250k TPM limits on long classes.
      if (validatedVideo.platform === "youtube") {
        const videoPasses: Array<{ label: string; videoMetadata: Record<string, any> }> = [
          { label: "window-12m-low", videoMetadata: { startOffset: "0s", endOffset: "720s", fps: 0.25 } },
          { label: "window-5m-low", videoMetadata: { startOffset: "0s", endOffset: "300s", fps: 0.25 } },
        ];

        outerYt: for (const pass of videoPasses) {
          let sawTokenQuota = false;
          for (const modelName of videoCandidateModels) {
            try {
              const ytResponse = await ai.models.generateContent({
                model: modelName,
                contents: {
                  parts: [
                    {
                      fileData: {
                        fileUri: validatedVideo.canonicalUrl,
                      },
                      videoMetadata: pass.videoMetadata,
                    } as any,
                    {
                      text: `${videoContextSummary}\n\n${promptInstruction}\nIf the video is private, unavailable, or lacks clear educational content, set "insufficientContent": true and "items": [].`,
                    },
                  ],
                },
                config: {
                  ...generationConfig,
                  mediaResolution: MediaResolution.MEDIA_RESOLUTION_LOW,
                },
              });
              const txt = (ytResponse.text || "").trim();
              if (txt) {
                rawText = txt;
                break outerYt;
              }
            } catch (ytErr: any) {
              lastGenErr = ytErr;
              if (modelName !== "gemini-4-hydrogen" || !ytPrimaryErr) {
                ytPrimaryErr = ytErr;
              }
              const status = parseErrStatus(ytErr);
              console.warn(
                `[EduGames] YouTube pass (${pass.label}/${modelName}) notice:`,
                status || ytErr?.message
              );
              if (status === 429 && modelName !== "gemini-4-hydrogen") {
                sawTokenQuota = true;
              }
            }
          }
          if (!sawTokenQuota) {
            break;
          }
        }
      }

      // Pass 2 (Facebook OR YouTube grounding fallback): URL Context + Google Search across active models
      if (!rawText) {
        const groundedPrompt = `${videoContextSummary}

${promptInstruction}

IMPORTANT VIDEO GROUNDING RULES:
- Inspect the video link (${validatedVideo.canonicalUrl}) and any provided notes carefully.
- If the video is login-walled, private, deleted, or you cannot determine genuine educational facts from the video or creator notes, DO NOT invent fake questions. Return: {"insufficientContent": true, "reason": "Video content could not be accessed publicly", "title": "", "description": "", "howToPlay": "", "items": []}.
- Return ONLY a valid JSON object (no markdown fences, no commentary) with keys: insufficientContent, reason, title, description, howToPlay, detectedSubject, detectedTopic, items (array of { prompt, options (4 strings), correctIndex (0-3), matchLeft, matchRight, scrambleWord, clue, explanation }).`;

        for (const modelName of videoCandidateModels) {
          try {
            const groundedResp = await ai.models.generateContent({
              model: modelName,
              contents: groundedPrompt,
              config: {
                tools: [{ urlContext: {} }, { googleSearch: {} }],
                httpOptions: { timeout: 25_000 },
              },
            });
            const txt = (groundedResp.text || "").trim();
            if (txt) {
              rawText = txt;
              break;
            }
          } catch (groundErr: any) {
            // Do not mask an upstream Pass 1 503 high-demand error with Free-Tier Search/URL tool quota 429
            const groundStatus = parseErrStatus(groundErr);
            if (!ytPrimaryErr || (parseErrStatus(ytPrimaryErr) !== 503 && groundStatus !== 429)) {
              lastGenErr = groundErr;
            }
            console.warn(
              `[EduGames] Video URL grounding (${modelName}) notice:`,
              groundStatus || groundErr?.message
            );
          }
        }
      }

      // Pass 3: If creator typed substantial Video Notes (>= 25 chars) and upstream video/search hit transient 503/429,
      // generate grounded questions directly from the video title/author + Video Notes.
      if (!rawText && cleanVideoNotes.length >= 25) {
        for (const modelName of materialCandidateModels) {
          try {
            const notesResp = await ai.models.generateContent({
              model: modelName,
              contents: `${videoContextSummary}\n\n${promptInstruction}`,
              config: generationConfig,
            });
            const txt = (notesResp.text || "").trim();
            if (txt) {
              rawText = txt;
              break;
            }
          } catch (notesErr: any) {
            lastGenErr = notesErr;
          }
        }
      }
    } else {
      parts.push({ text: promptInstruction });

      for (const modelName of materialCandidateModels) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: { parts },
            config: generationConfig,
          });
          const txt = (response.text || "").trim();
          if (txt) {
            rawText = txt;
            break;
          }
        } catch (modelErr: any) {
          const status = parseErrStatus(modelErr);
          if (modelName !== "gemini-4-hydrogen" || !lastGenErr) {
            lastGenErr = modelErr;
          }
          console.warn(`[EduGames] Model ${modelName} fallback notice:`, status || modelErr?.message);
        }
      }
    }

    if (!rawText && (ytPrimaryErr || lastGenErr)) {
      throw ytPrimaryErr || lastGenErr;
    }

    if (!rawText) {
      return res.status(502).json({
        error:
          sourceType === "video_link"
            ? "இந்த வீடியோ இணைப்பிலிருந்து வினாக்களைப் பிரித்தெடுக்க முடியவில்லை. Public YouTube இணைப்பைப் பயன்படுத்தவும் அல்லது வீடியோ குறிப்புகளை (Video Notes) சேர்க்கவும்."
            : "பதிவேற்றிய கோப்பிலிருந்து வினாக்களைப் பிரித்தெடுக்க முடியவில்லை. தெளிவான கோப்பைப் பயன்படுத்தி மீண்டும் முயற்சிக்கவும்.",
      });
    }

    let parsed: any;
    try {
      const cleanedRaw = rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
      parsed = JSON.parse(cleanedRaw);
    } catch {
      const start = rawText.indexOf("{");
      const end = rawText.lastIndexOf("}");
      if (start !== -1 && end > start) {
        parsed = JSON.parse(rawText.slice(start, end + 1));
      } else {
        const arrStart = rawText.indexOf("[");
        const arrEnd = rawText.lastIndexOf("]");
        if (arrStart !== -1 && arrEnd > arrStart) {
          parsed = JSON.parse(rawText.slice(arrStart, arrEnd + 1));
        } else {
          throw new Error("Invalid structured response");
        }
      }
    }
    if (Array.isArray(parsed)) {
      if (parsed[0]?.prompt || parsed[0]?.question || parsed[0]?.q) {
        parsed = { items: parsed };
      } else {
        parsed = parsed[0] || {};
      }
    }

    if (sourceType === "video_link" && parsed?.insufficientContent) {
      return res.status(422).json({
        error:
          "இந்த வீடியோ தனிப்பட்டதாக (Private / Login-protected) இருப்பதால் அதிலிருந்து வினாக்களை நேரடியாக எடுக்க முடியவில்லை. வீடியோவின் முக்கியக் குறிப்புகளைக் கீழேயுள்ள 'Video Notes' பெட்டியில் சேர்த்து மீண்டும் முயற்சிக்கவும், அல்லது Public YouTube இணைப்பைப் பயன்படுத்தவும்.",
      });
    }

    const normalized = normalizeGeneratedItems(parsed?.items, resolvedCount);
    const items = balanceAndShuffleGeneratedOptions(normalized);
    if (items.length === 0) {
      return res.status(422).json({
        error:
          sourceType === "video_link"
            ? "இந்த வீடியோவில் போதுமான பாட விவரங்களைப் படிக்க முடியவில்லை. Public YouTube இணைப்பைப் பயன்படுத்தவும் அல்லது 'Video Notes' பெட்டியில் பாடக் குறிப்பைச் சேர்க்கவும்."
            : "பாடப்பகுதியில் போதுமான விவரங்கள் இல்லை. சற்று விரிவான பாடக்குறிப்பைப் பதிவேற்றவும்.",
      });
    }

    const finalSubject = resolvedSubject || sanitizeTextField(parsed?.detectedSubject, 80);
    const finalTopic = resolvedTopic || sanitizeTextField(parsed?.detectedTopic, 120);

    const gameData: ExtendedGamePayload = {
      title: String(customTitle || "").trim() || String(parsed?.title || "").trim() || `${resolvedGrade} ${styleInfo.nameEn}`,
      description: String(parsed?.description || "").trim() || `${resolvedGrade} interactive educational game.`,
      howToPlay: String(parsed?.howToPlay || "").trim() || styleInfo.defaultHowToPlay,
      grade: resolvedGrade,
      educationLevel: resolvedGrade,
      subject: finalSubject,
      topic: finalTopic,
      gameStyle: resolvedStyle,
      items,
    };

    const compiled = compileRegisteredGameEngine(resolvedStyle, gameData);
    if (auth.role === "student") {
      recordStudentGenerationSuccess(auth.id);
    }

    return res.json({
      success: true,
      gameData,
      htmlCode: compiled.htmlCode,
      cssCode: compiled.cssCode,
      jsCode: compiled.jsCode,
      howToPlay: compiled.howToPlay,
    });
  } catch (err: any) {
    const msgStr = String(err?.message || "");
    const errStatus =
      Number(err?.status || err?.code || 0) ||
      (/429|RESOURCE_EXHAUSTED/i.test(msgStr) ? 429 : /503|504|UNAVAILABLE/i.test(msgStr) ? 503 : 0);
    console.error("[EduGames] POST /generate-from-material error:", errStatus || "", msgStr || err);
    if (errStatus === 429) {
      return res.status(429).json({
        error:
          "AI சேவைக்கான நிமிட வரம்பு (Rate Limit / நீளமான வீடியோ அளவு) தற்காலிகமாக நிறைவடைந்துள்ளது. 45–60 வினாடிகள் கழித்து மீண்டும் முயற்சிக்கவும், அல்லது வீடியோவின் முக்கியக் குறிப்புகளைக் கீழேயுள்ள 'Video Notes' பெட்டியில் சேர்க்கவும்.",
      });
    }
    if (errStatus === 503 || errStatus === 504) {
      return res.status(503).json({
        error:
          "AI சேவையில் தற்போது அதிக பயன்பாடு (Temporary High Demand) உள்ளது. சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும், அல்லது வீடியோ குறிப்புகளை (Video Notes) சேர்க்கவும்.",
      });
    }
    return res.status(500).json({
      error: "விளையாட்டை உருவாக்குவதில் பிழை ஏற்பட்டது. கோப்பு அல்லது வீடியோ இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
    });
  }
});

router.post("/recompile-style", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || !["admin", "teacher", "student"].includes(auth.role)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    const { gameData, gameStyle } = req.body || {};
    if (!gameData || !Array.isArray(gameData.items) || gameData.items.length === 0) {
      return res.status(400).json({ error: "At least one valid question item is required." });
    }
    const normalizedItems = normalizeGeneratedItems(gameData.items, 30);
    if (normalizedItems.length === 0) {
      return res.status(400).json({ error: "Please ensure every question has a prompt and at least 2 options." });
    }
    const resolvedStyle: ExtendedEduGameStyle = isValidGameStyle(gameStyle)
      ? gameStyle
      : "car_race";
    const styleInfo = GAME_STYLE_CATALOG[resolvedStyle];
    const resolvedGrade =
      sanitizeTextField(gameData.educationLevel || gameData.grade, 60) || "General / Any Level";

    const updatedPayload: ExtendedGamePayload = {
      title: sanitizeTextField(gameData.title, 160) || styleInfo.nameEn,
      description: sanitizeTextField(gameData.description, 400),
      howToPlay: styleInfo.defaultHowToPlay,
      grade: resolvedGrade,
      educationLevel: resolvedGrade,
      subject: sanitizeTextField(gameData.subject, 80),
      topic: sanitizeTextField(gameData.topic, 120),
      gameStyle: resolvedStyle,
      items: normalizedItems,
    };
    const compiled = compileRegisteredGameEngine(resolvedStyle, updatedPayload);
    return res.json({
      success: true,
      gameData: updatedPayload,
      htmlCode: compiled.htmlCode,
      cssCode: compiled.cssCode,
      jsCode: compiled.jsCode,
      howToPlay: compiled.howToPlay,
    });
  } catch (err) {
    console.error("[EduGames] POST /recompile-style error:", err);
    return res.status(500).json({ error: "Failed to compile approved questions" });
  }
});

// ============================================================================
// 8. PHASE 4B: PER-GAME LIKES, COMMENTS, SHARES, REPORTS & SHARE PLAY ROUTES
// ============================================================================

const sanitizePlainComment = (raw: any): string =>
  String(raw || "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const commentContainsUnsafeContent = (text: string): string | null => {
  // Block links/URLs to protect Sri Lankan school students from spam/phishing
  if (/(https?:\/\/|www\.|bit\.ly|t\.me|wa\.me|chat\.whatsapp)/i.test(text)) {
    return "கருத்தில் இணைய இணைப்புகள் (Links) அனுமதிக்கப்படவில்லை.";
  }
  // Block phone numbers (7+ consecutive digits with optional spaces/dashes)
  if (/(?:\+?\d[\s-]?){8,}/.test(text)) {
    return "பாதுகாப்புக் காரணமாக தொலைபேசி எண்களைக் கருத்தில் பகிர வேண்டாம் (Phone numbers are not allowed).";
  }
  // Block basic abusive words
  if (/\b(fuck|shit|bitch|bastard|idiot|stupid|porn|sex)\b/i.test(text)) {
    return "மரியாதையான வார்த்தைகளைப் பயன்படுத்தவும் (Please use respectful language).";
  }
  return null;
};

// Toggle Like on an individual game (1 like per authenticated account per game)
router.post("/games/:id/like", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth) {
      return res.status(401).json({ error: "விளையாட்டை Like செய்ய உள்நுழையவும் (Please login to like this game)." });
    }
    if (isLikeRateLimited(auth.id)) {
      return res.status(429).json({ error: "சிறிது நேரம் கழித்து மீண்டும் முயற்சிக்கவும் (Too many requests)." });
    }

    const game = await findGameByIdOrCode(req.params.id);
    if (!game) return res.status(404).json({ error: "Game not found" });

    let verifiedSchoolId = auth.schoolId || "";
    if (auth.role === "student") {
      const verified = await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");
      verifiedSchoolId = verified.schoolId;
    }

    if (!canUserAccessGame(game, auth, verifiedSchoolId)) {
      return res.status(403).json({ error: "இந்த விளையாட்டிற்கு உங்களுக்கு அனுமதி இல்லை." });
    }

    const likeDocId = `${game.id}_${auth.id}`;
    const existingLike = await getDocById("gameLikes", likeDocId);
    let liked = false;

    if (existingLike) {
      await deleteDocById("gameLikes", likeDocId);
      liked = false;
    } else {
      await setDocById("gameLikes", likeDocId, {
        id: likeDocId,
        gameId: game.id,
        userId: auth.id,
        userRole: auth.role,
        createdAt: new Date().toISOString(),
      });
      liked = true;
    }

    const allLikes = await listCollection("gameLikes");
    const likeCount = allLikes.filter((l) => String(l.gameId) === String(game.id)).length;
    await setDocById("games", game.id, { ...game, likeCount });

    return res.json({
      success: true,
      gameId: game.id,
      liked,
      likeCount,
    });
  } catch (err) {
    console.error("[EduGames] POST /games/:id/like error:", err);
    return res.status(500).json({ error: "Like செய்வதில் பிழை ஏற்பட்டது." });
  }
});

// List active comments for an individual game (visibility-enforced, zero student PII)
router.get("/games/:id/comments", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    const game = await findGameByIdOrCode(req.params.id);
    if (!game) return res.status(404).json({ error: "Game not found" });

    let verifiedSchoolId = auth?.schoolId || "";
    if (auth?.role === "student") {
      const verified = await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");
      verifiedSchoolId = verified.schoolId;
    }

    if (!canUserAccessGame(game, auth, verifiedSchoolId)) {
      return res.status(auth ? 403 : 401).json({
        error: auth
          ? "இந்தப் பாடசாலை விளையாட்டின் கருத்துகளைப் பார்க்க அனுமதி இல்லை."
          : "இந்த விளையாட்டின் கருத்துகளைப் பார்க்க உள்நுழையவும்.",
      });
    }

    const allComments = await listCollection("gameComments");
    const active = allComments
      .filter((c) => String(c.gameId) === String(game.id) && (!c.status || c.status === "active"))
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")))
      .map((c) => {
        const isOwner = Boolean(auth && String(c.authorId) === String(auth.id));
        const canModerate = Boolean(
          auth &&
            (auth.role === "admin" ||
              (auth.role === "teacher" && auth.schoolId && String(game.schoolId) === String(auth.schoolId)))
        );
        return {
          id: String(c.id),
          gameId: String(c.gameId),
          authorDisplayName: String(c.authorDisplayName || "Student"),
          authorRole: (c.authorRole || "student") as "student" | "teacher" | "admin",
          body: String(c.body || ""),
          createdAt: String(c.createdAt || ""),
          canDelete: isOwner || canModerate,
          canModerate,
        };
      });

    return res.json({
      success: true,
      gameId: game.id,
      commentCount: active.length,
      comments: active,
    });
  } catch (err) {
    console.error("[EduGames] GET /games/:id/comments error:", err);
    return res.status(500).json({ error: "கருத்துகளைப் பெறுவதில் பிழை." });
  }
});

// Submit a comment on an individual game
router.post("/games/:id/comments", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth) {
      return res.status(401).json({ error: "கருத்து பதிவிட உள்நுழையவும் (Please login to comment)." });
    }

    const game = await findGameByIdOrCode(req.params.id);
    if (!game) return res.status(404).json({ error: "Game not found" });

    let verifiedSchoolId = auth.schoolId || "";
    if (auth.role === "student") {
      const verified = await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");
      verifiedSchoolId = verified.schoolId;
    }

    if (!canUserAccessGame(game, auth, verifiedSchoolId)) {
      return res.status(403).json({ error: "இந்த விளையாட்டில் கருத்து பதிவிட அனுமதி இல்லை." });
    }

    const cleanedBody = sanitizePlainComment(req.body?.body);
    if (cleanedBody.length < 2) {
      return res.status(400).json({ error: "குறைந்தது 2 எழுத்துகள் கொண்ட கருத்தை உள்ளிடவும்." });
    }
    if (cleanedBody.length > 400) {
      return res.status(400).json({ error: "கருத்து 400 எழுத்துகளுக்குள் இருக்க வேண்டும்." });
    }

    const unsafeReason = commentContainsUnsafeContent(cleanedBody);
    if (unsafeReason) {
      return res.status(400).json({ error: unsafeReason });
    }

    const nowMs = Date.now();
    const lastTs = commentCooldownMap.get(auth.id) || 0;
    if (auth.role !== "admin" && nowMs - lastTs < 15_000) {
      return res.status(429).json({
        error: "அடுத்த கருத்தைப் பதிவிட 15 வினாடிகள் காத்திருக்கவும் (Please wait 15 seconds between comments).",
      });
    }

    const allComments = await listCollection("gameComments");
    const duplicate = allComments.find(
      (c) =>
        String(c.gameId) === String(game.id) &&
        String(c.authorId) === String(auth.id) &&
        (!c.status || c.status === "active") &&
        String(c.body || "").toLowerCase() === cleanedBody.toLowerCase()
    );
    if (duplicate) {
      return res.status(409).json({ error: "இதே கருத்தை நீங்கள் ஏற்கனவே பதிவிட்டுள்ளீர்கள்." });
    }

    const commentId = `edu_cmt_${nowMs}_${crypto.randomBytes(3).toString("hex")}`;
    const createdAt = new Date(nowMs).toISOString();
    const authorDisplayName =
      auth.role === "admin"
        ? "Agaram Dhines Academy"
        : String(auth.name || "Student").trim().slice(0, 60);

    const commentDoc = {
      id: commentId,
      gameId: game.id,
      schoolId: String(game.schoolId || ""),
      authorId: auth.id,
      authorRole: auth.role,
      authorDisplayName,
      body: cleanedBody,
      status: "active",
      createdAt,
    };

    await setDocById("gameComments", commentId, commentDoc);
    commentCooldownMap.set(auth.id, nowMs);

    const activeCount =
      allComments.filter((c) => String(c.gameId) === String(game.id) && (!c.status || c.status === "active")).length +
      1;
    await setDocById("games", game.id, { ...game, commentCount: activeCount });

    return res.status(201).json({
      success: true,
      commentCount: activeCount,
      comment: {
        id: commentDoc.id,
        gameId: commentDoc.gameId,
        authorDisplayName: commentDoc.authorDisplayName,
        authorRole: commentDoc.authorRole,
        body: commentDoc.body,
        createdAt: commentDoc.createdAt,
        canDelete: true,
        canModerate: auth.role === "admin" || auth.role === "teacher",
      },
    });
  } catch (err) {
    console.error("[EduGames] POST /games/:id/comments error:", err);
    return res.status(500).json({ error: "கருத்தைப் பதிவிடுவதில் பிழை ஏற்பட்டது." });
  }
});

// Moderate (hide/restore) a comment — Admin or Teacher owning the game's school
router.patch("/comments/:commentId/moderate", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth || (auth.role !== "admin" && auth.role !== "teacher")) {
      return res.status(403).json({ error: "Forbidden" });
    }
    const comment = await getDocById("gameComments", req.params.commentId);
    if (!comment) return res.status(404).json({ error: "Comment not found" });

    const game = await getDocById("games", String(comment.gameId));
    if (auth.role === "teacher" && (!game || String(game.schoolId) !== String(auth.schoolId))) {
      return res.status(403).json({ error: "You can only moderate comments on your own school's games." });
    }

    const action = req.body?.action === "restore" ? "active" : "hidden";
    await setDocById("gameComments", comment.id, {
      ...comment,
      status: action,
      moderatedBy: auth.id,
      moderatedAt: new Date().toISOString(),
    });

    const logId = `edu_mod_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    await setDocById("moderationLog", logId, {
      id: logId,
      targetType: "comment",
      targetId: comment.id,
      gameId: comment.gameId,
      action,
      actorId: auth.id,
      actorRole: auth.role,
      createdAt: new Date().toISOString(),
    });

    if (game) {
      const allComments = await listCollection("gameComments");
      const activeCount = allComments.filter(
        (c) => String(c.gameId) === String(game.id) && (!c.status || c.status === "active")
      ).length;
      await setDocById("games", game.id, { ...game, commentCount: activeCount });
    }

    return res.json({ success: true, status: action });
  } catch (err) {
    console.error("[EduGames] PATCH /comments/:commentId/moderate error:", err);
    return res.status(500).json({ error: "Failed to moderate comment" });
  }
});

// Delete a comment — Comment author, Admin, or Teacher owning the game's school
router.delete("/comments/:commentId", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth) return res.status(401).json({ error: "Unauthorized" });

    const comment = await getDocById("gameComments", req.params.commentId);
    if (!comment) return res.status(404).json({ error: "Comment not found" });

    const game = await getDocById("games", String(comment.gameId));
    const isOwner = String(comment.authorId) === String(auth.id);
    const isSchoolTeacher = Boolean(
      auth.role === "teacher" && game && auth.schoolId && String(game.schoolId) === String(auth.schoolId)
    );
    if (!isOwner && auth.role !== "admin" && !isSchoolTeacher) {
      return res.status(403).json({ error: "Forbidden" });
    }

    await deleteDocById("gameComments", comment.id);

    const logId = `edu_mod_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    await setDocById("moderationLog", logId, {
      id: logId,
      targetType: "comment",
      targetId: comment.id,
      gameId: comment.gameId,
      action: "deleted",
      actorId: auth.id,
      actorRole: auth.role,
      createdAt: new Date().toISOString(),
    });

    let activeCount = 0;
    if (game) {
      const allComments = await listCollection("gameComments");
      activeCount = allComments.filter(
        (c) => String(c.gameId) === String(game.id) && (!c.status || c.status === "active")
      ).length;
      await setDocById("games", game.id, { ...game, commentCount: activeCount });
    }

    return res.json({ success: true, commentCount: activeCount });
  } catch (err) {
    console.error("[EduGames] DELETE /comments/:commentId error:", err);
    return res.status(500).json({ error: "Failed to delete comment" });
  }
});

// Track measurable per-game share (WhatsApp / Facebook / Copy Link / Native) — ZERO student PII stored
router.post("/games/:id/share", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    const game = await findGameByIdOrCode(req.params.id);
    if (!game) return res.status(404).json({ error: "Game not found" });
    if (game.moderationStatus === "hidden" || game.moderationStatus === "sharing_suspended") {
      return res.status(403).json({ error: "இந்த விளையாட்டை இப்போது பகிர முடியாது." });
    }

    let verifiedSchoolId = auth?.schoolId || "";
    if (auth?.role === "student") {
      const verified = await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");
      verifiedSchoolId = verified.schoolId;
    }

    if (!canUserAccessGame(game, auth, verifiedSchoolId)) {
      return res.status(auth ? 403 : 401).json({ error: "இந்த விளையாட்டைப் பகிர அனுமதி இல்லை." });
    }

    const rawChannel = String(req.body?.channel || "copy_link");
    const channel = ["whatsapp", "facebook", "copy_link", "native_share"].includes(rawChannel)
      ? rawChannel
      : "copy_link";

    const shareId = `edu_shr_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    await setDocById("gameShares", shareId, {
      id: shareId,
      gameId: game.id,
      channel,
      createdAt: new Date().toISOString(),
    });

    const allShares = await listCollection("gameShares");
    const shareCount = allShares.filter((s) => String(s.gameId) === String(game.id)).length;
    await setDocById("games", game.id, { ...game, shareCount });

    return res.json({
      success: true,
      gameId: game.id,
      shareCount,
    });
  } catch (err) {
    console.error("[EduGames] POST /games/:id/share error:", err);
    return res.status(500).json({ error: "Failed to record share" });
  }
});

// Report inappropriate game or comment (authenticated users only)
router.post("/reports", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    if (!auth) {
      return res.status(401).json({ error: "புகார் அளிக்க உள்நுழையவும் (Please login to submit a report)." });
    }

    const targetType = req.body?.targetType === "comment" ? "comment" : "game";
    const targetId = sanitizeTextField(req.body?.targetId, 120);
    const reason = sanitizePlainComment(req.body?.reason).slice(0, 300);

    if (!targetId || reason.length < 3) {
      return res.status(400).json({ error: "புகாருக்கான காரணத்தைத் தெளிவாகக் குறிப்பிடவும்." });
    }

    const existingReports = await listCollection("contentReports");
    const alreadyOpen = existingReports.find(
      (r) =>
        String(r.targetType) === targetType &&
        String(r.targetId) === targetId &&
        String(r.reporterId) === String(auth.id) &&
        r.status === "open"
    );
    if (alreadyOpen) {
      return res.json({
        success: true,
        alreadyReported: true,
        message: "உங்கள் புகார் ஏற்கனவே பதிவு செய்யப்பட்டுள்ளது. நிர்வாகம் பரிசீலிக்கும்.",
      });
    }

    const reportId = `edu_rep_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    await setDocById("contentReports", reportId, {
      id: reportId,
      targetType,
      targetId,
      gameId: sanitizeTextField(req.body?.gameId, 120),
      reporterId: auth.id,
      reporterRole: auth.role,
      reason,
      status: "open",
      createdAt: new Date().toISOString(),
    });

    return res.status(201).json({
      success: true,
      message: "புகார் வெற்றிகரமாகப் பதிவு செய்யப்பட்டது. எங்கள் நிர்வாகம் விரைவில் பரிசீலிக்கும்.",
    });
  } catch (err) {
    console.error("[EduGames] POST /reports error:", err);
    return res.status(500).json({ error: "புகார் அளிப்பதில் பிழை ஏற்பட்டது." });
  }
});

// Public / Shared Game Preview (Decision 1A & 3A) — ZERO private SCHOOL metadata leaked!
router.get("/public/games/:identifier", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    const game = await findGameByIdOrCode(req.params.identifier);
    if (!game || game.status !== "published" || game.moderationStatus === "hidden") {
      return res.status(404).json({ error: "இந்த விளையாட்டு கிடைக்கவில்லை (Game not found)." });
    }
    if (game.visibility === "PAID_STUDENTS") {
      return res.status(404).json({ error: "இந்த விளையாட்டு கிடைக்கவில்லை (Game not found)." });
    }

    // Teacher PUBLIC games awaiting Admin review stay hidden until approved (except to owner teacher / admin)
    if (
      game.visibility === "PUBLIC" &&
      game.ownerRole === "teacher" &&
      game.approvalStatus &&
      game.approvalStatus !== "approved"
    ) {
      const isAllowedPreview =
        auth?.role === "admin" ||
        (auth?.role === "teacher" && auth.schoolId && String(game.schoolId) === String(auth.schoolId));
      if (!isAllowedPreview) {
        return res.status(404).json({ error: "இந்த விளையாட்டு இன்னும் நிர்வாக ஒப்புதலுக்குக் காத்திருக்கிறது." });
      }
    }

    let verifiedSchoolId = auth?.schoolId || "";
    if (auth?.role === "student") {
      const verified = await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");
      verifiedSchoolId = verified.schoolId;
    }

    // Strict School-Only Privacy Shield: if viewer is not a verified member of this school,
    // NEVER leak title, description, teacher name, school name, or questions!
    if (game.visibility === "SCHOOL" && !canUserAccessGame(game, auth, verifiedSchoolId)) {
      return res.json({
        success: true,
        visibility: "SCHOOL",
        accessRequired: auth ? "SCHOOL_MEMBERSHIP_REQUIRED" : "SCHOOL_LOGIN",
        gameCode: String(game.gameCode || ""),
        game: null,
      });
    }

    const { enrich } = await buildEngagementMaps(auth?.id);
    const enriched = enrich(game);

    return res.json({
      success: true,
      visibility: game.visibility,
      accessRequired: null,
      game: {
        id: enriched.id,
        gameCode: enriched.gameCode,
        title: enriched.title,
        description: enriched.description || "",
        grade: enriched.grade || "Grade 06",
        grades: enriched.grades,
        subject: enriched.subject || enriched.gameData?.subject || "General",
        topic: enriched.topic || enriched.gameData?.topic || "",
        educationLevel: enriched.educationLevel || enriched.grade,
        gameStyle: enriched.gameStyle || "",
        thumbnail: enriched.thumbnail || "",
        visibility: enriched.visibility,
        ownerRole: enriched.ownerRole || "admin",
        ownerName: enriched.ownerRole === "admin" ? "Agaram Dhines Academy" : enriched.ownerName || "Teacher",
        schoolName: enriched.schoolName || "",
        durationSec: Number(enriched.durationSec) || 300,
        playCount: Number(enriched.playCount) || 0,
        likeCount: Number(enriched.likeCount) || 0,
        commentCount: Number(enriched.commentCount) || 0,
        shareCount: Number(enriched.shareCount) || 0,
        viewerHasLiked: Boolean(enriched.viewerHasLiked),
        allowGuestPlay: enriched.visibility === "PUBLIC",
        sharingSuspended: enriched.moderationStatus === "sharing_suspended",
      },
    });
  } catch (err) {
    console.error("[EduGames] GET /public/games/:identifier error:", err);
    return res.status(500).json({ error: "விளையாட்டை ஏற்றுவதில் பிழை." });
  }
});

// Shared Game Play Payload (Decision 1A: Guests can play approved PUBLIC games; SCHOOL requires verified school login)
router.get("/games/:identifier/play", async (req: Request, res: Response) => {
  try {
    const auth = extractAuth(req);
    const game = await findGameByIdOrCode(req.params.identifier);
    if (!game || game.status !== "published" || game.moderationStatus === "hidden") {
      return res.status(404).json({ error: "விளையாட்டு கிடைக்கவில்லை (Game not found)." });
    }
    if (game.visibility === "PAID_STUDENTS") {
      return res.status(403).json({ error: "இந்த விளையாட்டு Paid Academy மாணவர்களுக்கு மட்டுமே." });
    }

    let verifiedSchoolId = auth?.schoolId || "";
    if (auth?.role === "student") {
      const verified = await resolveVerifiedStudentSchool(auth.id, auth.schoolId || "");
      verifiedSchoolId = verified.schoolId;
    }

    if (!canUserAccessGame(game, auth, verifiedSchoolId)) {
      if (!auth) {
        return res.status(401).json({
          error: "இந்தப் பாடசாலை விளையாட்டை விளையாட உங்கள் பாடசாலை மாணவர் கணக்கில் உள்நுழையவும் (School student login required).",
        });
      }
      return res.status(403).json({
        error: "இந்த விளையாட்டு குறிப்பிட்ட பாடசாலை மாணவர்களுக்கு மட்டுமே (My School Only access required).",
      });
    }

    const { enrich } = await buildEngagementMaps(auth?.id);
    const enriched = enrich(game);
    const safeGame = stripGameAnswerKeysForStudent(enriched);

    return res.json({
      success: true,
      isGuest: !auth,
      game: {
        ...safeGame,
        htmlCode: String(game.htmlCode || ""),
        cssCode: String(game.cssCode || ""),
        jsCode: String(game.jsCode || ""),
      },
    });
  } catch (err) {
    console.error("[EduGames] GET /games/:identifier/play error:", err);
    return res.status(500).json({ error: "விளையாட்டைத் தொடங்குவதில் பிழை." });
  }
});

export default router;
