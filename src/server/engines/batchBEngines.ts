import { CompiledGameOutput } from "../eduGameEngines";
import { ExtendedGamePayload } from "./batchAEngines";
import {
  escapeHtml,
  safeJson,
  SHARED_AUDIO_AND_BRIDGE_JS,
} from "./sharedRuntime";

const BATCH_B_HUD_CSS = `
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
.stage-canvas{display:block;width:100%;height:265px;touch-action:manipulation;cursor:pointer}
@media(min-width:640px){.stage-canvas{height:305px}}
.cd-overlay{position:absolute;inset:0;background:rgba(5,8,17,.84);display:flex;align-items:center;justify-content:center;z-index:20;transition:opacity .22s}
.cd-num{font-size:64px;font-weight:900;letter-spacing:.04em;color:#fbbf24;text-shadow:0 8px 30px rgba(251,191,36,.45);animation:cdPop .45s ease}
.cd-go{color:#34d399;text-shadow:0 8px 30px rgba(52,211,153,.5)}
@keyframes cdPop{0%{transform:scale(.5);opacity:.2}70%{transform:scale(1.16);opacity:1}100%{transform:scale(1)}}
.stage-badge{position:absolute;top:10px;left:10px;background:rgba(15,23,42,.84);border:1px solid rgba(148,163,184,.28);color:#e2e8f0;padding:4px 10px;border-radius:9px;font-size:11px;font-weight:800;pointer-events:none;font-variant-numeric:tabular-nums}
.stage-badge.right{left:auto;right:10px}
.q-panel{background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px}
.q-prompt{font-size:16px;font-weight:800;line-height:1.45;color:#fff;margin:0}
.opt-grid{display:grid;grid-template-columns:1fr;gap:8px}
@media(min-width:560px){.opt-grid{grid-template-columns:1fr 1fr}}
.opt-btn{display:flex;align-items:center;gap:10px;text-align:left;padding:11px 13px;border-radius:12px;border:1.5px solid #334155;background:#1e293b;color:#f8fafc;font-size:14px;font-weight:700;cursor:pointer;transition:transform .12s,border-color .15s,background .15s}
.opt-btn:hover:not(:disabled){border-color:#38bdf8;background:#172554;transform:translateY(-1px)}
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
// 1. FOOTBALL QUIZ CHALLENGE (Interactive Penalty Shootout + Power Sweet-Spot)
// ============================================================================
export function compileFootballQuiz(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Football Quiz Challenge");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="kickChip">Kick 1 / ${payload.items.length}</span>
      <span class="chip gold" id="matchChip">YOU 0 - 0 GK</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="fbCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="powerBadge">Power: Aim Corner A–D</div>
    <div class="stage-badge right" id="streakBadge">Streak: 0x</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Stepping up to the penalty spot...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Tap a corner target directly inside the goal net (A–D) when the Power Bar hits GOLD!</div>
  </div>
</div>`;

  const cssCode = BATCH_B_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var ZONE_COLORS = ['#38bdf8', '#10b981', '#f59e0b', '#ec4899'];

  var canvas = document.getElementById('fbCanvas');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var W = 640, H = 290;

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(300, Math.floor(r.width || 640));
    H = Math.max(220, Math.floor(r.height || 290));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  var idx = 0, score = 0, goals = 0, saves = 0, streak = 0;
  var startTs = Date.now(), locked = true, finished = false;
  var powerPhase = 0, powerVal = 0.5;
  var ball = { x: 0.5, y: 0.86, sx: 0.5, sy: 0.86, tx: 0.5, ty: 0.35, t: 1, spin: 0, state: 'ready', rx: 0, ry: 0 };
  var gk = { x: 0.5, tx: 0.5, dive: 0, targetDive: 0 };
  var netRipple = 0, bannerText = '', bannerColor = '#34d399', bannerLife = 0;
  var confetti = [], crowdWave = 0;

  function getGoalBox() {
    var gw = Math.min(W * 0.68, 420);
    var gh = H * 0.42;
    return { x: (W - gw) / 2, y: H * 0.17, w: gw, h: gh };
  }

  function getZones() {
    var g = getGoalBox();
    return [
      { idx: 0, x: g.x + g.w * 0.16, y: g.y + g.h * 0.28, r: Math.min(28, g.w * 0.085) },
      { idx: 1, x: g.x + g.w * 0.16, y: g.y + g.h * 0.74, r: Math.min(28, g.w * 0.085) },
      { idx: 2, x: g.x + g.w * 0.84, y: g.y + g.h * 0.28, r: Math.min(28, g.w * 0.085) },
      { idx: 3, x: g.x + g.w * 0.84, y: g.y + g.h * 0.74, r: Math.min(28, g.w * 0.085) }
    ];
  }

  function spawnConfetti(x, y) {
    var cols = ['#fbbf24', '#34d399', '#38bdf8', '#f472b6', '#ffffff'];
    for (var i = 0; i < 34; i++) {
      var a = Math.random() * Math.PI * 2, s = 70 + Math.random() * 190;
      confetti.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, c: cols[i % cols.length], life: 1, sz: 4 + Math.random() * 4 });
    }
  }

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true; locked = true;
      EduAudio.victory();
      var sec = finishEduGame(score, goals, saves, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#34d399;">FULL TIME! MATCH COMPLETE</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Goals Scored: ' + goals + ' / ' + ITEMS.length + ' · Saved by GK: ' + saves + ' · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Play New Match</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; goals = 0; saves = 0; streak = 0; finished = false; startTs = Date.now();
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        renderQuestion();
      };
      return;
    }
    var item = ITEMS[idx];
    locked = false;
    ball.x = 0.5; ball.y = 0.86; ball.t = 1; ball.state = 'ready';
    gk.tx = 0.5; gk.targetDive = 0;
    document.getElementById('kickChip').textContent = 'Kick ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('matchChip').textContent = 'YOU ' + goals + ' - ' + saves + ' GK';
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('streakBadge').textContent = 'Streak: ' + streak + 'x';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Aim directly at Goal Corner A–D (hit GOLD on Power Meter for +25 Top-Bins Bonus)!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + ZONE_COLORS[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { takeKick(i); };
      grid.appendChild(btn);
    });
  }

  function takeKick(zoneIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var zones = getZones();
    var z = zones[zoneIdx] || zones[0];
    var isGoal = zoneIdx === item.correctIndex;
    var sweetSpot = Math.abs(powerVal - 0.5) <= 0.16;

    ball.sx = 0.5; ball.sy = 0.86;
    ball.tx = z.x / W; ball.ty = z.y / H;
    ball.t = 0; ball.state = isGoal ? 'shooting_goal' : 'shooting_save';

    // Goalkeeper dives opposite on goal, or straight to the corner on save
    var isLeft = zoneIdx < 2;
    if (isGoal) {
      gk.tx = isLeft ? 0.68 : 0.32;
      gk.targetDive = isLeft ? 0.65 : -0.65;
    } else {
      gk.tx = z.x / W;
      gk.targetDive = isLeft ? -0.78 : 0.78;
    }

    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });
    EduAudio.tick();

    setTimeout(function() {
      if (isGoal) {
        if (btns[zoneIdx]) btns[zoneIdx].classList.add('ok');
        goals++; streak++;
        var bonus = sweetSpot ? 25 : 0;
        var pts = 100 + Math.min(streak - 1, 4) * 20 + bonus;
        score += pts;
        netRipple = 1.0;
        bannerText = sweetSpot ? 'TOP BINS GOAL! +' + pts : 'GOAL! +' + pts;
        bannerColor = '#34d399'; bannerLife = 1.2;
        spawnConfetti(z.x, z.y);
        EduAudio.boost();
        document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">GOAL! +' + pts + ' pts' + (sweetSpot ? ' (Power Sweet-Spot +25!)' : '') + (item.explanation ? ' — ' + item.explanation.replace(/</g,'&lt;') : '') + '</span>';
      } else {
        if (btns[zoneIdx]) btns[zoneIdx].classList.add('no');
        if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
        saves++; streak = 0;
        ball.state = 'rebound';
        ball.rx = isLeft ? -0.25 : 0.25;
        ball.ry = 0.28;
        bannerText = 'SAVED BY KEEPER!';
        bannerColor = '#fb7185'; bannerLife = 1.1;
        EduAudio.wrong();
        document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Keeper deflected the shot! Winning corner: ' + KEYS[item.correctIndex] + '</span>';
      }
      document.getElementById('scoreChip').textContent = score + ' PTS';
      document.getElementById('matchChip').textContent = 'YOU ' + goals + ' - ' + saves + ' GK';
      document.getElementById('streakBadge').textContent = 'Streak: ' + streak + 'x';
      reportEduProgress(score, goals, saves, ((idx + 1) / ITEMS.length) * 100);
      idx++;
      setTimeout(renderQuestion, 1150);
    }, 360);
  }

  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var zones = getZones();
    for (var i = 0; i < zones.length; i++) {
      if (Math.hypot(px - zones[i].x, py - zones[i].y) <= zones[i].r + 16) {
        takeKick(i);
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

    crowdWave += dt * 3.5;
    if (!locked) {
      powerPhase += dt * 3.1;
      powerVal = 0.5 + Math.sin(powerPhase) * 0.48;
      var inSweet = Math.abs(powerVal - 0.5) <= 0.16;
      document.getElementById('powerBadge').textContent = inSweet ? 'POWER: SWEET SPOT (+25)!' : 'Power: Aim Corner A–D';
    }
    if (netRipple > 0) netRipple = Math.max(0, netRipple - dt * 1.4);
    if (bannerLife > 0) bannerLife = Math.max(0, bannerLife - dt);

    gk.x += (gk.tx - gk.x) * Math.min(1, dt * 9);
    gk.dive += (gk.targetDive - gk.dive) * Math.min(1, dt * 10);

    if (ball.state === 'shooting_goal' || ball.state === 'shooting_save') {
      ball.t = Math.min(1, ball.t + dt * 2.9);
      var ease = 1 - Math.pow(1 - ball.t, 2);
      ball.x = ball.sx + (ball.tx - ball.sx) * ease + Math.sin(ball.t * Math.PI) * (ball.tx < 0.5 ? -0.05 : 0.05);
      ball.y = ball.sy + (ball.ty - ball.sy) * ease - Math.sin(ball.t * Math.PI) * 0.12;
      ball.spin += dt * 18;
    } else if (ball.state === 'rebound') {
      ball.x += ball.rx * dt * 1.6;
      ball.y += ball.ry * dt * 1.6;
      ball.spin -= dt * 14;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Night stadium sky + floodlights
    var sky = ctx.createLinearGradient(0, 0, 0, H * 0.5);
    sky.addColorStop(0, '#090d24');
    sky.addColorStop(1, '#1e293b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Stadium floodlight beams
    ctx.fillStyle = 'rgba(254, 240, 138, 0.08)';
    ctx.beginPath(); ctx.moveTo(W * 0.12, 0); ctx.lineTo(W * 0.45, H * 0.65); ctx.lineTo(0, H * 0.65); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W * 0.88, 0); ctx.lineTo(W, H * 0.65); ctx.lineTo(W * 0.55, H * 0.65); ctx.fill();

    // Animated crowd stands
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(0, H * 0.16, W, H * 0.28);
    var crowdCols = ['#ef4444', '#38bdf8', '#fbbf24', '#34d399', '#e2e8f0'];
    for (var cx = 8; cx < W; cx += 14) {
      var jump = (netRipple > 0 ? Math.abs(Math.sin(crowdWave * 3 + cx)) * 7 : Math.sin(crowdWave + cx * 0.15) * 1.5);
      ctx.fillStyle = crowdCols[(cx / 14 | 0) % crowdCols.length];
      ctx.beginPath(); ctx.arc(cx, H * 0.29 - jump, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 5, H * 0.36 - jump * 0.7, 3.4, 0, Math.PI * 2); ctx.fill();
    }

    // Lush striped football pitch
    var pitchY = H * 0.44;
    for (var s = 0; s < 6; s++) {
      ctx.fillStyle = s % 2 === 0 ? '#15803d' : '#166534';
      ctx.fillRect(0, pitchY + s * ((H - pitchY) / 6), W, (H - pitchY) / 6 + 1);
    }
    // Penalty box chalk lines
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(W * 0.14, pitchY + 8, W * 0.72, H * 0.36);
    ctx.beginPath(); ctx.arc(W * 0.5, H * 0.86, 4, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();

    // Goal frame + rippling net
    var g = getGoalBox();
    ctx.fillStyle = 'rgba(15,23,42,0.45)';
    ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.strokeStyle = 'rgba(226,232,240,0.38)';
    ctx.lineWidth = 1;
    for (var nx = g.x; nx <= g.x + g.w; nx += 16) {
      var wob = netRipple * Math.sin(now * 0.03 + nx * 0.08) * 7;
      ctx.beginPath(); ctx.moveTo(nx, g.y); ctx.quadraticCurveTo(nx + wob, g.y + g.h * 0.5, nx, g.y + g.h); ctx.stroke();
    }
    for (var ny = g.y; ny <= g.y + g.h; ny += 14) {
      var wobY = netRipple * Math.sin(now * 0.03 + ny * 0.1) * 5;
      ctx.beginPath(); ctx.moveTo(g.x, ny); ctx.quadraticCurveTo(g.x + g.w * 0.5, ny + wobY, g.x + g.w, ny); ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(g.x, g.y + g.h); ctx.lineTo(g.x, g.y); ctx.lineTo(g.x + g.w, g.y); ctx.lineTo(g.x + g.w, g.y + g.h);
    ctx.stroke();

    // 4 Clickable Target Corners (A–D)
    var zones = getZones();
    zones.forEach(function(z, i) {
      var pulse = locked ? 0 : Math.sin(now * 0.006 + i) * 2.5;
      ctx.save();
      ctx.beginPath(); ctx.arc(z.x, z.y, z.r + pulse, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15,23,42,0.68)'; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = ZONE_COLORS[i]; ctx.stroke();
      ctx.fillStyle = ZONE_COLORS[i];
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KEYS[i], z.x, z.y);
      ctx.restore();
    });

    // Animated Goalkeeper
    ctx.save();
    ctx.translate(gk.x * W, g.y + g.h - 22);
    ctx.rotate(gk.dive);
    // Torso jersey
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-13, -34, 26, 28);
    // Arms & gloves
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-12, -28); ctx.lineTo(-30, -38); ctx.moveTo(12, -28); ctx.lineTo(30, -38); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-32, -39, 6, 0, Math.PI * 2); ctx.arc(32, -39, 6, 0, Math.PI * 2); ctx.fill();
    // Shorts & legs
    ctx.fillStyle = '#0f172a'; ctx.fillRect(-11, -6, 9, 18); ctx.fillRect(2, -6, 9, 18);
    // Head
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(0, -44, 10, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Soccer Ball with shadow + spin
    var bx = ball.x * W, by = ball.y * H;
    var bScale = 1.0 - (1 - ball.y / 0.86) * 0.42;
    var bRad = Math.max(9, 16 * bScale);
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath(); ctx.ellipse(bx, Math.min(H - 12, by + bRad + 5), bRad * 0.9, bRad * 0.35, 0, 0, Math.PI * 2); ctx.fill();

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ball.spin);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 0, bRad, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#1e293b';
    for (var p = 0; p < 5; p++) {
      var pa = p * (Math.PI * 2 / 5);
      ctx.beginPath(); ctx.arc(Math.cos(pa) * bRad * 0.55, Math.sin(pa) * bRad * 0.55, bRad * 0.24, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Power Sweet-Spot Bar at bottom left
    var barW = 140, barH = 12, barX = 14, barY = H - 24;
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
    var pGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    pGrad.addColorStop(0, '#ef4444'); pGrad.addColorStop(0.36, '#f59e0b'); pGrad.addColorStop(0.5, '#34d399'); pGrad.addColorStop(0.64, '#f59e0b'); pGrad.addColorStop(1, '#ef4444');
    ctx.fillStyle = pGrad;
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(barX + powerVal * barW - 2, barY - 4, 4, barH + 8);

    // Confetti
    for (var c = confetti.length - 1; c >= 0; c--) {
      var cf = confetti[c];
      cf.x += cf.vx * dt; cf.y += cf.vy * dt; cf.vy += 280 * dt; cf.life -= dt * 1.1;
      if (cf.life <= 0) { confetti.splice(c, 1); continue; }
      ctx.globalAlpha = Math.max(0, cf.life);
      ctx.fillStyle = cf.c;
      ctx.fillRect(cf.x, cf.y, cf.sz, cf.sz);
    }
    ctx.globalAlpha = 1;

    // Goal/Save overlay banner
    if (bannerLife > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, bannerLife * 1.5);
      ctx.fillStyle = 'rgba(9,13,22,0.78)';
      ctx.fillRect(W * 0.2, H * 0.44, W * 0.6, 46);
      ctx.strokeStyle = bannerColor; ctx.lineWidth = 2;
      ctx.strokeRect(W * 0.2, H * 0.44, W * 0.6, 46);
      ctx.fillStyle = bannerColor;
      ctx.font = '900 20px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(bannerText, W * 0.5, H * 0.44 + 23);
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
    howToPlay: "Tap the correct corner target (A–D) inside the stadium goal net — time your shot with the gold Power Sweet-Spot for a +25 Top-Bins Bonus!",
  };
}

// ============================================================================
// 2. BASKETBALL SHOOTING QUIZ (Parabolic Arc + 15s Shot Clock + Swish Physics)
// ============================================================================
export function compileBasketballQuiz(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Basketball Shooting Quiz");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="shotChip">Shot 1 / ${payload.items.length}</span>
      <span class="chip warn" id="clockChip">Shot Clock: 15s</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="bbCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="fireBadge">3PT Arc Ready</div>
    <div class="stage-badge right" id="swishBadge">Swishes: 0</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Warming up on the hardwood...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Beat the 15-second shot clock! Tap a glowing court marker (A–D) to sink a 3-pointer!</div>
  </div>
</div>`;

  const cssCode = BATCH_B_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var SPOT_COLS = ['#f97316', '#38bdf8', '#22c55e', '#a855f7'];

  var canvas = document.getElementById('bbCanvas');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var W = 640, H = 290;

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(300, Math.floor(r.width || 640));
    H = Math.max(220, Math.floor(r.height || 290));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  var idx = 0, score = 0, swishes = 0, misses = 0, streak = 0;
  var startTs = Date.now(), locked = true, finished = false;
  var shotClock = 15;
  var netSwing = 0, sparks = [], trail = [];
  var ball = { x: 120, y: 210, vx: 0, vy: 0, rot: 0, flying: false, willMake: false, resolved: false, phase: 0 };

  function getHoop() {
    return { x: W * 0.80, y: H * 0.36, rimR: 22 };
  }

  function getSpots() {
    return [
      { idx: 0, x: W * 0.14, y: H * 0.78 },
      { idx: 1, x: W * 0.28, y: H * 0.83 },
      { idx: 2, x: W * 0.42, y: H * 0.83 },
      { idx: 3, x: W * 0.56, y: H * 0.78 }
    ];
  }

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true; locked = true;
      EduAudio.victory();
      var sec = finishEduGame(score, swishes, misses, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#fb923c;">BUZZER BEATER VICTORY!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Swishes Made: ' + swishes + ' / ' + ITEMS.length + ' · Rim Misses: ' + misses + ' · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Play Next Quarter</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; swishes = 0; misses = 0; streak = 0; finished = false; startTs = Date.now();
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        renderQuestion();
      };
      return;
    }
    var item = ITEMS[idx];
    locked = false;
    shotClock = 15;
    var spots = getSpots();
    ball.x = spots[0].x; ball.y = spots[0].y - 26; ball.flying = false; ball.resolved = false; trail = [];
    document.getElementById('shotChip').textContent = 'Shot ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('clockChip').textContent = 'Shot Clock: 15s';
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('swishBadge').textContent = 'Swishes: ' + swishes;
    document.getElementById('fireBadge').textContent = streak >= 2 ? 'ON FIRE! ' + streak + 'x' : '3PT Arc Ready';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Beat the shot clock! Tap court spot A–D (or options below) to shoot!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + SPOT_COLS[i] + ';color:#fff;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { shootFromSpot(i, false); };
      grid.appendChild(btn);
    });
  }

  function shootFromSpot(spotIdx, timedOut) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var isMake = !timedOut && spotIdx === item.correctIndex;
    var spots = getSpots();
    var sp = spots[spotIdx] || spots[1];
    var hoop = getHoop();

    ball.x = sp.x;
    ball.y = sp.y - 26;
    ball.flying = true;
    ball.willMake = isMake;
    ball.resolved = false;

    // Solve true parabolic velocity to reach hoop (or front rim on miss) in 0.62s
    var flightT = 0.62;
    var g = 740;
    var targetX = isMake ? hoop.x : hoop.x - hoop.rimR - 4;
    var targetY = isMake ? hoop.y - 2 : hoop.y - 8;
    ball.vx = (targetX - ball.x) / flightT;
    ball.vy = (targetY - ball.y - 0.5 * g * flightT * flightT) / flightT;

    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });
    EduAudio.tick();

    setTimeout(function() {
      if (isMake) {
        if (btns[spotIdx]) btns[spotIdx].classList.add('ok');
        swishes++; streak++;
        var clockBonus = Math.round(shotClock * 3);
        var pts = 100 + clockBonus + (streak >= 2 ? 30 : 0);
        score += pts;
        netSwing = 1.0;
        for (var k = 0; k < 24; k++) {
          var a = Math.random() * Math.PI * 2, spd = 50 + Math.random() * 140;
          sparks.push({ x: hoop.x, y: hoop.y + 8, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 40, c: streak >= 2 ? '#fb923c' : '#fde047', life: 1 });
        }
        EduAudio.boost();
        document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">SWISH! +' + pts + ' pts (Speed Bonus +' + clockBonus + ')' + (streak >= 2 ? ' ON FIRE!' : '') + '</span>';
      } else {
        if (!timedOut && btns[spotIdx]) btns[spotIdx].classList.add('no');
        if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
        misses++; streak = 0;
        // Clank bounce off rim
        ball.vx = -150;
        ball.vy = -190;
        EduAudio.wrong();
        document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">' + (timedOut ? 'Shot Clock Buzzer!' : 'Rim Clank!') + ' Winning shot: ' + KEYS[item.correctIndex] + '</span>';
      }
      ball.resolved = true;
      document.getElementById('scoreChip').textContent = score + ' PTS';
      document.getElementById('swishBadge').textContent = 'Swishes: ' + swishes;
      document.getElementById('fireBadge').textContent = streak >= 2 ? 'ON FIRE! ' + streak + 'x' : '3PT Arc Ready';
      reportEduProgress(score, swishes, misses, ((idx + 1) / ITEMS.length) * 100);
      idx++;
      setTimeout(renderQuestion, 1100);
    }, 620);
  }

  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var spots = getSpots();
    for (var i = 0; i < spots.length; i++) {
      if (Math.hypot(px - spots[i].x, py - spots[i].y) <= 28) {
        shootFromSpot(i, false);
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
      shotClock = Math.max(0, shotClock - dt);
      document.getElementById('clockChip').textContent = 'Shot Clock: ' + Math.ceil(shotClock) + 's';
      if (shotClock <= 0) shootFromSpot(0, true);
    }
    if (netSwing > 0) netSwing = Math.max(0, netSwing - dt * 1.6);

    if (ball.flying) {
      ball.vy += 740 * dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.rot += dt * 11;
      trail.push({ x: ball.x, y: ball.y, life: 0.45 });
      if (ball.y > H - 18) {
        ball.y = H - 18;
        ball.vy *= -0.52;
        ball.vx *= 0.78;
      }
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Arena background wall
    var wall = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    wall.addColorStop(0, '#0f172a');
    wall.addColorStop(1, '#1e293b');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, H);

    // Glowing arena scoreboard
    ctx.fillStyle = '#090d16';
    ctx.fillRect(W * 0.34, 14, W * 0.32, 42);
    ctx.strokeStyle = '#f97316'; ctx.lineWidth = 2;
    ctx.strokeRect(W * 0.34, 14, W * 0.32, 42);
    ctx.fillStyle = '#fb923c';
    ctx.font = '900 16px monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('CLOCK :' + String(Math.ceil(shotClock)).padStart(2, '0') + '  PTS ' + score, W * 0.5, 35);

    // Polished hardwood court floor
    var floorY = H * 0.62;
    var wood = ctx.createLinearGradient(0, floorY, 0, H);
    wood.addColorStop(0, '#b45309');
    wood.addColorStop(1, '#78350f');
    ctx.fillStyle = wood;
    ctx.fillRect(0, floorY, W, H - floorY);
    ctx.strokeStyle = 'rgba(254,243,199,0.22)';
    ctx.lineWidth = 1;
    for (var pl = floorY + 12; pl < H; pl += 14) {
      ctx.beginPath(); ctx.moveTo(0, pl); ctx.lineTo(W, pl); ctx.stroke();
    }
    // 3-point painted arc
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(W * 0.85, floorY + 34, W * 0.58, Math.PI * 0.78, Math.PI * 1.15); ctx.stroke();

    // Hoop stanchion, glass backboard, rim & animated nylon net
    var hoop = getHoop();
    ctx.fillStyle = '#334155';
    ctx.fillRect(hoop.x + 30, hoop.y - 36, 10, H - (hoop.y - 36) - 18);
    ctx.fillStyle = 'rgba(226,232,240,0.25)';
    ctx.fillRect(hoop.x + 18, hoop.y - 44, 14, 62);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.strokeRect(hoop.x + 18, hoop.y - 44, 14, 62);
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2;
    ctx.strokeRect(hoop.x + 18, hoop.y - 18, 8, 18);

    // White nylon net with swish wave
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.8;
    for (var ni = -2; ni <= 2; ni++) {
      var topX = hoop.x + ni * 9;
      var botX = hoop.x + ni * 5 + Math.sin(now * 0.025 + ni) * netSwing * 14;
      ctx.beginPath(); ctx.moveTo(topX, hoop.y); ctx.lineTo(botX, hoop.y + 34); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(hoop.x - 16, hoop.y + 14); ctx.lineTo(hoop.x + 16, hoop.y + 14);
    ctx.moveTo(hoop.x - 12, hoop.y + 26); ctx.lineTo(hoop.x + 12, hoop.y + 26); ctx.stroke();

    // Orange rim
    ctx.strokeStyle = '#f97316'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(hoop.x - hoop.rimR, hoop.y); ctx.lineTo(hoop.x + hoop.rimR, hoop.y); ctx.stroke();

    // 4 Interactive Shooting Spots on the Court
    var spots = getSpots();
    spots.forEach(function(sp, i) {
      var glow = locked ? 0 : Math.sin(now * 0.007 + i) * 2;
      ctx.fillStyle = 'rgba(15,23,42,0.75)';
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, 20 + glow, 11 + glow * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = SPOT_COLS[i]; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KEYS[i], sp.x, sp.y);
    });

    // Flame / arc trail
    for (var t = trail.length - 1; t >= 0; t--) {
      var tr = trail[t];
      tr.life -= dt * 1.4;
      if (tr.life <= 0) { trail.splice(t, 1); continue; }
      ctx.globalAlpha = tr.life * 0.8;
      ctx.fillStyle = streak >= 2 ? '#fb923c' : '#fde047';
      ctx.beginPath(); ctx.arc(tr.x, tr.y, 10 * tr.life, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Spinning Basketball
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(ball.rot);
    ctx.fillStyle = '#ea580c';
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#431407'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.moveTo(0, -14); ctx.lineTo(0, 14); ctx.stroke();
    ctx.restore();

    // Swish Sparks
    for (var s = sparks.length - 1; s >= 0; s--) {
      var sk = sparks[s];
      sk.x += sk.vx * dt; sk.y += sk.vy * dt; sk.vy += 260 * dt; sk.life -= dt * 1.5;
      if (sk.life <= 0) { sparks.splice(s, 1); continue; }
      ctx.globalAlpha = Math.max(0, sk.life);
      ctx.fillStyle = sk.c;
      ctx.fillRect(sk.x, sk.y, 4, 4);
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
    howToPlay: "Beat the 15-second shot clock! Tap a glowing court marker (A–D) to launch a parabolic 3-point shot and build an ON FIRE streak!",
  };
}

// ============================================================================
// 3. JUNGLE EXPLORER (Parallax Jungle + Vine Swing + Ancient Totem Stones)
// ============================================================================
export function compileJungleExplorer(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Jungle Explorer");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="trailChip">Ruins 1 / ${payload.items.length}</span>
      <span class="chip gold" id="relicChip">Relics: 0</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="jgCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="biomeBadge">Deep Canopy Trail</div>
    <div class="stage-badge right" id="torchBadge">Torch: Lit</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Entering the ancient emerald jungle...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Tap the right glowing Ancient Totem (A–D) on the jungle trail to swing forward and claim relics!</div>
  </div>
</div>`;

  const cssCode = BATCH_B_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var TOTEM_COLS = ['#34d399', '#fbbf24', '#38bdf8', '#f472b6'];

  var canvas = document.getElementById('jgCanvas');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var W = 640, H = 290;

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(300, Math.floor(r.width || 640));
    H = Math.max(220, Math.floor(r.height || 290));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  var idx = 0, score = 0, relics = 0, wrong = 0;
  var startTs = Date.now(), locked = true, finished = false;
  var scrollX = 0, targetScroll = 0;
  var hero = { x: 84, y: 0, jumpT: 0, swinging: false, slipT: 0 };
  var fireflies = [], leaves = [];
  for (var f = 0; f < 18; f++) {
    fireflies.push({ x: Math.random() * 640, y: 30 + Math.random() * 190, ph: Math.random() * 6 });
  }

  function getTotems() {
    var baseY = H * 0.67;
    return [
      { idx: 0, x: W * 0.36, y: baseY - 22 },
      { idx: 1, x: W * 0.54, y: baseY - 46 },
      { idx: 2, x: W * 0.72, y: baseY - 22 },
      { idx: 3, x: W * 0.88, y: baseY - 46 }
    ];
  }

  function spawnLeaves(x, y, col) {
    for (var i = 0; i < 20; i++) {
      var a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 130;
      leaves.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, c: col, life: 1 });
    }
  }

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true; locked = true;
      EduAudio.victory();
      var sec = finishEduGame(score, relics, wrong, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#fbbf24;">LOST TEMPLE DISCOVERED!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Ancient Relics Found: ' + relics + ' / ' + ITEMS.length + ' · Slips: ' + wrong + ' · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Explore Again</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; relics = 0; wrong = 0; targetScroll = 0; finished = false; startTs = Date.now();
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        renderQuestion();
      };
      return;
    }
    var item = ITEMS[idx];
    locked = false;
    hero.swinging = false; hero.jumpT = 0; hero.slipT = 0;
    document.getElementById('trailChip').textContent = 'Ruins ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('relicChip').textContent = 'Relics: ' + relics;
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('biomeBadge').textContent = idx < ITEMS.length / 2 ? 'Emerald Canopy Trail' : 'Golden Temple Ruins';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Tap the matching glowing Totem Stone (A–D) in the jungle to swing forward!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + TOTEM_COLS[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { pickTotem(i); };
      grid.appendChild(btn);
    });
  }

  function pickTotem(tIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var totems = getTotems();
    var chosen = totems[tIdx] || totems[0];
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });

    if (tIdx === item.correctIndex) {
      if (btns[tIdx]) btns[tIdx].classList.add('ok');
      relics++; score += 110;
      hero.swinging = true; hero.jumpT = 1.0;
      targetScroll += 180;
      spawnLeaves(chosen.x, chosen.y, '#fbbf24');
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">RELIC UNLOCKED! +110 pts' + (item.explanation ? ' — ' + item.explanation.replace(/</g,'&lt;') : '') + '</span>';
    } else {
      if (btns[tIdx]) btns[tIdx].classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      wrong++; hero.slipT = 0.85;
      spawnLeaves(chosen.x, chosen.y, '#fb7185');
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Vine Slip! Safe totem was: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('relicChip').textContent = 'Relics: ' + relics;
    reportEduProgress(score, relics, wrong, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1100);
  }

  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var totems = getTotems();
    for (var i = 0; i < totems.length; i++) {
      if (Math.hypot(px - totems[i].x, py - totems[i].y) <= 32) {
        pickTotem(i);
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

    scrollX += (targetScroll - scrollX) * Math.min(1, dt * 4.5);
    if (hero.jumpT > 0) hero.jumpT = Math.max(0, hero.jumpT - dt * 1.15);
    if (hero.slipT > 0) hero.slipT = Math.max(0, hero.slipT - dt * 1.4);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Misty tropical sky + sunbeams
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#064e3b');
    bg.addColorStop(0.55, '#065f46');
    bg.addColorStop(1, '#022c22');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Sunbeams filtering through canopy
    ctx.fillStyle = 'rgba(253, 224, 71, 0.06)';
    for (var sb = 0; sb < 3; sb++) {
      var sx = ((sb * 230 - scrollX * 0.15) % (W + 180) + W + 180) % (W + 180) - 90;
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx + 90, 0); ctx.lineTo(sx + 180, H); ctx.lineTo(sx + 40, H); ctx.fill();
    }

    // Parallax Ancient Temple Silhouette + Waterfall
    var templeX = ((W * 0.65 - scrollX * 0.2) % (W + 240) + W + 240) % (W + 240) - 100;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.fillRect(templeX, H * 0.34, 110, H * 0.44);
    ctx.fillRect(templeX + 18, H * 0.22, 74, H * 0.14);
    // Shimmering waterfall stripe
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.fillRect(templeX + 42, H * 0.36, 22, H * 0.42);

    // Parallax jungle trees & swaying vines
    for (var tr = 0; tr < 8; tr++) {
      var tx = ((tr * 115 - scrollX * 0.45) % (W + 120) + W + 120) % (W + 120) - 50;
      ctx.fillStyle = '#052e16';
      ctx.fillRect(tx, 0, 16, H * 0.8);
      ctx.strokeStyle = '#15803d'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(tx + 8, 0);
      ctx.quadraticCurveTo(tx + 24 + Math.sin(now * 0.002 + tr) * 14, H * 0.28, tx + 10, H * 0.52);
      ctx.stroke();
    }

    // Jungle mossy trail floor
    var groundY = H * 0.77;
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, groundY, W, H - groundY);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(0, groundY, W, 6);

    // 4 Glowing Ancient Totem Stones (Clickable A–D)
    var totems = getTotems();
    totems.forEach(function(tm, i) {
      var hoverY = Math.sin(now * 0.004 + i * 1.4) * 4;
      ctx.save();
      ctx.translate(tm.x, tm.y + hoverY);
      // Stone plinth
      ctx.fillStyle = '#334155';
      ctx.fillRect(-20, -24, 40, 48);
      ctx.strokeStyle = TOTEM_COLS[i]; ctx.lineWidth = 2.5;
      ctx.strokeRect(-20, -24, 40, 48);
      // Glowing rune circle
      ctx.fillStyle = TOTEM_COLS[i];
      ctx.beginPath(); ctx.arc(0, -2, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 14px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KEYS[i], 0, -2);
      ctx.restore();
    });

    // Animated Explorer Hero (with safari hat, backpack & swinging vine arc!)
    var jumpArc = Math.sin(hero.jumpT * Math.PI) * 72;
    var heroX = 86 + Math.sin(hero.jumpT * Math.PI) * 140 + (hero.slipT > 0 ? Math.sin(now * 0.06) * 8 : 0);
    var heroY = groundY - 6 - jumpArc;
    if (hero.jumpT > 0.05) {
      // Drawn vine held by explorer
      ctx.strokeStyle = '#84cc16'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(heroX + 20, 0); ctx.lineTo(heroX + 8, heroY - 34); ctx.stroke();
    }
    ctx.save();
    ctx.translate(heroX, heroY);
    // Backpack
    ctx.fillStyle = '#92400e'; ctx.fillRect(-16, -32, 9, 18);
    // Explorer outfit
    ctx.fillStyle = '#d97706'; ctx.fillRect(-9, -34, 18, 22);
    // Legs walking
    var leg = Math.sin(scrollX * 0.08) * 5;
    ctx.fillStyle = '#1e293b'; ctx.fillRect(-7, -12, 6, 12 + leg * 0.3); ctx.fillRect(2, -12, 6, 12 - leg * 0.3);
    // Head + Safari Hat
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(0, -42, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b45309'; ctx.fillRect(-14, -50, 28, 4); ctx.fillRect(-9, -56, 18, 7);
    // Glowing Torch
    ctx.fillStyle = '#78350f'; ctx.fillRect(10, -34, 4, 14);
    ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(12, -38, 6 + Math.sin(now * 0.02) * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Glowing Fireflies
    fireflies.forEach(function(fl) {
      fl.ph += dt * 2.2;
      var fx = (fl.x + Math.sin(fl.ph) * 20 + W) % W;
      var fy = fl.y + Math.cos(fl.ph * 1.3) * 10;
      ctx.fillStyle = 'rgba(253, 224, 71, ' + (0.35 + Math.sin(fl.ph * 2) * 0.35) + ')';
      ctx.beginPath(); ctx.arc(fx, fy, 2.5, 0, Math.PI * 2); ctx.fill();
    });

    // Leaf / Relic burst particles
    for (var l = leaves.length - 1; l >= 0; l--) {
      var lf = leaves[l];
      lf.x += lf.vx * dt; lf.y += lf.vy * dt; lf.vy += 200 * dt; lf.life -= dt * 1.4;
      if (lf.life <= 0) { leaves.splice(l, 1); continue; }
      ctx.globalAlpha = Math.max(0, lf.life);
      ctx.fillStyle = lf.c;
      ctx.fillRect(lf.x, lf.y, 5, 5);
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
    howToPlay: "Tap the matching Ancient Totem Stone (A–D) in the jungle to swing forward on vines and collect hidden temple relics!",
  };
}

// ============================================================================
// 4. UNDERWATER ADVENTURE (Deep-Sea Submarine + Sonar Pulse + Pearl Clams)
// ============================================================================
export function compileUnderwaterAdventure(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Underwater Adventure");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="depthChip">Depth: -100m</span>
      <span class="chip gold" id="oxyChip">O₂: 100%</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="uwCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="pearlBadge">Pearls: 0 / ${payload.items.length}</div>
    <div class="stage-badge right">Tap Pearl Clam A–D</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Diving beneath the coral reef...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Pilot your yellow submarine directly to the matching Pearl Clam (A–D) to collect pearls &amp; refill O₂!</div>
  </div>
</div>`;

  const cssCode = BATCH_B_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var CLAM_COLS = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6'];

  var canvas = document.getElementById('uwCanvas');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var W = 640, H = 290;

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(300, Math.floor(r.width || 640));
    H = Math.max(220, Math.floor(r.height || 290));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  var idx = 0, score = 0, pearls = 0, wrong = 0, oxygen = 100, depth = 100;
  var startTs = Date.now(), locked = true, finished = false;
  var sub = { x: 95, y: 145, tx: 95, ty: 145, tilt: 0 };
  var sonarRings = [], bubbles = [], inkClouds = [], fish = [];
  for (var b = 0; b < 22; b++) {
    bubbles.push({ x: Math.random() * 640, y: Math.random() * 290, r: 2 + Math.random() * 4, spd: 18 + Math.random() * 28 });
  }
  for (var f = 0; f < 7; f++) {
    fish.push({ x: Math.random() * 640, y: 40 + Math.random() * 170, spd: 28 + Math.random() * 34, col: f % 2 ? '#fb923c' : '#fde047' });
  }

  function getClams() {
    return [
      { idx: 0, x: W * 0.44, y: H * 0.32 },
      { idx: 1, x: W * 0.64, y: H * 0.56 },
      { idx: 2, x: W * 0.80, y: H * 0.34 },
      { idx: 3, x: W * 0.84, y: H * 0.72 }
    ];
  }

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true; locked = true;
      EduAudio.victory();
      var sec = finishEduGame(score, pearls, wrong, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#38bdf8;">ATLANTIS VAULT REACHED!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Pearls Collected: ' + pearls + ' / ' + ITEMS.length + ' · Final Depth: -' + depth + 'm · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Dive Again</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; pearls = 0; wrong = 0; oxygen = 100; depth = 100; finished = false; startTs = Date.now();
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        renderQuestion();
      };
      return;
    }
    var item = ITEMS[idx];
    locked = false;
    sub.tx = W * 0.16; sub.ty = H * 0.5;
    document.getElementById('depthChip').textContent = 'Depth: -' + depth + 'm';
    document.getElementById('oxyChip').textContent = 'O₂: ' + oxygen + '%';
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('pearlBadge').textContent = 'Pearls: ' + pearls + ' / ' + ITEMS.length;
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Tap a glowing underwater Pearl Clam (A–D) to send a sonar dive!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + CLAM_COLS[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { diveToClam(i); };
      grid.appendChild(btn);
    });
  }

  function diveToClam(cIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var clams = getClams();
    var target = clams[cIdx] || clams[0];
    sub.tx = target.x - 42;
    sub.ty = target.y;
    sonarRings.push({ x: sub.x + 28, y: sub.y, r: 8, life: 1 });

    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });
    EduAudio.tick();

    setTimeout(function() {
      if (cIdx === item.correctIndex) {
        if (btns[cIdx]) btns[cIdx].classList.add('ok');
        pearls++; score += 115; depth += 80; oxygen = Math.min(100, oxygen + 10);
        sonarRings.push({ x: target.x, y: target.y, r: 10, life: 1 });
        EduAudio.boost();
        document.getElementById('fbBar').innerHTML = '<span style="color:#38bdf8;">PEARL COLLECTED! +115 pts · Descending to -' + depth + 'm</span>';
      } else {
        if (btns[cIdx]) btns[cIdx].classList.add('no');
        if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
        wrong++; oxygen = Math.max(20, oxygen - 12);
        for (var k = 0; k < 14; k++) {
          inkClouds.push({ x: target.x + (Math.random() - 0.5) * 30, y: target.y + (Math.random() - 0.5) * 30, r: 10 + Math.random() * 14, life: 1 });
        }
        EduAudio.wrong();
        document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Octopus Ink Cloud! O₂ ' + oxygen + '% — Pearl was in Clam ' + KEYS[item.correctIndex] + '</span>';
      }
      document.getElementById('scoreChip').textContent = score + ' PTS';
      document.getElementById('depthChip').textContent = 'Depth: -' + depth + 'm';
      document.getElementById('oxyChip').textContent = 'O₂: ' + oxygen + '%';
      document.getElementById('pearlBadge').textContent = 'Pearls: ' + pearls + ' / ' + ITEMS.length;
      reportEduProgress(score, pearls, wrong, ((idx + 1) / ITEMS.length) * 100);
      idx++;
      setTimeout(renderQuestion, 1050);
    }, 320);
  }

  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var clams = getClams();
    for (var i = 0; i < clams.length; i++) {
      if (Math.hypot(px - clams[i].x, py - clams[i].y) <= 32) {
        diveToClam(i);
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

    var dx = sub.tx - sub.x, dy = sub.ty - sub.y;
    sub.x += dx * Math.min(1, dt * 6);
    sub.y += dy * Math.min(1, dt * 6);
    sub.tilt = Math.max(-0.35, Math.min(0.35, dy * 0.008));

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Deep-sea gradient
    var sea = ctx.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, '#0369a1');
    sea.addColorStop(0.5, '#0c4a6e');
    sea.addColorStop(1, '#082f49');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, W, H);

    // Volumetric underwater light rays
    ctx.fillStyle = 'rgba(186, 230, 253, 0.07)';
    for (var r = 0; r < 4; r++) {
      var rx = r * (W / 3.5) + Math.sin(now * 0.0008 + r) * 24;
      ctx.beginPath(); ctx.moveTo(rx, 0); ctx.lineTo(rx + 46, 0); ctx.lineTo(rx + 120, H); ctx.lineTo(rx + 25, H); ctx.fill();
    }

    // Swaying Kelp Forest on sea floor
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.ellipse(W * 0.5, H + 12, W * 0.65, 36, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#059669'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (var kp = 26; kp < W; kp += 52) {
      var sw = Math.sin(now * 0.002 + kp) * 10;
      ctx.beginPath(); ctx.moveTo(kp, H); ctx.quadraticCurveTo(kp + sw, H - 36, kp - sw * 0.6, H - 68); ctx.stroke();
    }

    // Schooling tropical fish
    fish.forEach(function(fs) {
      fs.x -= fs.spd * dt;
      if (fs.x < -30) { fs.x = W + 30; fs.y = 35 + Math.random() * (H - 100); }
      ctx.fillStyle = fs.col;
      ctx.beginPath(); ctx.ellipse(fs.x, fs.y, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(fs.x + 9, fs.y); ctx.lineTo(fs.x + 17, fs.y - 6); ctx.lineTo(fs.x + 17, fs.y + 6); ctx.fill();
    });

    // Rising bubbles
    ctx.strokeStyle = 'rgba(224,242,254,0.55)'; ctx.lineWidth = 1.2;
    bubbles.forEach(function(bb) {
      bb.y -= bb.spd * dt;
      if (bb.y < -8) { bb.y = H + 8; bb.x = Math.random() * W; }
      ctx.beginPath(); ctx.arc(bb.x + Math.sin(now * 0.004 + bb.r) * 3, bb.y, bb.r, 0, Math.PI * 2); ctx.stroke();
    });

    // 4 Glowing Pearl Clams (Clickable A–D)
    var clams = getClams();
    clams.forEach(function(cl, i) {
      var bob = Math.sin(now * 0.0035 + i * 1.6) * 5;
      ctx.save();
      ctx.translate(cl.x, cl.y + bob);
      // Outer shell halves
      ctx.fillStyle = '#1e293b';
      ctx.beginPath(); ctx.ellipse(0, 4, 24, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = CLAM_COLS[i]; ctx.lineWidth = 2.5; ctx.stroke();
      // Glowing pearl core
      ctx.fillStyle = CLAM_COLS[i];
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KEYS[i], 0, 0);
      ctx.restore();
    });

    // Yellow Mini-Submarine with Headlight Cone + Spinning Propeller
    ctx.save();
    ctx.translate(sub.x, sub.y + Math.sin(now * 0.004) * 4);
    ctx.rotate(sub.tilt);
    // Headlight beam
    ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
    ctx.beginPath(); ctx.moveTo(28, 0); ctx.lineTo(130, -34); ctx.lineTo(130, 34); ctx.fill();
    // Conning tower
    ctx.fillStyle = '#d97706'; ctx.fillRect(-6, -24, 16, 12);
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, -31, 4, 9);
    // Hull
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2; ctx.stroke();
    // Porthole window
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(10, -2, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2; ctx.stroke();
    // Spinning rear propeller
    var pH = 4 + Math.abs(Math.sin(now * 0.03)) * 10;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-35, -pH, 5, pH * 2);
    ctx.restore();

    // Sonar Ping Rings
    for (var s = sonarRings.length - 1; s >= 0; s--) {
      var sr = sonarRings[s];
      sr.r += dt * 190; sr.life -= dt * 1.4;
      if (sr.life <= 0) { sonarRings.splice(s, 1); continue; }
      ctx.strokeStyle = 'rgba(56, 189, 248, ' + Math.max(0, sr.life) + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(sr.x, sr.y, sr.r, 0, Math.PI * 2); ctx.stroke();
    }

    // Octopus Ink Clouds
    for (var k = inkClouds.length - 1; k >= 0; k--) {
      var ik = inkClouds[k];
      ik.r += dt * 16; ik.life -= dt * 1.1;
      if (ik.life <= 0) { inkClouds.splice(k, 1); continue; }
      ctx.fillStyle = 'rgba(15, 23, 42, ' + Math.max(0, ik.life * 0.85) + ')';
      ctx.beginPath(); ctx.arc(ik.x, ik.y, ik.r, 0, Math.PI * 2); ctx.fill();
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
    howToPlay: "Tap the matching Pearl Clam (A–D) underwater to steer your yellow submarine, fire sonar pings, and collect glowing pearls!",
  };
}

// ============================================================================
// 5. RIVER CROSSING CHALLENGE (Flowing Current + Drifting Logs + Frog Hop Arc)
// ============================================================================
export function compileRiverCrossing(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "River Crossing Challenge");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="stepChip">Crossing 1 / ${payload.items.length}</span>
      <span class="chip gold" id="bankChip">Progress: 0%</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="rvCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="plankBadge">Planks Built: 0</div>
    <div class="stage-badge right">Tap Floating Log A–D</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Standing on the mossy riverbank...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Tap the sturdy drifting river log (A–D) to leap safely across the rushing water!</div>
  </div>
</div>`;

  const cssCode = BATCH_B_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var LOG_BADGE = ['#f59e0b', '#38bdf8', '#22c55e', '#f472b6'];

  var canvas = document.getElementById('rvCanvas');
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  var W = 640, H = 290;

  function resize() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(300, Math.floor(r.width || 640));
    H = Math.max(220, Math.floor(r.height || 290));
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  var idx = 0, score = 0, safeHops = 0, splashes = 0;
  var startTs = Date.now(), locked = true, finished = false;
  var logDrift = 0;
  var jumper = { x: 64, y: 145, sx: 64, sy: 145, tx: 64, ty: 145, hopT: 1, sinking: false };
  var drops = [], ripples = [];
  var koi = [{ x: 220, y: 80, spd: 28 }, { x: 430, y: 215, spd: -24 }];

  function getLogs(nowMs) {
    var colX = W * 0.50;
    var gapY = (H - 56) / 4;
    var out = [];
    for (var i = 0; i < 4; i++) {
      var drift = Math.sin(nowMs * 0.0022 + i * 1.7) * 26;
      out.push({
        idx: i,
        x: colX + drift,
        y: 38 + gapY * i + gapY * 0.45,
        w: 78,
        h: 32
      });
    }
    return out;
  }

  function spawnSplash(x, y) {
    ripples.push({ x: x, y: y, r: 6, life: 1 });
    for (var i = 0; i < 24; i++) {
      var a = Math.random() * Math.PI * 2, s = 55 + Math.random() * 145;
      drops.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 90, life: 1 });
    }
  }

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true; locked = true;
      EduAudio.victory();
      var sec = finishEduGame(score, safeHops, splashes, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#34d399;">FAR SHORE REACHED!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Safe Hops: ' + safeHops + ' / ' + ITEMS.length + ' · Splashes: ' + splashes + ' · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Cross Again</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; safeHops = 0; splashes = 0; finished = false; startTs = Date.now();
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        renderQuestion();
      };
      return;
    }
    var item = ITEMS[idx];
    locked = false;
    jumper.sinking = false;
    jumper.x = W * 0.14; jumper.y = H * 0.5; jumper.tx = W * 0.14; jumper.ty = H * 0.5; jumper.hopT = 1;
    var pct = Math.round((idx / ITEMS.length) * 100);
    document.getElementById('stepChip').textContent = 'Crossing ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('bankChip').textContent = 'Progress: ' + pct + '%';
    document.getElementById('plankBadge').textContent = 'Planks Built: ' + safeHops;
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Tap the sturdy floating log (A–D) in the river to leap safely!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + LOG_BADGE[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { hopToLog(i); };
      grid.appendChild(btn);
    });
  }

  function hopToLog(lIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var logs = getLogs(performance.now());
    var lg = logs[lIdx] || logs[0];
    jumper.sx = jumper.x; jumper.sy = jumper.y;
    jumper.tx = lg.x; jumper.ty = lg.y;
    jumper.hopT = 0;

    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });
    EduAudio.tick();

    setTimeout(function() {
      if (lIdx === item.correctIndex) {
        if (btns[lIdx]) btns[lIdx].classList.add('ok');
        safeHops++; score += 110;
        ripples.push({ x: lg.x, y: lg.y, r: 8, life: 1 });
        // Second celebratory hop toward far shore
        jumper.sx = lg.x; jumper.sy = lg.y;
        jumper.tx = W * 0.86; jumper.ty = H * 0.5;
        jumper.hopT = 0;
        EduAudio.boost();
        document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">SAFE LANDING! +110 pts · Bridge Plank Secured!</span>';
      } else {
        if (btns[lIdx]) btns[lIdx].classList.add('no');
        if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
        splashes++;
        jumper.sinking = true;
        spawnSplash(lg.x, lg.y);
        EduAudio.wrong();
        document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">SPLASH! Rotten log sank — Safe log was: ' + KEYS[item.correctIndex] + '</span>';
      }
      document.getElementById('scoreChip').textContent = score + ' PTS';
      document.getElementById('plankBadge').textContent = 'Planks Built: ' + safeHops;
      reportEduProgress(score, safeHops, splashes, ((idx + 1) / ITEMS.length) * 100);
      idx++;
      setTimeout(renderQuestion, 1100);
    }, 380);
  }

  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var logs = getLogs(performance.now());
    for (var i = 0; i < logs.length; i++) {
      var lg = logs[i];
      if (Math.abs(px - lg.x) <= lg.w * 0.65 && Math.abs(py - lg.y) <= lg.h * 0.85) {
        hopToLog(i);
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

    logDrift = (logDrift + dt * 55) % 44;
    if (jumper.hopT < 1) {
      jumper.hopT = Math.min(1, jumper.hopT + dt * 2.7);
      jumper.x = jumper.sx + (jumper.tx - jumper.sx) * jumper.hopT;
      jumper.y = jumper.sy + (jumper.ty - jumper.sy) * jumper.hopT;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Rushing River Water
    var rv = ctx.createLinearGradient(0, 0, W, 0);
    rv.addColorStop(0, '#0284c7');
    rv.addColorStop(0.5, '#0369a1');
    rv.addColorStop(1, '#0284c7');
    ctx.fillStyle = rv;
    ctx.fillRect(0, 0, W, H);

    // Animated rushing vertical water streaks
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
    ctx.lineWidth = 2;
    for (var wx = W * 0.24; wx < W * 0.78; wx += 36) {
      for (var wy = -44; wy < H + 44; wy += 44) {
        ctx.beginPath(); ctx.moveTo(wx, wy + logDrift); ctx.lineTo(wx, wy + logDrift + 18); ctx.stroke();
      }
    }

    // Swimming Koi Fish
    koi.forEach(function(k) {
      k.y += k.spd * dt;
      if (k.y > H + 20) k.y = -20;
      if (k.y < -20) k.y = H + 20;
      ctx.fillStyle = 'rgba(251, 146, 60, 0.7)';
      ctx.beginPath(); ctx.ellipse(k.x, k.y, 5, 11, 0, 0, Math.PI * 2); ctx.fill();
    });

    // Left Start Bank & Right Victory Bank
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, W * 0.21, H);
    ctx.fillRect(W * 0.79, 0, W * 0.21, H);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(W * 0.19, 0, 10, H);
    ctx.fillRect(W * 0.79, 0, 10, H);

    // Victory Flag on Right Bank
    ctx.fillStyle = '#fef08a'; ctx.fillRect(W * 0.89, H * 0.22, 4, 46);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.moveTo(W * 0.89 + 4, H * 0.22); ctx.lineTo(W * 0.89 + 30, H * 0.22 + 10); ctx.lineTo(W * 0.89 + 4, H * 0.22 + 20); ctx.fill();

    // Built Wooden Bridge Planks Progress Bar along bottom of river
    var totalPlanks = Math.max(1, ITEMS.length);
    var spanW = W * 0.56;
    for (var pl = 0; pl < safeHops; pl++) {
      var px = W * 0.22 + (pl / totalPlanks) * spanW;
      ctx.fillStyle = '#92400e';
      ctx.fillRect(px, H - 18, Math.max(12, spanW / totalPlanks - 4), 11);
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1;
      ctx.strokeRect(px, H - 18, Math.max(12, spanW / totalPlanks - 4), 11);
    }

    // 4 Drifting Wooden Logs (Clickable A–D)
    var logs = getLogs(now);
    logs.forEach(function(lg, i) {
      ctx.save();
      ctx.translate(lg.x, lg.y);
      // Water shadow
      ctx.fillStyle = 'rgba(8,47,73,0.45)';
      ctx.fillRect(-lg.w / 2 + 3, -lg.h / 2 + 5, lg.w, lg.h);
      // Timber log body
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-lg.w / 2, -lg.h / 2, lg.w, lg.h);
      ctx.strokeStyle = LOG_BADGE[i]; ctx.lineWidth = 2.5;
      ctx.strokeRect(-lg.w / 2, -lg.h / 2, lg.w, lg.h);
      // Bark lines
      ctx.strokeStyle = 'rgba(254,243,199,0.22)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-lg.w * 0.35, -5); ctx.lineTo(lg.w * 0.35, -5); ctx.moveTo(-lg.w * 0.25, 6); ctx.lineTo(lg.w * 0.3, 6); ctx.stroke();
      // Letter badge
      ctx.fillStyle = LOG_BADGE[i];
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KEYS[i], 0, 0);
      ctx.restore();
    });

    // Water Ripples
    for (var rp = ripples.length - 1; rp >= 0; rp--) {
      var rObj = ripples[rp];
      rObj.r += dt * 75; rObj.life -= dt * 1.4;
      if (rObj.life <= 0) { ripples.splice(rp, 1); continue; }
      ctx.strokeStyle = 'rgba(224,242,254,' + Math.max(0, rObj.life) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(rObj.x, rObj.y, rObj.r, 0, Math.PI * 2); ctx.stroke();
    }

    // Animated Jumper Character (Green Frog / River Traveler with Squash & Stretch Parabolic Leap)
    if (!jumper.sinking) {
      var arcH = Math.sin(jumper.hopT * Math.PI) * 44;
      var sc = 1 + Math.sin(jumper.hopT * Math.PI) * 0.28;
      ctx.save();
      ctx.translate(jumper.x, jumper.y - arcH);
      ctx.scale(sc, sc);
      ctx.fillStyle = '#4ade80';
      ctx.beginPath(); ctx.ellipse(0, 0, 16, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#14532d'; ctx.lineWidth = 2; ctx.stroke();
      // Big expressive eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-6, -10, 5, 0, Math.PI * 2); ctx.arc(6, -10, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(-5, -10, 2.3, 0, Math.PI * 2); ctx.arc(7, -10, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Water Splash Droplets
    for (var d = drops.length - 1; d >= 0; d--) {
      var dr = drops[d];
      dr.x += dr.vx * dt; dr.y += dr.vy * dt; dr.vy += 320 * dt; dr.life -= dt * 1.5;
      if (dr.life <= 0) { drops.splice(d, 1); continue; }
      ctx.globalAlpha = Math.max(0, dr.life);
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath(); ctx.arc(dr.x, dr.y, 3.5, 0, Math.PI * 2); ctx.fill();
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
    howToPlay: "Tap the sturdy drifting log (A–D) in the rushing river to hop safely across and build bridge planks to the far shore!",
  };
}
