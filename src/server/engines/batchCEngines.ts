import { CompiledGameOutput } from "../eduGameEngines";
import { ExtendedGamePayload } from "./batchAEngines";
import {
  escapeHtml,
  safeJson,
  SHARED_AUDIO_AND_BRIDGE_JS,
} from "./sharedRuntime";

const BATCH_C_HUD_CSS = `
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
`;

// ============================================================================
// 1. TOWER DEFENCE QUIZ (Pathfinding Enemy Waves, Upgrades & Castle Health)
// ============================================================================
export function compileTowerDefence(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Tower Defence Quiz");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="waveChip">Wave 1 / ${payload.items.length}</span>
      <span class="chip warn" id="hpChip">Castle HP: 100</span>
      <span class="chip gold" id="goldChip">Gold: 0</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="tdCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="towerBadge">Towers: Lv.1 · Tap Tower (50g Upgrade)</div>
    <div class="stage-badge right" id="killBadge">Defeated: 0</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Deploying fortress defence towers...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Answer right to fire cannons &amp; earn Gold — tap any Tower on the map with 50g to upgrade it!</div>
  </div>
</div>`;

  const cssCode = BATCH_C_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var KEY_COLS = ['#38bdf8', '#22c55e', '#f59e0b', '#ec4899'];

  var canvas = document.getElementById('tdCanvas');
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

  var idx = 0, score = 0, correct = 0, wrong = 0, gold = 0, castleHp = 100, defeated = 0;
  var startTs = Date.now(), locked = true, finished = false, shakeT = 0;
  var towers = [
    { rx: 0.25, ry: 0.34, level: 1, name: 'Cannon', color: '#38bdf8', fireFlash: 0 },
    { rx: 0.50, ry: 0.68, level: 1, name: 'Arc', color: '#a855f7', fireFlash: 0 },
    { rx: 0.72, ry: 0.34, level: 1, name: 'Laser', color: '#f59e0b', fireFlash: 0 }
  ];
  var enemies = [], projectiles = [], explosions = [];

  function getWaypoints() {
    return [
      { x: -16, y: H * 0.54 },
      { x: W * 0.24, y: H * 0.54 },
      { x: W * 0.38, y: H * 0.26 },
      { x: W * 0.58, y: H * 0.50 },
      { x: W * 0.76, y: H * 0.62 },
      { x: W * 0.88, y: H * 0.52 }
    ];
  }

  function spawnWave() {
    enemies = [];
    var wp = getWaypoints();
    for (var e = 0; e < 3; e++) {
      enemies.push({
        x: wp[0].x - e * 38,
        y: wp[0].y,
        wpIdx: 1,
        hp: 100,
        maxHp: 100,
        speed: 34 + idx * 3,
        alive: true,
        rushed: false
      });
    }
  }

  function spawnBlast(x, y, col) {
    for (var i = 0; i < 18; i++) {
      var a = Math.random() * Math.PI * 2, s = 45 + Math.random() * 130;
      explosions.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, c: col, life: 1 });
    }
  }

  function updateTowerBadge() {
    var avg = Math.round(((towers[0].level + towers[1].level + towers[2].level) / 3) * 10) / 10;
    document.getElementById('towerBadge').textContent = 'Towers Avg Lv.' + avg + (gold >= 50 ? ' · TAP TOWER TO UPGRADE!' : ' · 50g = Upgrade');
  }

  function endMatch(breached) {
    finished = true; locked = true;
    if (breached) EduAudio.wrong(); else EduAudio.victory();
    var sec = finishEduGame(score, correct, wrong, startTs);
    document.getElementById('qPanel').innerHTML =
      '<div class="win-card' + (breached ? ' defeat' : '') + '">' +
      '<div style="font-size:20px;font-weight:900;color:' + (breached ? '#fb7185' : '#34d399') + ';">' + (breached ? 'CASTLE BREACHED!' : 'FORTRESS DEFENDED!') + '</div>' +
      '<div class="win-score">' + score + ' PTS</div>' +
      '<div class="win-meta">Waves Cleared: ' + correct + ' / ' + ITEMS.length + ' · Castle HP: ' + castleHp + ' · Gold: ' + gold + ' · Time: ' + sec + 's</div>' +
      '<button type="button" class="replay-btn" id="replayBtn">Defend Again</button></div>';
    document.getElementById('replayBtn').onclick = function() {
      idx = 0; score = 0; correct = 0; wrong = 0; gold = 0; castleHp = 100; defeated = 0; finished = false; startTs = Date.now();
      towers.forEach(function(t) { t.level = 1; });
      document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
      renderQuestion();
    };
  }

  function renderQuestion() {
    if (castleHp <= 0) { endMatch(true); return; }
    if (idx >= ITEMS.length) { endMatch(false); return; }
    var item = ITEMS[idx];
    locked = false;
    spawnWave();
    document.getElementById('waveChip').textContent = 'Wave ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('hpChip').textContent = 'Castle HP: ' + castleHp;
    document.getElementById('goldChip').textContent = 'Gold: ' + gold;
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('killBadge').textContent = 'Defeated: ' + defeated;
    updateTowerBadge();
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Answer accurately to unleash Tower Fire! Tap any Tower pad on the map with 50g to upgrade!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + KEY_COLS[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { defendWave(i); };
      grid.appendChild(btn);
    });
  }

  function defendWave(choiceIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });
    var isOk = choiceIdx === item.correctIndex;

    if (isOk) {
      if (btns[choiceIdx]) btns[choiceIdx].classList.add('ok');
      var powerSum = towers[0].level + towers[1].level + towers[2].level;
      var pts = 100 + powerSum * 10;
      score += pts; correct++; gold += 50; defeated += enemies.length;
      // Fire projectiles from all 3 towers at active enemies!
      towers.forEach(function(tw, ti) {
        tw.fireFlash = 0.6;
        var target = enemies[ti % enemies.length];
        if (target) {
          projectiles.push({
            x: tw.rx * W, y: tw.ry * H, tx: Math.max(40, target.x + 28), ty: target.y,
            t: 0, col: tw.color, target: target
          });
        }
      });
      // Auto-upgrade lowest tower if gold >= 100
      if (gold >= 100) {
        var low = towers.slice().sort(function(a, b) { return a.level - b.level; })[0];
        if (low && low.level < 3) { low.level++; gold -= 50; spawnBlast(low.rx * W, low.ry * H, '#fbbf24'); }
      }
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">WAVE OBLITERATED! +' + pts + ' pts · +50 Gold</span>';
    } else {
      if (btns[choiceIdx]) btns[choiceIdx].classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      wrong++;
      castleHp = Math.max(0, castleHp - 25);
      shakeT = 0.55;
      enemies.forEach(function(en) { en.speed = 240; en.rushed = true; });
      spawnBlast(W * 0.90, H * 0.52, '#f43f5e');
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Enemy Breached Gate! -25 Castle HP — Correct: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('hpChip').textContent = 'Castle HP: ' + castleHp;
    document.getElementById('goldChip').textContent = 'Gold: ' + gold;
    document.getElementById('killBadge').textContent = 'Defeated: ' + defeated;
    updateTowerBadge();
    reportEduProgress(score, correct, wrong, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1050);
  }

  // Direct Tower Upgrade Tap on Canvas
  canvas.addEventListener('pointerdown', function(e) {
    if (finished || window.__EDU_PAUSED || gold < 50) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    for (var i = 0; i < towers.length; i++) {
      var tw = towers[i];
      if (tw.level < 3 && Math.hypot(px - tw.rx * W, py - tw.ry * H) <= 30) {
        gold -= 50;
        tw.level++;
        spawnBlast(tw.rx * W, tw.ry * H, '#fbbf24');
        EduAudio.correct();
        document.getElementById('goldChip').textContent = 'Gold: ' + gold;
        updateTowerBadge();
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

    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
    var wp = getWaypoints();

    // Advance pathfinding enemies
    enemies.forEach(function(en) {
      if (!en.alive) return;
      var target = wp[en.wpIdx];
      if (!target) { en.alive = false; return; }
      var dx = target.x - en.x, dy = target.y - en.y;
      var dist = Math.hypot(dx, dy);
      if (dist < 4) {
        en.wpIdx++;
        if (en.wpIdx >= wp.length) {
          if (!en.rushed) { en.wpIdx = 1; en.x = wp[0].x; en.y = wp[0].y; }
          else en.alive = false;
        }
      } else {
        en.x += (dx / dist) * en.speed * dt;
        en.y += (dy / dist) * en.speed * dt;
      }
    });

    // Advance projectiles
    for (var p = projectiles.length - 1; p >= 0; p--) {
      var pr = projectiles[p];
      pr.t += dt * 4.2;
      if (pr.t >= 1) {
        if (pr.target && pr.target.alive) {
          pr.target.alive = false;
          spawnBlast(pr.target.x, pr.target.y, pr.col);
        }
        projectiles.splice(p, 1);
      }
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var sx = shakeT > 0 ? (Math.random() - 0.5) * 8 : 0;
    var sy = shakeT > 0 ? (Math.random() - 0.5) * 6 : 0;
    ctx.save();
    ctx.translate(sx, sy);

    // Highland grass field
    var gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#14532d');
    gr.addColorStop(1, '#064e3b');
    ctx.fillStyle = gr;
    ctx.fillRect(-10, -10, W + 20, H + 20);

    // Winding stone defence path
    ctx.strokeStyle = '#78716c'; ctx.lineWidth = 34; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(wp[0].x, wp[0].y);
    for (var wi = 1; wi < wp.length; wi++) ctx.lineTo(wp[wi].x, wp[wi].y);
    ctx.stroke();
    ctx.strokeStyle = '#a8a29e'; ctx.lineWidth = 26; ctx.stroke();

    // Fortified Castle Gate on Right
    var cx = W * 0.89, cy = H * 0.50;
    ctx.fillStyle = '#475569'; ctx.fillRect(cx - 18, cy - 42, 46, 84);
    ctx.fillStyle = '#64748b'; ctx.fillRect(cx - 22, cy - 50, 14, 14); ctx.fillRect(cx + 16, cy - 50, 14, 14);
    ctx.fillStyle = '#1e293b'; ctx.fillRect(cx - 12, cy - 12, 18, 28);
    // Castle HP bar
    ctx.fillStyle = '#0f172a'; ctx.fillRect(cx - 24, cy - 64, 52, 8);
    ctx.fillStyle = castleHp > 50 ? '#22c55e' : (castleHp > 25 ? '#f59e0b' : '#ef4444');
    ctx.fillRect(cx - 23, cy - 63, Math.max(0, (castleHp / 100) * 50), 6);

    // 3 Upgradeable Towers
    towers.forEach(function(tw) {
      if (tw.fireFlash > 0) tw.fireFlash = Math.max(0, tw.fireFlash - dt);
      var tx = tw.rx * W, ty = tw.ry * H;
      // Upgrade aura if affordable
      if (gold >= 50 && tw.level < 3) {
        ctx.strokeStyle = 'rgba(251,191,36,' + (0.4 + Math.sin(now * 0.008) * 0.4) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(tx, ty, 24, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#1e293b';
      ctx.beginPath(); ctx.arc(tx, ty, 18, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = tw.color; ctx.lineWidth = 2.5 + tw.level * 0.8; ctx.stroke();
      // Turret barrel(s)
      ctx.fillStyle = tw.fireFlash > 0 ? '#fde047' : '#e2e8f0';
      if (tw.level === 1) ctx.fillRect(tx - 4, ty - 14, 8, 14);
      else if (tw.level === 2) { ctx.fillRect(tx - 7, ty - 15, 5, 14); ctx.fillRect(tx + 2, ty - 15, 5, 14); }
      else { ctx.fillRect(tx - 9, ty - 16, 4, 15); ctx.fillRect(tx - 2, ty - 18, 4, 17); ctx.fillRect(tx + 5, ty - 16, 4, 15); }
      ctx.fillStyle = '#fbbf24';
      ctx.font = '900 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Lv.' + tw.level, tx, ty + 28);
    });

    // Marching Enemy Wave
    enemies.forEach(function(en) {
      if (!en.alive) return;
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.arc(en.x, en.y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fecaca'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(en.x - 3, en.y - 2, 2, 0, Math.PI * 2); ctx.arc(en.x + 3, en.y - 2, 2, 0, Math.PI * 2); ctx.fill();
    });

    // Cannonballs & Laser Bolts
    projectiles.forEach(function(pr) {
      var px = pr.x + (pr.tx - pr.x) * pr.t;
      var py = pr.y + (pr.ty - pr.y) * pr.t;
      ctx.strokeStyle = pr.col; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(pr.x, pr.y); ctx.lineTo(px, py); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
    });

    // Explosion Sparks
    for (var e = explosions.length - 1; e >= 0; e--) {
      var ex = explosions[e];
      ex.x += ex.vx * dt; ex.y += ex.vy * dt; ex.life -= dt * 1.8;
      if (ex.life <= 0) { explosions.splice(e, 1); continue; }
      ctx.globalAlpha = Math.max(0, ex.life);
      ctx.fillStyle = ex.c;
      ctx.fillRect(ex.x, ex.y, 4, 4);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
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
    howToPlay: "Answer correctly to fire all defence towers and earn Gold! Tap any tower pad on the map with 50 Gold to upgrade its firepower and protect your Castle HP!",
  };
}

// ============================================================================
// 2. ROBOT BATTLE QUIZ (Mecha Combat, HP Bars, Laser/Overdrive Beam, Win/Loss)
// ============================================================================
export function compileRobotBattle(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Robot Battle Quiz");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="roundChip">Duel 1 / ${payload.items.length}</span>
      <span class="chip good" id="pHpChip">MK-VII HP: 100</span>
      <span class="chip warn" id="eHpChip">OMEGA HP: 100</span>
      <span class="chip gold" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="rbCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="odBadge">Overdrive: 0%</div>
    <div class="stage-badge right">Tap Weapon Core A–D</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Powering up MK-VII Mech Reactor...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Tap the matching Weapon Core (A–D) to fire Plasma Lasers &amp; charge 100% Overdrive Hyper-Beam!</div>
  </div>
</div>`;

  const cssCode = BATCH_C_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var CORE_COLS = ['#38bdf8', '#22c55e', '#f59e0b', '#ec4899'];

  var canvas = document.getElementById('rbCanvas');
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

  var idx = 0, score = 0, hits = 0, taken = 0;
  var pHp = 100, eHp = 100, overdrive = 0;
  var startTs = Date.now(), locked = true, finished = false;
  var pRecoil = 0, eRecoil = 0, shakeT = 0;
  var beams = [], sparks = [], floaters = [];

  function getCores() {
    var cy = H * 0.78;
    return [
      { idx: 0, x: W * 0.32, y: cy },
      { idx: 1, x: W * 0.44, y: cy },
      { idx: 2, x: W * 0.56, y: cy },
      { idx: 3, x: W * 0.68, y: cy }
    ];
  }

  function burst(x, y, col) {
    for (var i = 0; i < 22; i++) {
      var a = Math.random() * Math.PI * 2, s = 55 + Math.random() * 170;
      sparks.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, c: col, life: 1 });
    }
  }

  function finishDuel(won) {
    finished = true; locked = true;
    if (won) EduAudio.victory(); else EduAudio.wrong();
    var sec = finishEduGame(score, hits, taken, startTs);
    document.getElementById('qPanel').innerHTML =
      '<div class="win-card' + (won ? '' : ' defeat') + '">' +
      '<div style="font-size:20px;font-weight:900;color:' + (won ? '#38bdf8' : '#fb7185') + ';">' + (won ? 'MECH ARENA CHAMPION!' : 'SYSTEM OVERLOAD — DEFEAT') + '</div>' +
      '<div class="win-score">' + score + ' PTS</div>' +
      '<div class="win-meta">MK-VII HP: ' + pHp + '% · OMEGA-X HP: ' + eHp + '% · Hits: ' + hits + '/' + ITEMS.length + ' · Time: ' + sec + 's</div>' +
      '<button type="button" class="replay-btn" id="replayBtn">Rematch Duel</button></div>';
    document.getElementById('replayBtn').onclick = function() {
      idx = 0; score = 0; hits = 0; taken = 0; pHp = 100; eHp = 100; overdrive = 0; finished = false; startTs = Date.now();
      document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
      renderQuestion();
    };
  }

  function renderQuestion() {
    if (pHp <= 0) { finishDuel(false); return; }
    if (eHp <= 0 || idx >= ITEMS.length) { finishDuel(true); return; }
    var item = ITEMS[idx];
    locked = false;
    document.getElementById('roundChip').textContent = 'Duel ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('pHpChip').textContent = 'MK-VII HP: ' + pHp;
    document.getElementById('eHpChip').textContent = 'OMEGA HP: ' + eHp;
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('odBadge').textContent = overdrive >= 100 ? 'OVERDRIVE 100% READY!' : 'Overdrive: ' + overdrive + '%';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Fire Weapon Core A–D to blast OMEGA-X and charge your Hyper-Beam!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + CORE_COLS[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { fireWeapon(i); };
      grid.appendChild(btn);
    });
  }

  function fireWeapon(wIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });
    var baseDmg = Math.ceil(100 / Math.max(1, ITEMS.length));

    if (wIdx === item.correctIndex) {
      if (btns[wIdx]) btns[wIdx].classList.add('ok');
      var isHyper = overdrive >= 100;
      var dmg = isHyper ? baseDmg + 18 : baseDmg;
      var pts = isHyper ? 160 : 110;
      score += pts; hits++;
      eHp = Math.max(0, eHp - dmg);
      overdrive = isHyper ? 0 : Math.min(100, overdrive + 50);
      eRecoil = 1.0; shakeT = isHyper ? 0.5 : 0.25;
      beams.push({ x1: W * 0.24, y1: H * 0.44, x2: W * 0.78, y2: H * 0.44, col: isHyper ? '#fbbf24' : '#38bdf8', w: isHyper ? 18 : 8, life: 0.65 });
      burst(W * 0.78, H * 0.44, isHyper ? '#fbbf24' : '#38bdf8');
      floaters.push({ x: W * 0.78, y: H * 0.30, txt: (isHyper ? 'HYPER -' : '-') + dmg + ' HP', col: isHyper ? '#fbbf24' : '#38bdf8', life: 1 });
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#38bdf8;">' + (isHyper ? 'MEGA HYPER-BEAM!' : 'PLASMA DIRECT HIT!') + ' +' + pts + ' pts (-' + dmg + ' Enemy HP)</span>';
    } else {
      if (btns[wIdx]) btns[wIdx].classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      taken++; overdrive = 0;
      pHp = Math.max(0, pHp - 25);
      pRecoil = 1.0; shakeT = 0.45;
      beams.push({ x1: W * 0.76, y1: H * 0.44, x2: W * 0.22, y2: H * 0.44, col: '#f43f5e', w: 10, life: 0.65 });
      burst(W * 0.22, H * 0.44, '#f43f5e');
      floaters.push({ x: W * 0.22, y: H * 0.30, txt: '-25 HP', col: '#fb7185', life: 1 });
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">OMEGA Railgun Counterattack! -25 HP — Winning Core: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('pHpChip').textContent = 'MK-VII HP: ' + pHp;
    document.getElementById('eHpChip').textContent = 'OMEGA HP: ' + eHp;
    document.getElementById('odBadge').textContent = overdrive >= 100 ? 'OVERDRIVE 100% READY!' : 'Overdrive: ' + overdrive + '%';
    reportEduProgress(score, hits, taken, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1050);
  }

  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var cores = getCores();
    for (var i = 0; i < cores.length; i++) {
      if (Math.hypot(px - cores[i].x, py - cores[i].y) <= 24) {
        fireWeapon(i);
        return;
      }
    }
  });

  document.getElementById('sfxBtn').onclick = function() { this.textContent = EduAudio.toggleMute() ? 'SFX: OFF' : 'SFX: ON'; };
  document.getElementById('bgmBtn').onclick = function() { this.textContent = EduAudio.toggleMusic() ? 'Music: ON' : 'Music: OFF'; };

  function drawMech(x, y, bodyCol, visorCol, flip, recoil, hpPct) {
    ctx.save();
    ctx.translate(x + (flip ? recoil * 18 : -recoil * 18), y);
    // HP bar above mech
    ctx.fillStyle = '#0f172a'; ctx.fillRect(-32, -68, 64, 9);
    ctx.fillStyle = hpPct > 45 ? '#22c55e' : '#ef4444';
    ctx.fillRect(-31, -67, Math.max(0, (hpPct / 100) * 62), 7);
    ctx.scale(flip ? -1 : 1, 1);
    // Legs
    ctx.fillStyle = '#334155'; ctx.fillRect(-16, 12, 11, 26); ctx.fillRect(5, 12, 11, 26);
    // Torso chassis
    ctx.fillStyle = bodyCol; ctx.fillRect(-22, -26, 44, 40);
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2; ctx.strokeRect(-22, -26, 44, 40);
    // Reactor core
    ctx.fillStyle = visorCol; ctx.beginPath(); ctx.arc(0, -6, 7, 0, Math.PI * 2); ctx.fill();
    // Head + Glowing Visor
    ctx.fillStyle = '#1e293b'; ctx.fillRect(-14, -48, 28, 20);
    ctx.fillStyle = visorCol; ctx.fillRect(-8, -42, 20, 6);
    // Plasma Cannon Arm
    ctx.fillStyle = '#475569'; ctx.fillRect(18, -16, 26, 12);
    ctx.fillStyle = visorCol; ctx.fillRect(42, -14, 6, 8);
    ctx.restore();
  }

  var lastT = performance.now();
  function draw(now) {
    requestAnimationFrame(draw);
    var dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    if (window.__EDU_PAUSED) return;

    if (pRecoil > 0) pRecoil = Math.max(0, pRecoil - dt * 3);
    if (eRecoil > 0) eRecoil = Math.max(0, eRecoil - dt * 3);
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    if (shakeT > 0) ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6);

    // Cyberpunk Neon Arena
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#090d1f'); bg.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = bg; ctx.fillRect(-10, -10, W + 20, H + 20);

    // Neon perspective floor grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)'; ctx.lineWidth = 1;
    var fY = H * 0.62;
    for (var gy = fY; gy <= H; gy += 16) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
    for (var gx = 0; gx <= W; gx += 46) { ctx.beginPath(); ctx.moveTo(gx, fY); ctx.lineTo(gx + (gx - W / 2) * 0.4, H); ctx.stroke(); }

    // Draw Both Combat Mechs
    var bob = Math.sin(now * 0.005) * 3;
    drawMech(W * 0.20, H * 0.48 + bob, '#0284c7', '#38bdf8', false, pRecoil, pHp);
    drawMech(W * 0.80, H * 0.48 - bob, '#991b1b', '#fb7185', true, eRecoil, eHp);

    // 4 Clickable Weapon Core Nodes (A–D)
    var cores = getCores();
    cores.forEach(function(cr, i) {
      var glow = locked ? 0 : Math.sin(now * 0.007 + i) * 2.5;
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.beginPath(); ctx.arc(cr.x, cr.y, 19 + glow, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = CORE_COLS[i]; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = CORE_COLS[i];
      ctx.font = '900 14px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KEYS[i], cr.x, cr.y);
    });

    // Laser / Hyper-Beams
    for (var b = beams.length - 1; b >= 0; b--) {
      var bm = beams[b];
      bm.life -= dt * 1.6;
      if (bm.life <= 0) { beams.splice(b, 1); continue; }
      ctx.save();
      ctx.globalAlpha = Math.max(0, bm.life);
      ctx.strokeStyle = bm.col; ctx.lineWidth = bm.w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.lineTo(bm.x2, bm.y2); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = bm.w * 0.35; ctx.stroke();
      ctx.restore();
    }

    // Sparks & Damage Floaters
    for (var s = sparks.length - 1; s >= 0; s--) {
      var sp = sparks[s];
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt * 1.7;
      if (sp.life <= 0) { sparks.splice(s, 1); continue; }
      ctx.globalAlpha = Math.max(0, sp.life);
      ctx.fillStyle = sp.c; ctx.fillRect(sp.x, sp.y, 4, 4);
    }
    for (var f = floaters.length - 1; f >= 0; f--) {
      var fl = floaters[f];
      fl.y -= 32 * dt; fl.life -= dt * 1.1;
      if (fl.life <= 0) { floaters.splice(f, 1); continue; }
      ctx.globalAlpha = Math.max(0, fl.life);
      ctx.fillStyle = fl.col; ctx.font = '900 17px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(fl.txt, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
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
    howToPlay: "Tap Weapon Core A–D to fire plasma strikes at OMEGA-X! Every 2 hits charges your 100% Overdrive Mega Hyper-Beam!",
  };
}

