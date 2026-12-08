import { CompiledGameOutput } from "../eduGameEngines";
import { ExtendedGamePayload } from "./batchAEngines";
import {
  escapeHtml,
  safeJson,
  SHARED_AUDIO_AND_BRIDGE_JS,
} from "./sharedRuntime";

const BATCH_D_HUD_CSS = `
*{box-sizing:border-box}
body{margin:0;background:#070b14;color:#f8fafc;font-family:'Noto Sans Tamil',system-ui,-apple-system,sans-serif;overflow-x:hidden;user-select:none;-webkit-tap-highlight-color:transparent}
.shell{max-width:860px;margin:0 auto;padding:10px;display:flex;flex-direction:column;gap:10px;min-height:100vh}
.hud{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;background:rgba(15,23,42,.92);border:1px solid #1e293b;border-radius:14px;padding:8px 12px}
.hud-left{display:flex;align-items:center;gap:8px;min-width:0}
.hud-title{font-weight:800;font-size:14px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:240px}
.hud-stats{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums}
.chip{background:#0f172a;border:1px solid #334155;border-radius:9px;padding:4px 9px;color:#e2e8f0}
.chip.accent{border-color:#4f46e5;color:#a5b4fc}
.chip.good{border-color:#059669;color:#6ee7b7}
.chip.gold{border-color:#d97706;color:#fcd34d}
.chip.warn{border-color:#e11d48;color:#fda4af}
.icon-btn{background:#1e293b;border:1px solid #334155;color:#e2e8f0;border-radius:9px;padding:4px 9px;font-size:12px;font-weight:700;cursor:pointer}
.icon-btn:hover{background:#334155}
.stage-wrap{position:relative;width:100%;border-radius:16px;overflow:hidden;border:1px solid #1e293b;background:#050811}
.stage-canvas{display:block;width:100%;height:270px;touch-action:manipulation;cursor:pointer}
@media(min-width:640px){.stage-canvas{height:310px}}
.cd-overlay{position:absolute;inset:0;background:rgba(5,8,17,.84);display:flex;align-items:center;justify-content:center;z-index:20;transition:opacity .22s}
.cd-num{font-size:64px;font-weight:900;letter-spacing:.04em;color:#fbbf24;text-shadow:0 8px 30px rgba(251,191,36,.45);animation:cdPop .45s ease}
.cd-go{color:#34d399;text-shadow:0 8px 30px rgba(52,211,153,.5)}
@keyframes cdPop{0%{transform:scale(.5);opacity:.2}70%{transform:scale(1.16);opacity:1}100%{transform:scale(1)}}
.stage-badge{position:absolute;top:10px;left:10px;background:rgba(15,23,42,.84);border:1px solid rgba(148,163,184,.28);color:#e2e8f0;padding:4px 10px;border-radius:9px;font-size:11px;font-weight:800;pointer-events:none;font-variant-numeric:tabular-nums}
.stage-badge.right{left:auto;right:10px}
.clue-btn{position:absolute;bottom:10px;right:10px;background:rgba(245,158,11,.92);color:#0f172a;border:0;border-radius:10px;padding:6px 12px;font-size:12px;font-weight:900;cursor:pointer;z-index:5}
.clue-btn:hover{background:#fbbf24}
.q-panel{background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px}
.q-prompt{font-size:16px;font-weight:800;line-height:1.45;color:#fff;margin:0}
.opt-grid{display:grid;grid-template-columns:1fr;gap:8px}
@media(min-width:560px){.opt-grid{grid-template-columns:1fr 1fr}}
.opt-btn{display:flex;align-items:center;gap:10px;text-align:left;padding:11px 13px;border-radius:12px;border:1.5px solid #334155;background:#1e293b;color:#f8fafc;font-size:14px;font-weight:700;cursor:pointer;transition:transform .12s,border-color .15s,background .15s}
.opt-btn:hover:not(:disabled){border-color:#818cf8;background:#1e1b4b;transform:translateY(-1px)}
.opt-btn:disabled{cursor:default}
.opt-btn.ok{background:#064e3b;border-color:#10b981;color:#ecfdf5}
.opt-btn.no{background:#7f1d1d;border-color:#f43f5e;color:#fff1f2}
.opt-key{width:26px;height:26px;border-radius:7px;background:#0f172a;border:1px solid #475569;color:#cbd5e1;font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.fb-bar{min-height:22px;font-size:13px;font-weight:700;text-align:center;color:#94a3b8}
.win-card{background:linear-gradient(145deg,#0f172a,#1e1b4b);border:1px solid #4338ca;border-radius:18px;padding:24px 18px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px}
.win-card.defeat{background:linear-gradient(145deg,#1f0d16,#0f172a);border-color:#e11d48}
.win-score{font-size:36px;font-weight:900;color:#fbbf24;font-variant-numeric:tabular-nums}
.win-meta{font-size:13px;color:#cbd5e1;font-weight:600}
.replay-btn{padding:10px 22px;border-radius:12px;border:0;background:#4f46e5;color:#fff;font-size:14px;font-weight:800;cursor:pointer}
.wb-slots{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;min-height:48px}
.wb-slot{min-width:44px;height:46px;padding:0 10px;border-radius:11px;border:2px dashed #475569;background:#090d16;color:#f8fafc;font-size:20px;font-weight:900;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:all .15s}
.wb-slot.filled{border-style:solid;border-color:#38bdf8;background:#0c4a6e}
.wb-slot.hinted{border-style:solid;border-color:#f59e0b;background:#451a03;color:#fde047}
.wb-slot.ok{border-color:#10b981;background:#064e3b}
.wb-slot.no{border-color:#f43f5e;background:#7f1d1d}
.wb-rack{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.wb-tile{min-width:46px;height:46px;padding:0 12px;border-radius:12px;border:2px solid #4338ca;background:#1e1b4b;color:#fff;font-size:20px;font-weight:900;cursor:pointer;transition:transform .12s,opacity .15s}
.wb-tile:hover:not(:disabled){background:#312e81;transform:translateY(-2px)}
.wb-tile:disabled{opacity:.28;cursor:default;transform:none}
.wb-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}
.wb-act{padding:7px 14px;border-radius:10px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;font-size:12px;font-weight:800;cursor:pointer}
.wb-act:hover:not(:disabled){background:#334155}
.wb-act.hint{border-color:#d97706;color:#fcd34d}
.wb-act.skip{border-color:#475569;color:#94a3b8}
`;

