import React, { useState } from "react";
import {
  Anchor,
  ArrowLeft,
  Bot,
  Car,
  Castle,
  ClipboardCheck,
  Code2,
  Compass,
  Disc3,
  Dribbble,
  Edit3,
  Eye,
  FileText,
  FileUp,
  Gauge,
  Gem,
  Hammer,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Link2,
  Loader2,
  Plane,
  Puzzle,
  RefreshCw,
  Rocket,
  Save,
  Search,
  Send,
  Shapes,
  Shuffle,
  Sparkles,
  Swords,
  Target,
  Timer,
  Trees,
  Trophy,
  Type as TypeIcon,
  Upload,
  Video,
  Wand2,
  Waves,
  Wind,
  X,
} from "lucide-react";
import {
  EDU_EDUCATION_LEVEL_PRESETS,
  eduApi,
  EduGame,
  EduGameMode,
  EduGameQuestionItem,
  EduGameStructuredData,
  EduGameVisibility,
  EduSchool,
  STARTER_GAME_TEMPLATES,
} from "../../lib/eduGamesApi";
import SandboxedGamePlayer from "./SandboxedGamePlayer";
import QuestionReviewStudio from "./QuestionReviewStudio";

type CreationMode = "file_studio" | "manual_code";
type MaterialSourceType = "pdf" | "image" | "text" | "video_link";
type StudioStep = "upload" | "review" | "theater";
type GameStyleId =
  | "car_race"
  | "puzzle_match"
  | "balloon_catcher"
  | "treasure_adventure"
  | "word_scramble"
  | "timed_quiz"
  | "car_race_3d"
  | "space_mission"
  | "flying_plane"
  | "balloon_pop"
  | "quiz_wheel"
  | "football_quiz"
  | "basketball_quiz"
  | "jungle_explorer"
  | "underwater_adventure"
  | "river_crossing"
  | "tower_defence"
  | "robot_battle"
  | "battle_arena"
  | "bridge_builder"
  | "magic_kingdom"
  | "escape_room"
  | "mystery_detective"
  | "puzzle_adventure"
  | "word_builder"
  | "treasure_temple";

type GameStyleCategory =
  | "All"
  | "3D & Racing"
  | "Sports"
  | "Adventure"
  | "Strategy & Action"
  | "Puzzle & Mystery"
  | "Classic";

const GAME_STYLE_CATEGORIES: GameStyleCategory[] = [
  "All",
  "3D & Racing",
  "Sports",
  "Adventure",
  "Strategy & Action",
  "Puzzle & Mystery",
  "Classic",
];

interface GameStyleOption {
  id: GameStyleId;
  nameTa: string;
  nameEn: string;
  descTa: string;
  renderTech: "webgl3d" | "canvas2d" | "classic";
  category: Exclude<GameStyleCategory, "All">;
  icon: React.ReactNode;
}

