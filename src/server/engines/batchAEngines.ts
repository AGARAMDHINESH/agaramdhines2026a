import { CompiledGameOutput, GeneratedGameItem } from "../eduGameEngines";
import {
  escapeHtml,
  safeJson,
  SHARED_AUDIO_AND_BRIDGE_JS,
  SHARED_WEBGL_3D_CORE_JS,
} from "./sharedRuntime";

export interface ExtendedGamePayload {
  title: string;
  description: string;
  howToPlay: string;
  grade: string;
  gameStyle: string;
  items: GeneratedGameItem[];
  subject?: string;
  topic?: string;
  educationLevel?: string;
}

const SHARED_HUD_CSS = `
*{box-sizing:border-box}
body{margin:0;background:#070b14;color:#f8fafc;font-family:'Noto Sans Tamil',system-ui,-apple-system,sans-serif;overflow-x:hidden;user-select:none}
.shell{max-width:860px;margin:0 auto;padding:10px;display:flex;flex-direction:column;gap:10px;min-height:100vh}
.hud{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;background:rgba(15,23,42,.92);border:1px solid #1e293b;border-radius:14px;padding:8px 12px}
.hud-left{display:flex;align-items:center;gap:8px;min-width:0}
.hud-title{font-weight:800;font-size:14px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:240px}
.hud-stats{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;font-weight:700;font-variant-numeric:tabular-nums}
.chip{background:#0f172a;border:1px solid #334155;border-radius:9px;padding:4px 9px;color:#e2e8f0}
.chip.accent{border-color:#4f46e5;color:#a5b4fc}
.chip.good{border-color:#059669;color:#6ee7b7}
.chip.gold{border-color:#d97706;color:#fcd34d}
.icon-btn{background:#1e293b;border:1px solid #334155;color:#e2e8f0;border-radius:9px;padding:4px 9px;font-size:12px;font-weight:700;cursor:pointer}
.icon-btn:hover{background:#334155}
.stage-wrap{position:relative;width:100%;border-radius:16px;overflow:hidden;border:1px solid #1e293b;background:#050811}
.stage-canvas{display:block;width:100%;height:260px}
@media(min-width:640px){.stage-canvas{height:300px}}
.cd-overlay{position:absolute;inset:0;background:rgba(5,8,17,.84);display:flex;align-items:center;justify-content:center;z-index:20;transition:opacity .22s}
.cd-num{font-size:64px;font-weight:900;letter-spacing:.04em;color:#fbbf24;text-shadow:0 8px 30px rgba(251,191,36,.45);animation:cdPop .45s ease}
.cd-go{color:#34d399;text-shadow:0 8px 30px rgba(52,211,153,.5)}
@keyframes cdPop{0%{transform:scale(.5);opacity:.2}70%{transform:scale(1.16);opacity:1}100%{transform:scale(1)}}
.stage-badge{position:absolute;top:10px;left:10px;background:rgba(15,23,42,.82);border:1px solid rgba(148,163,184,.25);color:#e2e8f0;padding:4px 10px;border-radius:9px;font-size:11px;font-weight:800;pointer-events:none;font-variant-numeric:tabular-nums}
.stage-badge.right{left:auto;right:10px}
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
.win-card{background:linear-gradient(145deg,#0f172a,#1e1b4b);border:1px solid #4338ca;border-radius:18px;padding:26px 18px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px}
.win-score{font-size:36px;font-weight:900;color:#fbbf24;font-variant-numeric:tabular-nums}
.win-meta{font-size:13px;color:#cbd5e1;font-weight:600}
.replay-btn{padding:10px 22px;border-radius:12px;border:0;background:#4f46e5;color:#fff;font-size:14px;font-weight:800;cursor:pointer}
`;

// ============================================================================
// 1. 3D CAR RACING CHALLENGE (Genuine WebGL 3D + Auto 3D Canvas Fallback)
// ============================================================================
export function compileCarRace3D(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "3D Car Racing Challenge");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left">
      <div class="hud-title">${title}</div>
    </div>
    <div class="hud-stats">
      <span class="chip accent" id="lapChip">Gate 1 / ${payload.items.length}</span>
      <span class="chip gold" id="speedChip">140 KM/H</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="glCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="modeBadge">WebGL 3D</div>
    <div class="stage-badge right" id="streakBadge">Streak: 0x</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Get ready to race...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Pick the matching lane (A–D or keys 1–4) to boost through the 3D gate!</div>
  </div>
