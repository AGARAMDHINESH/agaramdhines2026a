// ============================================================================
// AGARAM DHINES EDU GAMES — LIVE SANITIZER & ANSWER-KEY EXTRACTOR (PHASE 3A)
// ============================================================================
// Guarantees:
// 1. All 20 Phase 2A–2D engines (Tier 1: `server_authoritative`) NEVER expose
//    `correctIndex`, target `scrambleWord`, or pre-submission `explanation` to
//    student browsers before server validation & Firestore persistence (Mode C).
// 2. All 6 original preserved engines (Tier 2: `bounded_legacy`) keep
//    `src/server/eduGameEngines.ts` 100% untouched (SHA-256 preserved) while
//    stripping raw `gameData` answer keys from the live join JSON envelope.
// 3. Supports Tamil & English Unicode NFC grapheme splitting for `word_builder`.
// ============================================================================

import crypto from "crypto";
import {
  compileRegisteredGameEngine,
  ExtendedEduGameStyle,
  isOriginalGameStyle,
  isValidGameStyle,
} from "./registry";
import { GeneratedGameItem } from "../eduGameEngines";

export type LiveValidationTier = "server_authoritative" | "bounded_legacy";

export interface ServerAnswerKeyItem {
  qIdx: number;
  prompt: string;
  options: string[];
  correctIndex: number;
  correctOptionText: string;
  targetWord: string;
  normalizedTargetWord: string;
  explanation: string;
  clue: string;
}

export interface ServerAnswerKeySet {
  gameId: string;
  gameStyle: ExtendedEduGameStyle;
  validationTier: LiveValidationTier;
  totalQuestions: number;
  items: ServerAnswerKeyItem[];
}

export interface SanitizedLiveQuestion {
  qIdx: number;
  prompt: string;
  options: string[];
  clue?: string;
  scrambledTiles?: string[];
  targetTileCount?: number;
}

export interface SanitizedLiveBundle {
  validationTier: LiveValidationTier;
  practiceOnly: boolean;
  gameId: string;
  gameStyle: ExtendedEduGameStyle;
  title: string;
  description: string;
  howToPlay: string;
  grade: string;
  totalQuestions: number;
  sanitizedItems: SanitizedLiveQuestion[];
  htmlCode: string;
  cssCode: string;
  jsCode: string;
}

export function getValidationTierForStyle(style: string): LiveValidationTier {
  if (!isValidGameStyle(style)) return "bounded_legacy";
  return isOriginalGameStyle(style) ? "bounded_legacy" : "server_authoritative";
}

export function normalizeWordAnswer(raw: string): string {
  return String(raw || "")
    .normalize("NFC")
    .replace(/\s+/g, "")
    .trim()
    .toLowerCase();
}