// ============================================================================
// 1. ESCAPE ROOM CHALLENGE (Clues, Combination Dial/Keypad, Countdown & Escape)
// ============================================================================
export function compileEscapeRoom(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Escape Room Challenge");
  const totalSec = Math.max(45, payload.items.length * 25);
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="lockChip">Lock 1 / ${payload.items.length}</span>
      <span class="chip warn" id="timerChip">Time: ${totalSec}s</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="erCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="vaultBadge">Vault Sealed · Bolts Open: 0 / ${payload.items.length}</div>
    <div class="stage-badge right">Tap Keypad Code A–D</div>
    <button type="button" class="clue-btn" id="clueBtn">Inspect Clue</button>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Scanning locked steel vault chamber...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Inspect the room clue and enter the right Vault Keypad Code (A–D) before the timer runs out!</div>
  </div>
</div>`;

  const cssCode = BATCH_D_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var PAD_COLS = ['#38bdf8', '#22c55e', '#fbbf24', '#f472b6'];
  var TOTAL_TIME = ${totalSec};

  var canvas = document.getElementById('erCanvas');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var W = 640, H = 295;

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(300, Math.floor(r.width || 640));
    H = Math.max(220, Math.floor(r.height || 295));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  var idx = 0, score = 0, unlocked = 0, wrong = 0, timeLeft = TOTAL_TIME;
  var startTs = Date.now(), locked = true, finished = false;
  var dialAngle = 0, dialTarget = 0, alarmFlash = 0, doorSlide = 0, clueVisible = false;
  var sparks = [];

  function getKeypad() {
    var kx = W * 0.78, ky = H * 0.42;
    return [
      { idx: 0, x: kx - 26, y: ky - 22 },
      { idx: 1, x: kx + 26, y: ky - 22 },
      { idx: 2, x: kx - 26, y: ky + 28 },
      { idx: 3, x: kx + 26, y: ky + 28 }
    ];
  }

  function burst(x, y, col) {
    for (var i = 0; i < 20; i++) {
      var a = Math.random() * Math.PI * 2, s = 45 + Math.random() * 140;
      sparks.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, c: col, life: 1 });
    }
  }

  function endEscape(escaped) {
    finished = true; locked = true;
    if (escaped) {
      EduAudio.victory();
      score += Math.round(timeLeft * 2);
      burst(W * 0.42, H * 0.5, '#fbbf24');
    } else {
      EduAudio.wrong();
    }
    var sec = finishEduGame(score, unlocked, wrong, startTs);
    document.getElementById('qPanel').innerHTML =
      '<div class="win-card' + (escaped ? '' : ' defeat') + '">' +
      '<div style="font-size:20px;font-weight:900;color:' + (escaped ? '#34d399' : '#fb7185') + ';">' + (escaped ? 'VAULT ESCAPED!' : 'LOCKDOWN! TIME EXPIRED') + '</div>' +
      '<div class="win-score">' + score + ' PTS</div>' +
      '<div class="win-meta">Bolts Unlocked: ' + unlocked + ' / ' + ITEMS.length + ' · Time Left: ' + Math.ceil(timeLeft) + 's · Elapsed: ' + sec + 's</div>' +
      '<button type="button" class="replay-btn" id="replayBtn">Escape Again</button></div>';
    document.getElementById('replayBtn').onclick = function() {
      idx = 0; score = 0; unlocked = 0; wrong = 0; timeLeft = TOTAL_TIME; doorSlide = 0; finished = false; startTs = Date.now();
      document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
      renderQuestion();
    };
  }

  function renderQuestion() {
    if (timeLeft <= 0) { endEscape(false); return; }
    if (idx >= ITEMS.length) { endEscape(true); return; }
    var item = ITEMS[idx];
    locked = false;
    clueVisible = false;
    document.getElementById('lockChip').textContent = 'Lock ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('timerChip').textContent = 'Time: ' + Math.ceil(timeLeft) + 's';
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('vaultBadge').textContent = 'Vault Sealed · Bolts Open: ' + unlocked + ' / ' + ITEMS.length;
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Tap Keypad A–D on the steel vault (or click Inspect Clue for a hint)!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + PAD_COLS[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { enterCode(i); };
      grid.appendChild(btn);
    });
  }

  function enterCode(kIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });
    dialTarget += Math.PI * 1.5;

    if (kIdx === item.correctIndex) {
      if (btns[kIdx]) btns[kIdx].classList.add('ok');
      unlocked++;
      var pts = clueVisible ? 90 : 120;
      score += pts;
      burst(W * 0.42, H * 0.50, '#34d399');
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">DEADBOLT UNLOCKED! +' + pts + ' pts</span>';
    } else {
      if (btns[kIdx]) btns[kIdx].classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      wrong++;
      timeLeft = Math.max(0, timeLeft - 10);
      alarmFlash = 0.9;
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">ALARM! -10s Penalty — Correct Code: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('timerChip').textContent = 'Time: ' + Math.ceil(timeLeft) + 's';
    document.getElementById('vaultBadge').textContent = 'Vault Bolts Open: ' + unlocked + ' / ' + ITEMS.length;
    reportEduProgress(score, unlocked, wrong, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1000);
  }

  document.getElementById('clueBtn').onclick = function() {
    if (locked || finished) return;
    var item = ITEMS[idx];
    if (!item) return;
    clueVisible = true;
    EduAudio.tick();
    var hintTxt = (item.clue || item.explanation || ('Check option ' + KEYS[item.correctIndex])).replace(/</g, '&lt;');
    document.getElementById('fbBar').innerHTML = '<span style="color:#fbbf24;">ROOM CLUE: ' + hintTxt + '</span>';
  };

  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var pads = getKeypad();
    for (var i = 0; i < pads.length; i++) {
      if (Math.hypot(px - pads[i].x, py - pads[i].y) <= 24) {
        enterCode(i);
        return;
      }
    }
  });

  document.getElementById('sfxBtn').onclick = function() { this.textContent = EduAudio.toggleMute() ? 'SFX: OFF' : 'SFX: ON'; };
  document.getElementById('bgmBtn').onclick = function() { this.textContent = EduAudio.toggleMusic() ? 'Music: ON' : 'Music: OFF'; };

  var lastT = performance.now();
  function draw(now) {
    requestAnimationFrame(draw);
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (window.__EDU_PAUSED) return;

    if (!locked && !finished) {
      timeLeft = Math.max(0, timeLeft - dt);
      document.getElementById('timerChip').textContent = 'Time: ' + Math.ceil(timeLeft) + 's';
      if (timeLeft <= 0) endEscape(false);
    }
    dialAngle += (dialTarget - dialAngle) * Math.min(1, dt * 6);
    if (alarmFlash > 0) alarmFlash = Math.max(0, alarmFlash - dt * 1.6);
    if (finished && timeLeft > 0) doorSlide = Math.min(1, doorSlide + dt * 1.2);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Steel bunker interior
    ctx.fillStyle = '#0f172a'; ctx.fillRect(0, 0, W, H);
    if (alarmFlash > 0) {
      ctx.fillStyle = 'rgba(225, 29, 72, ' + (alarmFlash * 0.28) + ')';
      ctx.fillRect(0, 0, W, H);
    }

    // Bright Golden Freedom Light behind sliding vault door
    var doorX = W * 0.16, doorY = 36, doorW = W * 0.44, doorH = H - 56;
    ctx.fillStyle = '#fef08a'; ctx.fillRect(doorX, doorY, doorW, doorH);
    ctx.fillStyle = '#0f172a'; ctx.font = '900 18px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('FREEDOM!', doorX + doorW * 0.5, doorY + doorH * 0.5);

    // Heavy Sliding Steel Blast Door
    var slideOff = doorSlide * (doorW + 18);
    ctx.save();
    ctx.beginPath(); ctx.rect(doorX, doorY, doorW, doorH); ctx.clip();
    ctx.translate(-slideOff, 0);
    ctx.fillStyle = '#334155'; ctx.fillRect(doorX, doorY, doorW, doorH);
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 5; ctx.strokeRect(doorX + 2, doorY + 2, doorW - 4, doorH - 4);

    // Mechanical Combination Dial Wheel
    var cx = doorX + doorW * 0.5, cy = doorY + doorH * 0.54;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(dialAngle);
    ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(0, 0, 48, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 4; ctx.stroke();
    for (var sp = 0; sp < 6; sp++) {
      var a = sp * (Math.PI / 3);
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 44, Math.sin(a) * 44); ctx.stroke();
    }
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Lock Bolt LEDs along top of door
    var nLocks = Math.max(1, ITEMS.length);
    for (var l = 0; l < nLocks; l++) {
      var lx = doorX + 24 + (l / Math.max(1, nLocks - 1)) * (doorW - 48);
      var isOpen = l < unlocked;
      ctx.fillStyle = isOpen ? '#22c55e' : '#ef4444';
      ctx.beginPath(); ctx.arc(nLocks === 1 ? cx : lx, doorY + 22, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Illuminated Security Keypad Panel (Right Wall — Clickable A–D)
    ctx.fillStyle = '#1e293b'; ctx.fillRect(W * 0.66, H * 0.22, W * 0.24, H * 0.44);
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.strokeRect(W * 0.66, H * 0.22, W * 0.24, H * 0.44);
    var pads = getKeypad();
    pads.forEach(function(pd, i) {
      ctx.fillStyle = '#090d16'; ctx.fillRect(pd.x - 19, pd.y - 16, 38, 32);
      ctx.strokeStyle = PAD_COLS[i]; ctx.lineWidth = 2; ctx.strokeRect(pd.x - 19, pd.y - 16, 38, 32);
      ctx.fillStyle = PAD_COLS[i]; ctx.font = '900 14px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KEYS[i], pd.x, pd.y);
    });

    // Sparks
    for (var s = sparks.length - 1; s >= 0; s--) {
      var sk = sparks[s];
      sk.x += sk.vx * dt; sk.y += sk.vy * dt; sk.life -= dt * 1.5;
      if (sk.life <= 0) { sparks.splice(s, 1); continue; }
      ctx.globalAlpha = Math.max(0, sk.life); ctx.fillStyle = sk.c; ctx.fillRect(sk.x, sk.y, 4, 4);
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(draw);

  runIntroCountdown(document.getElementById('cdOverlay'), document.getElementById('cdNum'), function() {
    startTs = Date.now();
    renderQuestion();
  });
})();`;

  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: "Inspect room clues and enter the correct Vault Keypad Code (A–D) to unlock every steel deadbolt before the countdown reaches zero!",
  };
}