</div>`;

  const cssCode = SHARED_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
${SHARED_WEBGL_3D_CORE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var LANE_X = [-3.9, -1.3, 1.3, 3.9];
  var GATE_COLORS = [[0.24,0.52,0.98],[0.1,0.75,0.55],[0.95,0.62,0.12],[0.88,0.28,0.52]];

  var canvas = document.getElementById('glCanvas');
  var engine = MiniGL3D.createEngine(canvas, { fogColor: [0.05, 0.08, 0.17], fogDensity: 0.015 });
  document.getElementById('modeBadge').textContent = engine.mode === 'webgl' ? 'WebGL 3D' : '3D Software';

  // Procedural 3D Sports Car Mesh
  var carMesh = engine.uploadMesh(MiniGL3D.mergeMeshes([
    MiniGL3D.buildBox(1.6, 0.42, 3.2, [0.92, 0.18, 0.24], 0, 0.46, 0),
    MiniGL3D.buildBox(1.22, 0.46, 1.5, [0.12, 0.18, 0.30], 0, 0.86, 0.15),
    MiniGL3D.buildBox(1.66, 0.1, 0.34, [0.98, 0.72, 0.12], 0, 0.96, 1.38),
    MiniGL3D.buildBox(0.32, 0.42, 0.65, [0.1, 0.1, 0.12], -0.84, 0.28, -0.95),
    MiniGL3D.buildBox(0.32, 0.42, 0.65, [0.1, 0.1, 0.12], 0.84, 0.28, -0.95),
    MiniGL3D.buildBox(0.34, 0.46, 0.7, [0.1, 0.1, 0.12], -0.86, 0.3, 0.95),
    MiniGL3D.buildBox(0.34, 0.46, 0.7, [0.1, 0.1, 0.12], 0.86, 0.3, 0.95),
    MiniGL3D.buildBox(0.42, 0.14, 0.1, [1.0, 0.25, 0.1], -0.45, 0.52, 1.62),
    MiniGL3D.buildBox(0.42, 0.14, 0.1, [1.0, 0.25, 0.1], 0.45, 0.52, 1.62)
  ]));
  var flameMesh = engine.uploadMesh(MiniGL3D.buildPyramid(0.24, 0.95, [0.2, 0.85, 1.0], 0, 0, 0));
  var roadMesh = engine.uploadMesh(MiniGL3D.buildBox(11.6, 0.2, 140, [0.12, 0.15, 0.22], 0, -0.1, -55));
  var shoulderMesh = engine.uploadMesh(MiniGL3D.buildBox(0.6, 0.26, 140, [0.95, 0.35, 0.25], 0, -0.04, -55));
  var stripeMesh = engine.uploadMesh(MiniGL3D.buildBox(0.16, 0.05, 3.2, [0.95, 0.85, 0.35], 0, 0.02, 0));
  var treeMesh = engine.uploadMesh(MiniGL3D.mergeMeshes([
    MiniGL3D.buildBox(0.45, 1.5, 0.45, [0.42, 0.26, 0.15], 0, 0.75, 0),
    MiniGL3D.buildPyramid(1.5, 3.4, [0.08, 0.58, 0.34], 0, 1.3, 0)
  ]));
  var gateArchMesh = engine.uploadMesh(MiniGL3D.mergeMeshes([
    MiniGL3D.buildBox(0.28, 3.2, 0.36, [0.9, 0.95, 1.0], -1.05, 1.6, 0),
    MiniGL3D.buildBox(0.28, 3.2, 0.36, [0.9, 0.95, 1.0], 1.05, 1.6, 0),
    MiniGL3D.buildBox(2.4, 0.55, 0.45, [1.0, 1.0, 1.0], 0, 3.1, 0)
  ]));

  var idx = 0, score = 0, correct = 0, wrong = 0, streak = 0;
  var startTs = Date.now(), locked = true, finished = false;
  var carX = 0, targetX = 0, carRoll = 0, speed = 28, boostTimer = 0, shakeTimer = 0;
  var roadZ = 0, gateZ = -48, selectedLane = -1;

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true;
      locked = true;
      EduAudio.victory();
      var sec = finishEduGame(score, correct, wrong, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#34d399;">3D RACE COMPLETE!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Correct: ' + correct + ' / ' + ITEMS.length + ' · Wrong: ' + wrong + ' · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Race Again</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; correct = 0; wrong = 0; streak = 0; finished = false; startTs = Date.now();
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        renderQuestion();
      };
      return;
    }
    var item = ITEMS[idx];
    locked = false;
    gateZ = -46;
    selectedLane = -1;
    document.getElementById('lapChip').textContent = 'Gate ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('streakBadge').textContent = 'Streak: ' + streak + 'x';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Steer into the right 3D lane (A–D or keys 1–4)!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { chooseLane(i, btn); };
      grid.appendChild(btn);
    });
  }

  function chooseLane(laneIdx, clickedBtn) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    selectedLane = laneIdx;
    targetX = LANE_X[laneIdx];
    var item = ITEMS[idx];
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });
    var isRight = laneIdx === item.correctIndex;
    if (isRight) {
      if (clickedBtn) clickedBtn.classList.add('ok');
      streak++;
      var pts = 100 + Math.min(streak - 1, 5) * 20;
      score += pts;
      correct++;
      boostTimer = 1.1;
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">TURBO BOOST! +' + pts + ' pts' + (item.explanation ? ' — ' + item.explanation.replace(/</g,'&lt;') : '') + '</span>';
    } else {
      if (clickedBtn) clickedBtn.classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      streak = 0;
      wrong++;
      shakeTimer = 0.55;
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Lane Clash! Correct lane: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('streakBadge').textContent = 'Streak: ' + streak + 'x';
    reportEduProgress(score, correct, wrong, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1100);
  }

  window.addEventListener('keydown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var k = e.key;
    if (k >= '1' && k <= '4') {
      var bi = parseInt(k, 10) - 1;
      var btns = document.querySelectorAll('.opt-btn');
      if (btns[bi]) chooseLane(bi, btns[bi]);
    }
  });

  document.getElementById('sfxBtn').onclick = function() {
    var m = EduAudio.toggleMute();
    this.textContent = m ? 'SFX: OFF' : 'SFX: ON';
  };
  document.getElementById('bgmBtn').onclick = function() {
    var on = EduAudio.toggleMusic();
    this.textContent = on ? 'Music: ON' : 'Music: OFF';
  };

  window.addEventListener('resize', engine.resize);

  var lastT = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (window.__EDU_PAUSED) return;

    if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);
    if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
    speed = boostTimer > 0 ? 58 : (shakeTimer > 0 ? 14 : 30);
    document.getElementById('speedChip').textContent = Math.round(speed * 5.2) + ' KM/H';

    var dx = targetX - carX;
    carX += dx * Math.min(1, dt * 8);
    carRoll = -dx * 0.08;
    roadZ = (roadZ + speed * dt) % 10;
    gateZ += (boostTimer > 0 ? 48 : 11) * dt;
    if (gateZ > 8) gateZ = -58;

    var shakeX = shakeTimer > 0 ? (Math.random() - 0.5) * 0.45 : 0;
    var shakeY = shakeTimer > 0 ? (Math.random() - 0.5) * 0.25 : 0;
    var fov = boostTimer > 0 ? 74 : 60;
    var vp = engine.beginFrame([0.04, 0.07, 0.16], [carX * 0.65 + shakeX, 3.2 + shakeY, 7.2], [carX * 0.45, 1.0, -14], fov);

    engine.draw(vp, roadMesh, MiniGL3D.M4.ident());
    engine.draw(vp, shoulderMesh, MiniGL3D.M4.trs(-6.0, 0, 0));
    engine.draw(vp, shoulderMesh, MiniGL3D.M4.trs(6.0, 0, 0));

    for (var z = 4; z > -105; z -= 10) {
      var dz = z + roadZ;
      for (var l = -2.6; l <= 2.7; l += 2.6) {
        engine.draw(vp, stripeMesh, MiniGL3D.M4.trs(l, 0, dz));
      }
      engine.draw(vp, treeMesh, MiniGL3D.M4.trs(-8.5, 0, dz));
      engine.draw(vp, treeMesh, MiniGL3D.M4.trs(8.5, 0, dz));
    }

    // Draw 4 lit 3D Answer Gates across the 4 lanes
    for (var g = 0; g < 4; g++) {
      var tint = selectedLane === g ? [1.2, 1.2, 1.2] : GATE_COLORS[g];
      engine.draw(vp, gateArchMesh, MiniGL3D.M4.trs(LANE_X[g], 0, gateZ), tint);
    }

    // Draw player 3D car + turbo exhaust flames
    engine.draw(vp, carMesh, MiniGL3D.M4.trs(carX, 0, 0.4, 0, -dx * 0.04, carRoll));
    if (boostTimer > 0) {
      var flScale = 0.8 + Math.sin(now * 0.04) * 0.3;
      engine.draw(vp, flameMesh, MiniGL3D.M4.trs(carX - 0.35, 0.42, 2.1, Math.PI/2, 0, 0, 1, flScale, 1));
      engine.draw(vp, flameMesh, MiniGL3D.M4.trs(carX + 0.35, 0.42, 2.1, Math.PI/2, 0, 0, 1, flScale, 1));
    }
    engine.endFrame();
  }
  requestAnimationFrame(frame);

  runIntroCountdown(document.getElementById('cdOverlay'), document.getElementById('cdNum'), function() {
    startTs = Date.now();
    renderQuestion();
  });
})();`;

  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: "Steer your 3D sports car into the correct lane (A–D or keys 1–4) to trigger Turbo Boost through each 3D gate!",
  };
}

