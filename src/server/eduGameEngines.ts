// ============================================================================
// AGARAM DHINES EDU GAMES — 6 HANDCRAFTED INTERACTIVE HTML5 GAME ENGINES
// Compiles structured curriculum JSON into self-contained, mobile-friendly,
// Tamil-Unicode-safe HTML/CSS/JS games wired to window.EduGameBridge.
// ============================================================================

export type EduGameStyle =
  | "car_race"
  | "puzzle_match"
  | "balloon_catcher"
  | "treasure_adventure"
  | "word_scramble"
  | "timed_quiz";

export interface GeneratedGameItem {
  prompt: string;
  options: string[];
  correctIndex: number;
  matchLeft: string;
  matchRight: string;
  scrambleWord: string;
  clue: string;
  explanation: string;
}

export interface GeneratedGamePayload {
  title: string;
  description: string;
  howToPlay: string;
  grade: string;
  gameStyle: EduGameStyle;
  items: GeneratedGameItem[];
}

export interface CompiledGameOutput {
  htmlCode: string;
  cssCode: string;
  jsCode: string;
  howToPlay: string;
}

export const GAME_STYLE_DEFAULTS: Record<
  EduGameStyle,
  {
    nameEn: string;
    nameTa: string;
    defaultHowToPlay: string;
    accentColor: string;
  }
> = {
  car_race: {
    nameEn: "Car Racing Game",
    nameTa: "கார் பந்தய விளையாட்டு",
    defaultHowToPlay:
      "சரியான விடையைத் தேர்ந்தெடுத்து உங்கள் பந்தயக் காரை வேகப்படுத்தி எல்லைக்கோட்டை முதலில் அடையுங்கள்.",
    accentColor: "#f59e0b",
  },
  puzzle_match: {
    nameEn: "Puzzle & Match Game",
    nameTa: "பொருத்துக / புதிர் விளையாட்டு",
    defaultHowToPlay:
      "இடதுபுற கேள்வி அட்டையைத் தொட்டு, அதற்கான சரியான வலதுபுற விடையுடன் பொருத்திப் புள்ளிகள் பெறுங்கள்.",
    accentColor: "#8b5cf6",
  },
  balloon_catcher: {
    nameEn: "Balloon / Word Catcher",
    nameTa: "பறக்கும் விடை பிடித்தல்",
    defaultHowToPlay:
      "மேலே தோன்றும் கேள்விக்கான சரியான விடையைக் கொண்ட பறக்கும் பலூனைத் தொட்டு உடைத்து புள்ளிகள் வெல்லுங்கள்.",
    accentColor: "#06b6d4",
  },
  treasure_adventure: {
    nameEn: "Treasure Adventure",
    nameTa: "புதையல் தேடும் சாகசம்",
    defaultHowToPlay:
      "ஒவ்வொரு தீவுக் கேள்விக்கும் சரியாக விடையளித்துப் பூட்டிய புதையல் பெட்டிகளைத் திறந்து தங்க நாணயங்களைச் சேகரியுங்கள்.",
    accentColor: "#eab308",
  },
  word_scramble: {
    nameEn: "Word Scramble",
    nameTa: "சொல் ஒழுங்கமைப்பு விளையாட்டு",
    defaultHowToPlay:
      "குறிப்பைப் படித்து, கலைந்துள்ள எழுத்து அட்டைகளைச் சரியான வரிசையில் தொட்டு முழுச் சொல்லை உருவாக்குங்கள்.",
    accentColor: "#ec4899",
  },
  timed_quiz: {
    nameEn: "Timed Quiz Arena",
    nameTa: "நேர வினாடி வினா",
    defaultHowToPlay:
      "நேரம் முடிவதற்குள் சரியான விடையைத் தேர்ந்தெடுத்துத் தொடர் வெற்றிப் புள்ளிகளை (Streak Bonus) பெறுங்கள்.",
    accentColor: "#10b981",
  },
};

const safeJsonEmbed = (obj: unknown): string =>
  JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

// Shared Web Audio FX + EduGameBridge safe helper injected into every engine JS
const SHARED_ENGINE_UTILS_JS = `
var SOUND_ON = true;
var audioCtx = null;
function playTone(freq, dur, type, vol) {
  if (!SOUND_ON) return;
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    var osc = audioCtx.createOscillator();
    var gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(vol || 0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (dur || 0.18));
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + (dur || 0.18));
  } catch (e) {}
}
function sfxCorrect() {
  playTone(523.25, 0.12, 'triangle', 0.14);
  setTimeout(function(){ playTone(659.25, 0.14, 'triangle', 0.14); }, 85);
  setTimeout(function(){ playTone(783.99, 0.22, 'triangle', 0.15); }, 170);
}
function sfxWrong() {
  playTone(240, 0.16, 'sawtooth', 0.09);
  setTimeout(function(){ playTone(185, 0.22, 'sawtooth', 0.09); }, 120);
}
function sfxPop() {
  playTone(620, 0.07, 'sine', 0.16);
  setTimeout(function(){ playTone(920, 0.12, 'triangle', 0.14); }, 55);
}
function sfxWin() {
  [523, 659, 784, 1046].forEach(function(f, i) {
    setTimeout(function(){ playTone(f, 0.24, 'triangle', 0.15); }, i * 110);
  });
}
function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function reportBridgeProgress(score, correct, incorrect, pct) {
  try {
    if (window.EduGameBridge && typeof window.EduGameBridge.reportProgress === 'function') {
      window.EduGameBridge.reportProgress({
        score: score,
        correctAnswers: correct,
        incorrectAnswers: incorrect,
        progressPct: Math.max(0, Math.min(100, Math.round(pct)))
      });
    }
  } catch (e) {}
}
function reportBridgeFinish(score, correct, incorrect, startMs) {
  try {
    var sec = Math.max(1, Math.round((Date.now() - startMs) / 1000));
    if (window.EduGameBridge && typeof window.EduGameBridge.finishGame === 'function') {
      window.EduGameBridge.finishGame({
        score: score,
        correctAnswers: correct,
        incorrectAnswers: incorrect,
        timeTakenSec: sec
      });
    }
  } catch (e) {}
}
`;

