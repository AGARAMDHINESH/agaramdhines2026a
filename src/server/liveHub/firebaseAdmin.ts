// ============================================================================
// AGARAM DHINES EDU GAMES — ISOLATED FIREBASE ADMIN SINGLETON (PHASE 3A)
// ============================================================================
// Security & Isolation Guarantees:
// 1. Supports isolated Firestore Emulator (`FIRESTORE_EMULATOR_HOST`) OR
//    explicit Preview-only Service Account JSON (`FIREBASE_SERVICE_ACCOUNT_JSON`).
// 2. Hard Production Isolation Guard: Refuses to initialize against Production
//    project `agaram-dhines-online-academy` unless explicitly opted in via
//    `EDU_LIVE_ALLOW_PRODUCTION_FIREBASE === "true"`.
// 3. Zero credentials committed in code; reads exclusively from server env vars.
// ============================================================================

import {
  cert,
  getApps,
  initializeApp,
  type ServiceAccount,
} from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

export const PRODUCTION_FIREBASE_PROJECT_ID = "agaram-dhines-online-academy";
const LIVE_APP_NAME = "agaram-edu-games-live-hub";

export class PreviewIsolationError extends Error {
  public readonly statusCode = 500;
  public readonly code = "PREVIEW_ISOLATION_VIOLATION";
  constructor(message: string) {
    super(message);
    this.name = "PreviewIsolationError";
  }
}

export class LiveFirestoreNotConfiguredError extends Error {
  public readonly statusCode = 503;
  public readonly code = "LIVE_FIRESTORE_UNAVAILABLE";
  constructor(message: string) {
    super(message);
    this.name = "LiveFirestoreNotConfiguredError";
  }
}

export interface LiveFirestoreInfo {
  mode: "emulator" | "service_account" | "unconfigured";
  projectId: string | null;
  emulatorHost: string | null;
  isProductionBlocked: boolean;
}

let cachedFirestore: Firestore | null = null;
let cachedInfo: LiveFirestoreInfo | null = null;

// Test-only fault injector (strictly disabled on Vercel & production)
type FaultInjector = (operation: string, docPath: string) => Error | null;
let testFirestoreFault: FaultInjector | null = null;

export function __setTestFirestoreFault(injector: FaultInjector | null): void {
  if (process.env.VERCEL_ENV || process.env.NODE_ENV === "production") {
    return;
  }
  testFirestoreFault = injector;
}

export function assertNoTestFirestoreFault(operation: string, docPath: string): void {
  if (testFirestoreFault && !process.env.VERCEL_ENV && process.env.NODE_ENV !== "production") {
    const err = testFirestoreFault(operation, docPath);
    if (err) throw err;
  }
}

function parseServiceAccountJson(raw: string): ServiceAccount & { project_id?: string } {
  const trimmed = raw.trim();
  let jsonStr = trimmed;
  if (!trimmed.startsWith("{")) {
    jsonStr = Buffer.from(trimmed, "base64").toString("utf8");
  }
  const parsed = JSON.parse(jsonStr);
  if (!parsed || typeof parsed !== "object" || !parsed.project_id) {
    throw new LiveFirestoreNotConfiguredError("Invalid FIREBASE_SERVICE_ACCOUNT_JSON payload.");
  }
  return parsed;
}

function assertProjectIsolation(projectId: string): void {
  const allowProd = process.env.EDU_LIVE_ALLOW_PRODUCTION_FIREBASE === "true";
  if (projectId === PRODUCTION_FIREBASE_PROJECT_ID && !allowProd) {
    throw new PreviewIsolationError(
      `BLOCKED: Phase 3A Preview refuses to connect to Production Firebase project "${PRODUCTION_FIREBASE_PROJECT_ID}". Configure an isolated Preview Firebase project or FIRESTORE_EMULATOR_HOST.`
    );
  }
}

export function getLiveFirestoreInfo(): LiveFirestoreInfo {
  if (cachedInfo) return cachedInfo;
  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST || null;
  if (emulatorHost) {
    const projectId = process.env.EDU_LIVE_FIREBASE_PROJECT_ID || "agaram-edu-games-preview-emu";
    return {
      mode: "emulator",
      projectId,
      emulatorHost,
      isProductionBlocked: projectId !== PRODUCTION_FIREBASE_PROJECT_ID,
    };
  }
  const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawSa && rawSa.trim()) {
    try {
      const sa = parseServiceAccountJson(rawSa);
      const projectId = String(sa.project_id || process.env.EDU_LIVE_FIREBASE_PROJECT_ID || "");
      return {
        mode: "service_account",
        projectId: projectId || null,
        emulatorHost: null,
        isProductionBlocked: projectId !== PRODUCTION_FIREBASE_PROJECT_ID,
      };
    } catch {
      return {
        mode: "unconfigured",
        projectId: null,
        emulatorHost: null,
        isProductionBlocked: true,
      };
    }
  }
  return {
    mode: "unconfigured",
    projectId: null,
    emulatorHost: null,
    isProductionBlocked: true,
  };
}

export function getLiveFirestore(): Firestore {
  if (cachedFirestore) return cachedFirestore;

  const existingApp = getApps().find((a) => a.name === LIVE_APP_NAME);
  if (existingApp) {
    cachedFirestore = getFirestore(existingApp);
    return cachedFirestore;
  }

  const emulatorHost = (process.env.FIRESTORE_EMULATOR_HOST || "").trim();
  if (emulatorHost) {
    const projectId = (
      process.env.EDU_LIVE_FIREBASE_PROJECT_ID || "agaram-edu-games-preview-emu"
    ).trim();
    assertProjectIsolation(projectId);

    const app = initializeApp({ projectId }, LIVE_APP_NAME);
    const db = getFirestore(app);
    db.settings({
      host: emulatorHost,
      ssl: false,
      ignoreUndefinedProperties: true,
    });

    cachedFirestore = db;
    cachedInfo = {
      mode: "emulator",
      projectId,
      emulatorHost,
      isProductionBlocked: true,
    };
    return db;
  }

  const rawSa = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (rawSa) {
    const sa = parseServiceAccountJson(rawSa);
    const projectId = String(sa.project_id || process.env.EDU_LIVE_FIREBASE_PROJECT_ID || "").trim();
    assertProjectIsolation(projectId);

    const app = initializeApp(
      {
        credential: cert(sa),
        projectId,
      },
      LIVE_APP_NAME
    );
    const db = getFirestore(app);
    db.settings({ ignoreUndefinedProperties: true });

    cachedFirestore = db;
    cachedInfo = {
      mode: "service_account",
      projectId,
      emulatorHost: null,
      isProductionBlocked: projectId !== PRODUCTION_FIREBASE_PROJECT_ID,
    };
    return db;
  }

  throw new LiveFirestoreNotConfiguredError(
    "Isolated Live Hub Firestore is not configured. Set FIRESTORE_EMULATOR_HOST (local/emulator) or FIREBASE_SERVICE_ACCOUNT_JSON (Preview project)."
  );
}

/**
 * Helper to detect Firestore ALREADY_EXISTS error (gRPC code 6) cleanly across
 * both production Firestore and local Firestore Emulator.
 */
export function isAlreadyExistsError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: unknown; message?: unknown };
  if (e.code === 6 || e.code === "6" || e.code === "ALREADY_EXISTS") return true;
  const msg = String(e.message || "");
  return msg.includes("ALREADY_EXISTS") || msg.includes("already exists");
}