// ============================================================================
// 2. SPACE MISSION QUIZ (Genuine WebGL 3D + Auto 3D Canvas Fallback)
// ============================================================================
export function compileSpaceMission(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Space Mission Quiz");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="sectorChip">Sector 1 / ${payload.items.length}</span>
      <span class="chip gold" id="shieldChip">Shield: 100%</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="spaceCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="modeBadge">WebGL 3D</div>
    <div class="stage-badge right" id="warpBadge">Warp: 1.0x</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Initializing starfighter thrusters...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Select the right orbital warp portal (A–D) to jump to the next planet!</div>
  </div>
</div>`;

  const cssCode = SHARED_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
${SHARED_WEBGL_3D_CORE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var PORTAL_POS = [[-4.2, 1.4], [-1.4, -0.8], [1.4, 1.4], [4.2, -0.8]];
  var PORTAL_COL = [[0.15,0.82,1.0],[0.65,0.35,1.0],[0.2,0.92,0.58],[1.0,0.68,0.18]];

  var canvas = document.getElementById('spaceCanvas');
  var engine = MiniGL3D.createEngine(canvas, { fogColor: [0.02, 0.03, 0.09], fogDensity: 0.011, lightDir: [0.6, 0.7, 0.4] });
  document.getElementById('modeBadge').textContent = engine.mode === 'webgl' ? 'WebGL 3D' : '3D Software';

  // Procedural 3D Starfighter Mesh
  var shipMesh = engine.uploadMesh(MiniGL3D.mergeMeshes([
    MiniGL3D.buildBox(0.7, 0.45, 2.8, [0.85, 0.9, 0.98], 0, 0, 0),
    MiniGL3D.buildBox(3.4, 0.12, 1.1, [0.22, 0.48, 0.96], 0, -0.05, 0.4),
    MiniGL3D.buildBox(0.56, 0.36, 1.0, [0.1, 0.92, 0.95], 0, 0.32, -0.15),
    MiniGL3D.buildBox(0.14, 0.75, 0.65, [0.95, 0.32, 0.25], 0, 0.42, 1.05),
    MiniGL3D.buildBox(0.35, 0.35, 0.8, [0.35, 0.4, 0.52], -0.65, -0.06, 1.0),
    MiniGL3D.buildBox(0.35, 0.35, 0.8, [0.35, 0.4, 0.52], 0.65, -0.06, 1.0)
  ]));
  var thrusterMesh = engine.uploadMesh(MiniGL3D.buildOctahedron(0.28, [0.15, 0.95, 1.0]));
  var asteroidMesh = engine.uploadMesh(MiniGL3D.buildOctahedron(1.05, [0.55, 0.48, 0.44]));
  var planetMesh = engine.uploadMesh(MiniGL3D.buildOctahedron(4.5, [0.28, 0.46, 0.88]));
  var portalRingMesh = engine.uploadMesh(MiniGL3D.buildTorusRing(1.35, 0.16, 14, [1, 1, 1]));
  var starMesh = engine.uploadMesh(MiniGL3D.buildBox(0.12, 0.12, 1.8, [0.95, 0.97, 1.0]));

  var asteroids = [];
  for (var i = 0; i < 16; i++) {
    asteroids.push({
      x: (Math.random() - 0.5) * 26,
      y: (Math.random() - 0.5) * 12,
      z: -10 - Math.random() * 75,
      s: 0.45 + Math.random() * 0.9,
      rx: Math.random() * 3,
      ry: Math.random() * 3
    });
  }
  var stars = [];
  for (var s = 0; s < 28; s++) {
    stars.push({ x: (Math.random() - 0.5) * 32, y: (Math.random() - 0.5) * 18, z: -5 - Math.random() * 80 });
  }

  var idx = 0, score = 0, correct = 0, wrong = 0, shield = 100, warpMult = 1;
  var startTs = Date.now(), locked = true, finished = false;
  var shipX = 0, shipY = 0, tgtX = 0, tgtY = 0, warpTimer = 0, hitTimer = 0, portalZ = -34;

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true; locked = true;
      EduAudio.victory();
      var sec = finishEduGame(score, correct, wrong, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#38bdf8;">GALAXY MISSION COMPLETE!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Correct: ' + correct + ' / ' + ITEMS.length + ' · Shield Left: ' + shield + '% · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Launch Again</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; correct = 0; wrong = 0; shield = 100; warpMult = 1; finished = false; startTs = Date.now();
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        renderQuestion();
      };
      return;
    }
    var item = ITEMS[idx];
    locked = false;
    portalZ = -36;
    document.getElementById('sectorChip').textContent = 'Sector ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('shieldChip').textContent = 'Shield: ' + shield + '%';
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('warpBadge').textContent = 'Warp: ' + warpMult.toFixed(1) + 'x';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Choose the correct 3D warp portal to accelerate through space!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { pickPortal(i, btn); };
      grid.appendChild(btn);
    });
  }

  function pickPortal(i, btn) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    tgtX = PORTAL_POS[i][0];
    tgtY = PORTAL_POS[i][1];
    var item = ITEMS[idx];
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b){ b.disabled = true; });
    if (i === item.correctIndex) {
      btn.classList.add('ok');
      var pts = Math.round(100 * warpMult);
      score += pts; correct++;
      warpMult = Math.min(2.5, warpMult + 0.25);
      warpTimer = 1.1;
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#38bdf8;">HYPERSPACE JUMP! +' + pts + ' pts</span>';
    } else {
      btn.classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      wrong++;
      shield = Math.max(10, shield - 15);
      warpMult = 1.0;
      hitTimer = 0.6;
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Asteroid Impact! Shield ' + shield + '% — Correct portal: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('shieldChip').textContent = 'Shield: ' + shield + '%';
    reportEduProgress(score, correct, wrong, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1100);
  }

  document.getElementById('sfxBtn').onclick = function() { this.textContent = EduAudio.toggleMute() ? 'SFX: OFF' : 'SFX: ON'; };
  document.getElementById('bgmBtn').onclick = function() { this.textContent = EduAudio.toggleMusic() ? 'Music: ON' : 'Music: OFF'; };
  window.addEventListener('resize', engine.resize);

  var lastT = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (window.__EDU_PAUSED) return;

    if (warpTimer > 0) warpTimer = Math.max(0, warpTimer - dt);
    if (hitTimer > 0) hitTimer = Math.max(0, hitTimer - dt);
    var spd = warpTimer > 0 ? 64 : 18;
    shipX += (tgtX - shipX) * Math.min(1, dt * 6);
    shipY += (tgtY - shipY) * Math.min(1, dt * 6);
    portalZ += (warpTimer > 0 ? 44 : 8) * dt;
    if (portalZ > 6) portalZ = -44;

    var sx = hitTimer > 0 ? (Math.random()-0.5)*0.5 : 0;
    var sy = hitTimer > 0 ? (Math.random()-0.5)*0.4 : 0;
    var vp = engine.beginFrame([0.02, 0.03, 0.09], [shipX*0.55 + sx, shipY*0.45 + 1.6 + sy, 7.6], [shipX*0.35, shipY*0.35, -16], warpTimer > 0 ? 78 : 62);

    // Distant rotating 3D planet
    engine.draw(vp, planetMesh, MiniGL3D.M4.trs(-11, 5.5, -52, 0.3, now * 0.0003, 0.2));

    // Hyper-stars
    for (var s = 0; s < stars.length; s++) {
      var st = stars[s];
      st.z += spd * 1.4 * dt;
      if (st.z > 6) { st.z = -80; st.x = (Math.random()-0.5)*32; st.y = (Math.random()-0.5)*18; }
      engine.draw(vp, starMesh, MiniGL3D.M4.trs(st.x, st.y, st.z, 0, 0, 0, 1, 1, warpTimer > 0 ? 3.5 : 1));
    }

    // Tumbling 3D asteroids
    for (var a = 0; a < asteroids.length; a++) {
      var ast = asteroids[a];
      ast.z += spd * 0.85 * dt;
      ast.rx += dt * 0.9; ast.ry += dt * 1.1;
      if (ast.z > 7) { ast.z = -78; ast.x = (Math.random()-0.5)*26; ast.y = (Math.random()-0.5)*12; }
      engine.draw(vp, asteroidMesh, MiniGL3D.M4.trs(ast.x, ast.y, ast.z, ast.rx, ast.ry, 0, ast.s, ast.s, ast.s));
    }

    // 4 Glowing 3D Warp Rings
    for (var p = 0; p < 4; p++) {
      engine.draw(vp, portalRingMesh, MiniGL3D.M4.trs(PORTAL_POS[p][0], PORTAL_POS[p][1], portalZ, 0, 0, now * 0.002 * (p%2 ? 1 : -1)), PORTAL_COL[p]);
    }

    // 3D Starfighter + twin plasma thrusters
    var bank = -(tgtX - shipX) * 0.14;
    var pitch = (tgtY - shipY) * 0.09;
    engine.draw(vp, shipMesh, MiniGL3D.M4.trs(shipX, shipY, 0.5, pitch, 0, bank));
    var tScale = warpTimer > 0 ? 1.8 : 0.9 + Math.sin(now * 0.03) * 0.2;
    engine.draw(vp, thrusterMesh, MiniGL3D.M4.trs(shipX - 0.65, shipY - 0.06, 2.0, 0, 0, 0, 0.8, 0.8, tScale));
    engine.draw(vp, thrusterMesh, MiniGL3D.M4.trs(shipX + 0.65, shipY - 0.06, 2.0, 0, 0, 0, 0.8, 0.8, tScale));
    engine.endFrame();
  }
  requestAnimationFrame(frame);

  runIntroCountdown(document.getElementById('cdOverlay'), document.getElementById('cdNum'), function() {
    startTs = Date.now();
    renderQuestion();
  });
})();`;

  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: "Pilot your 3D starfighter through the correct orbital warp portal to jump across sectors and protect your shields!",
  };
}