// Shared dark arcade base CSS for crisp Tamil readability & touch responsiveness
const SHARED_BASE_CSS = `
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
html, body {
  margin: 0; padding: 0; width: 100%; min-height: 100%;
  font-family: 'Noto Sans Tamil', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
  background: #0b1120; color: #f8fafc;
}
.game-shell {
  max-width: 780px; margin: 0 auto; padding: 14px; min-height: 100vh;
  display: flex; flex-direction: column; gap: 12px;
}
.hud {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  background: #111827; border: 1px solid #1f2937; border-radius: 14px;
  padding: 10px 14px; flex-wrap: wrap;
}
.hud-title { font-size: 14px; font-weight: 800; color: #f8fafc; }
.hud-stats { display: flex; align-items: center; gap: 14px; font-size: 13px; font-weight: 700; color: #cbd5e1; }
.hud-score { color: #fbbf24; }
.mute-btn {
  background: #1e293b; color: #e2e8f0; border: 1px solid #334155;
  border-radius: 10px; padding: 6px 10px; font-size: 12px; font-weight: 700; cursor: pointer;
}
.card-panel {
  background: #111827; border: 1px solid #1e293b; border-radius: 18px;
  padding: 20px; box-shadow: 0 12px 30px rgba(0,0,0,0.35);
}
.primary-btn {
  background: linear-gradient(135deg, #4f46e5, #6366f1); color: #fff; border: none;
  border-radius: 12px; padding: 13px 24px; font-size: 15px; font-weight: 800;
  cursor: pointer; min-height: 46px; transition: transform .15s, opacity .15s;
}
.primary-btn:hover { opacity: 0.95; }
.primary-btn:active { transform: scale(0.98); }
.opt-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
@media (max-width: 540px) { .opt-grid { grid-template-columns: 1fr; } }
.opt-btn {
  background: #1e293b; color: #f8fafc; border: 2px solid #334155; border-radius: 14px;
  padding: 13px 14px; font-size: 15px; font-weight: 700; text-align: left;
  cursor: pointer; min-height: 50px; transition: all .15s; line-height: 1.4;
}
.opt-btn:hover:not(:disabled) { border-color: #818cf8; background: #26334d; }
.opt-btn.correct { background: #064e3b; border-color: #10b981; color: #ecfdf5; }
.opt-btn.wrong { background: #7f1d1d; border-color: #ef4444; color: #fef2f2; }
.feedback-bar {
  margin-top: 10px; padding: 10px 14px; border-radius: 12px; font-size: 13px;
  font-weight: 600; line-height: 1.5; min-height: 42px; display: flex; align-items: center;
}
.feedback-ok { background: rgba(16,185,129,0.16); border: 1px solid rgba(16,185,129,0.45); color: #a7f3d0; }
.feedback-err { background: rgba(239,68,68,0.16); border: 1px solid rgba(239,68,68,0.45); color: #fecaca; }
.center-screen {
  text-align: center; display: flex; flex-direction: column; align-items: center;
  justify-content: center; gap: 14px; padding: 28px 18px;
}
.trophy-num { font-size: 42px; font-weight: 900; color: #fbbf24; }
.summary-row { display: flex; gap: 16px; justify-content: center; flex-wrap: wrap; font-size: 14px; color: #cbd5e1; }
@keyframes shake {
  0%,100% { transform: translateX(0); }
  25% { transform: translateX(-6px); }
  75% { transform: translateX(6px); }
}
.shake { animation: shake 0.28s ease-in-out; }
`;

// ============================================================================
// 1. CAR RACING GAME ENGINE
// ============================================================================
function buildCarRaceEngine(payload: GeneratedGamePayload): CompiledGameOutput {
  const htmlCode = `<div class="game-shell" id="app"></div>`;
  const cssCode = `${SHARED_BASE_CSS}
.track-wrap {
  background: linear-gradient(180deg, #1e293b 0%, #0f172a 100%);
  border: 1px solid #334155; border-radius: 16px; padding: 14px 16px; position: relative; overflow: hidden;
}
.road-lane {
  position: relative; height: 54px; background: #182234; border-radius: 10px;
  border: 1px solid #334155; margin-bottom: 10px; display: flex; align-items: center; overflow: hidden;
}
.road-lane:last-child { margin-bottom: 0; }
.lane-dashes {
  position: absolute; inset: 0;
  background: repeating-linear-gradient(90deg, transparent 0 26px, rgba(255,255,255,0.14) 26px 46px);
  height: 3px; top: 50%; transform: translateY(-50%);
}
.finish-line {
  position: absolute; right: 14px; top: 0; bottom: 0; width: 10px;
  background: repeating-linear-gradient(180deg, #fff 0 6px, #0f172a 6px 12px); opacity: 0.85;
}
.car-sprite {
  position: absolute; left: 10px; transition: left 0.45s cubic-bezier(.22,1,.36,1);
  display: flex; align-items: center; gap: 6px; z-index: 2;
}
.car-tag { font-size: 11px; font-weight: 800; color: #e2e8f0; background: rgba(15,23,42,0.85); padding: 2px 6px; border-radius: 6px; }
.turbo-flame { width: 14px; height: 10px; border-radius: 50%; background: #f97316; box-shadow: 0 0 12px #fbbf24; opacity: 0; transition: opacity .2s; }
.car-sprite.boost .turbo-flame { opacity: 1; }
.q-box { font-size: 18px; font-weight: 800; color: #fff; line-height: 1.5; margin-bottom: 14px; }
.q-meta { font-size: 12px; color: #94a3b8; font-weight: 700; margin-bottom: 6px; }
`;

  const jsCode = `
var DATA = ${safeJsonEmbed(payload)};
${SHARED_ENGINE_UTILS_JS}
var state = 'TITLE', idx = 0, score = 0, correct = 0, wrong = 0, rivalStep = 0, startMs = 0, locked = false, feedback = null, boosting = false;

function carSvg(color, accent) {
  return '<svg width="56" height="28" viewBox="0 0 56 28" fill="none">' +
    '<rect x="4" y="10" width="46" height="12" rx="6" fill="' + color + '"/>' +
    '<path d="M14 10L20 3H36L42 10H14Z" fill="' + accent + '"/>' +
    '<circle cx="15" cy="22" r="5" fill="#0f172a" stroke="#e2e8f0" stroke-width="2"/>' +
    '<circle cx="41" cy="22" r="5" fill="#0f172a" stroke="#e2e8f0" stroke-width="2"/>' +
    '<rect x="46" y="13" width="5" height="4" rx="2" fill="#fef08a"/>' +
  '</svg>';
}

function render() {
  var app = document.getElementById('app');
  var total = DATA.items.length;
  var hud = '<div class="hud">' +
    '<div class="hud-title">' + escHtml(DATA.title) + '</div>' +
    '<div class="hud-stats">' +
      '<span>' + escHtml(DATA.grade) + '</span>' +
      '<span>Q ' + Math.min(idx + 1, total) + '/' + total + '</span>' +
      '<span class="hud-score">Score: ' + score + '</span>' +
      '<button class="mute-btn" id="muteBtn">' + (SOUND_ON ? 'Sound On' : 'Muted') + '</button>' +
    '</div></div>';

  if (state === 'TITLE') {
    app.innerHTML = hud + '<div class="card-panel center-screen">' +
      '<div style="transform:scale(1.45);margin:8px 0">' + carSvg('#f59e0b', '#fde68a') + '</div>' +
      '<h2 style="margin:0;font-size:22px;font-weight:900;">' + escHtml(DATA.title) + '</h2>' +
      '<p style="margin:0;color:#cbd5e1;max-width:520px;line-height:1.6;font-size:14px;">' + escHtml(DATA.howToPlay) + '</p>' +
      '<div class="summary-row"><span>' + total + ' Questions</span><span>•</span><span>Turbo Boost on Correct Answer</span></div>' +
      '<button class="primary-btn" id="startBtn">பந்தயத்தைத் தொடங்கு (Start Race)</button>' +
    '</div>';
    document.getElementById('startBtn').onclick = function() {
      state = 'PLAY'; idx = 0; score = 0; correct = 0; wrong = 0; rivalStep = 0; startMs = Date.now(); locked = false; feedback = null;
      sfxCorrect(); render();
    };
  } else if (state === 'END') {
    var won = correct >= Math.ceil(total * 0.5);
    app.innerHTML = hud + '<div class="card-panel center-screen">' +
      '<div class="trophy-num">' + score + ' pts</div>' +
      '<h2 style="margin:0;font-size:22px;">' + (won ? 'வெற்றி! பந்தயம் முடிந்தது!' : 'பந்தயம் முடிந்தது! மீண்டும் முயற்சிக்கவும்') + '</h2>' +
      '<div class="summary-row"><span>Correct: ' + correct + '/' + total + '</span><span>•</span><span>Wrong: ' + wrong + '</span></div>' +
      '<button class="primary-btn" id="replayBtn">மீண்டும் விளையாடு (Play Again)</button>' +
    '</div>';
    document.getElementById('replayBtn').onclick = function() {
      state = 'PLAY'; idx = 0; score = 0; correct = 0; wrong = 0; rivalStep = 0; startMs = Date.now(); locked = false; feedback = null;
      render();
    };
  } else {
    var item = DATA.items[idx];
    var playerPct = Math.min(82, Math.round((correct / Math.max(1, total)) * 80) + 2);
    var rivalPct = Math.min(82, Math.round((rivalStep / Math.max(1, total)) * 80) + 2);
    var optsHtml = item.options.map(function(opt, i) {
      var cls = 'opt-btn';
      if (locked) {
        if (i === item.correctIndex) cls += ' correct';
        else if (feedback && feedback.picked === i) cls += ' wrong';
      }
      return '<button class="' + cls + '" data-idx="' + i + '" ' + (locked ? 'disabled' : '') + '>' +
        '<span style="color:#94a3b8;margin-right:8px;">' + String.fromCharCode(65 + i) + '.</span>' + escHtml(opt) +
      '</button>';
    }).join('');

    app.innerHTML = hud +
      '<div class="track-wrap">' +
        '<div class="road-lane">' +
          '<div class="lane-dashes"></div><div class="finish-line"></div>' +
          '<div class="car-sprite ' + (boosting ? 'boost' : '') + '" style="left:' + playerPct + '%;">' +
            '<div class="turbo-flame"></div>' + carSvg('#f59e0b', '#fef08a') + '<span class="car-tag">நீங்கள்</span>' +
          '</div>' +
        '</div>' +
        '<div class="road-lane">' +
          '<div class="lane-dashes"></div><div class="finish-line"></div>' +
          '<div class="car-sprite" style="left:' + rivalPct + '%;">' +
            carSvg('#38bdf8', '#bae6fd') + '<span class="car-tag">போட்டி கார்</span>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="card-panel ' + (feedback && !feedback.ok ? 'shake' : '') + '">' +
        '<div class="q-meta">கேள்வி ' + (idx + 1) + ' / ' + total + '</div>' +
        '<div class="q-box">' + escHtml(item.prompt) + '</div>' +
        '<div class="opt-grid">' + optsHtml + '</div>' +
        (feedback ? '<div class="feedback-bar ' + (feedback.ok ? 'feedback-ok' : 'feedback-err') + '">' + escHtml(feedback.msg) + '</div>' : '') +
      '</div>';

    var btns = app.querySelectorAll('.opt-btn');
    btns.forEach(function(b) {
      b.onclick = function() {
        if (locked) return;
        var picked = Number(b.getAttribute('data-idx'));
        locked = true;
        var isOk = picked === item.correctIndex;
        if (isOk) {
          correct++; score += 100; boosting = true; sfxCorrect();
          feedback = { ok: true, picked: picked, msg: 'Turbo Boost! ' + (item.explanation || 'சரியான விடை!') };
        } else {
          wrong++; rivalStep += 1.15; boosting = false; sfxWrong();
          feedback = { ok: false, picked: picked, msg: 'சரியான விடை: ' + item.options[item.correctIndex] + (item.explanation ? ' — ' + item.explanation : '') };
        }
        rivalStep += 0.5;
        reportBridgeProgress(score, correct, wrong, ((idx + 1) / total) * 100);
        render();
        setTimeout(function() {
          boosting = false;
          if (idx + 1 >= total) {
            state = 'END'; sfxWin();
            reportBridgeFinish(score, correct, wrong, startMs);
          } else {
            idx++; locked = false; feedback = null;
          }
          render();
        }, 1250);
      };
    });
  }
  var mb = document.getElementById('muteBtn');
  if (mb) mb.onclick = function() { SOUND_ON = !SOUND_ON; render(); };
}
render();
`;
  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: payload.howToPlay || GAME_STYLE_DEFAULTS.car_race.defaultHowToPlay,
  };
}