const GAME_STYLE_OPTIONS: GameStyleOption[] = [
  // ---- Phase 2A Engines (3 Genuine WebGL 3D + 2 High-Quality 2D Canvas) ----
  {
    id: "car_race_3d",
    nameTa: "3D கார் பந்தய சவால்",
    nameEn: "3D Car Racing Challenge",
    descTa: "உண்மையான WebGL 3D பந்தயப் பாதையில் டர்போ வேகக் கார் ஓட்டம்",
    renderTech: "webgl3d",
    category: "3D & Racing",
    icon: <Gauge size={20} />,
  },
  {
    id: "space_mission",
    nameTa: "3D விண்வெளிப் பயணம்",
    nameEn: "Space Mission Quiz",
    descTa: "3D விண்கலத்தில் விண்கற்களைக் கடந்து ஹைப்பர்-ஸ்பீட் பயணம்",
    renderTech: "webgl3d",
    category: "3D & Racing",
    icon: <Rocket size={20} />,
  },
  {
    id: "flying_plane",
    nameTa: "3D விமான சாகசம்",
    nameEn: "Flying Plane Challenge",
    descTa: "3D மலைகள் & மேகங்களுக்கிடையே வான வளையங்களைக் கடக்கும் பறப்பு",
    renderTech: "webgl3d",
    category: "3D & Racing",
    icon: <Plane size={20} />,
  },
  {
    id: "balloon_pop",
    nameTa: "பலூன் உடைக்கும் சவால்",
    nameEn: "Balloon Pop Challenge",
    descTa: "வானில் உயரும் பலூன்களைத் திரையில் குறிவைத்து நேரடியாக உடைத்தல்",
    renderTech: "canvas2d",
    category: "3D & Racing",
    icon: <Target size={20} />,
  },
  {
    id: "quiz_wheel",
    nameTa: "அதிர்ஷ்டச் சக்கர வினாடி வினா",
    nameEn: "Quiz Wheel Challenge",
    descTa: "பரிசுச் சக்கரத்தைச் சுழற்றி x2/x3 போனஸ் புள்ளிகள் வெல்லும் ஆட்டம்",
    renderTech: "canvas2d",
    category: "Puzzle & Mystery",
    icon: <Disc3 size={20} />,
  },

  // ---- Phase 2B Engines (5 Sports & Exploration 2D Canvas Engines) ----
  {
    id: "football_quiz",
    nameTa: "கால்பந்து கோல் சவால்",
    nameEn: "Football Quiz Challenge",
    descTa: "கோல் வலையின் மூலையைக் குறிவைத்து பந்தை உதைத்து கோல் அடித்தல்",
    renderTech: "canvas2d",
    category: "Sports",
    icon: <Trophy size={20} />,
  },
  {
    id: "basketball_quiz",
    nameTa: "கூடைப்பந்து எறிதல் சவால்",
    nameEn: "Basketball Shooting Quiz",
    descTa: "15 வினாடி நேரத்திற்குள் 3-பாயின்ட் கூடைப்பந்து ஸ்விஷ் எறிதல்",
    renderTech: "canvas2d",
    category: "Sports",
    icon: <Dribbble size={20} />,
  },
  {
    id: "jungle_explorer",
    nameTa: "காட்டுப் பயண சாகசம்",
    nameEn: "Jungle Explorer",
    descTa: "கொடியில் தாவிப் பழங்காலக் கோவில் புதையல் சின்னங்களைக் கண்டறிதல்",
    renderTech: "canvas2d",
    category: "Adventure",
    icon: <Trees size={20} />,
  },
  {
    id: "underwater_adventure",
    nameTa: "ஆழ்கடல் நீர்மூழ்கி சாகசம்",
    nameEn: "Underwater Adventure",
    descTa: "மஞ்சள் நீர்மூழ்கியில் சோனார் அனுப்பி ஆழ்கடல் முத்துக்களைத் திரட்டல்",
    renderTech: "canvas2d",
    category: "Adventure",
    icon: <Anchor size={20} />,
  },
  {
    id: "river_crossing",
    nameTa: "ஆறு கடக்கும் சவால்",
    nameEn: "River Crossing Challenge",
    descTa: "ஓடும் ஆற்றில் மிதக்கும் மரக்கட்டைகளில் தாவி எதிர்க்கரை சேர்தல்",
    renderTech: "canvas2d",
    category: "Adventure",
    icon: <Waves size={20} />,
  },

  // ---- Phase 2C Engines (5 Strategy & Action 2D Canvas Engines) ----
  {
    id: "tower_defence",
    nameTa: "கோட்டைக் காவல் சவால்",
    nameEn: "Tower Defence Quiz",
    descTa: "பீரங்கி கோபுரங்களை மேம்படுத்தி எதிரிப் படைகளிடம் இருந்து கோட்டையைக் காத்தல்",
    renderTech: "canvas2d",
    category: "Strategy & Action",
    icon: <Castle size={20} />,
  },
  {
    id: "robot_battle",
    nameTa: "ரோபோட் போர் சவால்",
    nameEn: "Robot Battle Quiz",
    descTa: "லேசர் & ஹைப்பர்-பீம் தாக்குதல் மூலம் எதிரி ரோபோட்டை வெல்லும் சண்டை",
    renderTech: "canvas2d",
    category: "Strategy & Action",
    icon: <Bot size={20} />,
  },
  {
    id: "battle_arena",
    nameTa: "வீரர் அரங்கப் போர்",
    nameEn: "Battle Arena Quiz",
    descTa: "வாள் வீச்சு & கிரிட்டிகல் தாக்குதலில் நெருப்பு டிராகனை வீழ்த்தும் போர்",
    renderTech: "canvas2d",
    category: "Strategy & Action",
    icon: <Swords size={20} />,
  },
  {
    id: "bridge_builder",
    nameTa: "பாலம் கட்டும் பொறியாளர்",
    nameEn: "Bridge Builder Challenge",
    descTa: "மலைப் பள்ளத்தாக்கில் எஃகுப் பாலம் கட்டி ரயிலைப் பாதுகாப்பாகக் கடத்துதல்",
    renderTech: "canvas2d",
    category: "Strategy & Action",
    icon: <Hammer size={20} />,
  },
  {
    id: "magic_kingdom",
    nameTa: "மந்திர இராச்சிய சாகசம்",
    nameEn: "Magic Kingdom Adventure",
    descTa: "மந்திர ஒளிக்கதிர் செலுத்தி 5 மந்திரக் கோபுரங்களையும் ஒளிரச் செய்தல்",
    renderTech: "canvas2d",
    category: "Strategy & Action",
    icon: <Wand2 size={20} />,
  },

  // ---- Phase 2D Engines (5 Puzzle, Mystery, Word & Temple 2D Canvas Engines) ----
  {
    id: "escape_room",
    nameTa: "ரகசிய அறை தப்பித்தல்",
    nameEn: "Escape Room Challenge",
    descTa: "குறிப்புகள் & பாதுகாப்புக் குறியீடுகள் மூலம் பூட்டிய அறையிலிருந்து தப்பித்தல்",
    renderTech: "canvas2d",
    category: "Puzzle & Mystery",
    icon: <KeyRound size={20} />,
  },
  {
    id: "mystery_detective",
    nameTa: "துப்பறியும் மர்ம சவால்",
    nameEn: "Mystery Detective Game",
    descTa: "பூதக்கண்ணாடியால் ஆதாரங்களைத் திரட்டி மர்ம வழக்கைத் தீர்த்தல்",
    renderTech: "canvas2d",
    category: "Puzzle & Mystery",
    icon: <Search size={20} />,
  },
  {
    id: "puzzle_adventure",
    nameTa: "பழங்காலப் புதிர் சாகசம்",
    nameEn: "Puzzle Adventure",
    descTa: "செதுக்கப்பட்ட கற்சிற்பத் துண்டுகளைப் பொருத்திச் சூரிய ஓவியம் அமைத்தல்",
    renderTech: "canvas2d",
    category: "Puzzle & Mystery",
    icon: <Shapes size={20} />,
  },
  {
    id: "word_builder",
    nameTa: "சொல் உருவாக்கும் சவால்",
    nameEn: "Word Building Challenge",
    descTa: "தமிழ் உயிர்/மெய்/உயிர்மெய் & ஆங்கில எழுத்துகளை அடுக்கிச் சொல் உருவாக்கல்",
    renderTech: "canvas2d",
    category: "Puzzle & Mystery",
    icon: <TypeIcon size={20} />,
  },
  {
    id: "treasure_temple",
    nameTa: "தங்கக் கோவில் புதையல்",
    nameEn: "Treasure Temple Expedition",
    descTa: "திசைகாட்டி வழியாகப் பொறிகளைத் தவிர்த்து சாவிகள் சேகரித்துப் புதையல் திறத்தல்",
    renderTech: "canvas2d",
    category: "Adventure",
    icon: <Gem size={20} />,
  },

  // ---- 6 Preserved Original Classic Engines ----
  {
    id: "car_race",
    nameTa: "கார் பந்தய விளையாட்டு",
    nameEn: "Car Racing Game",
    descTa: "சரியான விடைக்கு கார் வேகமெடுத்து இலக்கை அடையும்",
    renderTech: "classic",
    category: "Classic",
    icon: <Car size={20} />,
  },
  {
    id: "puzzle_match",
    nameTa: "பொருத்துக / புதிர்",
    nameEn: "Puzzle & Match Game",
    descTa: "இடது கேள்வியை வலது விடையுடன் இணைக்கும் புதிர்",
    renderTech: "classic",
    category: "Classic",
    icon: <Puzzle size={20} />,
  },
  {
    id: "balloon_catcher",
    nameTa: "பறக்கும் விடை பிடித்தல்",
    nameEn: "Balloon / Word Catcher",
    descTa: "பறக்கும் பலூன்களில் சரியான விடையைத் தொட்டு உடைத்தல்",
    renderTech: "classic",
    category: "Classic",
    icon: <Wind size={20} />,
  },
  {
    id: "treasure_adventure",
    nameTa: "புதையல் தேடும் சாகசம்",
    nameEn: "Treasure Adventure",
    descTa: "தீவுப் பயணத்தில் கேள்விகளை வென்று புதையல் திறத்தல்",
    renderTech: "classic",
    category: "Classic",
    icon: <Compass size={20} />,
  },
  {
    id: "word_scramble",
    nameTa: "சொல் ஒழுங்கமைப்பு",
    nameEn: "Word Scramble",
    descTa: "கலைந்த எழுத்துகளை வரிசைப்படுத்திச் சொல் உருவாக்குதல்",
    renderTech: "classic",
    category: "Classic",
    icon: <Shuffle size={20} />,
  },
  {
    id: "timed_quiz",
    nameTa: "நேர வினாடி வினா",
    nameEn: "Timed Quiz Arena",
    descTa: "நேரக் கட்டுப்பாட்டுடன் தொடர் வெற்றிப் புள்ளிகள்",
    renderTech: "classic",
    category: "Classic",
    icon: <Timer size={20} />,
  },
];

const QUESTION_PRESETS = [5, 8, 10, 12, 15, 20];

interface GameEditorModalProps {
  role: "admin" | "teacher" | "student";
  initialGame?: EduGame | null;
  schools?: EduSchool[];
  authToken?: string;
  hasVerifiedSchool?: boolean;
  defaultGrade?: string;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    title: string;
    description: string;
    grade: string;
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
    targetSchoolId?: string;
    status: "draft" | "published";
    durationSec: number;
  }) => Promise<void>;
}

const isKnownStyle = (s?: string): s is GameStyleId =>
  Boolean(s && GAME_STYLE_OPTIONS.some((opt) => opt.id === s));

const detectClientVideoPlatform = (rawUrl: string): "youtube" | "facebook" | null => {
  const s = rawUrl.trim();
  if (!s) return null;
  try {
    const parsed = new URL(s.startsWith("http") ? s : `https://${s}`);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "youtu.be" ||
      host === "youtube.com" ||
      host.endsWith(".youtube.com")
    ) {
      return "youtube";
    }
    if (
      host === "fb.watch" ||
      host === "facebook.com" ||
      host.endsWith(".facebook.com")
    ) {
      return "facebook";
    }
  } catch {
    return null;
  }
  return null;
};