// ============================================================================
// 3. BATTLE ARENA QUIZ (Hero Knight vs 2-Phase Fire Dragon Boss, Sword & Fire)
// ============================================================================
export function compileBattleArena(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Battle Arena Quiz");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="turnChip">Clash 1 / ${payload.items.length}</span>
      <span class="chip good" id="heroHpChip">Hero HP: 100</span>
      <span class="chip warn" id="bossHpChip">Dragon HP: 100</span>
      <span class="chip gold" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="baCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="phaseBadge">Boss Phase 1: Awakened</div>
    <div class="stage-badge right" id="critBadge">Combo: 0x</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Entering the Dragon Colosseum...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Tap a Combat Rune (A–D) in the arena to unleash Sword Slashes &amp; Critical Hits!</div>
  </div>
</div>`;

  const cssCode = BATCH_C_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var RUNE_COLS = ['#fbbf24', '#38bdf8', '#a855f7', '#34d399'];

  var canvas = document.getElementById('baCanvas');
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

  var idx = 0, score = 0, hits = 0, misses = 0, combo = 0;
  var heroHp = 100, bossHp = 100;
  var startTs = Date.now(), locked = true, finished = false;
  var heroDash = 0, slashT = 0, fireBreathT = 0, bossHitT = 0;
  var embers = [], floaters = [];
  for (var e = 0; e < 22; e++) {
    embers.push({ x: Math.random() * 640, y: Math.random() * 295, spd: 20 + Math.random() * 35 });
  }

  function getRunes() {
    var ry = H * 0.80;
    return [
      { idx: 0, x: W * 0.30, y: ry },
      { idx: 1, x: W * 0.43, y: ry },
      { idx: 2, x: W * 0.57, y: ry },
      { idx: 3, x: W * 0.70, y: ry }
    ];
  }

  function endBattle(victory) {
    finished = true; locked = true;
    if (victory) EduAudio.victory(); else EduAudio.wrong();
    var sec = finishEduGame(score, hits, misses, startTs);
    document.getElementById('qPanel').innerHTML =
      '<div class="win-card' + (victory ? '' : ' defeat') + '">' +
      '<div style="font-size:20px;font-weight:900;color:' + (victory ? '#fbbf24' : '#fb7185') + ';">' + (victory ? 'DRAGON BOSS DEFEATED!' : 'HERO FALLEN IN ARENA') + '</div>' +
      '<div class="win-score">' + score + ' PTS</div>' +
      '<div class="win-meta">Hero HP: ' + heroHp + ' · Dragon HP: ' + bossHp + ' · Strikes: ' + hits + '/' + ITEMS.length + ' · Time: ' + sec + 's</div>' +
      '<button type="button" class="replay-btn" id="replayBtn">Fight Again</button></div>';
    document.getElementById('replayBtn').onclick = function() {
      idx = 0; score = 0; hits = 0; misses = 0; combo = 0; heroHp = 100; bossHp = 100; finished = false; startTs = Date.now();
      document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
      renderQuestion();
    };
  }

  function renderQuestion() {
    if (heroHp <= 0) { endBattle(false); return; }
    if (bossHp <= 0 || idx >= ITEMS.length) { endBattle(true); return; }
    var item = ITEMS[idx];
    locked = false;
    document.getElementById('turnChip').textContent = 'Clash ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('heroHpChip').textContent = 'Hero HP: ' + heroHp;
    document.getElementById('bossHpChip').textContent = 'Dragon HP: ' + bossHp;
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('critBadge').textContent = 'Combo: ' + combo + 'x';
    document.getElementById('phaseBadge').textContent = bossHp <= 50 ? 'Boss Phase 2: ENRAGED!' : 'Boss Phase 1: Awakened';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Choose Combat Rune A–D to dash & slash the Ancient Dragon!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + RUNE_COLS[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { castStrike(i); };
      grid.appendChild(btn);
    });
  }

  function castStrike(rIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });
    var baseDmg = Math.ceil(100 / Math.max(1, ITEMS.length));

    if (rIdx === item.correctIndex) {
      if (btns[rIdx]) btns[rIdx].classList.add('ok');
      combo++; hits++;
      var isCrit = combo >= 2;
      var dmg = isCrit ? Math.round(baseDmg * 1.4) : baseDmg;
      var pts = isCrit ? 150 : 105;
      score += pts;
      bossHp = Math.max(0, bossHp - dmg);
      heroDash = 1.0; slashT = 0.7; bossHitT = 0.5;
      floaters.push({ x: W * 0.76, y: H * 0.28, txt: (isCrit ? 'CRIT! -' : '-') + dmg, col: isCrit ? '#fbbf24' : '#34d399', life: 1 });
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fbbf24;">' + (isCrit ? 'CRITICAL SWORD CLEAVE!' : 'HERO STRIKE!') + ' +' + pts + ' pts</span>';
    } else {
      if (btns[rIdx]) btns[rIdx].classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      combo = 0; misses++;
      heroHp = Math.max(0, heroHp - 25);
      fireBreathT = 0.8;
      floaters.push({ x: W * 0.22, y: H * 0.28, txt: '-25 FIRE!', col: '#fb7185', life: 1 });
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Dragon Fire Breath! -25 Hero HP — Winning Rune: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('heroHpChip').textContent = 'Hero HP: ' + heroHp;
    document.getElementById('bossHpChip').textContent = 'Dragon HP: ' + bossHp;
    document.getElementById('critBadge').textContent = 'Combo: ' + combo + 'x';
    document.getElementById('phaseBadge').textContent = bossHp <= 50 ? 'Boss Phase 2: ENRAGED!' : 'Boss Phase 1: Awakened';
    reportEduProgress(score, hits, misses, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1050);
  }

  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var runes = getRunes();
    for (var i = 0; i < runes.length; i++) {
      if (Math.hypot(px - runes[i].x, py - runes[i].y) <= 24) {
        castStrike(i);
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

    if (heroDash > 0) heroDash = Math.max(0, heroDash - dt * 2.4);
    if (slashT > 0) slashT = Math.max(0, slashT - dt * 1.8);
    if (fireBreathT > 0) fireBreathT = Math.max(0, fireBreathT - dt * 1.5);
    if (bossHitT > 0) bossHitT = Math.max(0, bossHitT - dt * 2.2);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Torch-lit Colosseum backdrop
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, bossHp <= 50 ? '#3b0712' : '#1e1b4b');
    bg.addColorStop(0.65, '#292524');
    bg.addColorStop(1, '#1c1917');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

    // Stone pillars + arena floor
    ctx.fillStyle = '#44403c';
    ctx.fillRect(W * 0.08, 22, 22, H * 0.54);
    ctx.fillRect(W * 0.88, 22, 22, H * 0.54);
    ctx.fillStyle = '#57534e';
    ctx.fillRect(0, H * 0.64, W, H * 0.36);

    // Rising embers
    embers.forEach(function(em) {
      em.y -= em.spd * dt;
      if (em.y < -10) { em.y = H; em.x = Math.random() * W; }
      ctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
      ctx.beginPath(); ctx.arc(em.x + Math.sin(now * 0.004 + em.spd) * 4, em.y, 2, 0, Math.PI * 2); ctx.fill();
    });

    // Armored Hero Knight (Left, dashes right on attack!)
    var dashOffset = Math.sin(heroDash * Math.PI) * (W * 0.34);
    var hx = W * 0.22 + dashOffset, hy = H * 0.56;
    ctx.save();
    ctx.translate(hx, hy);
    // HP bar
    ctx.fillStyle = '#0f172a'; ctx.fillRect(-26, -66, 52, 8);
    ctx.fillStyle = '#22c55e'; ctx.fillRect(-25, -65, Math.max(0, (heroHp / 100) * 50), 6);
    // Flowing red cape
    ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.moveTo(-8, -32); ctx.lineTo(-26, 4); ctx.lineTo(-4, 4); ctx.fill();
    // Armor body & helm
    ctx.fillStyle = '#94a3b8'; ctx.fillRect(-11, -34, 22, 34);
    ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.arc(0, -44, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e293b'; ctx.fillRect(2, -46, 8, 4);
    // Kite shield + glowing sword
    ctx.fillStyle = '#2563eb'; ctx.fillRect(7, -26, 12, 22);
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(14, -18); ctx.lineTo(36, -42); ctx.stroke();
    ctx.restore();

    // Ancient Fire Dragon Boss (Right, Enraged aura in Phase 2!)
    var bx = W * 0.77 + (bossHitT > 0 ? Math.sin(now * 0.06) * 8 : 0), by = H * 0.50;
    ctx.save();
    ctx.translate(bx, by);
    if (bossHp <= 50) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.24)';
      ctx.beginPath(); ctx.arc(0, -10, 52 + Math.sin(now * 0.01) * 5, 0, Math.PI * 2); ctx.fill();
    }
    // Boss HP bar
    ctx.fillStyle = '#0f172a'; ctx.fillRect(-36, -66, 72, 9);
    ctx.fillStyle = bossHp <= 50 ? '#f97316' : '#ef4444';
    ctx.fillRect(-35, -65, Math.max(0, (bossHp / 100) * 70), 7);
    // Flapping Dragon Wings
    var flap = Math.sin(now * 0.008) * 14;
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(44, -44 + flap); ctx.lineTo(36, 4); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-4, -16); ctx.lineTo(-36, -42 - flap); ctx.lineTo(-24, 4); ctx.fill();
    // Dragon torso & horned head
    ctx.fillStyle = bossHp <= 50 ? '#dc2626' : '#991b1b';
    ctx.beginPath(); ctx.ellipse(0, 0, 26, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(-16, -24, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(-22, -26, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Golden Sword Slash Arc
    if (slashT > 0) {
      ctx.save();
      ctx.globalAlpha = slashT;
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(W * 0.72, H * 0.48, 42, -1.2, 1.2); ctx.stroke();
      ctx.restore();
    }

    // Dragon Fire Breath Cone
    if (fireBreathT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, fireBreathT * 1.4);
      var fGrad = ctx.createLinearGradient(W * 0.72, H * 0.44, W * 0.22, H * 0.50);
      fGrad.addColorStop(0, '#fef08a'); fGrad.addColorStop(0.5, '#f97316'); fGrad.addColorStop(1, '#dc2626');
      ctx.fillStyle = fGrad;
      ctx.beginPath(); ctx.moveTo(W * 0.72, H * 0.44); ctx.lineTo(W * 0.22, H * 0.34); ctx.lineTo(W * 0.22, H * 0.62); ctx.fill();
      ctx.restore();
    }

    // 4 Interactive Combat Skill Runes (A–D)
    var runes = getRunes();
    runes.forEach(function(rn, i) {
      ctx.fillStyle = 'rgba(15,23,42,0.86)';
      ctx.beginPath(); ctx.arc(rn.x, rn.y, 19, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = RUNE_COLS[i]; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = RUNE_COLS[i];
      ctx.font = '900 14px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KEYS[i], rn.x, rn.y);
    });

    // Floating combat numbers
    for (var f = floaters.length - 1; f >= 0; f--) {
      var fl = floaters[f];
      fl.y -= 30 * dt; fl.life -= dt * 1.1;
      if (fl.life <= 0) { floaters.splice(f, 1); continue; }
      ctx.globalAlpha = Math.max(0, fl.life);
      ctx.fillStyle = fl.col; ctx.font = '900 18px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(fl.txt, fl.x, fl.y);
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
    howToPlay: "Tap Combat Rune A–D to dash & slash the Ancient Dragon! Build combos for Critical Strikes and survive Phase 2 Enraged Fire Breath!",
  };
}

// ============================================================================
// 4. BRIDGE BUILDER CHALLENGE (Steel Span Construction + Train Crossing Finale)
// ============================================================================
export function compileBridgeBuilder(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Bridge Builder Challenge");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="spanChip">Span 1 / ${payload.items.length}</span>
      <span class="chip gold" id="intChip">Integrity: 100%</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="bbgCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="builtBadge">Spans Locked: 0 / ${payload.items.length}</div>
    <div class="stage-badge right">Tap Girder Kit A–D</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Surveying the mountain gorge...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Select the matching Steel Girder Kit (A–D) to construct every span so the Express Train can cross!</div>
  </div>
</div>`;

  const cssCode = BATCH_C_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var KIT_COLS = ['#f59e0b', '#38bdf8', '#22c55e', '#a855f7'];

  var canvas = document.getElementById('bbgCanvas');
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

  var idx = 0, score = 0, built = 0, failed = 0;
  var startTs = Date.now(), locked = true, finished = false;
  var spans = []; // 'steel' | 'weak'
  var fallingPieces = [], weldSparks = [], steamPuffs = [];
  var train = { x: 0.06, crossing: false, crossed: false, stopped: false };

  function getKits() {
    var ky = H * 0.24;
    return [
      { idx: 0, x: W * 0.26, y: ky },
      { idx: 1, x: W * 0.42, y: ky },
      { idx: 2, x: W * 0.58, y: ky },
      { idx: 3, x: W * 0.74, y: ky }
    ];
  }

  function spawnWelds(x, y) {
    for (var i = 0; i < 20; i++) {
      var a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 120;
      weldSparks.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 1 });
    }
  }

  function finishCrossing() {
    finished = true; locked = true;
    var safePass = built >= Math.ceil(ITEMS.length * 0.5);
    train.crossing = true;
    train.crossed = safePass;
    train.stopped = !safePass;
    if (safePass) EduAudio.victory(); else EduAudio.wrong();
    var sec = finishEduGame(score, built, failed, startTs);
    document.getElementById('qPanel').innerHTML =
      '<div class="win-card' + (safePass ? '' : ' defeat') + '">' +
      '<div style="font-size:20px;font-weight:900;color:' + (safePass ? '#34d399' : '#fbbf24') + ';">' + (safePass ? 'TRAIN CROSSED SAFELY!' : 'BRIDGE NEEDS REINFORCEMENT') + '</div>' +
      '<div class="win-score">' + score + ' PTS</div>' +
      '<div class="win-meta">Steel Spans Locked: ' + built + ' / ' + ITEMS.length + ' · Weak Spans: ' + failed + ' · Time: ' + sec + 's</div>' +
      '<button type="button" class="replay-btn" id="replayBtn">Build New Bridge</button></div>';
    document.getElementById('replayBtn').onclick = function() {
      idx = 0; score = 0; built = 0; failed = 0; spans = []; finished = false; startTs = Date.now();
      train.x = 0.06; train.crossing = false; train.crossed = false; train.stopped = false;
      document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
      renderQuestion();
    };
  }

  function renderQuestion() {
    if (idx >= ITEMS.length) { finishCrossing(); return; }
    var item = ITEMS[idx];
    locked = false;
    var integrity = ITEMS.length ? Math.round(((ITEMS.length - failed) / ITEMS.length) * 100) : 100;
    document.getElementById('spanChip').textContent = 'Span ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('intChip').textContent = 'Integrity: ' + integrity + '%';
    document.getElementById('builtBadge').textContent = 'Spans Locked: ' + built + ' / ' + ITEMS.length;
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Tap Blueprint Girder Kit A–D to lock Span #' + (idx + 1) + ' across the canyon!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + KIT_COLS[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { placeGirder(i); };
      grid.appendChild(btn);
    });
  }

  function placeGirder(kIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });
    var spanW = (W * 0.64) / Math.max(1, ITEMS.length);
    var spanX = W * 0.18 + idx * spanW + spanW * 0.5;
    var deckY = H * 0.58;

    if (kIdx === item.correctIndex) {
      if (btns[kIdx]) btns[kIdx].classList.add('ok');
      built++; score += 115;
      spans.push('steel');
      spawnWelds(spanX, deckY);
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#34d399;">STEEL TRUSS LOCKED! +115 pts</span>';
    } else {
      if (btns[kIdx]) btns[kIdx].classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      failed++;
      spans.push('weak');
      fallingPieces.push({ x: spanX, y: deckY, vy: 20, rot: 0, vr: 3.5 });
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Girder Snapped! Emergency scaffold placed — Correct Kit: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('builtBadge').textContent = 'Spans Locked: ' + built + ' / ' + ITEMS.length;
    reportEduProgress(score, built, failed, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1000);
  }

  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var kits = getKits();
    for (var i = 0; i < kits.length; i++) {
      if (Math.hypot(px - kits[i].x, py - kits[i].y) <= 26) {
        placeGirder(i);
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

    if (train.crossing) {
      var maxX = train.crossed ? 0.90 : 0.42;
      if (train.x < maxX) {
        train.x += dt * 0.28;
        if (Math.random() < 0.35) steamPuffs.push({ x: train.x * W + 24, y: H * 0.58 - 26, r: 5, life: 1 });
      }
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Alpine canyon sky
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0284c7'); sky.addColorStop(0.65, '#7dd3fc'); sky.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    // Canyon gorge river below
    ctx.fillStyle = '#0369a1'; ctx.fillRect(W * 0.16, H * 0.84, W * 0.68, H * 0.16);

    // Left & Right Cliff Faces
    var deckY = H * 0.58;
    ctx.fillStyle = '#78350f';
    ctx.beginPath(); ctx.moveTo(0, deckY); ctx.lineTo(W * 0.18, deckY); ctx.lineTo(W * 0.23, H); ctx.lineTo(0, H); ctx.fill();
    ctx.beginPath(); ctx.moveTo(W, deckY); ctx.lineTo(W * 0.82, deckY); ctx.lineTo(W * 0.77, H); ctx.lineTo(W, H); ctx.fill();
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, deckY - 6, W * 0.18, 7);
    ctx.fillRect(W * 0.82, deckY - 6, W * 0.18, 7);

    // Constructed Bridge Spans (Steel Truss vs Weak Timber Scaffold)
    var totalSpans = Math.max(1, ITEMS.length);
    var spanW = (W * 0.64) / totalSpans;
    for (var s = 0; s < spans.length; s++) {
      var sx = W * 0.18 + s * spanW;
      var isSteel = spans[s] === 'steel';
      ctx.fillStyle = isSteel ? '#e2e8f0' : '#b45309';
      ctx.fillRect(sx, deckY - 3, spanW + 1, 9);
      ctx.strokeStyle = isSteel ? '#f59e0b' : '#78350f'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, deckY); ctx.lineTo(sx + spanW * 0.5, deckY - 24); ctx.lineTo(sx + spanW, deckY);
      ctx.stroke();
    }

    // Active blueprint slot outline
    if (!finished && idx < totalSpans) {
      var ax = W * 0.18 + idx * spanW;
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.8)'; ctx.lineWidth = 2;
      ctx.strokeRect(ax + 1, deckY - 5, spanW - 2, 12);
    }

    // 4 Hovering Blueprint Girder Kits (Clickable A–D)
    if (!finished) {
      var kits = getKits();
      kits.forEach(function(kt, i) {
        ctx.fillStyle = 'rgba(15,23,42,0.82)';
        ctx.fillRect(kt.x - 24, kt.y - 16, 48, 32);
        ctx.strokeStyle = KIT_COLS[i]; ctx.lineWidth = 2.5;
        ctx.strokeRect(kt.x - 24, kt.y - 16, 48, 32);
        ctx.fillStyle = KIT_COLS[i];
        ctx.font = '900 14px system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(KEYS[i], kt.x, kt.y);
      });
    }

    // Express Steam Train
    var tx = train.x * W, ty = deckY - 4;
    ctx.fillStyle = '#dc2626'; ctx.fillRect(tx - 16, ty - 20, 44, 16);
    ctx.fillStyle = '#1e293b'; ctx.fillRect(tx + 16, ty - 28, 10, 10);
    ctx.fillStyle = '#fbbf24'; ctx.fillRect(tx - 12, ty - 16, 12, 8);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(tx - 6, ty - 2, 5, 0, Math.PI * 2); ctx.arc(tx + 18, ty - 2, 5, 0, Math.PI * 2); ctx.fill();

    // Falling Snapped Planks
    for (var fp = fallingPieces.length - 1; fp >= 0; fp--) {
      var piece = fallingPieces[fp];
      piece.vy += 320 * dt; piece.y += piece.vy * dt; piece.rot += piece.vr * dt;
      if (piece.y > H + 30) { fallingPieces.splice(fp, 1); continue; }
      ctx.save(); ctx.translate(piece.x, piece.y); ctx.rotate(piece.rot);
      ctx.fillStyle = '#92400e'; ctx.fillRect(-16, -4, 32, 8);
      ctx.restore();
    }

    // Welding Sparks & Train Steam
    for (var w = weldSparks.length - 1; w >= 0; w--) {
      var ws = weldSparks[w];
      ws.x += ws.vx * dt; ws.y += ws.vy * dt; ws.vy += 260 * dt; ws.life -= dt * 1.7;
      if (ws.life <= 0) { weldSparks.splice(w, 1); continue; }
      ctx.globalAlpha = Math.max(0, ws.life); ctx.fillStyle = '#fde047'; ctx.fillRect(ws.x, ws.y, 4, 4);
    }
    for (var st = steamPuffs.length - 1; st >= 0; st--) {
      var sm = steamPuffs[st];
      sm.y -= 28 * dt; sm.r += 9 * dt; sm.life -= dt * 1.2;
      if (sm.life <= 0) { steamPuffs.splice(st, 1); continue; }
      ctx.globalAlpha = Math.max(0, sm.life * 0.7); ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2); ctx.fill();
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
    howToPlay: "Tap the correct Blueprint Girder Kit (A–D) to lock each steel truss span across the canyon so the Steam Express Train can cross safely!",
  };
}