// ============================================================================
// 2. PUZZLE & MATCH GAME ENGINE
// ============================================================================
function buildPuzzleMatchEngine(payload: GeneratedGamePayload): CompiledGameOutput {
  const htmlCode = `<div class="game-shell" id="app"></div>`;
  const cssCode = `${SHARED_BASE_CSS}
.match-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 520px) { .match-cols { grid-template-columns: 1fr; } }
.col-head { font-size: 12px; font-weight: 800; color: #94a3b8; text-transform: uppercase; margin-bottom: 8px; }
.tile-list { display: flex; flex-direction: column; gap: 9px; }
.match-tile {
  background: #1e293b; border: 2px solid #334155; color: #f8fafc; border-radius: 13px;
  padding: 12px 14px; font-size: 14px; font-weight: 700; text-align: left; cursor: pointer;
  min-height: 48px; line-height: 1.4; transition: all .15s;
}
.match-tile:hover:not(:disabled) { border-color: #a78bfa; background: #27344f; }
.match-tile.selected { border-color: #f59e0b; background: rgba(245,158,11,0.16); color: #fef3c7; }
.match-tile.matched { border-color: #10b981; background: rgba(16,185,129,0.16); color: #6ee7b7; opacity: 0.7; cursor: default; }
.match-tile.bad { border-color: #ef4444; background: rgba(239,68,68,0.2); }
`;

  const jsCode = `
var DATA = ${safeJsonEmbed(payload)};
${SHARED_ENGINE_UTILS_JS}
var PAIRS_PER_ROUND = 5;
var pairs = DATA.items.map(function(it, i) {
  return {
    id: i,
    left: (it.matchLeft && it.matchLeft.trim()) ? it.matchLeft.trim() : it.prompt,
    right: (it.matchRight && it.matchRight.trim()) ? it.matchRight.trim() : (it.options[it.correctIndex] || it.options[0] || '')
  };
});
var state = 'TITLE', round = 0, score = 0, correct = 0, wrong = 0, startMs = 0;
var selectedLeft = null, matchedIds = {}, badPair = null, rightShuffled = [];

function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
function setupRound(r) {
  round = r;
  selectedLeft = null;
  matchedIds = {};
  badPair = null;
  var slice = pairs.slice(r * PAIRS_PER_ROUND, (r + 1) * PAIRS_PER_ROUND);
  rightShuffled = shuffle(slice);
}

function render() {
  var app = document.getElementById('app');
  var total = pairs.length;
  var totalRounds = Math.max(1, Math.ceil(total / PAIRS_PER_ROUND));
  var hud = '<div class="hud">' +
    '<div class="hud-title">' + escHtml(DATA.title) + '</div>' +
    '<div class="hud-stats">' +
      '<span>Round ' + Math.min(round + 1, totalRounds) + '/' + totalRounds + '</span>' +
      '<span>Matched: ' + correct + '/' + total + '</span>' +
      '<span class="hud-score">Score: ' + score + '</span>' +
      '<button class="mute-btn" id="muteBtn">' + (SOUND_ON ? 'Sound On' : 'Muted') + '</button>' +
    '</div></div>';

  if (state === 'TITLE') {
    app.innerHTML = hud + '<div class="card-panel center-screen">' +
      '<h2 style="margin:0;font-size:22px;font-weight:900;">' + escHtml(DATA.title) + '</h2>' +
      '<p style="margin:0;color:#cbd5e1;max-width:520px;line-height:1.6;font-size:14px;">' + escHtml(DATA.howToPlay) + '</p>' +
      '<div class="summary-row"><span>' + total + ' Matching Pairs</span><span>•</span><span>' + totalRounds + ' Board(s)</span></div>' +
      '<button class="primary-btn" id="startBtn">புதிரைத் தொடங்கு (Start Puzzle)</button>' +
    '</div>';
    document.getElementById('startBtn').onclick = function() {
      state = 'PLAY'; score = 0; correct = 0; wrong = 0; startMs = Date.now();
      setupRound(0); sfxCorrect(); render();
    };
  } else if (state === 'END') {
    app.innerHTML = hud + '<div class="card-panel center-screen">' +
      '<div class="trophy-num">' + score + ' pts</div>' +
      '<h2 style="margin:0;font-size:22px;">அனைத்து புதிர்களும் பொருத்தப்பட்டன!</h2>' +
      '<div class="summary-row"><span>Matched: ' + correct + '/' + total + '</span><span>•</span><span>Mistakes: ' + wrong + '</span></div>' +
      '<button class="primary-btn" id="replayBtn">மீண்டும் விளையாடு (Play Again)</button>' +
    '</div>';
    document.getElementById('replayBtn').onclick = function() {
      state = 'PLAY'; score = 0; correct = 0; wrong = 0; startMs = Date.now();
      setupRound(0); render();
    };
  } else {
    var slice = pairs.slice(round * PAIRS_PER_ROUND, (round + 1) * PAIRS_PER_ROUND);
    var leftHtml = slice.map(function(p) {
      var cls = 'match-tile';
      if (matchedIds[p.id]) cls += ' matched';
      else if (badPair && badPair.left === p.id) cls += ' bad shake';
      else if (selectedLeft === p.id) cls += ' selected';
      return '<button class="' + cls + '" data-left="' + p.id + '" ' + (matchedIds[p.id] ? 'disabled' : '') + '>' + escHtml(p.left) + '</button>';
    }).join('');

    var rightHtml = rightShuffled.map(function(p) {
      var cls = 'match-tile';
      if (matchedIds[p.id]) cls += ' matched';
      else if (badPair && badPair.right === p.id) cls += ' bad shake';
      return '<button class="' + cls + '" data-right="' + p.id + '" ' + (matchedIds[p.id] ? 'disabled' : '') + '>' + escHtml(p.right) + '</button>';
    }).join('');

    app.innerHTML = hud + '<div class="card-panel">' +
      '<div class="match-cols">' +
        '<div><div class="col-head">கேள்வி / கருத்து (Select Left)</div><div class="tile-list">' + leftHtml + '</div></div>' +
        '<div><div class="col-head">பொருத்தமான விடை (Match Right)</div><div class="tile-list">' + rightHtml + '</div></div>' +
      '</div>' +
    '</div>';

    app.querySelectorAll('[data-left]').forEach(function(btn) {
      btn.onclick = function() {
        selectedLeft = Number(btn.getAttribute('data-left'));
        badPair = null;
        render();
      };
    });
    app.querySelectorAll('[data-right]').forEach(function(btn) {
      btn.onclick = function() {
        if (selectedLeft === null) return;
        var rId = Number(btn.getAttribute('data-right'));
        if (rId === selectedLeft) {
          matchedIds[rId] = true;
          selectedLeft = null;
          correct++; score += 100;
          sfxCorrect();
          reportBridgeProgress(score, correct, wrong, (correct / total) * 100);
          var doneThisRound = slice.every(function(p) { return matchedIds[p.id]; });
          render();
          if (doneThisRound) {
            setTimeout(function() {
              if ((round + 1) * PAIRS_PER_ROUND >= total) {
                state = 'END'; sfxWin();
                reportBridgeFinish(score, correct, wrong, startMs);
              } else {
                setupRound(round + 1);
              }
              render();
            }, 650);
          }
        } else {
          wrong++;
          badPair = { left: selectedLeft, right: rId };
          sfxWrong();
          reportBridgeProgress(score, correct, wrong, (correct / total) * 100);
          render();
          setTimeout(function() { badPair = null; selectedLeft = null; render(); }, 650);
        }
      };
    });
  }
  var mb = document.getElementById('muteBtn');
  if (mb) mb.onclick = function() { SOUND_ON = !SOUND_ON; render(); };
}
render();
`;
  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: payload.howToPlay || GAME_STYLE_DEFAULTS.puzzle_match.defaultHowToPlay,
  };
}