export default function GameEditorModal({
  role,
  initialGame,
  schools = [],
  authToken,
  hasVerifiedSchool = false,
  defaultGrade,
  onClose,
  onSave,
}: GameEditorModalProps) {
  const hasSavedStructuredData = Boolean(
    initialGame?.gameData &&
      Array.isArray(initialGame.gameData.items) &&
      initialGame.gameData.items.length > 0
  );

  // Students strictly use the safe structured Studio (no raw HTML/CSS/JS injection).
  const [creationMode, setCreationMode] = useState<CreationMode>(
    role === "student"
      ? "file_studio"
      : initialGame && !hasSavedStructuredData
      ? "manual_code"
      : "file_studio"
  );

  // Common game metadata (universal subject/topic/level support)
  const [title, setTitle] = useState(initialGame?.title || "");
  const [description, setDescription] = useState(initialGame?.description || "");
  const [grade, setGrade] = useState(
    initialGame?.educationLevel || initialGame?.grade || defaultGrade || "Grade 06"
  );
  const [subject, setSubject] = useState(
    initialGame?.subject || initialGame?.gameData?.subject || ""
  );
  const [topic, setTopic] = useState(
    initialGame?.topic || initialGame?.gameData?.topic || ""
  );
  const [thumbnail, setThumbnail] = useState(initialGame?.thumbnail || "");
  const [mode, setMode] = useState<EduGameMode>(initialGame?.mode || "both");
  const [visibility, setVisibility] = useState<EduGameVisibility>(() => {
    if (role === "admin") return initialGame?.visibility || "PUBLIC";
    if (role === "student") {
      if (initialGame?.visibility === "SCHOOL" && hasVerifiedSchool) return "SCHOOL";
      return "PUBLIC";
    }
    return initialGame?.visibility === "PUBLIC" ? "PUBLIC" : "SCHOOL";
  });
  const [targetSchoolId, setTargetSchoolId] = useState(initialGame?.schoolId || "");
  const [durationMin, setDurationMin] = useState(
    Math.max(1, Math.round((initialGame?.durationSec || 300) / 60))
  );

  // Manual code editor state
  const [htmlCode, setHtmlCode] = useState(
    initialGame?.htmlCode ?? STARTER_GAME_TEMPLATES[0].htmlCode
  );
  const [cssCode, setCssCode] = useState(
    initialGame?.cssCode ?? STARTER_GAME_TEMPLATES[0].cssCode
  );
  const [jsCode, setJsCode] = useState(
    initialGame?.jsCode ?? STARTER_GAME_TEMPLATES[0].jsCode
  );
  const [codeTab, setCodeTab] = useState<"html" | "css" | "js">("html");
  const [showManualPreview, setShowManualPreview] = useState(false);

  // File Upload Studio state
  const [sourceType, setSourceType] = useState<MaterialSourceType>("pdf");
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [uploadedFileMime, setUploadedFileMime] = useState("");
  const [uploadedFileBase64, setUploadedFileBase64] = useState("");
  const [uploadedFileSizeKB, setUploadedFileSizeKB] = useState(0);
  const [lessonText, setLessonText] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [videoNotes, setVideoNotes] = useState("");
  const [questionCount, setQuestionCount] = useState<number>(
    hasSavedStructuredData ? initialGame!.gameData!.items.length : 8
  );
  const [gameStyle, setGameStyle] = useState<GameStyleId>(
    isKnownStyle(initialGame?.gameStyle || initialGame?.gameData?.gameStyle)
      ? ((initialGame?.gameStyle || initialGame?.gameData?.gameStyle) as GameStyleId)
      : "car_race"
  );
  const [styleCategory, setStyleCategory] = useState<GameStyleCategory>("All");
  const [styleSearch, setStyleSearch] = useState("");

  // Studio 3-step state: upload -> review (edit/add/delete/approve) -> theater (dark preview & publish)
  const [studioStep, setStudioStep] = useState<StudioStep>(
    hasSavedStructuredData ? "review" : "upload"
  );
  const [generating, setGenerating] = useState(false);
  const [switchingStyle, setSwitchingStyle] = useState(false);
  const [variationCount, setVariationCount] = useState(0);
  const [generatedData, setGeneratedData] = useState<EduGameStructuredData | null>(
    hasSavedStructuredData ? initialGame!.gameData! : null
  );
  const [editableItems, setEditableItems] = useState<EduGameQuestionItem[]>(
    hasSavedStructuredData ? initialGame!.gameData!.items : []
  );
  const [howToPlay, setHowToPlay] = useState(initialGame?.gameData?.howToPlay || "");
  const [previewKey, setPreviewKey] = useState(0);

  const [previewLog, setPreviewLog] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleMaterialFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");

    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    const isImg = file.type.startsWith("image/");

    if (sourceType === "pdf" && !isPdf) {
      setErrorMsg("தயவுசெய்து PDF கோப்பை மட்டும் தேர்ந்தெடுக்கவும் (.pdf).");
      return;
    }
    if (sourceType === "image" && !isImg) {
      setErrorMsg("தயவுசெய்து PNG, JPG அல்லது WEBP படத்தை மட்டும் தேர்ந்தெடுக்கவும்.");
      return;
    }

    const maxBytes = sourceType === "pdf" ? 10 * 1024 * 1024 : 8 * 1024 * 1024;
    if (file.size > maxBytes) {
      setErrorMsg(
        sourceType === "pdf"
          ? "PDF கோப்பின் அளவு 10MB-க்கு குறைவாக இருக்க வேண்டும்."
          : "படத்தின் அளவு 8MB-க்கு குறைவாக இருக்க வேண்டும்."
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setUploadedFileBase64(String(reader.result || ""));
      setUploadedFileName(file.name);
      setUploadedFileMime(file.type || (isPdf ? "application/pdf" : "image/png"));
      setUploadedFileSizeKB(Math.max(1, Math.round(file.size / 1024)));
    };
    reader.onerror = () => {
      setErrorMsg("கோப்பைப் படிப்பதில் பிழை ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்.");
    };
    reader.readAsDataURL(file);
  };

  const clearUploadedFile = () => {
    setUploadedFileBase64("");
    setUploadedFileName("");
    setUploadedFileMime("");
    setUploadedFileSizeKB(0);
  };

  const detectedVideoPlatform = detectClientVideoPlatform(videoUrl);

  const hasSourceMaterial =
    sourceType === "text"
      ? lessonText.trim().length >= 15
      : sourceType === "video_link"
      ? Boolean(detectedVideoPlatform)
      : Boolean(uploadedFileBase64);

  const handleGenerateGame = async (isRegenerate = false) => {
    setErrorMsg("");

    if (sourceType === "pdf" || sourceType === "image") {
      if (!uploadedFileBase64) {
        setErrorMsg(
          sourceType === "pdf"
            ? "முதலில் ஒரு PDF கோப்பைப் பதிவேற்றவும் (Please upload a PDF file first)."
            : "முதலில் ஒரு Image படத்தைப் பதிவேற்றவும் (Please upload an image first)."
        );
        return;
      }
    } else if (sourceType === "video_link") {
      if (!detectedVideoPlatform) {
        setErrorMsg(
          "சரியான YouTube அல்லது Facebook வீடியோ இணைப்பை உள்ளிடவும் (Please enter a valid YouTube or Facebook video link)."
        );
        return;
      }
    } else if (lessonText.trim().length < 15) {
      setErrorMsg(
        "விளையாட்டு உருவாக்கப் பாடப்பகுதி உரையை (குறைந்தது 1–2 வரிகள்) உள்ளிடவும் (Please paste at least 1–2 lines of study material)."
      );
      return;
    }

    if (role === "admin" && visibility === "SCHOOL" && !targetSchoolId) {
      setErrorMsg("SCHOOL visibility-க்கு ஒரு பாடசாலையைத் தேர்ந்தெடுக்கவும்.");
      return;
    }

    const nextVariation = isRegenerate ? variationCount + 1 : variationCount;
    const normalizedVideoUrl = videoUrl.trim().startsWith("http")
      ? videoUrl.trim()
      : `https://${videoUrl.trim()}`;

    setGenerating(true);
    try {
      const res = await eduApi<{
        success: boolean;
        gameData: EduGameStructuredData;
        htmlCode: string;
        cssCode: string;
        jsCode: string;
        howToPlay: string;
      }>("/generate-from-material", {
        method: "POST",
        isAdmin: role === "admin",
        authToken,
        body: {
          sourceType,
          fileBase64: sourceType === "pdf" || sourceType === "image" ? uploadedFileBase64 : undefined,
          mimeType: sourceType === "pdf" || sourceType === "image" ? uploadedFileMime : undefined,
          fileName: uploadedFileName || undefined,
          textContent: sourceType === "text" ? lessonText.trim() : undefined,
          videoUrl: sourceType === "video_link" ? normalizedVideoUrl : undefined,
          videoNotes: sourceType === "video_link" && videoNotes.trim() ? videoNotes.trim() : undefined,
          questionCount,
          gameStyle,
          grade,
          educationLevel: grade,
          subject: subject.trim() || undefined,
          topic: topic.trim() || undefined,
          customTitle: title.trim() || undefined,
          variationSeed: isRegenerate ? nextVariation : undefined,
        },
      });

      if (!res?.gameData || !Array.isArray(res.gameData.items) || res.gameData.items.length === 0) {
        throw new Error(
          "வினாக்கள் எதுவும் உருவாக்கப்படவில்லை. பாடப்பகுதி அல்லது இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்."
        );
      }

      setGeneratedData(res.gameData);
      setEditableItems(res.gameData.items);
      setTitle(res.gameData?.title || title);
      setDescription(res.gameData?.description || description);
      if (res.gameData?.subject && !subject.trim()) setSubject(res.gameData.subject);
      if (res.gameData?.topic && !topic.trim()) setTopic(res.gameData.topic);
      setHowToPlay(res.howToPlay || res.gameData?.howToPlay || "");
      setHtmlCode(res.htmlCode || "");
      setCssCode(res.cssCode || "");
      setJsCode(res.jsCode || "");
      setVariationCount(nextVariation);
      setPreviewLog("");
      setPreviewKey((k) => k + 1);
      // Always route through Step 2: Review, Edit & Approve Questions before preview/publish
      setStudioStep("review");
    } catch (err: any) {
      setErrorMsg(err?.message || "விளையாட்டை உருவாக்குவதில் பிழை ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்.");
    } finally {
      setGenerating(false);
    }
  };

  const compileApprovedItems = async (nextStyle: GameStyleId, moveToTheater = true) => {
    if (!editableItems || editableItems.length === 0) {
      setErrorMsg("At least one valid question is required before previewing.");
      return;
    }
    setSwitchingStyle(true);
    setErrorMsg("");
    try {
      const payloadData: EduGameStructuredData = {
        title: title.trim() || generatedData?.title || "Educational Game",
        description: description.trim() || generatedData?.description || "",
        howToPlay: howToPlay || generatedData?.howToPlay || "",
        grade: grade.trim() || "General / Any Level",
        educationLevel: grade.trim() || "General / Any Level",
        subject: subject.trim(),
        topic: topic.trim(),
        gameStyle: nextStyle,
        items: editableItems,
      };
      const res = await eduApi<{
        success: boolean;
        gameData: EduGameStructuredData;
        htmlCode: string;
        cssCode: string;
        jsCode: string;
        howToPlay: string;
      }>("/recompile-style", {
        method: "POST",
        isAdmin: role === "admin",
        authToken,
        body: {
          gameData: payloadData,
          gameStyle: nextStyle,
        },
      });
      setGameStyle(nextStyle);
      setGeneratedData(res.gameData);
      setEditableItems(res.gameData.items);
      setHowToPlay(res.howToPlay || "");
      setHtmlCode(res.htmlCode);
      setCssCode(res.cssCode);
      setJsCode(res.jsCode);
      setPreviewKey((k) => k + 1);
      if (moveToTheater) setStudioStep("theater");
    } catch (err: any) {
      setErrorMsg(err?.message || "விளையாட்டைத் தொகுப்பதில் பிழை (Failed to compile game).");
    } finally {
      setSwitchingStyle(false);
    }
  };

  const handleInstantStyleSwitch = async (nextStyle: GameStyleId) => {
    if (nextStyle === gameStyle || editableItems.length === 0) return;
    await compileApprovedItems(nextStyle, true);
  };

  const handleStartBlankManualQuestions = () => {
    setErrorMsg("");
    if (editableItems.length === 0) {
      setEditableItems([
        {
          prompt: "",
          options: ["", "", "", ""],
          correctIndex: 0,
          matchLeft: "",
          matchRight: "",
          scrambleWord: "",
          clue: "",
          explanation: "",
        },
      ]);
    }
    setStudioStep("review");
  };

  const handleThumbnailUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 300 * 1024) {
      setErrorMsg("Thumbnail படத்தின் அளவு 300KB-க்கு குறைவாக இருக்க வேண்டும்.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setThumbnail(String(reader.result || ""));
      setErrorMsg("");
    };
    reader.readAsDataURL(file);
  };

  const applyTemplate = (tplId: string) => {
    const tpl = STARTER_GAME_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    if (!title.trim()) setTitle(tpl.title);
    if (!description.trim()) setDescription(tpl.description);
    setHtmlCode(tpl.htmlCode);
    setCssCode(tpl.cssCode);
    setJsCode(tpl.jsCode);
  };

  const handleSubmit = async (status: "draft" | "published") => {
    setErrorMsg("");
    if (!title.trim()) {
      setErrorMsg("விளையாட்டின் தலைப்பை உள்ளிடவும் (Game title is required).");
      return;
    }
    if (role === "admin" && visibility === "SCHOOL" && !targetSchoolId) {
      setErrorMsg("SCHOOL visibility-க்கு ஒரு பாடசாலையைத் தேர்ந்தெடுக்கவும்.");
      return;
    }

    setSaving(true);
    try {
      const structuredToSave: EduGameStructuredData | null =
        creationMode === "file_studio" && editableItems.length > 0
          ? {
              title: title.trim(),
              description: description.trim(),
              howToPlay: howToPlay || generatedData?.howToPlay || "",
              grade: grade.trim() || "General / Any Level",
              educationLevel: grade.trim() || "General / Any Level",
              subject: subject.trim(),
              topic: topic.trim(),
              gameStyle,
              items: editableItems,
            }
          : generatedData || null;

      await onSave({
        id: initialGame?.id,
        title: title.trim(),
        description: description.trim(),
        grade: grade.trim() || "Grade 06",
        subject: subject.trim() || undefined,
        topic: topic.trim() || undefined,
        educationLevel: grade.trim() || undefined,
        gameStyle: creationMode === "file_studio" ? gameStyle : initialGame?.gameStyle,
        gameData: structuredToSave,
        thumbnail,
        htmlCode,
        cssCode,
        jsCode,
        mode,
        visibility: role === "admin" ? visibility : visibility === "PUBLIC" ? "PUBLIC" : "SCHOOL",
        targetSchoolId: role === "admin" && visibility === "SCHOOL" ? targetSchoolId : undefined,
        status,
        durationSec: Math.max(30, Math.min(7200, Math.round(Number(durationMin) * 60) || 300)),
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || "சேமிப்பதில் பிழை ஏற்பட்டது.");
    } finally {
      setSaving(false);
    }
  };

  const activeStyleMeta =
    GAME_STYLE_OPTIONS.find((s) => s.id === gameStyle) || GAME_STYLE_OPTIONS[0];
  const isTheaterView = creationMode === "file_studio" && studioStep === "theater";
  const isReviewView = creationMode === "file_studio" && studioStep === "review";

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div
        className={`rounded-3xl shadow-2xl w-full max-w-6xl max-h-[95vh] flex flex-col overflow-hidden border transition-colors ${
          isTheaterView
            ? "bg-[#090D16] border-slate-800 text-slate-100"
            : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-4 bg-slate-950 text-white flex flex-wrap items-center justify-between gap-3 shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shrink-0">
              {creationMode === "file_studio" ? <FileUp size={20} /> : <Code2 size={20} />}
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold truncate">
                {initialGame
                  ? "விளையாட்டைத் திருத்து (Edit Edu Game)"
                  : "புதிய கல்வி விளையாட்டு உருவாக்கு (Create Edu Game)"}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {creationMode === "file_studio"
                  ? "PDF · Image · Text · YouTube / Facebook Video Link மூலம் உடனடி கல்வி விளையாட்டு உருவாக்கம்"
                  : "HTML · CSS · JavaScript Custom Game Editor"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Creation Mode Switcher: Admin & Teacher only (Students use safe structured Studio) */}
            {role !== "student" && (
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-900 border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setCreationMode("file_studio");
                    setErrorMsg("");
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    creationMode === "file_studio"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <FileUp size={14} /> File / Video Studio
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreationMode("manual_code");
                    setErrorMsg("");
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    creationMode === "manual_code"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Code2 size={14} /> HTML / CSS / JS
                </button>
              </div>
            )}

            {creationMode === "manual_code" && (
              <button
                type="button"
                onClick={() => setShowManualPreview((p) => !p)}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Eye size={14} />
                {showManualPreview ? "Editor" : "Preview"}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Studio 3-Step Bar (File Upload Studio Only) */}
        {creationMode === "file_studio" && (
          <div
            className={`px-4 sm:px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-bold shrink-0 ${
              isTheaterView
                ? "bg-slate-900/90 border-slate-800 text-slate-300"
                : "bg-slate-50 border-slate-200 text-slate-600"
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 sm:gap-4">
              <button
                type="button"
                onClick={() => setStudioStep("upload")}
                className={`inline-flex items-center gap-1.5 cursor-pointer ${
                  studioStep === "upload"
                    ? "text-indigo-600 font-extrabold"
                    : isTheaterView
                    ? "text-slate-400 hover:text-white"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] flex items-center justify-center">
                  1
                </span>
                Upload Material
              </button>
              <span className="opacity-40">→</span>
              <button
                type="button"
                disabled={editableItems.length === 0}
                onClick={() => editableItems.length > 0 && setStudioStep("review")}
                className={`inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer ${
                  studioStep === "review"
                    ? "text-indigo-600 font-extrabold"
                    : isTheaterView
                    ? "text-slate-400 hover:text-white"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center ${
                    studioStep === "review" || studioStep === "theater"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  2
                </span>
                Review &amp; Approve Questions ({editableItems.length})
              </button>
              <span className="opacity-40">→</span>
              <button
                type="button"
                disabled={!generatedData}
                onClick={() => generatedData && setStudioStep("theater")}
                className={`inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer ${
                  studioStep === "theater"
                    ? "text-amber-400 font-extrabold"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center ${
                    studioStep === "theater"
                      ? "bg-amber-500 text-slate-950"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  3
                </span>
                Dark Preview &amp; Publish
              </button>
            </div>
            <span className="text-[11px] opacity-75">
              Supports any subject, topic, language &amp; educational level
            </span>
          </div>
        )}

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          <datalist id="edu-level-presets">
            {EDU_EDUCATION_LEVEL_PRESETS.map((lvl) => (
              <option key={lvl} value={lvl} />
            ))}
          </datalist>

          {errorMsg && (
            <div
              className={`rounded-xl px-4 py-3 text-sm font-semibold border ${
                isTheaterView
                  ? "bg-rose-950/70 border-rose-800 text-rose-200"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              {errorMsg}
            </div>
          )}

          {/* =================================================================
              MODE 1A: FILE UPLOAD STUDIO — STEP 1 (UPLOAD & CONFIGURE)
             ================================================================= */}
          {creationMode === "file_studio" && studioStep === "upload" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Material Input & Settings */}
              <div className="lg:col-span-6 space-y-5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    1. பாடப்பகுதி உள்ளீடு (PDF / Image / Text / YouTube &amp; Facebook Video)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-xl">
                    {(
                      [
                        { id: "pdf", label: "PDF கோப்பு", icon: <FileText size={14} /> },
                        { id: "image", label: "படம் (Image)", icon: <ImageIcon size={14} /> },
                        { id: "text", label: "உரை (Text)", icon: <Layers size={14} /> },
                        { id: "video_link", label: "வீடியோ லிங்க்", icon: <Video size={14} /> },
                      ] as const
                    ).map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => {
                          setSourceType(src.id);
                          setErrorMsg("");
                          if (src.id !== sourceType) clearUploadedFile();
                        }}
                        className={`py-2.5 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                          sourceType === src.id
                            ? "bg-white text-indigo-700 shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {src.icon} {src.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Source Uploader Area */}
                {sourceType === "text" ? (
                  <div>
                    <textarea
                      rows={6}
                      value={lessonText}
                      onChange={(e) => setLessonText(e.target.value)}
                      placeholder="உங்கள் பாடப்பகுதி அல்லது பாடக் குறிப்புகளை இங்கு ஒட்டவும் (Paste lesson notes, grammar rules, science facts, or textbook passage here)..."
                      className="w-full p-4 rounded-2xl border border-slate-300 bg-slate-50 focus:bg-white text-sm leading-relaxed outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
                    />
                    <div className="mt-1.5 flex justify-between text-xs text-slate-500">
                      <span>தமிழ், ஆங்கிலம் மற்றும் சிங்களம் அனைத்திற்கும் ஆதரவு</span>
                      <span>{lessonText.trim().length} எழுத்துகள்</span>
                    </div>
                  </div>
                ) : sourceType === "video_link" ? (
                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
                        <Link2 size={14} className="text-indigo-600" />
                        YouTube அல்லது Facebook வீடியோ இணைப்பு (Video URL)
                      </label>
                      {detectedVideoPlatform && (
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg ${
                            detectedVideoPlatform === "youtube"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-blue-100 text-blue-700"
                          }`}
                        >
                          {detectedVideoPlatform === "youtube" ? "YouTube Detected" : "Facebook Detected"}
                        </span>
                      )}
                    </div>

                    <input
                      type="url"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... அல்லது https://www.facebook.com/..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        கூடுதல் வீடியோ குறிப்புகள் (Optional Video Notes — Facebook Private வீடியோக்களுக்கு உதவியாக இருக்கும்)
                      </label>
                      <textarea
                        rows={3}
                        value={videoNotes}
                        onChange={(e) => setVideoNotes(e.target.value)}
                        placeholder="விருப்பம்: வீடியோவின் முக்கியக் கருத்துகள் அல்லது பாடக் குறிப்புகளைச் சேர்க்கலாம்..."
                        className="w-full p-3 rounded-xl border border-slate-300 bg-white text-xs leading-relaxed outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
                      />
                    </div>

                    <p className="text-[11px] text-slate-600 leading-relaxed">
                      Public YouTube மற்றும் Facebook பாட வீடியோக்களைப் பகுப்பாய்வு செய்து தானாகவே வினாக்கள் உருவாக்கப்படும். வீடியோ தனிப்பட்டதாக (Private) இருந்தால், அதன் முக்கியக் குறிப்புகளை மேலே உள்ள பெட்டியில் சேர்க்கவும்.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center space-y-3">
                    {uploadedFileBase64 ? (
                      <div className="space-y-3">
                        {sourceType === "image" ? (
                          <img
                            src={uploadedFileBase64}
                            alt="Uploaded lesson"
                            className="mx-auto max-h-44 rounded-xl border border-slate-200 object-contain bg-white"
                          />
                        ) : (
                          <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                            <FileText size={28} />
                          </div>
                        )}
                        <div>
                          <div className="text-sm font-bold text-slate-900 truncate max-w-sm mx-auto">
                            {uploadedFileName}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {uploadedFileSizeKB} KB · பதிவேற்றம் தயார்
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={clearUploadedFile}
                          className="px-3.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-bold text-slate-700 cursor-pointer"
                        >
                          கோப்பை மாற்று (Remove File)
                        </button>
                      </div>
                    ) : (
                      <label className="block cursor-pointer py-4">
                        <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center mb-3">
                          <Upload size={22} />
                        </div>
                        <div className="text-sm font-bold text-slate-800">
                          {sourceType === "pdf"
                            ? "PDF கோப்பைப் பதிவேற்ற கிளிக் செய்யவும்"
                            : "பாடப்புத்தகப் படத்தை (Image) பதிவேற்ற கிளிக் செய்யவும்"}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {sourceType === "pdf"
                            ? "PDF கோப்புகள் மட்டும் (அதிகபட்சம் 10MB)"
                            : "PNG, JPG, WEBP படங்கள் (அதிகபட்சம் 8MB)"}
                        </p>
                        <input
                          type="file"
                          accept={sourceType === "pdf" ? "application/pdf,.pdf" : "image/png,image/jpeg,image/webp"}
                          onChange={handleMaterialFileChange}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                )}

                {/* Question Count Selector */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold text-slate-700">
                      2. எத்தனை வினாக்கள் வேண்டும்? (Question Count)
                    </label>
                    <span className="text-xs font-bold text-indigo-700 tabular-nums">
                      {questionCount} வினாக்கள்
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {QUESTION_PRESETS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setQuestionCount(n)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                          questionCount === n
                            ? "bg-indigo-600 text-white shadow-xs"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={3}
                      max={30}
                      value={questionCount}
                      onChange={(e) =>
                        setQuestionCount(Math.max(3, Math.min(30, Number(e.target.value) || 5)))
                      }
                      aria-label="Custom question count"
                      className="w-20 px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-center tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                {/* Universal Subject & Topic (Optional — Auto-detected from material if blank) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      பாடம் (Subject — Any Subject)
                    </label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="e.g. Science, Math, Tamil, English..."
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      பாடத் தலைப்பு (Topic / Unit)
                    </label>
                    <input
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="e.g. Fractions, Grammar, History..."
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                {/* Universal Educational Level / Grade & Duration */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      தரம் / நிலை (Level / Grade)
                    </label>
                    <input
                      type="text"
                      list="edu-level-presets"
                      value={grade}
                      onChange={(e) => setGrade(e.target.value)}
                      placeholder="Grade 06–11, O/L, A/L, Any..."
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      நேரம் (Duration mins)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={durationMin}
                      onChange={(e) => setDurationMin(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      விளையாட்டு முறை (Mode)
                    </label>
                    <select
                      value={mode}
                      onChange={(e) => setMode(e.target.value as EduGameMode)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="both">Live &amp; Scheduled</option>
                      <option value="live">Live Multiplayer Only</option>
                      <option value="scheduled">Scheduled / Individual Only</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      பார்வை (Visibility)
                    </label>
                    {role === "admin" ? (
                      <select
                        value={visibility}
                        onChange={(e) => setVisibility(e.target.value as EduGameVisibility)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="PUBLIC">PUBLIC (All Students Across Sri Lanka)</option>
                        <option value="SCHOOL">SCHOOL (Selected School)</option>
                        <option value="PAID_STUDENTS">PAID STUDENTS (Academy Portal)</option>
                      </select>
                    ) : role === "student" ? (
                      hasVerifiedSchool ? (
                        <select
                          value={visibility === "SCHOOL" ? "SCHOOL" : "PUBLIC"}
                          onChange={(e) => setVisibility(e.target.value as EduGameVisibility)}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          <option value="PUBLIC">General / Public — Sri Lanka Community</option>
                          <option value="SCHOOL">My School Only (எனது பாடசாலை மட்டும்)</option>
                        </select>
                      ) : (
                        <div className="w-full px-3 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-xs font-bold text-indigo-800">
                          General / Public — Sri Lanka Community (உடனடி விளையாட்டு &amp; பகிர்வு)
                        </div>
                      )
                    ) : (
                      <div className="space-y-1">
                        <select
                          value={visibility === "PUBLIC" ? "PUBLIC" : "SCHOOL"}
                          onChange={(e) => setVisibility(e.target.value as EduGameVisibility)}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          <option value="SCHOOL">My School Only (உடனடி வெளியீடு)</option>
                          <option value="PUBLIC">General / Public — Sri Lanka (Admin Approval Required)</option>
                        </select>
                        {visibility === "PUBLIC" && (
                          <p className="text-[11px] text-amber-700 font-medium">
                            பொது விளையாட்டுகள் நிர்வாக ஒப்புதலுக்குப் (Admin Approval) பிறகு இலங்கை மாணவர்களுக்குக் காட்டும்.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {role === "admin" && visibility === "SCHOOL" && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      பாடசாலையைத் தேர்ந்தெடுக்கவும் (Target School) *
                    </label>
                    <select
                      value={targetSchoolId}
                      onChange={(e) => setTargetSchoolId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">பாடசாலையைத் தேர்ந்தெடுக்கவும்...</option>
                      {schools.map((sch) => (
                        <option key={sch.id} value={sch.id}>
                          {sch.schoolName} ({sch.schoolCode})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    விளையாட்டுத் தலைப்பு (விருப்பம் — காலியாக விட்டால் தானாக உருவாகும்)
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="எ.கா: தரம் 10 தமிழ் இலக்கணப் பந்தயம்"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {/* Right Column: Categorized & Searchable 26-Game Style Picker */}
              <div className="lg:col-span-6 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700">
                      3. விளையாட்டு வகையைத் தேர்ந்தெடுக்கவும் (Choose Game Style)
                    </label>
                    <span className="text-[11px] font-bold text-indigo-700">
                      {GAME_STYLE_OPTIONS.length} Engines (3D + 2D)
                    </span>
                  </div>

                  {/* Search Input */}
                  <div className="relative">
                    <Search
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={styleSearch}
                      onChange={(e) => setStyleSearch(e.target.value)}
                      placeholder="Search 26 games (e.g. 3D, Football, Escape, Word, தமிழ்)..."
                      className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    {styleSearch && (
                      <button
                        type="button"
                        onClick={() => setStyleSearch("")}
                        aria-label="Clear game search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {/* Category Filter Tabs */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {GAME_STYLE_CATEGORIES.map((cat) => {
                      const catCount =
                        cat === "All"
                          ? GAME_STYLE_OPTIONS.length
                          : GAME_STYLE_OPTIONS.filter((o) => o.category === cat).length;
                      const isSel = styleCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setStyleCategory(cat)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                            isSel
                              ? "bg-indigo-600 text-white shadow-xs"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                          }`}
                        >
                          {cat} ({catCount})
                        </button>
                      );
                    })}
                  </div>

                  {/* Filtered Game Grid */}
                  {(() => {
                    const q = styleSearch.trim().toLowerCase();
                    const filtered = GAME_STYLE_OPTIONS.filter((opt) => {
                      if (styleCategory !== "All" && opt.category !== styleCategory) return false;
                      if (!q) return true;
                      return (
                        opt.nameEn.toLowerCase().includes(q) ||
                        opt.nameTa.toLowerCase().includes(q) ||
                        opt.descTa.toLowerCase().includes(q) ||
                        opt.category.toLowerCase().includes(q) ||
                        opt.renderTech.toLowerCase().includes(q)
                      );
                    });

                    if (filtered.length === 0) {
                      return (
                        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                          No matching game engine found for &ldquo;{styleSearch}&rdquo;.{" "}
                          <button
                            type="button"
                            onClick={() => {
                              setStyleSearch("");
                              setStyleCategory("All");
                            }}
                            className="text-indigo-600 font-bold underline cursor-pointer"
                          >
                            Show all {GAME_STYLE_OPTIONS.length} games
                          </button>
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[370px] overflow-y-auto pr-1">
                        {filtered.map((opt) => {
                          const active = gameStyle === opt.id;
                          const techLabel =
                            opt.renderTech === "webgl3d"
                              ? "WebGL 3D"
                              : opt.renderTech === "canvas2d"
                              ? "2D Arcade"
                              : "Classic";
                          const techClass =
                            opt.renderTech === "webgl3d"
                              ? "bg-amber-100 text-amber-800 border-amber-200"
                              : opt.renderTech === "canvas2d"
                              ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                              : "bg-slate-100 text-slate-600 border-slate-200";
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setGameStyle(opt.id)}
                              className={`text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-3 ${
                                active
                                  ? "border-indigo-600 bg-indigo-50/70 shadow-sm"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                            >
                              <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                  active ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {opt.icon}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-1.5">
                                  <div className="text-sm font-bold text-slate-900 leading-snug">
                                    {opt.nameTa}
                                  </div>
                                  <span
                                    className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md border shrink-0 ${techClass}`}
                                  >
                                    {techLabel}
                                  </span>
                                </div>
                                <div className="text-[11px] font-semibold text-indigo-700 mt-0.5">
                                  {opt.nameEn}
                                </div>
                                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                  {opt.descTa}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                {/* Generate CTA Box */}
                <div className="rounded-2xl bg-slate-950 text-white p-5 space-y-3">
                  {errorMsg && (
                    <div className="rounded-xl px-3.5 py-2.5 text-xs font-semibold bg-rose-950/90 border border-rose-700 text-rose-100 leading-relaxed">
                      {errorMsg}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                    <span>தேர்வு: {activeStyleMeta.nameTa}</span>
                    <span>{questionCount} வினாக்கள் · {grade}</span>
                  </div>
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => handleGenerateGame(false)}
                    className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 disabled:opacity-70 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
                  >
                    {generating ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        பாடப்பகுதியை ஆராய்ந்து வினாக்களை உருவாக்குகிறது...
                      </>
                    ) : (
                      <>
                        <ClipboardCheck size={18} />
                        வினாக்களை உருவாக்கி சரிபார் (Generate &amp; Review)
                      </>
                    )}
                  </button>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>வினாக்களைத் திருத்தி ஒப்புதல் அளித்த பிறகே விளையாட்டு வெளியாகும்.</span>
                    <button
                      type="button"
                      onClick={handleStartBlankManualQuestions}
                      className="text-indigo-300 hover:text-white font-bold underline whitespace-nowrap cursor-pointer"
                    >
                      Manual Q&amp;A
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              MODE 1B: FILE UPLOAD STUDIO — STEP 2 (REVIEW, EDIT & APPROVE QUESTIONS)
             ================================================================= */}
          {creationMode === "file_studio" && studioStep === "review" && (
            <QuestionReviewStudio
              title={title}
              description={description}
              subject={subject}
              topic={topic}
              educationLevel={grade}
              items={editableItems}
              compiling={switchingStyle}
              hasSourceMaterial={hasSourceMaterial}
              regenerating={generating}
              onRegenerate={() => handleGenerateGame(true)}
              onChangeMeta={(meta) => {
                if (meta.title !== undefined) setTitle(meta.title);
                if (meta.description !== undefined) setDescription(meta.description);
                if (meta.subject !== undefined) setSubject(meta.subject);
                if (meta.topic !== undefined) setTopic(meta.topic);
                if (meta.educationLevel !== undefined) setGrade(meta.educationLevel);
              }}
              onChangeItems={(nextItems) => setEditableItems(nextItems)}
              onBackToUpload={() => setStudioStep("upload")}
              onApproveAndPreview={() => compileApprovedItems(gameStyle, true)}
            />
          )}

          {/* =================================================================
              MODE 1C: FILE UPLOAD STUDIO — STEP 3 (DARK PREVIEW THEATER)
              Code is completely hidden here per user preference:
              Preview + Edit Questions + Regenerate + Direct Publish!
             ================================================================= */}
          {creationMode === "file_studio" && studioStep === "theater" && (
            <div className="space-y-4">
              {/* Top Dark Theater Info & Editable Title */}
              <div className="rounded-2xl bg-[#111827] border border-slate-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setStudioStep("review")}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600/20 border border-indigo-500/40 text-xs font-bold text-indigo-300 hover:bg-indigo-600/30 hover:text-white cursor-pointer"
                    >
                      <Edit3 size={14} /> வினாக்களைத் திருத்து (Edit Questions)
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudioStep("upload")}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                    >
                      <ArrowLeft size={14} /> Upload &amp; Settings
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    {subject && (
                      <>
                        <span className="text-emerald-400 font-semibold">{subject}</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>{grade}</span>
                    <span aria-hidden="true">·</span>
                    <span>{editableItems.length || generatedData?.items?.length || questionCount} வினாக்கள்</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-400 font-semibold">{activeStyleMeta.nameTa}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      விளையாட்டுத் தலைப்பு (Game Title)
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm font-bold outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      சுருக்க விளக்கம் (Description)
                    </label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-sm outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* Game Structure & How-To-Play Overview */}
                <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-slate-300 leading-relaxed">
                    <span className="font-bold text-amber-400">விளையாட்டு அமைப்பு: </span>
                    {howToPlay || activeStyleMeta.descTa}
                  </div>
                  {previewLog && (
                    <div className="text-[11px] font-mono text-emerald-400 shrink-0">
                      {previewLog}
                    </div>
                  )}
                </div>

                {/* Instant Game Engine Switcher Bar (switch across all 11 engines without re-uploading!) */}
                <div className="pt-2 border-t border-slate-800/80 flex items-center gap-1.5 overflow-x-auto pb-1">
                  <span className="text-[11px] font-bold text-slate-400 shrink-0 mr-1">
                    வகை மாற்று:
                  </span>
                  {GAME_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={switchingStyle || generating}
                      onClick={() => handleInstantStyleSwitch(opt.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer flex items-center gap-1.5 ${
                        gameStyle === opt.id
                          ? "bg-amber-500 text-slate-950"
                          : "bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800"
                      }`}
                    >
                      {opt.renderTech === "webgl3d" && (
                        <span className="text-[9px] font-black px-1 py-0.2 rounded bg-black/25">
                          3D
                        </span>
                      )}
                      {opt.nameTa}
                    </button>
                  ))}
                </div>
              </div>

              {/* Black Preview Screen (Dark Theater Stage) */}
              <div className="rounded-2xl bg-black border border-slate-800 p-2 sm:p-3 relative overflow-hidden">
                {(generating || switchingStyle) && (
                  <div className="absolute inset-0 z-10 bg-black/85 flex flex-col items-center justify-center gap-3 text-white">
                    <Loader2 size={32} className="animate-spin text-amber-400" />
                    <div className="text-sm font-bold">
                      {generating
                        ? "புதிய வினாக்களுடன் விளையாட்டை மீண்டும் உருவாக்குகிறது..."
                        : "விளையாட்டு அமைப்பை மாற்றுகிறது..."}
                    </div>
                  </div>
                )}

                <div key={previewKey}>
                  <SandboxedGamePlayer
                    title={title || "Game Preview"}
                    htmlCode={htmlCode}
                    cssCode={cssCode}
                    jsCode={jsCode}
                    onProgress={(p) =>
                      setPreviewLog(`Score ${p.score} · Correct ${p.correctAnswers} · ${p.progressPct}%`)
                    }
                    onFinish={(f) =>
                      setPreviewLog(`Finished: Score ${f.score} · Correct ${f.correctAnswers} · ${f.timeTakenSec}s`)
                    }
                    className="w-full h-[500px] rounded-xl bg-[#0b1120]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              MODE 2: CLASSIC MANUAL HTML / CSS / JS EDITOR (PRESERVED)
             ================================================================= */}
          {creationMode === "manual_code" &&
            (showManualPreview ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Sandboxed Game Preview — {title || "Untitled Game"}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Runs isolated with strict CSP and Tamil UTF-8 support.
                    </p>
                  </div>
                  {previewLog && (
                    <div className="text-xs font-mono text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                      {previewLog}
                    </div>
                  )}
                </div>
                <SandboxedGamePlayer
                  title={title || "Game Preview"}
                  htmlCode={htmlCode}
                  cssCode={cssCode}
                  jsCode={jsCode}
                  onProgress={(p) =>
                    setPreviewLog(
                      `Bridge Progress: Score ${p.score} · Correct ${p.correctAnswers} · ${p.progressPct}%`
                    )
                  }
                  onFinish={(f) =>
                    setPreviewLog(
                      `Bridge Finish: Final Score ${f.score} · Correct ${f.correctAnswers} · ${f.timeTakenSec}s`
                    )
                  }
                  className="w-full h-[520px]"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Column: Metadata */}
                <div className="lg:col-span-5 space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      விளையாட்டுத் தலைப்பு (Game Title) *
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="எ.கா: தமிழ் இலக்கணப் போட்டி"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      விளக்கம் (Game Description)
                    </label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="இந்த விளையாட்டைப் பற்றிய சுருக்கமான விளக்கம்..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        பாடம் (Subject — Optional)
                      </label>
                      <input
                        type="text"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        placeholder="e.g. Tamil, Science, Math"
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        தலைப்பு (Topic — Optional)
                      </label>
                      <input
                        type="text"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder="e.g. Grammar, Physics"
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        தரம் / நிலை (Level / Grade)
                      </label>
                      <input
                        type="text"
                        list="edu-level-presets"
                        value={grade}
                        onChange={(e) => setGrade(e.target.value)}
                        placeholder="Grade 06–11, O/L, A/L..."
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        நேரம் (Duration mins)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={durationMin}
                        onChange={(e) => setDurationMin(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        விளையாட்டு முறை (Mode)
                      </label>
                      <select
                        value={mode}
                        onChange={(e) => setMode(e.target.value as EduGameMode)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="both">Live &amp; Scheduled</option>
                        <option value="live">Live Multiplayer Only</option>
                        <option value="scheduled">Scheduled / Individual Only</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        பார்வை (Visibility)
                      </label>
                      {role === "admin" ? (
                        <select
                          value={visibility}
                          onChange={(e) => setVisibility(e.target.value as EduGameVisibility)}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                          <option value="PUBLIC">PUBLIC (All Students Across Sri Lanka)</option>
                          <option value="SCHOOL">SCHOOL (Selected School)</option>
                          <option value="PAID_STUDENTS">PAID STUDENTS (Academy Portal)</option>
                        </select>
                      ) : role === "student" ? (
                        hasVerifiedSchool ? (
                          <select
                            value={visibility === "SCHOOL" ? "SCHOOL" : "PUBLIC"}
                            onChange={(e) => setVisibility(e.target.value as EduGameVisibility)}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="PUBLIC">General / Public — Sri Lanka Community</option>
                            <option value="SCHOOL">My School Only (எனது பாடசாலை மட்டும்)</option>
                          </select>
                        ) : (
                          <div className="w-full px-3 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-xs font-bold text-indigo-800">
                            General / Public — Sri Lanka Community
                          </div>
                        )
                      ) : (
                        <div className="space-y-1">
                          <select
                            value={visibility === "PUBLIC" ? "PUBLIC" : "SCHOOL"}
                            onChange={(e) => setVisibility(e.target.value as EduGameVisibility)}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                          >
                            <option value="SCHOOL">My School Only (உடனடி வெளியீடு)</option>
                            <option value="PUBLIC">General / Public — Sri Lanka (Admin Approval Required)</option>
                          </select>
                          {visibility === "PUBLIC" && (
                            <p className="text-[11px] text-amber-700 font-medium">
                              பொது விளையாட்டுகள் நிர்வாக ஒப்புதலுக்குப் (Admin Approval) பிறகு இலங்கை மாணவர்களுக்குக் காட்டும்.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {role === "admin" && visibility === "SCHOOL" && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">
                        பாடசாலையைத் தேர்ந்தெடுக்கவும் (Target School) *
                      </label>
                      <select
                        value={targetSchoolId}
                        onChange={(e) => setTargetSchoolId(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="">பாடசாலையைத் தேர்ந்தெடுக்கவும்...</option>
                        {schools.map((sch) => (
                          <option key={sch.id} value={sch.id}>
                            {sch.schoolName} ({sch.schoolCode})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Thumbnail Upload */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Game Thumbnail (Optional, max 300KB)
                    </label>
                    <div className="flex items-center gap-3">
                      <label className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer">
                        <ImageIcon size={15} /> Upload Thumbnail
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleThumbnailUpload}
                          className="hidden"
                        />
                      </label>
                      {thumbnail && (
                        <div className="flex items-center gap-2">
                          <img
                            src={thumbnail}
                            alt="Thumbnail preview"
                            className="w-12 h-9 rounded-lg object-cover border border-slate-200"
                          />
                          <button
                            type="button"
                            onClick={() => setThumbnail("")}
                            className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Quick Starter Templates */}
                  <div className="pt-2 border-t border-slate-100">
                    <div className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                      <Sparkles size={14} className="text-indigo-600" /> Starter Tamil Game Templates
                    </div>
                    <div className="flex flex-col gap-2">
                      {STARTER_GAME_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => applyTemplate(tpl.id)}
                          className="text-left px-3 py-2 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                        >
                          {tpl.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right Column: HTML / CSS / JS Code Editor */}
                <div className="lg:col-span-7 flex flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                      {(["html", "css", "js"] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setCodeTab(tab)}
                          className={`px-4 py-1.5 rounded-lg text-xs font-bold uppercase transition-colors cursor-pointer ${
                            codeTab === tab
                              ? "bg-white text-indigo-700 shadow-xs"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          {tab === "js" ? "JavaScript" : tab.toUpperCase()}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] text-slate-500 font-mono">
                      Bridge: EduGameBridge.reportProgress / finishGame
                    </span>
                  </div>

                  <textarea
                    spellCheck={false}
                    value={codeTab === "html" ? htmlCode : codeTab === "css" ? cssCode : jsCode}
                    onChange={(e) => {
                      if (codeTab === "html") setHtmlCode(e.target.value);
                      else if (codeTab === "css") setCssCode(e.target.value);
                      else setJsCode(e.target.value);
                    }}
                    placeholder={
                      codeTab === "html"
                        ? "Paste your HTML game markup here..."
                        : codeTab === "css"
                        ? "Paste your CSS styles here..."
                        : "Paste your JavaScript game logic here..."
                    }
                    className="flex-1 min-h-[380px] w-full p-4 rounded-2xl bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed border border-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none resize-y"
                  />
                </div>
              </div>
            ))}
        </div>

        {/* Footer Actions */}
        <div
          className={`px-4 sm:px-6 py-4 border-t flex flex-wrap items-center justify-between gap-3 shrink-0 ${
            isTheaterView
              ? "bg-slate-950 border-slate-800"
              : "bg-slate-50 border-slate-200"
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
              isTheaterView
                ? "bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-200"
                : "bg-white border border-slate-300 hover:bg-slate-100 text-slate-700"
            }`}
          >
            Cancel
          </button>

          {isTheaterView ? (
            <div className="flex flex-wrap items-center gap-2.5">
              {hasSourceMaterial && (
                <button
                  type="button"
                  disabled={generating || saving}
                  onClick={() => handleGenerateGame(true)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer border border-slate-700"
                >
                  <RefreshCw size={15} className={generating ? "animate-spin" : ""} />
                  மீண்டும் உருவாக்கு (Regenerate)
                </button>
              )}
              <button
                type="button"
                disabled={saving || generating}
                onClick={() => handleSubmit("draft")}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save size={15} /> Save Draft
              </button>
              <button
                type="button"
                disabled={saving || generating}
                onClick={() => handleSubmit("published")}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <Send size={15} /> {saving ? "வெளியிடுகிறது..." : "Publish Game"}
              </button>
            </div>
          ) : isReviewView ? (
            <div className="text-xs text-slate-600 font-semibold">
              Review, edit, add, or delete questions above — then click &ldquo;Approve &amp; Preview&rdquo; to compile &amp; publish.
            </div>
          ) : creationMode === "manual_code" ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit("draft")}
                className="px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 disabled:opacity-60 text-slate-800 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save size={15} /> Save Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSubmit("published")}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Send size={15} /> {saving ? "Saving..." : "Publish Game"}
              </button>
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              கோப்பைப் பதிவேற்றி விளையாட்டு வகையைத் தேர்ந்தெடுத்து வினாக்களை உருவாக்கவும்
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