// ============================================================================
// 3. FLYING PLANE CHALLENGE (Genuine WebGL 3D + Auto 3D Canvas Fallback)
// ============================================================================
export function compileFlyingPlane(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Flying Plane Challenge");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="ringChip">Ring 1 / ${payload.items.length}</span>
      <span class="chip gold" id="altChip">Alt: 3,200 FT</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="planeCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="modeBadge">WebGL 3D</div>
    <div class="stage-badge right" id="knotBadge">210 KT</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Preparing runway takeoff...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Fly through the matching 3D sky ring (A–D) to climb higher!</div>
  </div>
</div>`;

  const cssCode = SHARED_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
${SHARED_WEBGL_3D_CORE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var CORRIDORS = [[-4.0, 2.5], [-1.4, 1.3], [1.4, 2.5], [4.0, 1.3]];
  var RING_TINTS = [[0.98,0.78,0.12],[0.2,0.85,0.65],[0.95,0.4,0.28],[0.45,0.62,1.0]];

  var canvas = document.getElementById('planeCanvas');
  var engine = MiniGL3D.createEngine(canvas, { fogColor: [0.42, 0.72, 0.96], fogDensity: 0.011, lightDir: [0.55, 0.9, 0.35] });
  document.getElementById('modeBadge').textContent = engine.mode === 'webgl' ? 'WebGL 3D' : '3D Software';

  // Procedural 3D Stunt Biplane Mesh
  var planeMesh = engine.uploadMesh(MiniGL3D.mergeMeshes([
    MiniGL3D.buildBox(0.62, 0.55, 2.8, [0.96, 0.66, 0.12], 0, 0, 0),
    MiniGL3D.buildBox(3.8, 0.12, 0.75, [0.92, 0.22, 0.2], 0, 0.48, -0.35),
    MiniGL3D.buildBox(3.5, 0.12, 0.7, [0.92, 0.22, 0.2], 0, -0.18, -0.35),
    MiniGL3D.buildBox(0.1, 0.65, 0.1, [0.22, 0.25, 0.3], -1.2, 0.15, -0.35),
    MiniGL3D.buildBox(0.1, 0.65, 0.1, [0.22, 0.25, 0.3], 1.2, 0.15, -0.35),
    MiniGL3D.buildBox(1.4, 0.08, 0.45, [0.96, 0.66, 0.12], 0, 0.12, 1.25),
    MiniGL3D.buildBox(0.1, 0.72, 0.55, [0.92, 0.22, 0.2], 0, 0.46, 1.25)
  ]));
  var propMesh = engine.uploadMesh(MiniGL3D.buildBox(1.25, 0.12, 0.06, [0.18, 0.2, 0.25]));
  var groundMesh = engine.uploadMesh(MiniGL3D.buildBox(90, 0.3, 150, [0.16, 0.54, 0.34], 0, -4.6, -60));
  var mtnMesh = engine.uploadMesh(MiniGL3D.buildPyramid(4.5, 6.2, [0.14, 0.42, 0.32]));
  var cloudMesh = engine.uploadMesh(MiniGL3D.mergeMeshes([
    MiniGL3D.buildBox(2.8, 0.85, 1.6, [0.97, 0.98, 1.0], 0, 0, 0),
    MiniGL3D.buildBox(1.8, 0.75, 1.2, [0.95, 0.97, 1.0], -0.8, 0.45, 0.1),
    MiniGL3D.buildBox(1.6, 0.65, 1.1, [0.95, 0.97, 1.0], 0.9, 0.35, -0.1)
  ]));
  var skyRingMesh = engine.uploadMesh(MiniGL3D.buildTorusRing(1.45, 0.18, 14, [1, 1, 1]));

  var clouds = [];
  for (var c = 0; c < 12; c++) {
    clouds.push({ x: (Math.random()-0.5)*28, y: 1.5 + Math.random()*6, z: -12 - Math.random()*75 });
  }
  var mtns = [];
  for (var m = 0; m < 14; m++) {
    mtns.push({ x: (m%2===0 ? -1 : 1) * (9 + Math.random()*14), z: -10 - m*8, s: 0.8 + Math.random()*0.9 });
  }

  var idx = 0, score = 0, correct = 0, wrong = 0, altitude = 3200;
  var startTs = Date.now(), locked = true, finished = false;
  var px = 0, py = 1.8, tx = 0, ty = 1.8, boostT = 0, turbT = 0, ringZ = -38;

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true; locked = true;
      EduAudio.victory();
      var sec = finishEduGame(score, correct, wrong, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#fbbf24;">ACE PILOT VICTORY!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Rings Cleared: ' + correct + ' / ' + ITEMS.length + ' · Peak Altitude: ' + altitude + ' FT · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Fly Again</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; correct = 0; wrong = 0; altitude = 3200; finished = false; startTs = Date.now();
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        renderQuestion();
      };
      return;
    }
    var item = ITEMS[idx];
    locked = false;
    ringZ = -38;
    document.getElementById('ringChip').textContent = 'Ring ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('altChip').textContent = 'Alt: ' + altitude.toLocaleString() + ' FT';
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Bank your 3D biplane into the matching golden sky ring!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { flyRing(i, btn); };
      grid.appendChild(btn);
    });
  }

  function flyRing(i, btn) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    tx = CORRIDORS[i][0];
    ty = CORRIDORS[i][1];
    var item = ITEMS[idx];
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b){ b.disabled = true; });
    if (i === item.correctIndex) {
      btn.classList.add('ok');
      score += 120; correct++; altitude += 450; boostT = 1.05;
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">PERFECT RING PASS! +120 pts · Climbing +450 FT</span>';
    } else {
      btn.classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      wrong++; altitude = Math.max(1200, altitude - 200); turbT = 0.6;
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Turbulence! Correct Sky Ring: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('altChip').textContent = 'Alt: ' + altitude.toLocaleString() + ' FT';
    reportEduProgress(score, correct, wrong, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1100);
  }

  document.getElementById('sfxBtn').onclick = function() { this.textContent = EduAudio.toggleMute() ? 'SFX: OFF' : 'SFX: ON'; };
  document.getElementById('bgmBtn').onclick = function() { this.textContent = EduAudio.toggleMusic() ? 'Music: ON' : 'Music: OFF'; };
  window.addEventListener('resize', engine.resize);

  var lastT = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (window.__EDU_PAUSED) return;

    if (boostT > 0) boostT = Math.max(0, boostT - dt);
    if (turbT > 0) turbT = Math.max(0, turbT - dt);
    var spd = boostT > 0 ? 46 : 22;
    document.getElementById('knotBadge').textContent = Math.round(spd * 10.5) + ' KT';

    px += (tx - px) * Math.min(1, dt * 5.5);
    py += (ty - py) * Math.min(1, dt * 5.5);
    ringZ += (boostT > 0 ? 40 : 9) * dt;
    if (ringZ > 7) ringZ = -46;

    var wobX = turbT > 0 ? Math.sin(now * 0.05) * 0.35 : 0;
    var vp = engine.beginFrame([0.36, 0.68, 0.96], [px*0.55 + wobX, py + 1.5, 7.6], [px*0.35, py - 0.1, -18], boostT > 0 ? 72 : 60);

    engine.draw(vp, groundMesh, MiniGL3D.M4.ident());
    for (var m = 0; m < mtns.length; m++) {
      var mt = mtns[m];
      mt.z += spd * 0.75 * dt;
      if (mt.z > 10) mt.z = -95;
      engine.draw(vp, mtnMesh, MiniGL3D.M4.trs(mt.x, -4.6, mt.z, 0, 0, 0, mt.s, mt.s, mt.s));
    }
    for (var c = 0; c < clouds.length; c++) {
      var cl = clouds[c];
      cl.z += spd * 0.5 * dt;
      if (cl.z > 10) { cl.z = -85; cl.x = (Math.random()-0.5)*28; }
      engine.draw(vp, cloudMesh, MiniGL3D.M4.trs(cl.x, cl.y, cl.z));
    }

    for (var r = 0; r < 4; r++) {
      engine.draw(vp, skyRingMesh, MiniGL3D.M4.trs(CORRIDORS[r][0], CORRIDORS[r][1], ringZ, 0, 0, now * 0.0018), RING_TINTS[r]);
    }

    var bank = -(tx - px) * 0.18 + (turbT > 0 ? Math.sin(now * 0.04) * 0.25 : 0);
    var pitch = (ty - py) * 0.12;
    engine.draw(vp, planeMesh, MiniGL3D.M4.trs(px, py, 0.5, pitch, 0, bank));
    engine.draw(vp, propMesh, MiniGL3D.M4.trs(px, py, -0.98, 0, 0, now * 0.032));
    engine.endFrame();
  }
  requestAnimationFrame(frame);

  runIntroCountdown(document.getElementById('cdOverlay'), document.getElementById('cdNum'), function() {
    startTs = Date.now();
    renderQuestion();
  });
})();`;

  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: "Steer your 3D stunt biplane through the matching golden sky ring to gain altitude and score points!",
  };
}