// ============================================================================
// 3. BALLOON / WORD CATCHER ENGINE
// ============================================================================
function buildBalloonCatcherEngine(payload: GeneratedGamePayload): CompiledGameOutput {
  const htmlCode = `<div class="game-shell" id="app"></div>`;
  const cssCode = `${SHARED_BASE_CSS}
.sky-stage {
  background: radial-gradient(circle at 50% 15%, #1e3a5f 0%, #0b1426 85%);
  border: 1px solid #1e3a5f; border-radius: 18px; padding: 18px 14px 22px;
  min-height: 310px; display: flex; flex-direction: column; justify-content: space-between; gap: 16px;
}
.sky-q {
  background: rgba(15,23,42,0.82); border: 1px solid rgba(148,163,184,0.28);
  border-radius: 14px; padding: 14px 16px; text-align: center; font-size: 17px; font-weight: 800; line-height: 1.5;
}
.balloon-grid {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px;
  align-items: center; justify-items: center; padding: 10px 4px;
}
@media (max-width: 480px) { .balloon-grid { grid-template-columns: 1fr; } }
@keyframes floatBob {
  0%, 100% { transform: translateY(0px); }
  50% { transform: translateY(-11px); }
}
.balloon-btn {
  width: 100%; max-width: 280px; min-height: 76px; border: 2px solid rgba(255,255,255,0.35);
  border-radius: 999px; color: #fff; font-size: 15px; font-weight: 800; padding: 14px 18px;
  cursor: pointer; position: relative; box-shadow: inset -8px -10px 18px rgba(0,0,0,0.22), 0 10px 22px rgba(0,0,0,0.3);
  animation: floatBob 2.6s ease-in-out infinite; transition: transform .18s, opacity .25s;
  line-height: 1.35;
}
.balloon-btn:nth-child(2) { animation-delay: 0.45s; }
.balloon-btn:nth-child(3) { animation-delay: 0.9s; }
.balloon-btn:nth-child(4) { animation-delay: 1.35s; }
.balloon-btn:hover:not(:disabled) { transform: scale(1.04); }
.balloon-btn.popped { transform: scale(1.25); opacity: 0; }
.balloon-btn.missed { opacity: 0.45; border-color: #ef4444; }
.b-c0 { background: linear-gradient(135deg, #0ea5e9, #0284c7); }
.b-c1 { background: linear-gradient(135deg, #ec4899, #be185d); }
.b-c2 { background: linear-gradient(135deg, #8b5cf6, #6d28d9); }
.b-c3 { background: linear-gradient(135deg, #f59e0b, #d97706); }
`;

  const jsCode = `
var DATA = ${safeJsonEmbed(payload)};
${SHARED_ENGINE_UTILS_JS}
var state = 'TITLE', idx = 0, score = 0, correct = 0, wrong = 0, startMs = 0, locked = false, poppedIdx = -1, feedback = null;

function render() {
  var app = document.getElementById('app');
  var total = DATA.items.length;
  var hud = '<div class="hud">' +
    '<div class="hud-title">' + escHtml(DATA.title) + '</div>' +
    '<div class="hud-stats">' +
      '<span>Balloon ' + Math.min(idx + 1, total) + '/' + total + '</span>' +
      '<span class="hud-score">Score: ' + score + '</span>' +
      '<button class="mute-btn" id="muteBtn">' + (SOUND_ON ? 'Sound On' : 'Muted') + '</button>' +
    '</div></div>';

  if (state === 'TITLE') {
    app.innerHTML = hud + '<div class="card-panel center-screen">' +
      '<h2 style="margin:0;font-size:22px;font-weight:900;">' + escHtml(DATA.title) + '</h2>' +
      '<p style="margin:0;color:#cbd5e1;max-width:520px;line-height:1.6;font-size:14px;">' + escHtml(DATA.howToPlay) + '</p>' +
      '<button class="primary-btn" id="startBtn">விளையாட்டைத் தொடங்கு (Start Catching)</button>' +
    '</div>';
    document.getElementById('startBtn').onclick = function() {
      state = 'PLAY'; idx = 0; score = 0; correct = 0; wrong = 0; startMs = Date.now(); locked = false; poppedIdx = -1; feedback = null;
      sfxPop(); render();
    };
  } else if (state === 'END') {
    app.innerHTML = hud + '<div class="card-panel center-screen">' +
      '<div class="trophy-num">' + score + ' pts</div>' +
      '<h2 style="margin:0;font-size:22px;">அனைத்து பலூன்களும் முடிந்தன!</h2>' +
      '<div class="summary-row"><span>Popped Right: ' + correct + '/' + total + '</span><span>•</span><span>Missed: ' + wrong + '</span></div>' +
      '<button class="primary-btn" id="replayBtn">மீண்டும் விளையாடு (Play Again)</button>' +
    '</div>';
    document.getElementById('replayBtn').onclick = function() {
      state = 'PLAY'; idx = 0; score = 0; correct = 0; wrong = 0; startMs = Date.now(); locked = false; poppedIdx = -1; feedback = null;
      render();
    };
  } else {
    var item = DATA.items[idx];
    var balloons = item.options.map(function(opt, i) {
      var cls = 'balloon-btn b-c' + (i % 4);
      if (poppedIdx === i && feedback && feedback.ok) cls += ' popped';
      else if (locked && i !== item.correctIndex) cls += ' missed';
      return '<button class="' + cls + '" data-b="' + i + '" ' + (locked ? 'disabled' : '') + '>' + escHtml(opt) + '</button>';
    }).join('');

    app.innerHTML = hud + '<div class="sky-stage">' +
      '<div class="sky-q">' + escHtml(item.prompt) + '</div>' +
      '<div class="balloon-grid">' + balloons + '</div>' +
      (feedback ? '<div class="feedback-bar ' + (feedback.ok ? 'feedback-ok' : 'feedback-err') + '">' + escHtml(feedback.msg) + '</div>' : '<div style="text-align:center;font-size:12px;color:#94a3b8;">சரியான பலூனைத் தொட்டு உடைக்கவும்</div>') +
    '</div>';

    app.querySelectorAll('[data-b]').forEach(function(btn) {
      btn.onclick = function() {
        if (locked) return;
        var picked = Number(btn.getAttribute('data-b'));
        locked = true; poppedIdx = picked;
        if (picked === item.correctIndex) {
          correct++; score += 100; sfxPop();
          feedback = { ok: true, msg: 'சரியான பலூன்! +100 புள்ளிகள் ' + (item.explanation ? '— ' + item.explanation : '') };
        } else {
          wrong++; sfxWrong();
          feedback = { ok: false, msg: 'தவறான பலூன்! சரியான விடை: ' + item.options[item.correctIndex] };
        }
        reportBridgeProgress(score, correct, wrong, ((idx + 1) / total) * 100);
        render();
        setTimeout(function() {
          if (idx + 1 >= total) {
            state = 'END'; sfxWin();
            reportBridgeFinish(score, correct, wrong, startMs);
          } else {
            idx++; locked = false; poppedIdx = -1; feedback = null;
          }
          render();
        }, 1150);
      };
    });
  }
  var mb = document.getElementById('muteBtn');
  if (mb) mb.onclick = function() { SOUND_ON = !SOUND_ON; render(); };
}
render();
`;
  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: payload.howToPlay || GAME_STYLE_DEFAULTS.balloon_catcher.defaultHowToPlay,
  };
}