// ============================================================================
// 2. MYSTERY DETECTIVE GAME (Evidence Board, Magnifying Glass & Case Deduction)
// ============================================================================
export function compileMysteryDetective(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Mystery Detective Game");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="caseChip">Clue 1 / ${payload.items.length}</span>
      <span class="chip gold" id="evChip">Evidence: 0</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="mdCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="dedBadge">Case Deduction: 0%</div>
    <div class="stage-badge right">Scan &amp; Tap Suspect File A–D</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Opening Confidential Detective Dossier...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Scan the Evidence Board with your Magnifying Glass and pin the right Suspect/Clue Card (A–D)!</div>
  </div>
</div>`;

  const cssCode = BATCH_D_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var TAG_COLS = ['#fbbf24', '#38bdf8', '#34d399', '#f472b6'];

  var canvas = document.getElementById('mdCanvas');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var W = 640, H = 295;

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(300, Math.floor(r.width || 640));
    H = Math.max(220, Math.floor(r.height || 295));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  var idx = 0, score = 0, evidence = 0, falseLeads = 0;
  var startTs = Date.now(), locked = true, finished = false;
  var lensX = W * 0.5, lensY = H * 0.5;
  var pinnedClues = [], stampScale = 0, solvedCase = false;

  function getDossiers() {
    return [
      { idx: 0, x: W * 0.22, y: H * 0.62 },
      { idx: 1, x: W * 0.41, y: H * 0.62 },
      { idx: 2, x: W * 0.60, y: H * 0.62 },
      { idx: 3, x: W * 0.79, y: H * 0.62 }
    ];
  }

  function finishCase() {
    finished = true; locked = true;
    solvedCase = evidence >= Math.ceil(ITEMS.length * 0.5);
    stampScale = 2.2;
    if (solvedCase) EduAudio.victory(); else EduAudio.wrong();
    var sec = finishEduGame(score, evidence, falseLeads, startTs);
    document.getElementById('qPanel').innerHTML =
      '<div class="win-card' + (solvedCase ? '' : ' defeat') + '">' +
      '<div style="font-size:20px;font-weight:900;color:' + (solvedCase ? '#34d399' : '#fbbf24') + ';">' + (solvedCase ? 'CASE SOLVED!' : 'COLD CASE — REVIEW CLUES') + '</div>' +
      '<div class="win-score">' + score + ' PTS</div>' +
      '<div class="win-meta">Verified Evidence: ' + evidence + ' / ' + ITEMS.length + ' · False Leads: ' + falseLeads + ' · Time: ' + sec + 's</div>' +
      '<button type="button" class="replay-btn" id="replayBtn">Investigate Again</button></div>';
    document.getElementById('replayBtn').onclick = function() {
      idx = 0; score = 0; evidence = 0; falseLeads = 0; pinnedClues = []; stampScale = 0; finished = false; startTs = Date.now();
      document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
      renderQuestion();
    };
  }

  function renderQuestion() {
    if (idx >= ITEMS.length) { finishCase(); return; }
    var item = ITEMS[idx];
    locked = false;
    var pct = ITEMS.length ? Math.round((evidence / ITEMS.length) * 100) : 0;
    document.getElementById('caseChip').textContent = 'Clue ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('evChip').textContent = 'Evidence: ' + evidence;
    document.getElementById('dedBadge').textContent = 'Case Deduction: ' + pct + '%';
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Examine the corkboard and select Suspect/Evidence Card A–D!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + TAG_COLS[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { deduce(i); };
      grid.appendChild(btn);
    });
  }

  function deduce(dIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });
    if (dIdx === item.correctIndex) {
      if (btns[dIdx]) btns[dIdx].classList.add('ok');
      evidence++; score += 115;
      pinnedClues.push({ x: W * (0.18 + ((pinnedClues.length * 0.14) % 0.68)), y: H * 0.25 + (pinnedClues.length % 2) * 16, ok: true });
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">EVIDENCE PINNED! +115 pts' + (item.explanation ? ' — ' + item.explanation.replace(/</g,'&lt;') : '') + '</span>';
    } else {
      if (btns[dIdx]) btns[dIdx].classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      falseLeads++;
      pinnedClues.push({ x: W * (0.18 + ((pinnedClues.length * 0.14) % 0.68)), y: H * 0.25 + (pinnedClues.length % 2) * 16, ok: false });
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">False Lead! Verified Clue was: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('evChip').textContent = 'Evidence: ' + evidence;
    reportEduProgress(score, evidence, falseLeads, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1050);
  }

  canvas.addEventListener('pointermove', function(e) {
    var r = canvas.getBoundingClientRect();
    lensX = e.clientX - r.left; lensY = e.clientY - r.top;
  });
  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    lensX = px; lensY = py;
    var cards = getDossiers();
    for (var i = 0; i < cards.length; i++) {
      if (Math.abs(px - cards[i].x) <= 34 && Math.abs(py - cards[i].y) <= 38) {
        deduce(i);
        return;
      }
    }
  });

  document.getElementById('sfxBtn').onclick = function() { this.textContent = EduAudio.toggleMute() ? 'SFX: OFF' : 'SFX: ON'; };
  document.getElementById('bgmBtn').onclick = function() { this.textContent = EduAudio.toggleMusic() ? 'Music: ON' : 'Music: OFF'; };

  var lastT = performance.now();
  function draw(now) {
    requestAnimationFrame(draw);
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (window.__EDU_PAUSED) return;

    if (stampScale > 1) stampScale = Math.max(1, stampScale - dt * 5);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Corkboard Detective Wall
    ctx.fillStyle = '#451a03'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#78350f'; ctx.fillRect(10, 10, W - 20, H - 20);
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 4; ctx.strokeRect(10, 10, W - 20, H - 20);

    // Red Detective Yarn linking pinned evidence polaroids
    if (pinnedClues.length > 1) {
      ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pinnedClues[0].x, pinnedClues[0].y);
      for (var p = 1; p < pinnedClues.length; p++) ctx.lineTo(pinnedClues[p].x, pinnedClues[p].y);
      ctx.stroke();
    }
    pinnedClues.forEach(function(pc, pi) {
      ctx.fillStyle = '#fef3c7'; ctx.fillRect(pc.x - 16, pc.y - 14, 32, 34);
      ctx.fillStyle = pc.ok ? '#059669' : '#dc2626'; ctx.fillRect(pc.x - 12, pc.y - 10, 24, 18);
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(pc.x, pc.y - 12, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a'; ctx.font = '800 9px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('#' + (pi + 1), pc.x, pc.y + 16);
    });

    // 4 Clickable Suspect/Evidence Dossier Cards (A–D)
    var cards = getDossiers();
    cards.forEach(function(cd, i) {
      ctx.save();
      ctx.translate(cd.x, cd.y);
      ctx.fillStyle = '#fefce8'; ctx.fillRect(-30, -34, 60, 70);
      ctx.strokeStyle = TAG_COLS[i]; ctx.lineWidth = 3; ctx.strokeRect(-30, -34, 60, 70);
      // Silhouette portrait
      ctx.fillStyle = '#1e293b'; ctx.fillRect(-22, -24, 44, 32);
      ctx.fillStyle = TAG_COLS[i]; ctx.beginPath(); ctx.arc(0, -13, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 4, 12, Math.PI, 0); ctx.fill();
      // Badge letter
      ctx.fillStyle = '#0f172a'; ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('FILE ' + KEYS[i], 0, 22);
      ctx.restore();
    });

    // Interactive Magnifying Glass
    ctx.save();
    ctx.translate(lensX, lensY);
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(16, 16); ctx.lineTo(36, 36); ctx.stroke();
    ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
    ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.restore();

    // Official Case Stamp on Completion
    if (finished && stampScale > 0) {
      ctx.save();
      ctx.translate(W * 0.5, H * 0.48);
      ctx.rotate(-0.18);
      ctx.scale(stampScale, stampScale);
      ctx.strokeStyle = solvedCase ? '#34d399' : '#f43f5e'; ctx.lineWidth = 4;
      ctx.strokeRect(-92, -24, 184, 48);
      ctx.fillStyle = 'rgba(15,23,42,0.85)'; ctx.fillRect(-90, -22, 180, 44);
      ctx.fillStyle = solvedCase ? '#34d399' : '#fb7185';
      ctx.font = '900 20px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(solvedCase ? 'CASE SOLVED!' : 'COLD CASE', 0, 0);
      ctx.restore();
    }
  }
  requestAnimationFrame(draw);

  runIntroCountdown(document.getElementById('cdOverlay'), document.getElementById('cdNum'), function() {
    startTs = Date.now();
    renderQuestion();
  });
})();`;

  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: "Scan the detective corkboard with your magnifying glass and tap the verified Evidence File (A–D) to link clues and solve the case!",
  };
}

