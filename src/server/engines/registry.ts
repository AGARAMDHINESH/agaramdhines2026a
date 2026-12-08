// ============================================================================
// AGARAM DHINES EDU GAMES — MODULAR GAME ENGINE REGISTRY (ALL 26 ENGINES)
// Preserves all 6 original engines untouched by delegating them directly to
// src/server/eduGameEngines.ts, while registering all 20 new Phase 2 engines.
// ============================================================================

import {
  compileEduGameEngine,
  CompiledGameOutput,
  EduGameStyle,
  GAME_STYLE_DEFAULTS,
  GeneratedGamePayload,
} from "../eduGameEngines";
import {
  compileBalloonPop,
  compileCarRace3D,
  compileFlyingPlane,
  compileQuizWheel,
  compileSpaceMission,
  ExtendedGamePayload,
} from "./batchAEngines";
import {
  compileBasketballQuiz,
  compileFootballQuiz,
  compileJungleExplorer,
  compileRiverCrossing,
  compileUnderwaterAdventure,
} from "./batchBEngines";
import {
  compileBattleArena,
  compileBridgeBuilder,
  compileMagicKingdom,
  compileRobotBattle,
  compileTowerDefence,
} from "./batchCEngines";
import {
  compileEscapeRoom,
  compileMysteryDetective,
  compilePuzzleAdventure,
  compileTreasureTemple,
  compileWordBuilder,
} from "./batchDEngines";

export type Phase2AGameStyle =
  | "car_race_3d"
  | "space_mission"
  | "flying_plane"
  | "balloon_pop"
  | "quiz_wheel";

export type Phase2BGameStyle =
  | "football_quiz"
  | "basketball_quiz"
  | "jungle_explorer"
  | "underwater_adventure"
  | "river_crossing";

export type Phase2CGameStyle =
  | "tower_defence"
  | "robot_battle"
  | "battle_arena"
  | "bridge_builder"
  | "magic_kingdom";

export type Phase2DGameStyle =
  | "escape_room"
  | "mystery_detective"
  | "puzzle_adventure"
  | "word_builder"
  | "treasure_temple";

export type ExtendedEduGameStyle =
  | EduGameStyle
  | Phase2AGameStyle
  | Phase2BGameStyle
  | Phase2CGameStyle
  | Phase2DGameStyle;

export const ORIGINAL_GAME_STYLES: EduGameStyle[] = [
  "car_race",
  "puzzle_match",
  "balloon_catcher",
  "treasure_adventure",
  "word_scramble",
  "timed_quiz",
];

export const PHASE2A_GAME_STYLES: Phase2AGameStyle[] = [
  "car_race_3d",
  "space_mission",
  "flying_plane",
  "balloon_pop",
  "quiz_wheel",
];

export const PHASE2B_GAME_STYLES: Phase2BGameStyle[] = [
  "football_quiz",
  "basketball_quiz",
  "jungle_explorer",
  "underwater_adventure",
  "river_crossing",
];

export const PHASE2C_GAME_STYLES: Phase2CGameStyle[] = [
  "tower_defence",
  "robot_battle",
  "battle_arena",
  "bridge_builder",
  "magic_kingdom",
];

export const PHASE2D_GAME_STYLES: Phase2DGameStyle[] = [
  "escape_room",
  "mystery_detective",
  "puzzle_adventure",
  "word_builder",
  "treasure_temple",
];

export const ALL_EDU_GAME_STYLES: ExtendedEduGameStyle[] = [
  ...ORIGINAL_GAME_STYLES,
  ...PHASE2A_GAME_STYLES,
  ...PHASE2B_GAME_STYLES,
  ...PHASE2C_GAME_STYLES,
  ...PHASE2D_GAME_STYLES,
];

export interface GameStyleCatalogEntry {
  id: ExtendedEduGameStyle;
  nameEn: string;
  nameTa: string;
  defaultHowToPlay: string;
  accentColor: string;
  renderTech: "classic" | "webgl3d" | "canvas2d";
  category:
    | "3D & Racing"
    | "Sports"
    | "Adventure"
    | "Strategy & Action"
    | "Puzzle & Mystery"
    | "Classic";
}