// ============================================================================
// 4. TREASURE ADVENTURE ENGINE
// ============================================================================
function buildTreasureAdventureEngine(payload: GeneratedGamePayload): CompiledGameOutput {
  const htmlCode = `<div class="game-shell" id="app"></div>`;
  const cssCode = `${SHARED_BASE_CSS}
.quest-map {
  background: linear-gradient(135deg, #132a1e 0%, #0f172a 100%);
  border: 1px solid #1e402f; border-radius: 16px; padding: 14px;
}
.map-nodes {
  display: flex; align-items: center; gap: 8px; overflow-x: auto; padding: 6px 2px;
}
.map-node {
  min-width: 44px; height: 44px; border-radius: 12px; display: flex; align-items: center;
  justify-content: center; font-size: 13px; font-weight: 900; border: 2px solid #334155;
  background: #1e293b; color: #94a3b8; flex-shrink: 0; transition: all .25s;
}
.map-node.current { border-color: #fbbf24; background: rgba(251,191,36,0.2); color: #fef08a; transform: scale(1.08); }
.map-node.opened { border-color: #10b981; background: #065f46; color: #fde68a; }
.map-node.failed { border-color: #ef4444; background: #7f1d1d; color: #fecaca; }
.q-box { font-size: 18px; font-weight: 800; color: #fff; line-height: 1.5; margin-bottom: 14px; }
`;

  const jsCode = `
var DATA = ${safeJsonEmbed(payload)};
${SHARED_ENGINE_UTILS_JS}
var state = 'TITLE', idx = 0, score = 0, correct = 0, wrong = 0, coins = 0, startMs = 0, locked = false, feedback = null, outcomes = [];

function render() {
  var app = document.getElementById('app');
  var total = DATA.items.length;
  var hud = '<div class="hud">' +
    '<div class="hud-title">' + escHtml(DATA.title) + '</div>' +
    '<div class="hud-stats">' +
      '<span>Island ' + Math.min(idx + 1, total) + '/' + total + '</span>' +
      '<span class="hud-score">Gold: ' + coins + '</span>' +
      '<button class="mute-btn" id="muteBtn">' + (SOUND_ON ? 'Sound On' : 'Muted') + '</button>' +
    '</div></div>';

  if (state === 'TITLE') {
    app.innerHTML = hud + '<div class="card-panel center-screen">' +
      '<h2 style="margin:0;font-size:22px;font-weight:900;">' + escHtml(DATA.title) + '</h2>' +
      '<p style="margin:0;color:#cbd5e1;max-width:520px;line-height:1.6;font-size:14px;">' + escHtml(DATA.howToPlay) + '</p>' +
      '<div class="summary-row"><span>' + total + ' Treasure Chests to Unlock</span></div>' +
      '<button class="primary-btn" id="startBtn">புதையல் பயணத்தைத் தொடங்கு (Start Quest)</button>' +
    '</div>';
    document.getElementById('startBtn').onclick = function() {
      state = 'PLAY'; idx = 0; score = 0; correct = 0; wrong = 0; coins = 0; outcomes = []; startMs = Date.now(); locked = false; feedback = null;
      sfxCorrect(); render();
    };
  } else if (state === 'END') {
    app.innerHTML = hud + '<div class="card-panel center-screen">' +
      '<div class="trophy-num">' + coins + ' Gold</div>' +
      '<h2 style="margin:0;font-size:22px;">புதையல் வேட்டை நிறைவடைந்தது!</h2>' +
      '<div class="summary-row"><span>Chests Unlocked: ' + correct + '/' + total + '</span><span>•</span><span>Score: ' + score + '</span></div>' +
      '<button class="primary-btn" id="replayBtn">மீண்டும் விளையாடு (Play Again)</button>' +
    '</div>';
    document.getElementById('replayBtn').onclick = function() {
      state = 'PLAY'; idx = 0; score = 0; correct = 0; wrong = 0; coins = 0; outcomes = []; startMs = Date.now(); locked = false; feedback = null;
      render();
    };
  } else {
    var item = DATA.items[idx];
    var mapHtml = DATA.items.map(function(_, i) {
      var cls = 'map-node';
      var label = String(i + 1);
      if (outcomes[i] === 'ok') { cls += ' opened'; label = '★'; }
      else if (outcomes[i] === 'err') { cls += ' failed'; label = '✕'; }
      else if (i === idx) { cls += ' current'; }
      return '<div class="' + cls + '">' + label + '</div>';
    }).join('');

    var optsHtml = item.options.map(function(opt, i) {
      var cls = 'opt-btn';
      if (locked) {
        if (i === item.correctIndex) cls += ' correct';
        else if (feedback && feedback.picked === i) cls += ' wrong';
      }
      return '<button class="' + cls + '" data-idx="' + i + '" ' + (locked ? 'disabled' : '') + '>' + escHtml(opt) + '</button>';
    }).join('');

    app.innerHTML = hud +
      '<div class="quest-map"><div style="font-size:11px;font-weight:800;color:#86efac;margin-bottom:6px;">TREASURE TRAIL</div><div class="map-nodes">' + mapHtml + '</div></div>' +
      '<div class="card-panel ' + (feedback && !feedback.ok ? 'shake' : '') + '">' +
        '<div style="font-size:12px;font-weight:700;color:#fbbf24;margin-bottom:6px;">Chest #' + (idx + 1) + ' Challenge</div>' +
        '<div class="q-box">' + escHtml(item.prompt) + '</div>' +
        '<div class="opt-grid">' + optsHtml + '</div>' +
        (feedback ? '<div class="feedback-bar ' + (feedback.ok ? 'feedback-ok' : 'feedback-err') + '">' + escHtml(feedback.msg) + '</div>' : '') +
      '</div>';

    app.querySelectorAll('.opt-btn').forEach(function(b) {
      b.onclick = function() {
        if (locked) return;
        var picked = Number(b.getAttribute('data-idx'));
        locked = true;
        if (picked === item.correctIndex) {
          correct++; score += 100; coins += 50; outcomes[idx] = 'ok'; sfxCorrect();
          feedback = { ok: true, picked: picked, msg: 'புதையல் திறந்தது! +50 தங்க நாணயங்கள். ' + (item.explanation || '') };
        } else {
          wrong++; outcomes[idx] = 'err'; sfxWrong();
          feedback = { ok: false, picked: picked, msg: 'பூட்டு திறக்கவில்லை! சரியான விடை: ' + item.options[item.correctIndex] };
        }
        reportBridgeProgress(score, correct, wrong, ((idx + 1) / total) * 100);
        render();
        setTimeout(function() {
          if (idx + 1 >= total) {
            state = 'END'; sfxWin();
            reportBridgeFinish(score, correct, wrong, startMs);
          } else {
            idx++; locked = false; feedback = null;
          }
          render();
        }, 1250);
      };
    });
  }
  var mb = document.getElementById('muteBtn');
  if (mb) mb.onclick = function() { SOUND_ON = !SOUND_ON; render(); };
}
render();
`;
  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: payload.howToPlay || GAME_STYLE_DEFAULTS.treasure_adventure.defaultHowToPlay,
  };
}