// ============================================================================
// 4. BALLOON POP CHALLENGE (High-Quality Animated 2D Canvas Carnival)
// ============================================================================
export function compileBalloonPop(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Balloon Pop Challenge");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="roundChip">Round 1 / ${payload.items.length}</span>
      <span class="chip gold" id="comboChip">Combo: 0x</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="popCanvas" class="stage-canvas" style="cursor:crosshair"></canvas>
    <div class="stage-badge">Tap Balloon to Pop!</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Loading carnival balloons...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Aim &amp; tap the rising balloon directly on screen (or pick A–D below)!</div>
  </div>
</div>`;

  const cssCode = SHARED_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var PALETTE = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b'];

  var canvas = document.getElementById('popCanvas');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var W = 640, H = 280;

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(300, Math.floor(r.width || 640));
    H = Math.max(220, Math.floor(r.height || 280));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  var idx = 0, score = 0, correct = 0, wrong = 0, combo = 0;
  var startTs = Date.now(), locked = true, finished = false;
  var balloons = [], particles = [], darts = [], floaters = [];
  var mouseX = W / 2, mouseY = H / 2;
  var clouds = [{x:70,y:44,s:1},{x:260,y:32,s:1.25},{x:490,y:54,s:0.9}];

  function spawnBalloons() {
    balloons = [];
    var item = ITEMS[idx];
    if (!item) return;
    var gap = W / 5;
    for (var i = 0; i < 4; i++) {
      balloons.push({
        idx: i,
        key: KEYS[i],
        label: String(item.options[i] || '').slice(0, 18),
        x: gap * (i + 1),
        baseX: gap * (i + 1),
        y: H - 55 - (i % 2) * 32,
        r: Math.min(38, Math.max(28, W * 0.056)),
        color: PALETTE[i],
        phase: i * 1.4,
        popped: false,
        wobble: 0
      });
    }
  }

  function burst(x, y, color) {
    for (var i = 0; i < 26; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 70 + Math.random() * 190;
      particles.push({
        x: x, y: y, vx: Math.cos(ang)*spd, vy: Math.sin(ang)*spd - 40,
        size: 3 + Math.random()*4, color: i % 3 === 0 ? '#fde047' : color, life: 1
      });
    }
  }

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true; locked = true;
      EduAudio.victory();
      var sec = finishEduGame(score, correct, wrong, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#fbbf24;">CARNIVAL CHAMPION!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Popped Correctly: ' + correct + ' / ' + ITEMS.length + ' · Missed: ' + wrong + ' · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Play Again</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; correct = 0; wrong = 0; combo = 0; finished = false; startTs = Date.now();
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        renderQuestion();
      };
      return;
    }
    var item = ITEMS[idx];
    locked = false;
    spawnBalloons();
    document.getElementById('roundChip').textContent = 'Round ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('comboChip').textContent = 'Combo: ' + combo + 'x';
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Pop the matching balloon on the sky stage (or tap an option below)!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + PALETTE[i] + ';color:#fff;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { popChoice(i); };
      grid.appendChild(btn);
    });
  }

  function popChoice(i) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var b = balloons[i];
    if (b) {
      darts.push({ x: W/2, y: H+10, tx: b.x, ty: b.y, t: 0 });
    }
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(el){ el.disabled = true; });
    var isOk = i === item.correctIndex;
    setTimeout(function() {
      if (isOk) {
        if (b) { b.popped = true; burst(b.x, b.y, b.color); }
        if (btns[i]) btns[i].classList.add('ok');
        combo++;
        var pts = 100 + Math.min(combo - 1, 5) * 25;
        score += pts; correct++;
        floaters.push({ x: b ? b.x : W/2, y: b ? b.y : H/2, text: '+' + pts, color: '#34d399', life: 1 });
        EduAudio.pop(); EduAudio.correct();
        document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">POP! +' + pts + ' pts</span>';
      } else {
        if (b) b.wobble = 1;
        if (btns[i]) btns[i].classList.add('no');
        if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
        combo = 0; wrong++;
        floaters.push({ x: b ? b.x : W/2, y: b ? b.y : H/2, text: 'MISS!', color: '#fb7185', life: 1 });
        EduAudio.wrong();
        document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Wrong Balloon! Correct answer: ' + KEYS[item.correctIndex] + '</span>';
      }
      document.getElementById('scoreChip').textContent = score + ' PTS';
      document.getElementById('comboChip').textContent = 'Combo: ' + combo + 'x';
      reportEduProgress(score, correct, wrong, ((idx + 1) / ITEMS.length) * 100);
      idx++;
      setTimeout(renderQuestion, 950);
    }, 160);
  }

  canvas.addEventListener('pointermove', function(e) {
    var rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
  });
  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var rect = canvas.getBoundingClientRect();
    var px = e.clientX - rect.left, py = e.clientY - rect.top;
    mouseX = px; mouseY = py;
    for (var i = 0; i < balloons.length; i++) {
      var b = balloons[i];
      if (!b.popped && Math.hypot(px - b.x, py - b.y) <= b.r + 12) {
        popChoice(b.idx);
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
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0284c7');
    grad.addColorStop(0.65, '#38bdf8');
    grad.addColorStop(1, '#bae6fd');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Drifting clouds
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    clouds.forEach(function(cl) {
      cl.x += 12 * dt;
      if (cl.x > W + 60) cl.x = -70;
      ctx.beginPath();
      ctx.arc(cl.x, cl.y, 18*cl.s, 0, Math.PI*2);
      ctx.arc(cl.x+16*cl.s, cl.y-5*cl.s, 22*cl.s, 0, Math.PI*2);
      ctx.arc(cl.x+34*cl.s, cl.y, 16*cl.s, 0, Math.PI*2);
      ctx.fill();
    });

    // Carnival ground hills
    ctx.fillStyle = '#15803d';
    ctx.beginPath(); ctx.ellipse(W*0.25, H+14, W*0.42, 36, 0, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#16a34a';
    ctx.beginPath(); ctx.ellipse(W*0.78, H+16, W*0.44, 38, 0, 0, Math.PI*2); ctx.fill();

    // Floating balloons
    balloons.forEach(function(b) {
      if (b.popped) return;
      b.phase += dt * 2.1;
      b.y -= 14 * dt;
      if (b.y < 52) b.y = H - 42;
      if (b.wobble > 0) b.wobble = Math.max(0, b.wobble - dt * 2.2);
      b.x = b.baseX + Math.sin(b.phase) * 14 + (b.wobble > 0 ? Math.sin(now*0.06)*9 : 0);

      // String
      ctx.strokeStyle = 'rgba(15,23,42,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y + b.r * 1.12);
      ctx.quadraticCurveTo(b.x + Math.sin(b.phase)*8, b.y + b.r + 22, b.x - 4, b.y + b.r + 44);
      ctx.stroke();

      // Glossy oval balloon body
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.r * 0.92, b.r * 1.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Highlight sheen
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(b.x - b.r*0.32, b.y - b.r*0.38, b.r*0.18, b.r*0.32, -0.4, 0, Math.PI*2);
      ctx.fill();

      // Letter badge
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.key, b.x, b.y - 4);
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.fillText(b.label.slice(0, 10), b.x, b.y + 15);
    });

    // Flying darts
    for (var d = darts.length - 1; d >= 0; d--) {
      var dr = darts[d];
      dr.t += dt * 7;
      var cx = dr.x + (dr.tx - dr.x) * Math.min(1, dr.t);
      var cy = dr.y + (dr.ty - dr.y) * Math.min(1, dr.t);
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + 16); ctx.stroke();
      if (dr.t >= 1) darts.splice(d, 1);
    }

    // Confetti particles
    for (var p = particles.length - 1; p >= 0; p--) {
      var pt = particles[p];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 320 * dt; pt.life -= dt * 1.6;
      if (pt.life <= 0) { particles.splice(p, 1); continue; }
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // Score floaters
    for (var f = floaters.length - 1; f >= 0; f--) {
      var fl = floaters[f];
      fl.y -= 36 * dt; fl.life -= dt * 1.2;
      if (fl.life <= 0) { floaters.splice(f, 1); continue; }
      ctx.globalAlpha = Math.max(0, fl.life);
      ctx.fillStyle = fl.color;
      ctx.font = '900 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;

    // Aiming crosshair
    ctx.strokeStyle = 'rgba(15,23,42,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mouseX, mouseY, 13, 0, Math.PI*2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mouseX-18, mouseY); ctx.lineTo(mouseX+18, mouseY); ctx.moveTo(mouseX, mouseY-18); ctx.lineTo(mouseX, mouseY+18); ctx.stroke();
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
    howToPlay: "Aim and pop the rising answer balloon directly on the carnival sky (or tap A–D below) to build combo bursts!",
  };
}

// ============================================================================
// 5. QUIZ WHEEL CHALLENGE (Momentum-Physics Game Show Spinning Wheel Canvas)
// ============================================================================
export function compileQuizWheel(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Quiz Wheel Challenge");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="roundChip">Spin 1 / ${payload.items.length}</span>
      <span class="chip gold" id="multChip">Multiplier: Ready</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap" style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px;background:radial-gradient(circle at center,#1e1b4b,#090d16)">
    <canvas id="wheelCanvas" style="width:260px;height:260px;max-width:100%;display:block;cursor:pointer"></canvas>
    <button type="button" id="spinBtn" style="margin-top:8px;padding:10px 26px;border-radius:12px;border:0;background:linear-gradient(90deg,#f59e0b,#ea580c);color:#fff;font-weight:900;font-size:14px;cursor:pointer;box-shadow:0 6px 20px rgba(245,158,11,.4)">SPIN THE WHEEL!</button>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Spin the prize wheel first to reveal your score multiplier!</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Hit SPIN THE WHEEL to lock your bonus wedge, then answer!</div>
  </div>
</div>`;

  const cssCode = SHARED_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var WEDGES = [
    { label: 'x2 BOOST', mult: 2, bonus: 0, color: '#4f46e5' },
    { label: '+50 STAR', mult: 1, bonus: 50, color: '#059669' },
    { label: 'x3 MEGA', mult: 3, bonus: 0, color: '#d97706' },
    { label: 'x1 SAFE', mult: 1, bonus: 20, color: '#0284c7' },
    { label: 'x2 TURBO', mult: 2, bonus: 25, color: '#db2777' },
    { label: '+75 GOLD', mult: 1, bonus: 75, color: '#7c3aed' },
    { label: 'x2 POWER', mult: 2, bonus: 0, color: '#0d9488' },
    { label: 'x3 JACKPOT', mult: 3, bonus: 50, color: '#dc2626' }
  ];

  var canvas = document.getElementById('wheelCanvas');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.floor(260 * dpr);
  canvas.height = Math.floor(260 * dpr);

  var idx = 0, score = 0, correct = 0, wrong = 0;
  var startTs = Date.now(), finished = false;
  var phase = 'wait_spin'; // wait_spin | spinning | answering
  var angle = 0, angVel = 0, lastWedgeIdx = -1, activeWedge = WEDGES[0];
  var sparks = [];

  var spinBtn = document.getElementById('spinBtn');

  function prepareSpin() {
    if (idx >= ITEMS.length) {
      finished = true;
      spinBtn.style.display = 'none';
      EduAudio.victory();
      var sec = finishEduGame(score, correct, wrong, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#fbbf24;">GRAND WHEEL WINNER!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Correct: ' + correct + ' / ' + ITEMS.length + ' · Wrong: ' + wrong + ' · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Spin Again</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; correct = 0; wrong = 0; finished = false; startTs = Date.now();
        spinBtn.style.display = 'inline-block';
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        prepareSpin();
      };
      return;
    }
    phase = 'wait_spin';
    spinBtn.disabled = false;
    spinBtn.textContent = 'SPIN THE WHEEL!';
    document.getElementById('roundChip').textContent = 'Spin ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('multChip').textContent = 'Multiplier: Spin!';
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('qPrompt').textContent = 'Spin the wheel to unlock your bonus multiplier for Question #' + (idx + 1) + '!';
    document.getElementById('optGrid').innerHTML = '';
    document.getElementById('fbBar').textContent = 'Tap the wheel or click SPIN THE WHEEL above!';
  }

  function triggerSpin() {
    if (phase !== 'wait_spin' || finished || window.__EDU_PAUSED) return;
    phase = 'spinning';
    spinBtn.disabled = true;
    spinBtn.textContent = 'Spinning...';
    angVel = 14 + Math.random() * 8;
    EduAudio.tick();
  }

  function revealQuestion() {
    phase = 'answering';
    var item = ITEMS[idx];
    document.getElementById('multChip').textContent = activeWedge.label;
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').innerHTML = '<span style="color:#fbbf24;">Active Prize Wedge: ' + activeWedge.label + ' — Answer correctly to claim it!</span>';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { answerWheel(i, btn); };
      grid.appendChild(btn);
    });
  }

  function answerWheel(i, btn) {
    if (phase !== 'answering' || finished || window.__EDU_PAUSED) return;
    phase = 'wait_spin';
    var item = ITEMS[idx];
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b){ b.disabled = true; });
    if (i === item.correctIndex) {
      btn.classList.add('ok');
      var pts = 100 * activeWedge.mult + activeWedge.bonus;
      score += pts; correct++;
      for (var s = 0; s < 24; s++) {
        var a = Math.random() * Math.PI * 2, sp = 50 + Math.random()*130;
        sparks.push({ x: 130, y: 130, vx: Math.cos(a)*sp, vy: Math.sin(a)*sp, life: 1, col: s%2 ? '#fbbf24' : '#34d399' });
      }
      EduAudio.correct();
      document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">JACKPOT! +' + pts + ' pts (' + activeWedge.label + ')</span>';
    } else {
      btn.classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      wrong++;
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Not quite! Correct answer: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    reportEduProgress(score, correct, wrong, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(prepareSpin, 1050);
  }

  spinBtn.onclick = triggerSpin;
  canvas.onclick = triggerSpin;
  document.getElementById('sfxBtn').onclick = function() { this.textContent = EduAudio.toggleMute() ? 'SFX: OFF' : 'SFX: ON'; };
  document.getElementById('bgmBtn').onclick = function() { this.textContent = EduAudio.toggleMusic() ? 'Music: ON' : 'Music: OFF'; };

  var lastT = performance.now();
  function draw(now) {
    requestAnimationFrame(draw);
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (window.__EDU_PAUSED) return;

    var slice = (Math.PI * 2) / WEDGES.length;
    if (phase === 'spinning') {
      angle += angVel * dt;
      angVel *= Math.pow(0.24, dt);
      // Pointer is at top (-PI/2)
      var norm = (((-Math.PI / 2 - angle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      var wIdx = Math.floor(norm / slice) % WEDGES.length;
      if (wIdx !== lastWedgeIdx) {
        lastWedgeIdx = wIdx;
        EduAudio.tick();
      }
      if (angVel < 0.14) {
        angVel = 0;
        activeWedge = WEDGES[wIdx];
        EduAudio.boost();
        revealQuestion();
      }
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 260, 260);
    var cx = 130, cy = 134, R = 112;

    // Outer metallic rim
    ctx.beginPath(); ctx.arc(cx, cy, R + 7, 0, Math.PI*2);
    ctx.fillStyle = '#f59e0b'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#fde68a'; ctx.stroke();

    // Wedges
    for (var i = 0; i < WEDGES.length; i++) {
      var a0 = angle + i * slice, a1 = a0 + slice;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a1); ctx.closePath();
      ctx.fillStyle = WEDGES[i].color; ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a0 + slice / 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 11px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(WEDGES[i].label, R - 12, 0);
      ctx.restore();
    }

    // Rim pegs
    for (var p = 0; p < WEDGES.length; p++) {
      var pa = angle + p * slice;
      ctx.beginPath(); ctx.arc(cx + Math.cos(pa)*(R+2), cy + Math.sin(pa)*(R+2), 3, 0, Math.PI*2);
      ctx.fillStyle = '#fffbeb'; ctx.fill();
    }

    // Center hub
    ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI*2);
    ctx.fillStyle = '#0f172a'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#fbbf24'; ctx.stroke();
    ctx.fillStyle = '#fbbf24'; ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('SPIN', cx, cy);

    // Top pointer ticker
    ctx.beginPath();
    ctx.moveTo(cx, cy - R + 6);
    ctx.lineTo(cx - 11, cy - R - 15);
    ctx.lineTo(cx + 11, cy - R - 15);
    ctx.closePath();
    ctx.fillStyle = '#fef08a'; ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 2; ctx.stroke();

    // Sparks
    for (var k = sparks.length - 1; k >= 0; k--) {
      var sp = sparks[k];
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt * 1.8;
      if (sp.life <= 0) { sparks.splice(k, 1); continue; }
      ctx.globalAlpha = Math.max(0, sp.life);
      ctx.fillStyle = sp.col;
      ctx.fillRect(sp.x, sp.y, 4, 4);
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(draw);

  runIntroCountdown(document.getElementById('cdOverlay'), document.getElementById('cdNum'), function() {
    startTs = Date.now();
    prepareSpin();
  });
})();`;

  return {
    htmlCode,
    cssCode,
    jsCode,
    howToPlay: "Spin the physics prize wheel to land on a multiplier or bonus wedge, then answer correctly to multiply your points!",
  };
}