export const GAME_STYLE_CATALOG: Record<ExtendedEduGameStyle, GameStyleCatalogEntry> = {
  // ---- 6 Preserved Original Engines (Unchanged) ----
  car_race: {
    id: "car_race",
    ...GAME_STYLE_DEFAULTS.car_race,
    renderTech: "classic",
    category: "Classic",
  },
  puzzle_match: {
    id: "puzzle_match",
    ...GAME_STYLE_DEFAULTS.puzzle_match,
    renderTech: "classic",
    category: "Classic",
  },
  balloon_catcher: {
    id: "balloon_catcher",
    ...GAME_STYLE_DEFAULTS.balloon_catcher,
    renderTech: "classic",
    category: "Classic",
  },
  treasure_adventure: {
    id: "treasure_adventure",
    ...GAME_STYLE_DEFAULTS.treasure_adventure,
    renderTech: "classic",
    category: "Classic",
  },
  word_scramble: {
    id: "word_scramble",
    ...GAME_STYLE_DEFAULTS.word_scramble,
    renderTech: "classic",
    category: "Classic",
  },
  timed_quiz: {
    id: "timed_quiz",
    ...GAME_STYLE_DEFAULTS.timed_quiz,
    renderTech: "classic",
    category: "Classic",
  },

  // ---- Phase 2A: 3 Genuine WebGL 3D + 2 High-Quality 2D Canvas Engines ----
  car_race_3d: {
    id: "car_race_3d",
    nameEn: "3D Car Racing Challenge",
    nameTa: "3D கார் பந்தய சவால்",
    defaultHowToPlay:
      "சரியான 3D பாதையைத் (A–D அல்லது 1–4) தேர்ந்தெடுத்து உங்கள் 3D பந்தயக் காரை டர்போ வேகத்தில் செலுத்துங்கள்.",
    accentColor: "#ef4444",
    renderTech: "webgl3d",
    category: "3D & Racing",
  },
  space_mission: {
    id: "space_mission",
    nameEn: "Space Mission Quiz",
    nameTa: "3D விண்வெளிப் பயணம்",
    defaultHowToPlay:
      "சரியான 3D விண்வெளி வாயிலைத் தேர்ந்தெடுத்து விண்கலத்தை அடுத்த கிரகத்திற்கு ஹைப்பர்-ஸ்பீடில் செலுத்துங்கள்.",
    accentColor: "#38bdf8",
    renderTech: "webgl3d",
    category: "3D & Racing",
  },
  flying_plane: {
    id: "flying_plane",
    nameEn: "Flying Plane Challenge",
    nameTa: "3D விமான சாகசம்",
    defaultHowToPlay:
      "உங்கள் 3D விமானத்தைச் சரியான வான வளையத்தின் வழியாகப் பறக்கவிட்டு உயரமும் புள்ளிகளும் பெறுங்கள்.",
    accentColor: "#f59e0b",
    renderTech: "webgl3d",
    category: "3D & Racing",
  },
  balloon_pop: {
    id: "balloon_pop",
    nameEn: "Balloon Pop Challenge",
    nameTa: "பலூன் உடைக்கும் சவால்",
    defaultHowToPlay:
      "வானில் உயரும் பலூன்களில் சரியான விடையைக் கொண்ட பலூனைத் திரையில் நேரடியாகத் தொட்டு உடையுங்கள்.",
    accentColor: "#10b981",
    renderTech: "canvas2d",
    category: "3D & Racing",
  },
  quiz_wheel: {
    id: "quiz_wheel",
    nameEn: "Quiz Wheel Challenge",
    nameTa: "அதிர்ஷ்டச் சக்கர வினாடி வினா",
    defaultHowToPlay:
      "முதலில் பரிசுச் சக்கரத்தைச் சுழற்றி போனஸ் பெருக்கியைப் பெறுங்கள்; பின்னர் சரியான விடையளித்து அதிக புள்ளிகள் வெல்லுங்கள்.",
    accentColor: "#8b5cf6",
    renderTech: "canvas2d",
    category: "Puzzle & Mystery",
  },

  // ---- Phase 2B: 5 Distinct Sports & Exploration 2D Canvas Engines ----
  football_quiz: {
    id: "football_quiz",
    nameEn: "Football Quiz Challenge",
    nameTa: "கால்பந்து கோல் சவால்",
    defaultHowToPlay:
      "கோல் வலையின் சரியான மூலையைத் (A–D) தொட்டுப் பந்தை உதைத்து கோல் அடித்து புள்ளிகள் வெல்லுங்கள்.",
    accentColor: "#16a34a",
    renderTech: "canvas2d",
    category: "Sports",
  },
  basketball_quiz: {
    id: "basketball_quiz",
    nameEn: "Basketball Shooting Quiz",
    nameTa: "கூடைப்பந்து எறிதல் சவால்",
    defaultHowToPlay:
      "15 வினாடி நேரத்திற்குள் சரியான இடத்தைத் தொட்டு 3-பாயின்ட் கூடைப்பந்தை வலையில் போடுங்கள்.",
    accentColor: "#ea580c",
    renderTech: "canvas2d",
    category: "Sports",
  },
  jungle_explorer: {
    id: "jungle_explorer",
    nameEn: "Jungle Explorer",
    nameTa: "காட்டுப் பயண சாகசம்",
    defaultHowToPlay:
      "சரியான பழங்காலக் கற்சிலையைத் (A–D) தொட்டுக் கொடியில் தாவி முன்னேறிப் புதையல் சின்னங்களைச் சேகரியுங்கள்.",
    accentColor: "#059669",
    renderTech: "canvas2d",
    category: "Adventure",
  },
  underwater_adventure: {
    id: "underwater_adventure",
    nameEn: "Underwater Adventure",
    nameTa: "ஆழ்கடல் நீர்மூழ்கி சாகசம்",
    defaultHowToPlay:
      "ஆழ்கடலில் மிதக்கும் சரியான முத்துச் சிப்பியைத் (A–D) தொட்டு நீர்மூழ்கிக் கப்பலைச் செலுத்தி முத்துக்களைத் திரட்டுங்கள்.",
    accentColor: "#0284c7",
    renderTech: "canvas2d",
    category: "Adventure",
  },
  river_crossing: {
    id: "river_crossing",
    nameEn: "River Crossing Challenge",
    nameTa: "ஆறு கடக்கும் சவால்",
    defaultHowToPlay:
      "வேகமாக ஓடும் ஆற்றில் சரியான மரக்கட்டையைத் (A–D) தொட்டுப் பாதுகாப்பாகத் தாவி எதிர்க்கரையை அடையுங்கள்.",
    accentColor: "#0ea5e9",
    renderTech: "canvas2d",
    category: "Adventure",
  },

  // ---- Phase 2C: 5 Distinct Strategy & Action 2D Canvas Engines ----
  tower_defence: {
    id: "tower_defence",
    nameEn: "Tower Defence Quiz",
    nameTa: "கோட்டைக் காவல் சவால்",
    defaultHowToPlay:
      "சரியான விடையளித்து கோபுரப் பீரங்கிகளை இயக்கி எதிரிகளைத் தடுத்து, தங்கம் சேர்த்து கோபுரங்களை மேம்படுத்துங்கள்.",
    accentColor: "#2563eb",
    renderTech: "canvas2d",
    category: "Strategy & Action",
  },
  robot_battle: {
    id: "robot_battle",
    nameEn: "Robot Battle Quiz",
    nameTa: "ரோபோட் போர் சவால்",
    defaultHowToPlay:
      "சரியான ஆயுத மையத்தைத் (A–D) தேர்ந்தெடுத்து லேசர் & ஹைப்பர்-பீம் தாக்குதல் மூலம் எதிரி ரோபோட்டை வெல்லுங்கள்.",
    accentColor: "#0ea5e9",
    renderTech: "canvas2d",
    category: "Strategy & Action",
  },
  battle_arena: {
    id: "battle_arena",
    nameEn: "Battle Arena Quiz",
    nameTa: "வீரர் அரங்கப் போர்",
    defaultHowToPlay:
      "சரியான போர் மந்திரத்தைத் (A–D) தொட்டு வாள் தாக்குதல் நடத்தி நெருப்பு டிராகனை வீழ்த்துங்கள்.",
    accentColor: "#dc2626",
    renderTech: "canvas2d",
    category: "Strategy & Action",
  },
  bridge_builder: {
    id: "bridge_builder",
    nameEn: "Bridge Builder Challenge",
    nameTa: "பாலம் கட்டும் பொறியாளர்",
    defaultHowToPlay:
      "சரியான எஃகு பாலத் துண்டைத் (A–D) தேர்ந்தெடுத்து முழுப் பாலத்தையும் கட்டி ரயில் பாதுகாப்பாகக் கடக்க உதவுங்கள்.",
    accentColor: "#d97706",
    renderTech: "canvas2d",
    category: "Strategy & Action",
  },
  magic_kingdom: {
    id: "magic_kingdom",
    nameEn: "Magic Kingdom Adventure",
    nameTa: "மந்திர இராச்சிய சாகசம்",
    defaultHowToPlay:
      "சரியான மந்திரக் கோளத்தைத் (A–D) தொட்டு ஒளிக்கதிர் செலுத்தி 5 மந்திரக் கோபுரங்களையும் ஒளிரச் செய்யுங்கள்.",
    accentColor: "#9333ea",
    renderTech: "canvas2d",
    category: "Strategy & Action",
  },

  // ---- Phase 2D: 5 Distinct Puzzle, Mystery, Word & Temple Engines ----
  escape_room: {
    id: "escape_room",
    nameEn: "Escape Room Challenge",
    nameTa: "ரகசிய அறை தப்பித்தல்",
    defaultHowToPlay:
      "குறிப்புகளை ஆராய்ந்து நேரம் முடிவதற்குள் சரியான பாதுகாப்புக் குறியீடுகளை (A–D) உள்ளிட்டுப் பூட்டிய அறையிலிருந்து தப்பியுங்கள்.",
    accentColor: "#e11d48",
    renderTech: "canvas2d",
    category: "Puzzle & Mystery",
  },
  mystery_detective: {
    id: "mystery_detective",
    nameEn: "Mystery Detective Game",
    nameTa: "துப்பறியும் மர்ம சவால்",
    defaultHowToPlay:
      "பூதக்கண்ணாடியால் ஆதாரப் பலகையை ஆராய்ந்து சரியான ஆதாரக் கோப்பைத் (A–D) தேர்ந்தெடுத்து மர்மத்தைத் தீர்க்கவும்.",
    accentColor: "#b45309",
    renderTech: "canvas2d",
    category: "Puzzle & Mystery",
  },
  puzzle_adventure: {
    id: "puzzle_adventure",
    nameEn: "Puzzle Adventure",
    nameTa: "பழங்காலப் புதிர் சாகசம்",
    defaultHowToPlay:
      "சரியான செதுக்கப்பட்ட புதிர் துண்டைத் (A–D) தேர்ந்தெடுத்துப் பழங்காலச் சூரிய ஓவியத்தை முழுமையாக்குங்கள்.",
    accentColor: "#f59e0b",
    renderTech: "canvas2d",
    category: "Puzzle & Mystery",
  },
  word_builder: {
    id: "word_builder",
    nameEn: "Word Building Challenge",
    nameTa: "சொல் உருவாக்கும் சவால்",
    defaultHowToPlay:
      "கலைந்துள்ள தமிழ் / ஆங்கில எழுத்து அட்டைகளைச் சரியான வரிசையில் தொட்டு முழுச் சொல்லை உருவாக்குங்கள்.",
    accentColor: "#6366f1",
    renderTech: "canvas2d",
    category: "Puzzle & Mystery",
  },
  treasure_temple: {
    id: "treasure_temple",
    nameEn: "Treasure Temple Expedition",
    nameTa: "தங்கக் கோவில் புதையல்",
    defaultHowToPlay:
      "திசைகாட்டியைப் பின்பற்றிப் பொறிகளைத் தவிர்த்து, தங்கச் சாவிகளைச் சேகரித்துப் புதையல் பெட்டியைத் திறவுங்கள்.",
    accentColor: "#eab308",
    renderTech: "canvas2d",
    category: "Adventure",
  },
};