// ============================================================================
// 5. WORD SCRAMBLE ENGINE (Tamil Unicode Grapheme Safe via Intl.Segmenter)
// ============================================================================
function buildWordScrambleEngine(payload: GeneratedGamePayload): CompiledGameOutput {
  const htmlCode = `<div class="game-shell" id="app"></div>`;
  const cssCode = `${SHARED_BASE_CSS}
.clue-box { font-size: 17px; font-weight: 800; color: #fff; line-height: 1.5; margin-bottom: 14px; }
.answer-slots {
  display: flex; flex-wrap: wrap; gap: 8px; justify-content: center;
  min-height: 58px; padding: 12px; background: #0f172a; border: 2px dashed #334155;
  border-radius: 14px; margin-bottom: 14px;
}
.slot-chip {
  min-width: 44px; height: 44px; padding: 0 12px; border-radius: 11px;
  background: #4f46e5; color: #fff; font-size: 18px; font-weight: 800;
  border: none; cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
}
.letter-bank { display: flex; flex-wrap: wrap; gap: 9px; justify-content: center; margin-bottom: 14px; }
.letter-tile {
  min-width: 48px; height: 48px; padding: 0 13px; border-radius: 12px;
  background: #1e293b; border: 2px solid #475569; color: #f8fafc;
  font-size: 18px; font-weight: 800; cursor: pointer; transition: all .14s;
}
.letter-tile:hover:not(:disabled) { border-color: #ec4899; background: #312e81; }
.letter-tile:disabled { opacity: 0.25; cursor: default; }
.ctrl-row { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; }
.sec-btn {
  background: #1e293b; color: #e2e8f0; border: 1px solid #334155;
  border-radius: 11px; padding: 10px 14px; font-size: 13px; font-weight: 700; cursor: pointer; min-height: 44px;
}
`;

  const jsCode = `
var DATA = ${safeJsonEmbed(payload)};
${SHARED_ENGINE_UTILS_JS}
function splitGraphemes(str) {
  var clean = String(str || '').trim().replace(/\\s+/g, '');
  if (!clean) return [];
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
      var seg = new Intl.Segmenter('ta', { granularity: 'grapheme' });
      var out = [];
      for (var it of seg.segment(clean)) { out.push(it.segment); }
      return out;
    }
  } catch (e) {}
  // Combining-mark fallback for Tamil / Indic scripts
  var chars = Array.from(clean);
  var res = [];
  for (var i = 0; i < chars.length; i++) {
    var code = chars[i].charCodeAt(0);
    if (res.length > 0 && ((code >= 0x0BBE && code <= 0x0BCD) || code === 0x0BD7 || (code >= 0x0300 && code <= 0x036F))) {
      res[res.length - 1] += chars[i];
    } else {
      res.push(chars[i]);
    }
  }
  return res;
}
function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}
var words = DATA.items.map(function(it) {
  var raw = (it.scrambleWord && it.scrambleWord.trim()) ? it.scrambleWord.trim() : (it.options[it.correctIndex] || it.matchRight || '');
  var target = raw.replace(/\\s+/g, '');
  return {
    clue: (it.clue && it.clue.trim()) ? it.clue.trim() : it.prompt,
    displayWord: raw,
    target: target,
    graphemes: splitGraphemes(target),
    explanation: it.explanation || ''
  };
}).filter(function(w) { return w.graphemes.length >= 2; });
if (words.length === 0) {
  words = [{ clue: DATA.title, displayWord: 'தமிழ்', target: 'தமிழ்', graphemes: splitGraphemes('தமிழ்'), explanation: '' }];
}

var state = 'TITLE', idx = 0, score = 0, correct = 0, wrong = 0, startMs = 0;
var bank = [], pickedIndices = [], feedback = null, locked = false;

function loadWord(i) {
  idx = i;
  pickedIndices = [];
  feedback = null;
  locked = false;
  var g = words[i].graphemes.map(function(ch, k) { return { ch: ch, id: k }; });
  bank = shuffle(g);
  if (bank.length > 1 && bank.map(function(x){return x.ch;}).join('') === words[i].target) {
    bank.reverse();
  }
}

function render() {
  var app = document.getElementById('app');
  var total = words.length;
  var hud = '<div class="hud">' +
    '<div class="hud-title">' + escHtml(DATA.title) + '</div>' +
    '<div class="hud-stats">' +
      '<span>Word ' + Math.min(idx + 1, total) + '/' + total + '</span>' +
      '<span class="hud-score">Score: ' + score + '</span>' +
      '<button class="mute-btn" id="muteBtn">' + (SOUND_ON ? 'Sound On' : 'Muted') + '</button>' +
    '</div></div>';

  if (state === 'TITLE') {
    app.innerHTML = hud + '<div class="card-panel center-screen">' +
      '<h2 style="margin:0;font-size:22px;font-weight:900;">' + escHtml(DATA.title) + '</h2>' +
      '<p style="margin:0;color:#cbd5e1;max-width:520px;line-height:1.6;font-size:14px;">' + escHtml(DATA.howToPlay) + '</p>' +
      '<div class="summary-row"><span>' + total + ' Words to Unscramble</span></div>' +
      '<button class="primary-btn" id="startBtn">சொல் விளையாட்டைத் தொடங்கு (Start)</button>' +
    '</div>';
    document.getElementById('startBtn').onclick = function() {
      state = 'PLAY'; score = 0; correct = 0; wrong = 0; startMs = Date.now();
      loadWord(0); sfxCorrect(); render();
    };
  } else if (state === 'END') {
    app.innerHTML = hud + '<div class="card-panel center-screen">' +
      '<div class="trophy-num">' + score + ' pts</div>' +
      '<h2 style="margin:0;font-size:22px;">சொல் ஒழுங்கமைப்பு முடிந்தது!</h2>' +
      '<div class="summary-row"><span>Solved: ' + correct + '/' + total + '</span><span>•</span><span>Skipped/Wrong: ' + wrong + '</span></div>' +
      '<button class="primary-btn" id="replayBtn">மீண்டும் விளையாடு (Play Again)</button>' +
    '</div>';
    document.getElementById('replayBtn').onclick = function() {
      state = 'PLAY'; score = 0; correct = 0; wrong = 0; startMs = Date.now();
      loadWord(0); render();
    };
  } else {
    var w = words[idx];
    var slotsHtml = pickedIndices.length === 0
      ? '<span style="color:#64748b;font-size:13px;align-self:center;">கீழே உள்ள எழுத்துகளைத் தொட்டுச் சொல்லை உருவாக்கவும்</span>'
      : pickedIndices.map(function(bIdx, pos) {
          return '<button class="slot-chip" data-unpick="' + pos + '">' + escHtml(bank[bIdx].ch) + '</button>';
        }).join('');

    var bankHtml = bank.map(function(tile, bIdx) {
      var used = pickedIndices.indexOf(bIdx) !== -1;
      return '<button class="letter-tile" data-pick="' + bIdx + '" ' + (used || locked ? 'disabled' : '') + '>' + escHtml(tile.ch) + '</button>';
    }).join('');

    app.innerHTML = hud + '<div class="card-panel ' + (feedback && !feedback.ok ? 'shake' : '') + '">' +
      '<div style="font-size:12px;font-weight:700;color:#f472b6;margin-bottom:6px;">குறிப்பு (Clue) #' + (idx + 1) + '</div>' +
      '<div class="clue-box">' + escHtml(w.clue) + '</div>' +
      '<div class="answer-slots">' + slotsHtml + '</div>' +
      '<div class="letter-bank">' + bankHtml + '</div>' +
      '<div class="ctrl-row">' +
        '<button class="sec-btn" id="clearBtn">Clear</button>' +
        '<button class="sec-btn" id="hintBtn">Hint</button>' +
        '<button class="primary-btn" id="checkBtn" style="padding:10px 20px;">சரிபார் (Check)</button>' +
        '<button class="sec-btn" id="skipBtn">Skip</button>' +
      '</div>' +
      (feedback ? '<div class="feedback-bar ' + (feedback.ok ? 'feedback-ok' : 'feedback-err') + '">' + escHtml(feedback.msg) + '</div>' : '') +
    '</div>';

    app.querySelectorAll('[data-pick]').forEach(function(b) {
      b.onclick = function() {
        if (locked) return;
        pickedIndices.push(Number(b.getAttribute('data-pick')));
        playTone(460, 0.06, 'sine', 0.08);
        render();
      };
    });
    app.querySelectorAll('[data-unpick]').forEach(function(b) {
      b.onclick = function() {
        if (locked) return;
        pickedIndices.splice(Number(b.getAttribute('data-unpick')), 1);
        render();
      };
    });
    document.getElementById('clearBtn').onclick = function() { if (!locked) { pickedIndices = []; feedback = null; render(); } };
    document.getElementById('hintBtn').onclick = function() {
      if (locked) return;
      var nextPos = pickedIndices.length;
      if (nextPos >= w.graphemes.length) return;
      var needed = w.graphemes[nextPos];
      for (var bi = 0; bi < bank.length; bi++) {
        if (pickedIndices.indexOf(bi) === -1 && bank[bi].ch === needed) {
          pickedIndices.push(bi);
          playTone(580, 0.08, 'sine', 0.09);
          render();
          break;
        }
      }
    };
    document.getElementById('checkBtn').onclick = function() {
      if (locked) return;
      var built = pickedIndices.map(function(bi){ return bank[bi].ch; }).join('');
      if (built === w.target) {
        locked = true; correct++; score += 100; sfxCorrect();
        feedback = { ok: true, msg: 'சரியான சொல்: ' + w.displayWord + (w.explanation ? ' — ' + w.explanation : '') };
        reportBridgeProgress(score, correct, wrong, ((idx + 1) / total) * 100);
        render();
        setTimeout(function() {
          if (idx + 1 >= total) { state = 'END'; sfxWin(); reportBridgeFinish(score, correct, wrong, startMs); }
          else { loadWord(idx + 1); }
          render();
        }, 1150);
      } else {
        sfxWrong();
        feedback = { ok: false, msg: 'சரியாக இல்லை — எழுத்து வரிசையை மீண்டும் சரிபார்க்கவும்!' };
        render();
      }
    };
    document.getElementById('skipBtn').onclick = function() {
      if (locked) return;
      locked = true; wrong++; sfxWrong();
      feedback = { ok: false, msg: 'சரியான சொல்: ' + w.displayWord };
      reportBridgeProgress(score, correct, wrong, ((idx + 1) / total) * 100);
      render();
      setTimeout(function() {
        if (idx + 1 >= total) { state = 'END'; reportBridgeFinish(score, correct, wrong, startMs); }
        else { loadWord(idx + 1); }
        render();
      }, 1150);
    };
  }
  var mb = document.getElementById('muteBtn');
  if (mb) mb.onclick = function() { SOUND_ON = !SOUND_ON; render(); };
}
render();
`;
  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: payload.howToPlay || GAME_STYLE_DEFAULTS.word_scramble.defaultHowToPlay,
  };
}