export function splitGraphemesServer(word: string): string[] {
  const clean = String(word || "").normalize("NFC").trim();
  if (!clean) return [];
  try {
    const SegmenterCtor = (Intl as unknown as { Segmenter?: new (loc: string, opts: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
    if (typeof SegmenterCtor === "function") {
      const seg = new SegmenterCtor("ta", { granularity: "grapheme" });
      const out: string[] = [];
      for (const part of seg.segment(clean)) {
        if (part.segment && part.segment.trim().length > 0) {
          out.push(part.segment);
        }
      }
      if (out.length > 0) return out;
    }
  } catch {
    // Fall back to Unicode combining-mark regex
  }
  const matches = clean.match(/(\P{M}\p{M}*)/gu);
  if (matches && matches.length > 0) {
    return matches.filter((m) => m.trim().length > 0);
  }
  return Array.from(clean).filter((ch) => ch.trim().length > 0);
}

function deterministicShuffleGraphemes(tiles: string[], seedInput: string): string[] {
  if (tiles.length <= 1) return [...tiles];
  const arr = [...tiles];
  const hash = crypto.createHash("sha256").update(seedInput).digest();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = hash[i % hash.length] % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  // Ensure shuffled order differs from exact target word if possible
  if (arr.join("") === tiles.join("") && arr.length >= 2) {
    const first = arr.shift()!;
    arr.push(first);
  }
  return arr;
}

export function extractRawItemsFromGame(game: Record<string, any>): GeneratedGameItem[] {
  const rawItems = Array.isArray(game?.gameData?.items) ? game.gameData.items : [];
  if (rawItems.length > 0) {
    return rawItems.map((it: any, idx: number) => {
      const options = Array.isArray(it?.options)
        ? it.options.slice(0, 4).map((o: any) => String(o ?? "").trim())
        : ["Option A", "Option B", "Option C", "Option D"];
      while (options.length < 4) options.push(`Option ${options.length + 1}`);
      const cIdx = Number(it?.correctIndex);
      const safeCorrect =
        Number.isInteger(cIdx) && cIdx >= 0 && cIdx < options.length ? cIdx : 0;
      const item: GeneratedGameItem = {
        prompt: String(it?.prompt || `Question ${idx + 1}`).trim(),
        options,
        correctIndex: safeCorrect,
        explanation: String(it?.explanation || "").trim(),
        matchLeft: String(it?.matchLeft || "").trim(),
        matchRight: String(it?.matchRight || "").trim(),
        scrambleWord: String(it?.scrambleWord || "").trim(),
        clue: String(it?.clue || "").trim(),
      };
      return item;
    });
  }
  return [];
}

export function extractServerAnswerKeys(game: Record<string, any>): ServerAnswerKeySet {
  const styleCandidate = String(
    game?.gameStyle || game?.gameData?.gameStyle || "car_race"
  );
  const gameStyle: ExtendedEduGameStyle = isValidGameStyle(styleCandidate)
    ? styleCandidate
    : "car_race";
  const validationTier = getValidationTierForStyle(gameStyle);
  const rawItems = extractRawItemsFromGame(game);

  const items: ServerAnswerKeyItem[] = rawItems.map((it: any, qIdx: number) => {
    const options = Array.isArray(it.options) ? it.options.map(String) : [];
    const correctIndex = Number.isInteger(it.correctIndex) ? it.correctIndex : 0;
    const correctOptionText = String(options[correctIndex] || "").trim();
    const rawTargetWord = String(it.scrambleWord || "").trim();
    const targetWord =
      splitGraphemesServer(rawTargetWord).length >= 2
        ? rawTargetWord
        : correctOptionText || "EDU";

    return {
      qIdx,
      prompt: String(it.prompt || ""),
      options,
      correctIndex,
      correctOptionText,
      targetWord,
      normalizedTargetWord: normalizeWordAnswer(targetWord),
      explanation: String(it.explanation || ""),
      clue: String(it.clue || ""),
    };
  });

  return {
    gameId: String(game?.id || ""),
    gameStyle,
    validationTier,
    totalQuestions: items.length,
    items,
  };
}

/**
 * Strips all answer keys from `gameData` so student-facing JSON responses NEVER
 * leak `correctIndex`, `scrambleWord`, or pre-answer `explanation`.
 */
export function sanitizeGameDataForStudent(
  game: Record<string, any>,
  sessionSeed = "live"
): {
  sanitizedGameData: Record<string, unknown> | null;
  sanitizedItems: SanitizedLiveQuestion[];
} {
  const gameStyle = String(game?.gameStyle || game?.gameData?.gameStyle || "car_race");
  const rawItems = extractRawItemsFromGame(game);
  if (rawItems.length === 0) {
    return { sanitizedGameData: null, sanitizedItems: [] };
  }

  const sanitizedItems: SanitizedLiveQuestion[] = rawItems.map((it: any, qIdx: number) => {
    const base: SanitizedLiveQuestion = {
      qIdx,
      prompt: String(it.prompt || ""),
      options: gameStyle === "word_builder" ? [] : (it.options || []).map(String),
    };
    if (it.clue) base.clue = String(it.clue);

    if (gameStyle === "word_builder") {
      const rawTarget = String(it.scrambleWord || "").trim();
      const target =
        splitGraphemesServer(rawTarget).length >= 2
          ? rawTarget
          : String((it.options || [])[it.correctIndex] || "EDU").trim();
      const graphemes = splitGraphemesServer(target);
      base.scrambledTiles = deterministicShuffleGraphemes(
        graphemes,
        `${sessionSeed}:${game?.id || ""}:${qIdx}`
      );
      base.targetTileCount = graphemes.length;
    }

    return base;
  });

  const gd = game?.gameData || {};
  return {
    sanitizedGameData: {
      title: String(gd.title || game?.title || ""),
      description: String(gd.description || game?.description || ""),
      howToPlay: String(gd.howToPlay || ""),
      grade: String(gd.grade || game?.grade || "General"),
      subject: String(gd.subject || game?.subject || ""),
      topic: String(gd.topic || game?.topic || ""),
      educationLevel: String(gd.educationLevel || game?.educationLevel || game?.grade || "General"),
      gameStyle,
      items: sanitizedItems,
    },
    sanitizedItems,
  };
}

/**
 * Strips answer keys from a generic student-facing game object (used for
 * legacy `/sessions/:id/join` hardening as well as Phase 3A live sessions).
 */
export function stripGameAnswerKeysForStudent(
  game: Record<string, any> | null,
  sessionSeed = "live"
): Record<string, any> | null {
  if (!game) return null;
  const { sanitizedGameData } = sanitizeGameDataForStudent(game, sessionSeed);
  const clone: Record<string, any> = { ...game };
  if (sanitizedGameData) {
    clone.gameData = sanitizedGameData;
  } else if (clone.gameData) {
    delete clone.gameData;
  }
  return clone;
}

/**
 * Compiles a student-safe live bundle for any of the 26 game engines:
 * - Tier 1 (all 20 Phase 2A–2D engines): Compiles with sanitized placeholder
 *   items (`correctIndex: -1`, zero `explanation`, zero `scrambleWord`) so ZERO
 *   correct answers exist in `jsCode` or `sanitizedItems` before server validation.
 * - Tier 2 (6 original untouched engines): Preserves `eduGameEngines.ts` verbatim
 *   while flagging `validationTier: "bounded_legacy"` & `practiceOnly: true`.
 */
export function compileLiveSanitizedBundle(
  game: Record<string, any>,
  sessionId: string
): SanitizedLiveBundle {
  const styleCandidate = String(
    game?.gameStyle || game?.gameData?.gameStyle || "car_race"
  );
  const gameStyle: ExtendedEduGameStyle = isValidGameStyle(styleCandidate)
    ? styleCandidate
    : "car_race";
  const validationTier = getValidationTierForStyle(gameStyle);
  const { sanitizedItems } = sanitizeGameDataForStudent(game, sessionId);

  const title = String(game?.title || game?.gameData?.title || "EDU Live Game");
  const description = String(game?.description || game?.gameData?.description || "");
  const howToPlay = String(game?.gameData?.howToPlay || "");
  const grade = String(game?.grade || game?.gameData?.grade || "General");

  if (validationTier === "server_authoritative" && sanitizedItems.length > 0) {
    // Compile Phase 2A–2D engine with answer-free placeholder items.
    // `correctIndex: -1` ensures no client option index matches a hidden answer;
    // for `word_builder`, `scrambleWord` is omitted and `options` are cleared,
    // providing only shuffled grapheme tiles + tile count in `sanitizedItems`.
    const placeholderItems: GeneratedGameItem[] = sanitizedItems.map((si) => ({
      prompt: si.prompt,
      options:
        gameStyle === "word_builder"
          ? ["", "", "", ""]
          : si.options.length === 4
          ? si.options
          : [...si.options, "", "", "", ""].slice(0, 4),
      correctIndex: -1,
      explanation: "",
      matchLeft: "",
      matchRight: "",
      scrambleWord: "",
      clue: si.clue || "",
    }));

    const compiled = compileRegisteredGameEngine(gameStyle, {
      title,
      description,
      howToPlay,
      grade,
      subject: String(game?.subject || game?.gameData?.subject || ""),
      topic: String(game?.topic || game?.gameData?.topic || ""),
      educationLevel: String(game?.educationLevel || game?.gameData?.educationLevel || grade),
      gameStyle,
      items: placeholderItems,
    });

    // Embed live mode metadata contract for Phase 3B SandboxedGamePlayer live bridge
    const liveSanitizedPreamble = `window.__EDU_LIVE_MODE = true; window.__EDU_VALIDATION_TIER = "server_authoritative"; window.__EDU_LIVE_ITEMS = ${JSON.stringify(
      sanitizedItems
    )
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")};\n`;

    return {
      validationTier: "server_authoritative",
      practiceOnly: false,
      gameId: String(game?.id || ""),
      gameStyle,
      title,
      description,
      howToPlay,
      grade,
      totalQuestions: sanitizedItems.length,
      sanitizedItems,
      htmlCode: compiled.htmlCode,
      cssCode: compiled.cssCode,
      jsCode: liveSanitizedPreamble + compiled.jsCode,
    };
  }

  // Tier 2 (6 preserved original engines) — never mutates eduGameEngines.ts
  return {
    validationTier: "bounded_legacy",
    practiceOnly: true,
    gameId: String(game?.id || ""),
    gameStyle,
    title,
    description,
    howToPlay,
    grade,
    totalQuestions: sanitizedItems.length,
    sanitizedItems,
    htmlCode: String(game?.htmlCode || ""),
    cssCode: String(game?.cssCode || ""),
    jsCode: String(game?.jsCode || ""),
  };
}