export function isValidGameStyle(style: unknown): style is ExtendedEduGameStyle {
  return typeof style === "string" && (ALL_EDU_GAME_STYLES as string[]).includes(style);
}

export function isOriginalGameStyle(style: string): style is EduGameStyle {
  return (ORIGINAL_GAME_STYLES as string[]).includes(style);
}

export function compileRegisteredGameEngine(
  style: ExtendedEduGameStyle,
  payload: ExtendedGamePayload
): CompiledGameOutput {
  // Preserve all 6 original engines verbatim without touching eduGameEngines.ts
  if (isOriginalGameStyle(style)) {
    const legacyPayload: GeneratedGamePayload = {
      title: payload.title,
      description: payload.description,
      howToPlay: payload.howToPlay,
      grade: payload.grade,
      gameStyle: style,
      items: payload.items,
    };
    return compileEduGameEngine(style, legacyPayload);
  }

  switch (style) {
    // Phase 2A
    case "car_race_3d":
      return compileCarRace3D(payload);
    case "space_mission":
      return compileSpaceMission(payload);
    case "flying_plane":
      return compileFlyingPlane(payload);
    case "balloon_pop":
      return compileBalloonPop(payload);
    case "quiz_wheel":
      return compileQuizWheel(payload);

    // Phase 2B
    case "football_quiz":
      return compileFootballQuiz(payload);
    case "basketball_quiz":
      return compileBasketballQuiz(payload);
    case "jungle_explorer":
      return compileJungleExplorer(payload);
    case "underwater_adventure":
      return compileUnderwaterAdventure(payload);
    case "river_crossing":
      return compileRiverCrossing(payload);

    // Phase 2C
    case "tower_defence":
      return compileTowerDefence(payload);
    case "robot_battle":
      return compileRobotBattle(payload);
    case "battle_arena":
      return compileBattleArena(payload);
    case "bridge_builder":
      return compileBridgeBuilder(payload);
    case "magic_kingdom":
      return compileMagicKingdom(payload);

    // Phase 2D
    case "escape_room":
      return compileEscapeRoom(payload);
    case "mystery_detective":
      return compileMysteryDetective(payload);
    case "puzzle_adventure":
      return compilePuzzleAdventure(payload);
    case "word_builder":
      return compileWordBuilder(payload);
    case "treasure_temple":
      return compileTreasureTemple(payload);

    default: {
      const fallbackPayload: GeneratedGamePayload = {
        title: payload.title,
        description: payload.description,
        howToPlay: payload.howToPlay,
        grade: payload.grade,
        gameStyle: "car_race",
        items: payload.items,
      };
      return compileEduGameEngine("car_race", fallbackPayload);
    }
  }
}