// ============================================================================
// 3. PUZZLE ADVENTURE (Ancient Stone Mural & Progressive Artifact Placement)
// ============================================================================
export function compilePuzzleAdventure(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Puzzle Adventure");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="pieceChip">Artifact 1 / ${payload.items.length}</span>
      <span class="chip gold" id="muralChip">Mural: 0%</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="paCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="placedBadge">Artifacts Placed: 0 / ${payload.items.length}</div>
    <div class="stage-badge right">Tap Carved Piece A–D</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Unveiling the Ancient Sun Temple Mosaic...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Tap the matching Carved Artifact Fragment (A–D) to snap it into the glowing temple mural!</div>
  </div>
</div>`;

  const cssCode = BATCH_D_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var FRAG_COLS = ['#f59e0b', '#38bdf8', '#10b981', '#a855f7'];

  var canvas = document.getElementById('paCanvas');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var W = 640, H = 295;

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(300, Math.floor(r.width || 640));
    H = Math.max(220, Math.floor(r.height || 295));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  var idx = 0, score = 0, placed = 0, wrong = 0;
  var startTs = Date.now(), locked = true, finished = false;
  var slots = []; // true if placed
  var flying = null, rays = [], dust = [];
  for (var d = 0; d < 20; d++) dust.push({ x: Math.random() * 640, y: Math.random() * 295, vy: -10 - Math.random() * 14 });

  function getFragments() {
    return [
      { idx: 0, x: W * 0.72, y: H * 0.34 },
      { idx: 1, x: W * 0.87, y: H * 0.34 },
      { idx: 2, x: W * 0.72, y: H * 0.68 },
      { idx: 3, x: W * 0.87, y: H * 0.68 }
    ];
  }

  function getSlotRect(slotIdx) {
    var n = Math.max(1, ITEMS.length);
    var cols = Math.ceil(Math.sqrt(n));
    var rows = Math.ceil(n / cols);
    var boardW = Math.min(W * 0.48, 260), boardH = Math.min(H * 0.66, 185);
    var bx = W * 0.08, by = (H - boardH) * 0.55;
    var cw = boardW / cols, ch = boardH / rows;
    return { x: bx + (slotIdx % cols) * cw, y: by + Math.floor(slotIdx / cols) * ch, w: cw - 4, h: ch - 4 };
  }

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true; locked = true;
      EduAudio.victory();
      var sec = finishEduGame(score, placed, wrong, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#fbbf24;">ANCIENT PUZZLE SOLVED!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Artifacts Placed: ' + placed + ' / ' + ITEMS.length + ' · Misplaced: ' + wrong + ' · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Solve Again</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; placed = 0; wrong = 0; slots = []; flying = null; finished = false; startTs = Date.now();
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        renderQuestion();
      };
      return;
    }
    var item = ITEMS[idx];
    locked = false;
    var pct = ITEMS.length ? Math.round((placed / ITEMS.length) * 100) : 0;
    document.getElementById('pieceChip').textContent = 'Artifact ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('muralChip').textContent = 'Mural: ' + pct + '%';
    document.getElementById('placedBadge').textContent = 'Artifacts Placed: ' + placed + ' / ' + ITEMS.length;
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Tap the matching Carved Fragment (A–D) to snap it onto the Ancient Mosaic!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + FRAG_COLS[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { placeArtifact(i); };
      grid.appendChild(btn);
    });
  }

  function placeArtifact(fIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var frags = getFragments();
    var fr = frags[fIdx] || frags[0];
    var sr = getSlotRect(idx);
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });

    if (fIdx === item.correctIndex) {
      if (btns[fIdx]) btns[fIdx].classList.add('ok');
      placed++; score += 115;
      slots[idx] = true;
      flying = { sx: fr.x, sy: fr.y, tx: sr.x + sr.w * 0.5, ty: sr.y + sr.h * 0.5, t: 0, col: FRAG_COLS[fIdx] };
      rays.push({ x: sr.x + sr.w * 0.5, y: sr.y + sr.h * 0.5, r: 8, life: 1 });
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fbbf24;">ARTIFACT SNAPPED INTO MURAL! +115 pts</span>';
    } else {
      if (btns[fIdx]) btns[fIdx].classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      wrong++;
      slots[idx] = false;
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Fragment did not fit! True keystone was: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('placedBadge').textContent = 'Artifacts Placed: ' + placed + ' / ' + ITEMS.length;
    reportEduProgress(score, placed, wrong, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1000);
  }

  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var frags = getFragments();
    for (var i = 0; i < frags.length; i++) {
      if (Math.hypot(px - frags[i].x, py - frags[i].y) <= 28) {
        placeArtifact(i);
        return;
      }
    }
  });

  document.getElementById('sfxBtn').onclick = function() { this.textContent = EduAudio.toggleMute() ? 'SFX: OFF' : 'SFX: ON'; };
  document.getElementById('bgmBtn').onclick = function() { this.textContent = EduAudio.toggleMusic() ? 'Music: ON' : 'Music: OFF'; };

  var lastT = performance.now();
  function draw(now) {
    requestAnimationFrame(draw);
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (window.__EDU_PAUSED) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1c1917'); bg.addColorStop(1, '#292524');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // Floating golden temple dust
    dust.forEach(function(ds) {
      ds.y += ds.vy * dt;
      if (ds.y < -8) { ds.y = H + 8; ds.x = Math.random() * W; }
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.beginPath(); ctx.arc(ds.x, ds.y, 1.8, 0, Math.PI * 2); ctx.fill();
    });

    // Stone Mosaic Pedestal Grid
    for (var i = 0; i < ITEMS.length; i++) {
      var r = getSlotRect(i);
      var isDone = slots[i] === true;
      var isCurrent = i === idx && !finished;
      ctx.fillStyle = isDone ? '#b45309' : (isCurrent ? 'rgba(251,191,36,0.18)' : '#0f172a');
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = isDone ? '#fde047' : (isCurrent ? '#fbbf24' : '#44403c');
      ctx.lineWidth = isCurrent ? 2.5 : 1.5;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      if (isDone) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath(); ctx.arc(r.x + r.w * 0.5, r.y + r.h * 0.5, Math.min(r.w, r.h) * 0.24, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 4 Carved Clickable Artifact Fragments (A–D)
    if (!finished) {
      var frags = getFragments();
      frags.forEach(function(fr, i) {
        var bob = Math.sin(now * 0.004 + i) * 4;
        ctx.save();
        ctx.translate(fr.x, fr.y + bob);
        ctx.fillStyle = '#1e293b'; ctx.fillRect(-24, -22, 48, 44);
        ctx.strokeStyle = FRAG_COLS[i]; ctx.lineWidth = 2.5; ctx.strokeRect(-24, -22, 48, 44);
        ctx.fillStyle = FRAG_COLS[i]; ctx.font = '900 16px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(KEYS[i], 0, 0);
        ctx.restore();
      });
    }

    // Flying Artifact Tile Animation
    if (flying) {
      flying.t = Math.min(1, flying.t + dt * 3.2);
      var fx = flying.sx + (flying.tx - flying.sx) * flying.t;
      var fy = flying.sy + (flying.ty - flying.sy) * flying.t - Math.sin(flying.t * Math.PI) * 34;
      ctx.save();
      ctx.translate(fx, fy); ctx.rotate((1 - flying.t) * Math.PI);
      ctx.fillStyle = flying.col; ctx.fillRect(-16, -16, 32, 32);
      ctx.restore();
      if (flying.t >= 1) flying = null;
    }

    // Snap Shockwave Rings
    for (var k = rays.length - 1; k >= 0; k--) {
      var ry = rays[k];
      ry.r += dt * 110; ry.life -= dt * 1.5;
      if (ry.life <= 0) { rays.splice(k, 1); continue; }
      ctx.strokeStyle = 'rgba(253, 224, 71, ' + Math.max(0, ry.life) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(ry.x, ry.y, ry.r, 0, Math.PI * 2); ctx.stroke();
    }
  }
  requestAnimationFrame(draw);

  runIntroCountdown(document.getElementById('cdOverlay'), document.getElementById('cdNum'), function() {
    startTs = Date.now();
    renderQuestion();
  });
})();`;

  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: "Tap the matching Carved Artifact Fragment (A–D) to fly and snap it into place, completing the Ancient Sun Temple Mosaic!",
  };
}