// ============================================================================
// 5. MAGIC KINGDOM ADVENTURE (Interactive Spell-Casting + Progressive Unlocks)
// ============================================================================
export function compileMagicKingdom(payload: ExtendedGamePayload): CompiledGameOutput {
  const title = escapeHtml(payload.title || "Magic Kingdom Adventure");
  const htmlCode = `
<div class="shell">
  <div class="hud">
    <div class="hud-left"><div class="hud-title">${title}</div></div>
    <div class="hud-stats">
      <span class="chip accent" id="spellChip">Spell 1 / ${payload.items.length}</span>
      <span class="chip gold" id="realmChip">Realms Lit: 0 / 5</span>
      <span class="chip good" id="scoreChip">0 PTS</span>
      <button type="button" class="icon-btn" id="sfxBtn">SFX: ON</button>
      <button type="button" class="icon-btn" id="bgmBtn">Music: OFF</button>
    </div>
  </div>
  <div class="stage-wrap">
    <canvas id="mkCanvas" class="stage-canvas"></canvas>
    <div class="stage-badge" id="unlockBadge">Next Unlock: Crystal Gate</div>
    <div class="stage-badge right">Tap Spell Orb A–D</div>
    <div class="cd-overlay" id="cdOverlay"><div class="cd-num" id="cdNum">3</div></div>
  </div>
  <div class="q-panel" id="qPanel">
    <p class="q-prompt" id="qPrompt">Summoning enchanted mana runes...</p>
    <div class="opt-grid" id="optGrid"></div>
    <div class="fb-bar" id="fbBar">Tap the matching orbiting Arcane Spell Orb (A–D) to cast light beams and unlock all 5 Kingdom Realms!</div>
  </div>
</div>`;

  const cssCode = BATCH_C_HUD_CSS;

  const jsCode = `
${SHARED_AUDIO_AND_BRIDGE_JS}
(function() {
  var ITEMS = ${safeJson(payload.items)};
  var KEYS = ['A', 'B', 'C', 'D'];
  var ORB_COLS = ['#38bdf8', '#a855f7', '#34d399', '#fbbf24'];
  var REALMS = ['Crystal Gate', 'Starlight Bridge', 'Moon Observatory', 'Emerald Spire', 'Royal Golden Castle'];

  var canvas = document.getElementById('mkCanvas');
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

  var idx = 0, score = 0, spellsCast = 0, fizzles = 0, unlockedRealms = 0;
  var startTs = Date.now(), locked = true, finished = false;
  var spellBeams = [], runeWaves = [], stars = [], sparkles = [];
  for (var st = 0; st < 28; st++) {
    stars.push({ x: Math.random() * 640, y: Math.random() * 140, ph: Math.random() * 6 });
  }

  function getOrbs(nowMs) {
    var cx = W * 0.42, cy = H * 0.52;
    return [
      { idx: 0, x: cx - 72, y: cy - 36 + Math.sin(nowMs * 0.003) * 6 },
      { idx: 1, x: cx - 24, y: cy + 28 + Math.cos(nowMs * 0.003 + 1) * 6 },
      { idx: 2, x: cx + 36, y: cy - 34 + Math.sin(nowMs * 0.003 + 2) * 6 },
      { idx: 3, x: cx + 82, y: cy + 26 + Math.cos(nowMs * 0.003 + 3) * 6 }
    ];
  }

  function spawnSparkles(x, y, col) {
    for (var i = 0; i < 24; i++) {
      var a = Math.random() * Math.PI * 2, s = 45 + Math.random() * 145;
      sparkles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, c: col, life: 1 });
    }
  }

  function renderQuestion() {
    if (idx >= ITEMS.length) {
      finished = true; locked = true;
      EduAudio.victory();
      spawnSparkles(W * 0.80, H * 0.30, '#fbbf24');
      var sec = finishEduGame(score, spellsCast, fizzles, startTs);
      document.getElementById('qPanel').innerHTML =
        '<div class="win-card">' +
        '<div style="font-size:20px;font-weight:900;color:#fbbf24;">KINGDOM FULLY ILLUMINATED!</div>' +
        '<div class="win-score">' + score + ' PTS</div>' +
        '<div class="win-meta">Spells Cast: ' + spellsCast + ' / ' + ITEMS.length + ' · Realms Unlocked: ' + unlockedRealms + ' / 5 · Time: ' + sec + 's</div>' +
        '<button type="button" class="replay-btn" id="replayBtn">Cast New Quest</button></div>';
      document.getElementById('replayBtn').onclick = function() {
        idx = 0; score = 0; spellsCast = 0; fizzles = 0; unlockedRealms = 0; finished = false; startTs = Date.now();
        document.getElementById('qPanel').innerHTML = '<p class="q-prompt" id="qPrompt"></p><div class="opt-grid" id="optGrid"></div><div class="fb-bar" id="fbBar"></div>';
        renderQuestion();
      };
      return;
    }
    var item = ITEMS[idx];
    locked = false;
    document.getElementById('spellChip').textContent = 'Spell ' + (idx + 1) + ' / ' + ITEMS.length;
    document.getElementById('realmChip').textContent = 'Realms Lit: ' + unlockedRealms + ' / 5';
    document.getElementById('unlockBadge').textContent = unlockedRealms < 5 ? 'Next Unlock: ' + REALMS[unlockedRealms] : 'All 5 Realms Illuminated!';
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('qPrompt').textContent = item.prompt;
    document.getElementById('fbBar').textContent = 'Tap Arcane Spell Orb A–D to cast magic and illuminate the next kingdom tower!';
    var grid = document.getElementById('optGrid');
    grid.innerHTML = '';
    item.options.slice(0, 4).forEach(function(opt, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'opt-btn';
      btn.innerHTML = '<span class="opt-key" style="background:' + ORB_COLS[i] + ';color:#0f172a;border-color:transparent">' + KEYS[i] + '</span><span>' + opt.replace(/</g,'&lt;') + '</span>';
      btn.onclick = function() { castSpell(i); };
      grid.appendChild(btn);
    });
  }

  function castSpell(oIdx) {
    if (locked || finished || window.__EDU_PAUSED) return;
    locked = true;
    var item = ITEMS[idx];
    var orbs = getOrbs(performance.now());
    var orb = orbs[oIdx] || orbs[0];
    var btns = document.querySelectorAll('.opt-btn');
    btns.forEach(function(b) { b.disabled = true; });
    var wandX = W * 0.14 + 16, wandY = H * 0.64 - 24;

    if (oIdx === item.correctIndex) {
      if (btns[oIdx]) btns[oIdx].classList.add('ok');
      spellsCast++; score += 115;
      var nextRealm = Math.min(5, Math.ceil((spellsCast / Math.max(1, ITEMS.length)) * 5));
      var newlyUnlocked = nextRealm > unlockedRealms;
      unlockedRealms = nextRealm;
      var towerX = W * (0.64 + (Math.max(0, unlockedRealms - 1) * 0.07));
      spellBeams.push({ x1: wandX, y1: wandY, x2: orb.x, y2: orb.y, x3: towerX, y3: H * 0.44, col: ORB_COLS[oIdx], life: 0.9 });
      runeWaves.push({ x: orb.x, y: orb.y, r: 10, col: '#fbbf24', life: 1 });
      spawnSparkles(orb.x, orb.y, ORB_COLS[oIdx]);
      if (newlyUnlocked) spawnSparkles(towerX, H * 0.40, '#fbbf24');
      EduAudio.boost();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fbbf24;">SPELL CAST! +115 pts' + (newlyUnlocked ? ' · Unlocked ' + REALMS[unlockedRealms - 1] + '!' : '') + '</span>';
    } else {
      if (btns[oIdx]) btns[oIdx].classList.add('no');
      if (btns[item.correctIndex]) btns[item.correctIndex].classList.add('ok');
      fizzles++;
      spellBeams.push({ x1: wandX, y1: wandY, x2: orb.x, y2: orb.y, x3: orb.x, y3: orb.y, col: '#9333ea', life: 0.5 });
      spawnSparkles(orb.x, orb.y, '#9333ea');
      EduAudio.wrong();
      document.getElementById('fbBar').innerHTML = '<span style="color:#fb7185;">Spell Fizzled! True Arcane Orb was: ' + KEYS[item.correctIndex] + '</span>';
    }
    document.getElementById('scoreChip').textContent = score + ' PTS';
    document.getElementById('realmChip').textContent = 'Realms Lit: ' + unlockedRealms + ' / 5';
    reportEduProgress(score, spellsCast, fizzles, ((idx + 1) / ITEMS.length) * 100);
    idx++;
    setTimeout(renderQuestion, 1050);
  }

  canvas.addEventListener('pointerdown', function(e) {
    if (locked || finished || window.__EDU_PAUSED) return;
    var r = canvas.getBoundingClientRect();
    var px = e.clientX - r.left, py = e.clientY - r.top;
    var orbs = getOrbs(performance.now());
    for (var i = 0; i < orbs.length; i++) {
      if (Math.hypot(px - orbs[i].x, py - orbs[i].y) <= 28) {
        castSpell(i);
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

    // Enchanted twilight aurora sky
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0f0728'); sky.addColorStop(0.55, '#311068'); sky.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    // Twinkling stars
    stars.forEach(function(st) {
      var al = 0.35 + Math.sin(now * 0.003 + st.ph) * 0.35;
      ctx.fillStyle = 'rgba(254, 249, 195, ' + al + ')';
      ctx.beginPath(); ctx.arc(st.x % W, st.y, 1.8, 0, Math.PI * 2); ctx.fill();
    });

    // 5 Progressive Enchanted Kingdom Landmarks / Spires (Right Horizon)
    for (var rm = 0; rm < 5; rm++) {
      var lit = rm < unlockedRealms;
      var rx = W * (0.64 + rm * 0.072);
      var rh = 44 + (rm === 4 ? 36 : (rm % 2) * 18);
      var baseY = H * 0.78;
      if (lit) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
        ctx.beginPath(); ctx.arc(rx, baseY - rh, 26, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = lit ? '#4338ca' : '#1e1b4b';
      ctx.fillRect(rx - 12, baseY - rh, 24, rh);
      ctx.fillStyle = lit ? '#fbbf24' : '#312e81';
      ctx.beginPath(); ctx.moveTo(rx - 15, baseY - rh); ctx.lineTo(rx, baseY - rh - 22); ctx.lineTo(rx + 15, baseY - rh); ctx.fill();
      if (lit) {
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(rx - 4, baseY - rh + 12, 8, 10);
      }
    }

    // Enchanted meadow hill
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath(); ctx.ellipse(W * 0.5, H + 18, W * 0.7, 68, 0, 0, Math.PI * 2); ctx.fill();

    // Wizard Apprentice on Left Hill
    var wx = W * 0.14, wy = H * 0.72;
    ctx.save();
    ctx.translate(wx, wy);
    // Cloak
    ctx.fillStyle = '#4f46e5'; ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(-16, 12); ctx.lineTo(16, 12); ctx.fill();
    // Head + Pointed Wizard Hat
    ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(0, -38, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#312e81'; ctx.beginPath(); ctx.moveTo(-14, -44); ctx.lineTo(0, -68); ctx.lineTo(14, -44); ctx.fill();
    // Glowing Magic Staff
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(14, 10); ctx.lineTo(16, -36); ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(16, -38, 6 + Math.sin(now * 0.01) * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 4 Orbiting Clickable Arcane Spell Orbs (A–D)
    var orbs = getOrbs(now);
    orbs.forEach(function(ob, i) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath(); ctx.arc(ob.x, ob.y, 20, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ORB_COLS[i]; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = ORB_COLS[i];
      ctx.font = '900 14px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(KEYS[i], ob.x, ob.y);
    });

    // Curving Mana Spell Beams
    for (var b = spellBeams.length - 1; b >= 0; b--) {
      var bm = spellBeams[b];
      bm.life -= dt * 1.4;
      if (bm.life <= 0) { spellBeams.splice(b, 1); continue; }
      ctx.save();
      ctx.globalAlpha = Math.max(0, bm.life);
      ctx.strokeStyle = bm.col; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(bm.x1, bm.y1); ctx.quadraticCurveTo(bm.x2, bm.y2 - 24, bm.x2, bm.y2); ctx.lineTo(bm.x3, bm.y3); ctx.stroke();
      ctx.restore();
    }

    // Expanding Rune Detonation Rings
    for (var r = runeWaves.length - 1; r >= 0; r--) {
      var rw = runeWaves[r];
      rw.r += dt * 120; rw.life -= dt * 1.4;
      if (rw.life <= 0) { runeWaves.splice(r, 1); continue; }
      ctx.strokeStyle = 'rgba(251, 191, 36, ' + Math.max(0, rw.life) + ')';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(rw.x, rw.y, rw.r, 0, Math.PI * 2); ctx.stroke();
    }

    // Magic Sparkles
    for (var s = sparkles.length - 1; s >= 0; s--) {
      var sp = sparkles[s];
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt * 1.4;
      if (sp.life <= 0) { sparkles.splice(s, 1); continue; }
      ctx.globalAlpha = Math.max(0, sp.life);
      ctx.fillStyle = sp.c; ctx.fillRect(sp.x, sp.y, 4, 4);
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
    howToPlay: "Tap the matching orbiting Arcane Spell Orb (A–D) to cast shimmering mana beams and progressively illuminate all 5 Enchanted Kingdom Realms!",
  };
}