// ============================================================================
// 6. TIMED QUIZ ARENA ENGINE
// ============================================================================
function buildTimedQuizEngine(payload: GeneratedGamePayload): CompiledGameOutput {
  const htmlCode = `<div class="game-shell" id="app"></div>`;
  const cssCode = `${SHARED_BASE_CSS}
.timer-track { width: 100%; height: 9px; background: #1e293b; border-radius: 999px; overflow: hidden; margin-bottom: 14px; }
.timer-fill { height: 100%; background: linear-gradient(90deg, #10b981, #fbbf24); transition: width 0.25s linear; }
.timer-fill.low { background: #ef4444; }
.q-box { font-size: 19px; font-weight: 800; color: #fff; line-height: 1.5; margin-bottom: 16px; }
.streak-line { font-size: 12px; font-weight: 800; color: #34d399; margin-bottom: 8px; }
`;

  const jsCode = `
var DATA = ${safeJsonEmbed(payload)};
${SHARED_ENGINE_UTILS_JS}
var PER_Q_SEC = 25;
var state = 'TITLE', idx = 0, score = 0, correct = 0, wrong = 0, streak = 0, startMs = 0;
var secLeft = PER_Q_SEC, timerId = null, locked = false, feedback = null;

function clearT() { if (timerId) { clearInterval(timerId); timerId = null; } }
function startTimer() {
  clearT();
  secLeft = PER_Q_SEC;
  timerId = setInterval(function() {
    if (locked || state !== 'PLAY') return;
    secLeft--;
    var fill = document.getElementById('tFill');
    var lbl = document.getElementById('tLbl');
    if (fill) {
      fill.style.width = Math.max(0, (secLeft / PER_Q_SEC) * 100) + '%';
      if (secLeft <= 6) fill.classList.add('low');
    }
    if (lbl) lbl.textContent = secLeft + 's';
    if (secLeft <= 0) {
      clearT();
      handlePick(-1);
    }
  }, 1000);
}

function handlePick(picked) {
  if (locked) return;
  clearT();
  locked = true;
  var total = DATA.items.length;
  var item = DATA.items[idx];
  if (picked === item.correctIndex) {
    correct++; streak++;
    var bonus = Math.min(50, streak * 10) + secLeft * 2;
    score += 100 + bonus;
    sfxCorrect();
    feedback = { ok: true, picked: picked, msg: 'சரியான விடை! +' + (100 + bonus) + ' புள்ளிகள் (Streak x' + streak + ')' + (item.explanation ? ' — ' + item.explanation : '') };
  } else {
    wrong++; streak = 0;
    sfxWrong();
    feedback = { ok: false, picked: picked, msg: (picked === -1 ? 'நேரம் முடிந்தது! ' : '') + 'சரியான விடை: ' + item.options[item.correctIndex] };
  }
  reportBridgeProgress(score, correct, wrong, ((idx + 1) / total) * 100);
  render();
  setTimeout(function() {
    if (idx + 1 >= total) {
      state = 'END'; sfxWin();
      reportBridgeFinish(score, correct, wrong, startMs);
      render();
    } else {
      idx++; locked = false; feedback = null;
      render();
      startTimer();
    }
  }, 1250);
}

function render() {
  var app = document.getElementById('app');
  var total = DATA.items.length;
  var hud = '<div class="hud">' +
    '<div class="hud-title">' + escHtml(DATA.title) + '</div>' +
    '<div class="hud-stats">' +
      '<span>Q ' + Math.min(idx + 1, total) + '/' + total + '</span>' +
      '<span id="tLbl">' + secLeft + 's</span>' +
      '<span class="hud-score">Score: ' + score + '</span>' +
      '<button class="mute-btn" id="muteBtn">' + (SOUND_ON ? 'Sound On' : 'Muted') + '</button>' +
    '</div></div>';

  if (state === 'TITLE') {
    app.innerHTML = hud + '<div class="card-panel center-screen">' +
      '<h2 style="margin:0;font-size:22px;font-weight:900;">' + escHtml(DATA.title) + '</h2>' +
      '<p style="margin:0;color:#cbd5e1;max-width:520px;line-height:1.6;font-size:14px;">' + escHtml(DATA.howToPlay) + '</p>' +
      '<div class="summary-row"><span>' + total + ' Questions</span><span>•</span><span>' + PER_Q_SEC + 's per Question</span></div>' +
      '<button class="primary-btn" id="startBtn">வினாடி வினாவைத் தொடங்கு (Start Quiz)</button>' +
    '</div>';
    document.getElementById('startBtn').onclick = function() {
      state = 'PLAY'; idx = 0; score = 0; correct = 0; wrong = 0; streak = 0; startMs = Date.now(); locked = false; feedback = null;
      sfxCorrect(); render(); startTimer();
    };
  } else if (state === 'END') {
    clearT();
    app.innerHTML = hud + '<div class="card-panel center-screen">' +
      '<div class="trophy-num">' + score + ' pts</div>' +
      '<h2 style="margin:0;font-size:22px;">வினாடி வினா முடிந்தது!</h2>' +
      '<div class="summary-row"><span>Correct: ' + correct + '/' + total + '</span><span>•</span><span>Wrong: ' + wrong + '</span></div>' +
      '<button class="primary-btn" id="replayBtn">மீண்டும் விளையாடு (Play Again)</button>' +
    '</div>';
    document.getElementById('replayBtn').onclick = function() {
      state = 'PLAY'; idx = 0; score = 0; correct = 0; wrong = 0; streak = 0; startMs = Date.now(); locked = false; feedback = null;
      render(); startTimer();
    };
  } else {
    var item = DATA.items[idx];
    var optsHtml = item.options.map(function(opt, i) {
      var cls = 'opt-btn';
      if (locked) {
        if (i === item.correctIndex) cls += ' correct';
        else if (feedback && feedback.picked === i) cls += ' wrong';
      }
      return '<button class="' + cls + '" data-idx="' + i + '" ' + (locked ? 'disabled' : '') + '>' +
        '<span style="color:#94a3b8;margin-right:8px;">' + String.fromCharCode(65 + i) + '.</span>' + escHtml(opt) +
      '</button>';
    }).join('');

    app.innerHTML = hud + '<div class="card-panel ' + (feedback && !feedback.ok ? 'shake' : '') + '">' +
      '<div class="timer-track"><div class="timer-fill ' + (secLeft <= 6 ? 'low' : '') + '" id="tFill" style="width:' + Math.max(0, (secLeft / PER_Q_SEC) * 100) + '%;"></div></div>' +
      (streak >= 2 ? '<div class="streak-line">Streak Bonus Active: x' + streak + '</div>' : '') +
      '<div class="q-box">' + escHtml(item.prompt) + '</div>' +
      '<div class="opt-grid">' + optsHtml + '</div>' +
      (feedback ? '<div class="feedback-bar ' + (feedback.ok ? 'feedback-ok' : 'feedback-err') + '">' + escHtml(feedback.msg) + '</div>' : '') +
    '</div>';

    app.querySelectorAll('.opt-btn').forEach(function(b) {
      b.onclick = function() { handlePick(Number(b.getAttribute('data-idx'))); };
    });
  }
  var mb = document.getElementById('muteBtn');
  if (mb) mb.onclick = function() { SOUND_ON = !SOUND_ON; render(); };
}
render();
`;
  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: payload.howToPlay || GAME_STYLE_DEFAULTS.timed_quiz.defaultHowToPlay,
  };
}

export function compileEduGameEngine(
  style: EduGameStyle,
  payload: GeneratedGamePayload
): CompiledGameOutput {
  switch (style) {
    case "car_race":
      return buildCarRaceEngine(payload);
    case "puzzle_match":
      return buildPuzzleMatchEngine(payload);
    case "balloon_catcher":
      return buildBalloonCatcherEngine(payload);
    case "treasure_adventure":
      return buildTreasureAdventureEngine(payload);
    case "word_scramble":
      return buildWordScrambleEngine(payload);
    case "timed_quiz":
    default:
      return buildTimedQuizEngine(payload);
  }
}