// ============================================================================
// 4. WORD BUILDING CHALLENGE (Tamil உயிர்/மெய்/உயிர்மெய் & English Graphemes)
// ============================================================================
export function compileWordBuilder(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Word Building Challenge");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="wordChip">Word 1 / ${payload.items.length}</span>
      <span class="chip gold" id="hintChip">Hints Used: 0</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="wbCanvas" class="stage-canvas" style="height:175px"></canvas>
    <div class="stage-badge" id="langBadge">Tamil + English Grapheme Forge</div>
    <div class="stage-badge right" id="forgedBadge">Forged: 0 / ${payload.items.length}</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Heating up the Word Forge...</p>
    <div class="wb-slots" id="wbSlots"></div>
    <div class="wb-rack" id="wbRack"></div>
    <div class="wb-actions">
      <button type="button" class="wb-act" id="backspaceBtn">⌫ Backspace</button>
      <button type="button" class="wb-act" id="shuffleBtn">⇄ Shuffle</button>
      <button type="button" class="wb-act hint" id="hintBtn">★ Hint</button>
      <button type="button" class="wb-act skip" id="skipBtn">Skip Word →</button>
    </div>
    <div class="fb-bar" id="fbBar">Tap the letter tiles in order to assemble the exact Tamil or English word!</div>
  </div>
</div>`;

  const cssCode = BATCH_D_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};

  // Unicode-Safe Grapheme Cluster Splitter:
  // Preserves Tamil உயிர், மெய் (consonant + pulli ்), உயிர்மெய் (consonant + vowel signs ா..ௌ, ௗ),
  // conjuncts (க்ஷ, ஸ்ரீ), and English letters without ever splitting combining marks!
  function splitGraphemesFallback(str) {
    var clean = String(str || '').normalize('NFC');
    // Match Tamil conjuncts (க்ஷ/ஸ்ரீ/ஶ்ரீ + optional vowel sign) OR base char + trailing Tamil/Unicode combining marks
    var re = /(?:[\u0B95\u0BB8\u0BB6]\u0BCD[\u0BB7\u0BB0][\u0BBE-\u0BCD\u0BD7]?|[^\u0B82\u0BBE-\u0BCD\u0BD7\u0300-\u036F\u200D][\u0B82\u0BBE-\u0BCD\u0BD7\u0300-\u036F]*(?:\u200D[^\u0B82\u0BBE-\u0BCD\u0BD7\u0300-\u036F\u200D][\u0B82\u0BBE-\u0BCD\u0BD7\u0300-\u036F]*)*)/g;
    var matches = clean.match(re);
    return matches ? matches.filter(function(g) { return g.trim().length > 0; }) : [];
  }

  function splitGraphemes(str) {
    var clean = String(str || '').trim().normalize('NFC');
    if (!clean) return [];
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
        var seg = new Intl.Segmenter('ta', { granularity: 'grapheme' });
        var out = [];
        for (var part of seg.segment(clean)) {
          if (part.segment && part.segment.trim().length > 0) out.push(part.segment);
        }
        if (out.length > 0) return out;
      }
    } catch (_) {}
    return splitGraphemesFallback(clean);
  }
  // Expose for verification & tooling
  window.__EduSplitGraphemes = splitGraphemes;
  window.__EduSplitGraphemesFallback = splitGraphemesFallback;

  function resolveTargetWord(item) {
    var raw = String((item && item.scrambleWord) || '').trim();
    if (splitGraphemes(raw).length >= 2) return raw;
    var opt = String((item && item.options && item.options[item.correctIndex]) || '').trim();
    return opt || 'EDU';
  }

  var canvas = document.getElementById('wbCanvas');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var W = 640, H = 175;

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(300, Math.floor(r.width || 640));
    H = Math.max(150, Math.floor(r.height || 175));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  var idx = 0, score = 0, solved = 0, skipped = 0, hintsUsed = 0;
  var startTs = Date.now(), locked = true, finished = false;
  var targetGraphemes = [], tiles = [], placedTileIds = [], hintedPositions = {};
  var sparks = [], forgedWords = [];

  function spawnForgeSparks(col) {
    for (var i = 0; i < 24; i++) {
      var a = Math.random() * Math.PI * 2, s = 50 + Math.random() * 150;
      sparks.push({ x: W * 0.5, y: H * 0.55, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 45, c: col, life: 1 });
    }
  }

  function shuffleArray(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function renderWorkbenchUI() {
    var slotsEl = document.getElementById('wbSlots');
    var rackEl = document.getElementById('wbRack');
    if (!slotsEl || !rackEl) return;

    slotsEl.innerHTML = '';
    for (var s = 0; s < targetGraphemes.length; s++) {
      var tid = placedTileIds[s];
      var tileObj = tid !== undefined ? tiles.find(function(t) { return t.id === tid; }) : null;
      var slotBtn = document.createElement('button');
      slotBtn.type = 'button';
      slotBtn.className = 'wb-slot' + (tileObj ? (hintedPositions[s] ? ' hinted' : ' filled') : '');
      slotBtn.textContent = tileObj ? tileObj.ch : '';
      (function(slotIndex) {
        slotBtn.onclick = function() {
          if (locked || finished || hintedPositions[slotIndex]) return;
          if (placedTileIds[slotIndex] !== undefined) {
            // Pop back to rack from this slot onward (keeping hinted positions intact)
            placedTileIds.splice(slotIndex, 1);
            EduAudio.tick();
            renderWorkbenchUI();
          }
        };
      })(s);
      slotsEl.appendChild(slotBtn);
    }

    rackEl.innerHTML = '';
    tiles.forEach(function(tl) {
      var isUsed = placedTileIds.indexOf(tl.id) !== -1;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wb-tile';
      btn.textContent = tl.ch;
      btn.disabled = isUsed || locked || finished;
      btn.onclick = function() { pickTile(tl.id); };
      rackEl.appendChild(btn);
    });
  }

  function checkAssembly() {
    if (placedTileIds.length < targetGraphemes.length) return;
    var built = placedTileIds.map(function(id) {
      var t = tiles.find(function(x) { return x.id === id; });
      return t ? t.ch : '';
    }).join('');
    var expected = targetGraphemes.join('');

    if (built === expected) {
      locked = true;
      solved++;
      var pts = Math.max(60, 120 - Object.keys(hintedPositions).length * 20);
      score += pts;
      forgedWords.push(expected);
      spawnForgeSparks('#34d399');
      EduAudio.boost();
      document.getElementById('scoreChip').textContent = score + ' PTS';
      document.getElementById('forgedBadge').textContent = 'Forged: ' + solved + ' / ' + ITEMS.length;
      document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">WORD FORGED! "' + expected.replace(/</g,'&lt;') + '" +' + pts + ' pts</span>';
      reportEduProgress(score, solved, skipped, ((idx + 1) / ITEMS.length) * 100);
      idx++;
      setTimeout(renderQuestion, 1000);
    } else {
      EduAudio.wrong();
      spawnForgeSparks('#f43f5e');
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Order mismatch! Use Backspace or Hint to adjust the tiles.</span>';
    }
  }

  function pickTile(tileId) {
    if (locked || finished || window.__EDU_PAUSED) return;
    if (placedTileIds.indexOf(tileId) !== -1 || placedTileIds.length >= targetGraphemes.length) return;
    placedTileIds.push(tileId);
    EduAudio.tick();
    renderWorkbenchUI();
    checkAssembly();
  }

  function doBackspace() {
    if (locked || finished || placedTileIds.length === 0) return;
    var lastPos = placedTileIds.length - 1;
    if (hintedPositions[lastPos]) return;
    placedTileIds.pop();
    EduAudio.tick();
    renderWorkbenchUI();
  }

  function doShuffle() {
    if (locked || finished) return;
    tiles = shuffleArray(tiles);
    EduAudio.tick();
    renderWorkbenchUI();
  }

  function doHint() {
    if (locked || finished) return;
    // Find first slot that doesn't match targetGraphemes[pos]
    var pos = 0;
    while (pos < placedTileIds.length) {
      var t = tiles.find(function(x) { return x.id === placedTileIds[pos]; });
      if (!t || t.ch !== targetGraphemes[pos]) break;
      pos++;
    }
    if (pos >= targetGraphemes.length) return;
    // Trim mismatched suffix from pos onward
    placedTileIds = placedTileIds.slice(0, pos);
    var needed = targetGraphemes[pos];
    var matchTile = tiles.find(function(x) { return x.ch === needed && placedTileIds.indexOf(x.id) === -1; });
    if (!matchTile) return;
    placedTileIds.push(matchTile.id);
    hintedPositions[pos] = true;
    hintsUsed++;
    document.getElementById('hintChip').textContent = 'Hints Used: ' + hintsUsed;
    spawnForgeSparks('#fbbf24');
    EduAudio.correct();
    renderWorkbenchUI();
    checkAssembly();
  }

  function doSkip() {
    if (locked || finished) return;
    locked = true;
    skipped++;
    EduAudio.wrong();
    document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Skipped! Answer was: ' + targetGraphemes.join('').replace(/</g,'&lt;') + '</span>';
    reportEduProgress(score, solved, skipped, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 950);
  }

  function wireControls() {
    var b = document.getElementById('backspaceBtn'); if (b) b.onclick = doBackspace;
    var sh = document.getElementById('shuffleBtn'); if (sh) sh.onclick = doShuffle;
    var h = document.getElementById('hintBtn'); if (h) h.onclick = doHint;
    var sk = document.getElementById('skipBtn'); if (sk) sk.onclick = doSkip;
  }

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true; locked = true;
      EduAudio.victory();
      var sec = finishEduGame(score, solved, skipped, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#fbbf24;">MASTER WORD BUILDER!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Words Built: ' + solved + ' / ' + ITEMS.length + ' · Hints: ' + hintsUsed + ' · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Build Again</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; solved = 0; skipped = 0; hintsUsed = 0; forgedWords = []; finished = false; startTs = Date.now();
        document.getElementById('qPanel').innerHTML =
          '<p class="q-prompt" id="qPrompt"></p>' +
          '<div class="wb-slots" id="wbSlots"></div>' +
          '<div class="wb-rack" id="wbRack"></div>' +
          '<div class="wb-actions">' +
          '<button type="button" class="wb-act" id="backspaceBtn">⌫ Backspace</button>' +
          '<button type="button" class="wb-act" id="shuffleBtn">⇄ Shuffle</button>' +
          '<button type="button" class="wb-act hint" id="hintBtn">★ Hint</button>' +
          '<button type="button" class="wb-act skip" id="skipBtn">Skip Word →</button></div>' +
          '<div class="fb-bar" id="fbBar"></div>';
        wireControls();
        renderQuestion();
      };
      return;
    }

    var item = ITEMS[idx];
    locked = false;
    var word = resolveTargetWord(item);
    targetGraphemes = splitGraphemes(word);
    if (targetGraphemes.length === 0) targetGraphemes = ['A', 'B'];
    tiles = targetGraphemes.map(function(ch, ti) { return { id: ti, ch: ch }; });
    if (tiles.length > 1) {
      var shuffled = shuffleArray(tiles);
      // Avoid identical unshuffled order when possible
      if (shuffled.map(function(t) { return t.ch; }).join('') === targetGraphemes.join('')) {
        shuffled.push(shuffled.shift());
      }
      tiles = shuffled;
    }
    placedTileIds = [];
    hintedPositions = {};

    document.getElementById('wordChip').textContent = 'Word ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('hintChip').textContent = 'Hints Used: ' + hintsUsed;
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('forgedBadge').textContent = 'Forged: ' + solved + ' / ' + ITEMS.length;
    document.getElementById('qPrompt').textContent = (item.clue || item.prompt || 'Build the word from the tiles:');
    document.getElementById('fbBar').textContent = 'Assemble all ' + targetGraphemes.length + ' letter units in exact order!';
    renderWorkbenchUI();
  }

  wireControls();
  document.getElementById('sfxBtn').onclick = function() { this.textContent = EduAudio.toggleMute() ? 'SFX: OFF' : 'SFX: ON'; };
  document.getElementById('bgmBtn').onclick = function() { this.textContent = EduAudio.toggleMusic() ? 'Music: ON' : 'Music: OFF'; };

  var lastT = performance.now();
  function draw(now) {
    requestAnimationFrame(draw);
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (window.__EDU_PAUSED) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0f172a'); bg.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // Animated Conveyor Workbench Track
    var trackY = H * 0.72;
    ctx.fillStyle = '#334155'; ctx.fillRect(0, trackY, W, 16);
    var offset = (now * 0.05) % 28;
    ctx.fillStyle = '#64748b';
    for (var rx = -28; rx < W + 28; rx += 28) ctx.fillRect(rx + offset, trackY + 4, 12, 8);

    // Live Assembled Word Preview Banner on Forge Stage
    var previewStr = placedTileIds.map(function(id) {
      var t = tiles.find(function(x) { return x.id === id; });
      return t ? t.ch : '';
    }).join('');
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 28px "Noto Sans Tamil", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(previewStr || '· · ·', W * 0.5, H * 0.44);

    // Forge Progress Bar
    var pct = targetGraphemes.length ? placedTileIds.length / targetGraphemes.length : 0;
    ctx.fillStyle = '#090d16'; ctx.fillRect(W * 0.2, H * 0.86, W * 0.6, 8);
    ctx.fillStyle = '#38bdf8'; ctx.fillRect(W * 0.2, H * 0.86, W * 0.6 * pct, 8);

    // Sparks
    for (var s = sparks.length - 1; s >= 0; s--) {
      var sp = sparks[s];
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy += 240 * dt; sp.life -= dt * 1.5;
      if (sp.life <= 0) { sparks.splice(s, 1); continue; }
      ctx.globalAlpha = Math.max(0, sp.life); ctx.fillStyle = sp.c; ctx.fillRect(sp.x, sp.y, 4, 4);
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(draw);

  runIntroCountdown(document.getElementById('cdOverlay'), document.getElementById('cdNum'), function() {
    startTs = Date.now();
    renderQuestion();
  });
})();`;

  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: "Tap the scrambled Tamil or English letter units in order to forge each word! Use Shuffle, Backspace, or Hint anytime.",
  };
}

// ============================================================================
// 5. TREASURE TEMPLE (Compass Guidance, Traps, Key Collection & Jewel Chest)
// ============================================================================
export function compileTreasureTemple(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Treasure Temple Expedition");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="roomChip">Chamber 1 / ${payload.items.length}</span>
      <span class="chip gold" id="keyChip">Keys: 0</span>
      <span class="chip warn" id="torchChip">Torches: 3</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="ttCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="compBadge">Compass Locked -> Vault</div>
    <div class="stage-badge right">Tap Floor Glyph A–D</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Lighting expedition torches inside the Golden Temple...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Follow the Golden Compass! Tap the safe Floor Glyph (A–D) to dodge traps, collect Vault Keys &amp; open the Royal Chest!</div>
  </div>
</div>`;

  const cssCode = BATCH_D_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var GLYPH_COLS = ['#fbbf24', '#38bdf8', '#34d399', '#f472b6'];

  var canvas = document.getElementById('ttCanvas');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var W = 640, H = 295;

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(300, Math.floor(r.width || 640));
    H = Math.max(220, Math.floor(r.height || 295));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  var idx = 0, score = 0, keysFound = 0, trapsHit = 0, torches = 3;
  var startTs = Date.now(), locked = true, finished = false;
  var explorer = { x: 0.14, y: 0.54, tx: 0.14, ty: 0.54 };
  var chestOpen = 0, trapFlash = 0, trapX = 0, trapY = 0;
  var coins = [];

  function getGlyphs() {
    return [
      { idx: 0, x: W * 0.42, y: H * 0.34 },
      { idx: 1, x: W * 0.56, y: H * 0.34 },
      { idx: 2, x: W * 0.42, y: H * 0.70 },
      { idx: 3, x: W * 0.56, y: H * 0.70 }
    ];
  }

  function eruptTreasure() {
    var cols = ['#fbbf24', '#fde047', '#f43f5e', '#38bdf8', '#34d399'];
    for (var i = 0; i < 42; i++) {
      var a = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      var s = 80 + Math.random() * 190;
      coins.push({ x: W * 0.84, y: H * 0.52, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 50, c: cols[i % cols.length], life: 1.5 });
    }
  }

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true; locked = true;
      explorer.tx = 0.74; explorer.ty = 0.54;
      eruptTreasure();
      EduAudio.victory();
      var sec = finishEduGame(score, keysFound, trapsHit, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#fbbf24;">TREASURE VAULT UNLOCKED!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Vault Keys Collected: ' + keysFound + ' / ' + ITEMS.length + ' · Traps Triggered: ' + trapsHit + ' · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">New Expedition</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; keysFound = 0; trapsHit = 0; torches = 3; chestOpen = 0; finished = false; startTs = Date.now();
        explorer.x = 0.14; explorer.y = 0.54; explorer.tx = 0.14; explorer.ty = 0.54;
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        renderQuestion();
      };
      return;
    }
    var item = ITEMS[idx];
    locked = false;
    explorer.tx = 0.18 + (idx / Math.max(1, ITEMS.length)) * 0.14;
    explorer.ty = 0.54;
    document.getElementById('roomChip').textContent = 'Chamber ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('keyChip').textContent = 'Keys: ' + keysFound;
    document.getElementById('torchChip').textContent = 'Torches: ' + torches;
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Tap the safe Temple Floor Glyph (A–D) to dodge spike traps & claim a Golden Key!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + GLYPH_COLS[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { stepGlyph(i); };
      grid.appendChild(btn);
    });
  }

  function stepGlyph(gIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var glyphs = getGlyphs();
    var gl = glyphs[gIdx] || glyphs[0];
    explorer.tx = gl.x / W; explorer.ty = gl.y / H;

    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });

    if (gIdx === item.correctIndex) {
      if (btns[gIdx]) btns[gIdx].classList.add('ok');
      keysFound++; score += 120;
      for (var c = 0; c < 14; c++) {
        var a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 110;
        coins.push({ x: gl.x, y: gl.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, c: '#fbbf24', life: 1 });
      }
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fbbf24;">GOLDEN KEY FOUND! +120 pts · Safe Passage!</span>';
    } else {
      if (btns[gIdx]) btns[gIdx].classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      trapsHit++; torches = Math.max(1, torches - 1);
      trapFlash = 0.85; trapX = gl.x; trapY = gl.y;
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">SPIKE TRAP TRIGGERED! Safe glyph was: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('keyChip').textContent = 'Keys: ' + keysFound;
    document.getElementById('torchChip').textContent = 'Torches: ' + torches;
    reportEduProgress(score, keysFound, trapsHit, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1050);
  }

  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var glyphs = getGlyphs();
    for (var i = 0; i < glyphs.length; i++) {
      if (Math.hypot(px - glyphs[i].x, py - glyphs[i].y) <= 30) {
        stepGlyph(i);
        return;
      }
    }
  });

  document.getElementById('sfxBtn').onclick = function() { this.textContent = EduAudio.toggleMute() ? 'SFX: OFF' : 'SFX: ON'; };
  document.getElementById('bgmBtn').onclick = function() { this.textContent = EduAudio.toggleMusic() ? 'Music: ON' : 'Music: OFF'; };

  var lastT = performance.now();
  function draw(now) {
    requestAnimationFrame(draw);
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (window.__EDU_PAUSED) return;

    explorer.x += (explorer.tx - explorer.x) * Math.min(1, dt * 7);
    explorer.y += (explorer.ty - explorer.y) * Math.min(1, dt * 7);
    if (trapFlash > 0) trapFlash = Math.max(0, trapFlash - dt * 1.4);
    if (finished) chestOpen = Math.min(1, chestOpen + dt * 2.2);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Torchlit Ancient Temple Floor Tiles
    ctx.fillStyle = '#1c1917'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#292524'; ctx.lineWidth = 2;
    for (var gx = 0; gx < W; gx += 42) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (var gy = 0; gy < H; gy += 42) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

    // Warm torchlight glow around Explorer
    var ex = explorer.x * W, ey = explorer.y * H;
    var glow = ctx.createRadialGradient(ex, ey, 8, ex, ey, 110);
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.25)');
    glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

    // 4 Interactive Floor Glyph Tiles (Clickable A–D)
    var glyphs = getGlyphs();
    glyphs.forEach(function(gl, i) {
      ctx.fillStyle = '#292524'; ctx.fillRect(gl.x - 26, gl.y - 24, 52, 48);
      ctx.strokeStyle = GLYPH_COLS[i]; ctx.lineWidth = 2.5; ctx.strokeRect(gl.x - 26, gl.y - 24, 52, 48);
      ctx.fillStyle = GLYPH_COLS[i]; ctx.font = '900 16px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KEYS[i], gl.x, gl.y);
    });

    // Spike Trap Animation when triggered
    if (trapFlash > 0) {
      ctx.fillStyle = 'rgba(244, 63, 94, ' + Math.min(1, trapFlash) + ')';
      for (var sp = -14; sp <= 14; sp += 14) {
        ctx.beginPath(); ctx.moveTo(trapX + sp - 5, trapY + 12); ctx.lineTo(trapX + sp, trapY - 14); ctx.lineTo(trapX + sp + 5, trapY + 12); ctx.fill();
      }
    }

    // Royal Treasure Chest on Right Vault Platform
    var chX = W * 0.84, chY = H * 0.54;
    ctx.fillStyle = '#78350f'; ctx.fillRect(chX - 28, chY - 10, 56, 32);
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3; ctx.strokeRect(chX - 28, chY - 10, 56, 32);
    // Swinging Chest Lid
    ctx.fillStyle = '#92400e';
    ctx.fillRect(chX - 28, chY - 26 - chestOpen * 16, 56, 16);
    ctx.strokeRect(chX - 28, chY - 26 - chestOpen * 16, 56, 16);
    if (chestOpen > 0.2) {
      ctx.fillStyle = '#fde047'; ctx.fillRect(chX - 22, chY - 12, 44, 10);
    }

    // Live Spinning Golden Compass (Bottom Left pointing toward Vault!)
    var cmpX = 46, cmpY = H - 44;
    ctx.fillStyle = 'rgba(15,23,42,0.88)'; ctx.beginPath(); ctx.arc(cmpX, cmpY, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2.5; ctx.stroke();
    var aimAng = Math.atan2(chY - ey, chX - ex) + Math.sin(now * 0.006) * 0.14;
    ctx.save(); ctx.translate(cmpX, cmpY); ctx.rotate(aimAng);
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.fill();
    ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-4, -4); ctx.lineTo(-4, 4); ctx.fill();
    ctx.restore();

    // Explorer Character
    ctx.save(); ctx.translate(ex, ey);
    ctx.fillStyle = '#d97706'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(-4, -2, 2.2, 0, Math.PI * 2); ctx.arc(4, -2, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Treasure Gold Coins & Gems Burst
    for (var k = coins.length - 1; k >= 0; k--) {
      var cn = coins[k];
      cn.x += cn.vx * dt; cn.y += cn.vy * dt; cn.vy += 260 * dt; cn.life -= dt;
      if (cn.life <= 0) { coins.splice(k, 1); continue; }
      ctx.globalAlpha = Math.max(0, Math.min(1, cn.life));
      ctx.fillStyle = cn.c; ctx.beginPath(); ctx.arc(cn.x, cn.y, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(draw);

  runIntroCountdown(document.getElementById('cdOverlay'), document.getElementById('cdNum'), function() {
    startTs = Date.now();
    renderQuestion();
  });
})();`;

  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: "Follow the Golden Compass! Tap the safe Floor Glyph (A–D) to dodge spike traps, collect Golden Keys, and unlock the Royal Treasure Chest!",
  };
}
