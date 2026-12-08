// ============================================================================
// AGARAM DHINES EDU GAMES — SHARED SELF-CONTAINED RUNTIME (AUDIO, BRIDGE, 3D WEBGL)
// 100% CSP-compliant (zero external URLs), Android WebView friendly, compact size.
// Preserves window.EduGameBridge.reportProgress() & finishGame() untouched.
// ============================================================================

export function escapeHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function safeJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
}

/**
 * Shared compact Web Audio SFX + optional soft ambient music toggle +
 * EduGameBridge helper + pause hook + 3-2-1-GO intro countdown.
 */
export const SHARED_AUDIO_AND_BRIDGE_JS = `
var EduAudio = (function() {
  var ctx = null;
  var muted = false;
  var musicOn = false;
  var musicTimer = null;
  var stepIdx = 0;
  var melody = [261.63, 329.63, 392.0, 523.25, 440.0, 392.0, 329.63, 293.66];

  function getCtx() {
    if (muted) return null;
    try {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      }
      if (ctx && ctx.state === 'suspended') ctx.resume();
    } catch (e) {}
    return ctx;
  }

  function tone(freq, dur, type, vol, delay) {
    var c = getCtx();
    if (!c) return;
    try {
      var t0 = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(vol || 0.09, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (e) {}
  }

  function startMusicLoop() {
    stopMusicLoop();
    if (!musicOn || muted) return;
    musicTimer = setInterval(function() {
      if (!musicOn || muted || window.__EDU_PAUSED) return;
      var note = melody[stepIdx % melody.length];
      stepIdx++;
      tone(note, 0.24, 'triangle', 0.025, 0);
    }, 360);
  }

  function stopMusicLoop() {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  }

  return {
    isMuted: function() { return muted; },
    isMusicOn: function() { return musicOn; },
    toggleMute: function() {
      muted = !muted;
      if (muted) stopMusicLoop();
      else if (musicOn) startMusicLoop();
      return muted;
    },
    toggleMusic: function() {
      musicOn = !musicOn;
      if (musicOn && !muted) startMusicLoop();
      else stopMusicLoop();
      return musicOn;
    },
    correct: function() { tone(523.25, 0.12, 'triangle', 0.11, 0); tone(659.25, 0.13, 'triangle', 0.11, 0.08); tone(783.99, 0.22, 'sine', 0.12, 0.16); },
    wrong: function() { tone(240, 0.16, 'sawtooth', 0.08, 0); tone(165, 0.24, 'sawtooth', 0.08, 0.12); },
    boost: function() { tone(330, 0.1, 'sawtooth', 0.07, 0); tone(520, 0.12, 'triangle', 0.08, 0.06); tone(880, 0.2, 'sine', 0.09, 0.13); },
    pop: function() { tone(720, 0.06, 'sine', 0.12, 0); tone(1080, 0.08, 'triangle', 0.08, 0.04); },
    tick: function() { tone(660, 0.035, 'square', 0.04, 0); },
    countdown: function(finalGo) { tone(finalGo ? 880 : 440, finalGo ? 0.25 : 0.11, 'triangle', 0.1, 0); },
    victory: function() { [523.25, 659.25, 783.99, 1046.5].forEach(function(f, i) { tone(f, 0.24, 'triangle', 0.11, i * 0.1); }); }
  };
})();

window.__EDU_PAUSED = false;
window.addEventListener('message', function(ev) {
  if (!ev || !ev.data || typeof ev.data !== 'object') return;
  if (ev.data.type === 'EDU_GAME_PAUSE') window.__EDU_PAUSED = true;
  if (ev.data.type === 'EDU_GAME_RESUME') window.__EDU_PAUSED = false;
});

function reportEduProgress(score, correct, wrong, pct) {
  if (window.EduGameBridge && typeof window.EduGameBridge.reportProgress === 'function') {
    window.EduGameBridge.reportProgress({
      score: score,
      correctAnswers: correct,
      incorrectAnswers: wrong,
      progressPct: Math.min(100, Math.max(0, Math.round(pct)))
    });
  }
}

function finishEduGame(score, correct, wrong, startTs) {
  var timeTakenSec = Math.max(1, Math.round((Date.now() - startTs) / 1000));
  if (window.EduGameBridge && typeof window.EduGameBridge.finishGame === 'function') {
    window.EduGameBridge.finishGame({
      score: score,
      correctAnswers: correct,
      incorrectAnswers: wrong,
      timeTakenSec: timeTakenSec
    });
  }
  return timeTakenSec;
}

function runIntroCountdown(overlayEl, labelEl, onDone) {
  var seq = ['3', '2', '1', 'GO!'];
  var i = 0;
  function step() {
    if (!overlayEl || !labelEl) { onDone(); return; }
    if (i >= seq.length) {
      overlayEl.style.opacity = '0';
      setTimeout(function() { overlayEl.style.display = 'none'; onDone(); }, 220);
      return;
    }
    labelEl.textContent = seq[i];
    labelEl.className = 'cd-num ' + (i === 3 ? 'cd-go' : 'cd-pop');
    EduAudio.countdown(i === 3);
    i++;
    setTimeout(step, i === 4 ? 520 : 580);
  }
  overlayEl.style.display = 'flex';
  overlayEl.style.opacity = '1';
  step();
}
`;

/**
 * Genuine Self-Contained WebGL 1.0 3D Engine (with real GLSL shaders, Z-buffer,
 * directional + ambient lighting, 4x4 perspective & lookAt camera matrices, procedural
 * 3D mesh builders, AND automatic 3D-projected 2D Canvas fallback if WebGL is unavailable).
 */
export const SHARED_WEBGL_3D_CORE_JS = `
var MiniGL3D = (function() {
  var M4 = {
    ident: function() {
      return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
    },
    mul: function(a, b) {
      var o = new Float32Array(16);
      for (var c = 0; c < 4; c++) {
        for (var r = 0; r < 4; r++) {
          o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
        }
      }
      return o;
    },
    perspective: function(fovRad, aspect, near, far) {
      var f = 1.0 / Math.tan(fovRad / 2);
      var nf = 1 / (near - far);
      var o = new Float32Array(16);
      o[0] = f / aspect; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = (2 * far * near) * nf;
      return o;
    },
    lookAt: function(eye, target, up) {
      var zx = eye[0]-target[0], zy = eye[1]-target[1], zz = eye[2]-target[2];
      var zl = Math.hypot(zx, zy, zz) || 1; zx /= zl; zy /= zl; zz /= zl;
      var xx = up[1]*zz - up[2]*zy, xy = up[2]*zx - up[0]*zz, xz = up[0]*zy - up[1]*zx;
      var xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
      var yx = zy*xz - zz*xy, yy = zz*xx - zx*xz, yz = zx*xy - zy*xx;
      return new Float32Array([
        xx, yx, zx, 0,
        xy, yy, zy, 0,
        xz, yz, zz, 0,
        -(xx*eye[0]+xy*eye[1]+xz*eye[2]),
        -(yx*eye[0]+yy*eye[1]+yz*eye[2]),
        -(zx*eye[0]+zy*eye[1]+zz*eye[2]),
        1
      ]);
    },
    trs: function(tx, ty, tz, rx, ry, rz, sx, sy, sz) {
      var cx = Math.cos(rx||0), sxr = Math.sin(rx||0);
      var cy = Math.cos(ry||0), syr = Math.sin(ry||0);
      var cz = Math.cos(rz||0), szr = Math.sin(rz||0);
      var m = M4.ident();
      // T * Ry * Rx * Rz * S
      var r00 = cy*cz + syr*sxr*szr, r01 = cx*szr, r02 = -syr*cz + cy*sxr*szr;
      var r10 = -cy*szr + syr*sxr*cz, r11 = cx*cz, r12 = syr*szr + cy*sxr*cz;
      var r20 = syr*cx, r21 = -sxr, r22 = cy*cx;
      var scx = sx == null ? 1 : sx, scy = sy == null ? 1 : sy, scz = sz == null ? 1 : sz;
      m[0] = r00*scx; m[1] = r01*scx; m[2] = r02*scx;
      m[4] = r10*scy; m[5] = r11*scy; m[6] = r12*scy;
      m[8] = r20*scz; m[9] = r21*scz; m[10] = r22*scz;
      m[12] = tx||0; m[13] = ty||0; m[14] = tz||0;
      return m;
    }
  };

  function pushTri(pos, norm, col, a, b, c, color) {
    var ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    var vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    var nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx;
    var nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    var pts = [a, b, c];
    for (var i = 0; i < 3; i++) {
      pos.push(pts[i][0], pts[i][1], pts[i][2]);
      norm.push(nx, ny, nz);
      col.push(color[0], color[1], color[2]);
    }
  }

  function pushQuad(pos, norm, col, a, b, c, d, color) {
    pushTri(pos, norm, col, a, b, c, color);
    pushTri(pos, norm, col, a, c, d, color);
  }

  function buildBox(w, h, d, color, ox, oy, oz) {
    var pos = [], norm = [], col = [];
    var x = w/2, y = h/2, z = d/2, tx = ox||0, ty = oy||0, tz = oz||0;
    function p(dx, dy, dz) { return [dx+tx, dy+ty, dz+tz]; }
    pushQuad(pos,norm,col, p(-x,-y,z), p(x,-y,z), p(x,y,z), p(-x,y,z), color);
    pushQuad(pos,norm,col, p(x,-y,-z), p(-x,-y,-z), p(-x,y,-z), p(x,y,-z), color);
    pushQuad(pos,norm,col, p(-x,y,z), p(x,y,z), p(x,y,-z), p(-x,y,-z), color);
    pushQuad(pos,norm,col, p(-x,-y,-z), p(x,-y,-z), p(x,-y,z), p(-x,-y,z), color);
    pushQuad(pos,norm,col, p(x,-y,z), p(x,-y,-z), p(x,y,-z), p(x,y,z), color);
    pushQuad(pos,norm,col, p(-x,-y,-z), p(-x,-y,z), p(-x,y,z), p(-x,y,-z), color);
    return { pos: pos, norm: norm, col: col };
  }

  function buildPyramid(r, h, color, ox, oy, oz) {
    var pos = [], norm = [], col = [];
    var tx = ox||0, ty = oy||0, tz = oz||0;
    var top = [tx, ty+h, tz];
    var b0 = [tx-r, ty, tz+r], b1 = [tx+r, ty, tz+r], b2 = [tx+r, ty, tz-r], b3 = [tx-r, ty, tz-r];
    pushTri(pos,norm,col, b0, b1, top, color);
    pushTri(pos,norm,col, b1, b2, top, color);
    pushTri(pos,norm,col, b2, b3, top, color);
    pushTri(pos,norm,col, b3, b0, top, color);
    pushQuad(pos,norm,col, b3, b2, b1, b0, color);
    return { pos: pos, norm: norm, col: col };
  }

  function buildOctahedron(r, color, ox, oy, oz) {
    var pos = [], norm = [], col = [];
    var tx = ox||0, ty = oy||0, tz = oz||0;
    var top = [tx, ty+r, tz], bot = [tx, ty-r, tz];
    var ring = [[tx+r,ty,tz],[tx,ty,tz+r],[tx-r,ty,tz],[tx,ty,tz-r]];
    for (var i = 0; i < 4; i++) {
      var a = ring[i], b = ring[(i+1)%4];
      pushTri(pos,norm,col, a, b, top, color);
      pushTri(pos,norm,col, b, a, bot, color);
    }
    return { pos: pos, norm: norm, col: col };
  }

  function buildTorusRing(R, r, segs, color) {
    var pos = [], norm = [], col = [];
    var sides = 6;
    for (var i = 0; i < segs; i++) {
      var a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      for (var j = 0; j < sides; j++) {
        var b0 = (j / sides) * Math.PI * 2, b1 = ((j + 1) / sides) * Math.PI * 2;
        function pt(a, b) {
          var cr = R + r * Math.cos(b);
          return [cr * Math.cos(a), cr * Math.sin(a), r * Math.sin(b)];
        }
        pushQuad(pos, norm, col, pt(a0,b0), pt(a1,b0), pt(a1,b1), pt(a0,b1), color);
      }
    }
    return { pos: pos, norm: norm, col: col };
  }

  function mergeMeshes(list) {
    var pos = [], norm = [], col = [];
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      for (var k = 0; k < m.pos.length; k++) {
        pos.push(m.pos[k]); norm.push(m.norm[k]); col.push(m.col[k]);
      }
    }
    return { pos: new Float32Array(pos), norm: new Float32Array(norm), col: new Float32Array(col), count: pos.length / 3 };
  }

  function createEngine(canvas, opts) {
    opts = opts || {};
    var fogColor = opts.fogColor || [0.05, 0.08, 0.16];
    var fogDensity = opts.fogDensity == null ? 0.016 : opts.fogDensity;
    var lightDir = opts.lightDir || [0.45, 0.82, 0.35];
    var ll = Math.hypot(lightDir[0], lightDir[1], lightDir[2]) || 1;
    lightDir = [lightDir[0]/ll, lightDir[1]/ll, lightDir[2]/ll];

    var gl = null;
    try {
      gl = canvas.getContext('webgl', { antialias: true, powerPreference: 'high-performance' }) ||
           canvas.getContext('experimental-webgl', { antialias: true });
    } catch (e) { gl = null; }

    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var width = 640, height = 360;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      width = Math.max(300, Math.floor(rect.width || 640));
      height = Math.max(200, Math.floor(rect.height || 360));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
    }

    if (gl) {
      var vsSrc = 'attribute vec3 aPos; attribute vec3 aNorm; attribute vec3 aCol;' +
        'uniform mat4 uMVP; uniform mat4 uModel; uniform vec3 uTint;' +
        'varying vec3 vNorm; varying vec3 vCol; varying float vDepth;' +
        'void main(){ vec4 wp = uModel * vec4(aPos, 1.0); vec4 cp = uMVP * vec4(aPos, 1.0);' +
        'gl_Position = cp; vNorm = normalize((uModel * vec4(aNorm, 0.0)).xyz);' +
        'vCol = aCol * uTint; vDepth = cp.z; }';
      var fsSrc = 'precision mediump float;' +
        'uniform vec3 uLight; uniform vec3 uFogCol; uniform float uFogDens;' +
        'varying vec3 vNorm; varying vec3 vCol; varying float vDepth;' +
        'void main(){ float ndl = max(dot(normalize(vNorm), uLight), 0.0);' +
        'float hemi = 0.38 + 0.14 * normalize(vNorm).y;' +
        'vec3 lit = vCol * (hemi + ndl * 0.72);' +
        'float fog = clamp(1.0 - exp(-max(vDepth, 0.0) * uFogDens), 0.0, 0.92);' +
        'gl_FragColor = vec4(mix(lit, uFogCol, fog), 1.0); }';

      function compile(type, src) {
        var s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return s;
      }
      var prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
      gl.linkProgram(prog);
      gl.useProgram(prog);
      gl.enable(gl.DEPTH_TEST);

      var locPos = gl.getAttribLocation(prog, 'aPos');
      var locNorm = gl.getAttribLocation(prog, 'aNorm');
      var locCol = gl.getAttribLocation(prog, 'aCol');
      var uMVP = gl.getUniformLocation(prog, 'uMVP');
      var uModel = gl.getUniformLocation(prog, 'uModel');
      var uTint = gl.getUniformLocation(prog, 'uTint');
      var uLight = gl.getUniformLocation(prog, 'uLight');
      var uFogCol = gl.getUniformLocation(prog, 'uFogCol');
      var uFogDens = gl.getUniformLocation(prog, 'uFogDens');

      resize();
      return {
        mode: 'webgl',
        resize: resize,
        getSize: function() { return { w: width, h: height }; },
        uploadMesh: function(mesh) {
          var bPos = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bPos); gl.bufferData(gl.ARRAY_BUFFER, mesh.pos, gl.STATIC_DRAW);
          var bNorm = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bNorm); gl.bufferData(gl.ARRAY_BUFFER, mesh.norm, gl.STATIC_DRAW);
          var bCol = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bCol); gl.bufferData(gl.ARRAY_BUFFER, mesh.col, gl.STATIC_DRAW);
          return { bPos: bPos, bNorm: bNorm, bCol: bCol, count: mesh.count, raw: mesh };
        },
        beginFrame: function(skyRgb, camEye, camTarget, fovDeg) {
          gl.clearColor(skyRgb[0], skyRgb[1], skyRgb[2], 1.0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.useProgram(prog);
          gl.uniform3fv(uLight, lightDir);
          gl.uniform3fv(uFogCol, fogColor);
          gl.uniform1f(uFogDens, fogDensity);
          var proj = M4.perspective((fovDeg || 62) * Math.PI / 180, width / Math.max(1, height), 0.2, 160);
          var view = M4.lookAt(camEye, camTarget, [0, 1, 0]);
          return M4.mul(proj, view);
        },
        draw: function(vp, gpuMesh, modelMat, tintRgb) {
          var mvp = M4.mul(vp, modelMat);
          gl.uniformMatrix4fv(uMVP, false, mvp);
          gl.uniformMatrix4fv(uModel, false, modelMat);
          gl.uniform3fv(uTint, tintRgb || [1, 1, 1]);
          gl.bindBuffer(gl.ARRAY_BUFFER, gpuMesh.bPos); gl.enableVertexAttribArray(locPos); gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, gpuMesh.bNorm); gl.enableVertexAttribArray(locNorm); gl.vertexAttribPointer(locNorm, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ARRAY_BUFFER, gpuMesh.bCol); gl.enableVertexAttribArray(locCol); gl.vertexAttribPointer(locCol, 3, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLES, 0, gpuMesh.count);
        },
        endFrame: function() {}
      };
    }

    // Automatic 3D-Projected 2D Canvas Software Fallback (zero black screen on older WebViews!)
    var ctx2d = canvas.getContext('2d');
    var triQueue = [];
    resize();

    function xform(m, x, y, z) {
      var ox = m[0]*x + m[4]*y + m[8]*z + m[12];
      var oy = m[1]*x + m[5]*y + m[9]*z + m[13];
      var oz = m[2]*x + m[6]*y + m[10]*z + m[14];
      var ow = m[3]*x + m[7]*y + m[11]*z + m[15];
      return [ox, oy, oz, ow];
    }

    return {
      mode: 'canvas3d-fallback',
      resize: resize,
      getSize: function() { return { w: width, h: height }; },
      uploadMesh: function(mesh) { return { raw: mesh, count: mesh.count }; },
      beginFrame: function(skyRgb, camEye, camTarget, fovDeg) {
        triQueue = [];
        if (ctx2d) {
          ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
          var r = Math.round(skyRgb[0]*255), g = Math.round(skyRgb[1]*255), b = Math.round(skyRgb[2]*255);
          ctx2d.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
          ctx2d.fillRect(0, 0, width, height);
        }
        var proj = M4.perspective((fovDeg || 62) * Math.PI / 180, width / Math.max(1, height), 0.2, 160);
        var view = M4.lookAt(camEye, camTarget, [0, 1, 0]);
        return M4.mul(proj, view);
      },
      draw: function(vp, gpuMesh, modelMat, tintRgb) {
        if (!ctx2d || !gpuMesh.raw) return;
        var mvp = M4.mul(vp, modelMat);
        var pos = gpuMesh.raw.pos, norm = gpuMesh.raw.norm, col = gpuMesh.raw.col;
        var tint = tintRgb || [1, 1, 1];
        for (var i = 0; i < pos.length; i += 9) {
          var p0 = xform(mvp, pos[i], pos[i+1], pos[i+2]);
          var p1 = xform(mvp, pos[i+3], pos[i+4], pos[i+5]);
          var p2 = xform(mvp, pos[i+6], pos[i+7], pos[i+8]);
          if (p0[3] <= 0.2 || p1[3] <= 0.2 || p2[3] <= 0.2) continue;
          var x0 = (p0[0]/p0[3]*0.5 + 0.5) * width, y0 = (0.5 - p0[1]/p0[3]*0.5) * height;
          var x1 = (p1[0]/p1[3]*0.5 + 0.5) * width, y1 = (0.5 - p1[1]/p1[3]*0.5) * height;
          var x2 = (p2[0]/p2[3]*0.5 + 0.5) * width, y2 = (0.5 - p2[1]/p2[3]*0.5) * height;
          var depth = (p0[2]/p0[3] + p1[2]/p1[3] + p2[2]/p2[3]) / 3;
          if (depth < -1 || depth > 1) continue;
          var nx = modelMat[0]*norm[i] + modelMat[4]*norm[i+1] + modelMat[8]*norm[i+2];
          var ny = modelMat[1]*norm[i] + modelMat[5]*norm[i+1] + modelMat[9]*norm[i+2];
          var nz = modelMat[2]*norm[i] + modelMat[6]*norm[i+1] + modelMat[10]*norm[i+2];
          var nl = Math.hypot(nx, ny, nz) || 1;
          var ndl = Math.max(0, (nx*lightDir[0] + ny*lightDir[1] + nz*lightDir[2]) / nl);
          var lum = 0.42 + ndl * 0.65;
          var cr = Math.min(255, Math.round(col[i]*tint[0]*lum*255));
          var cg = Math.min(255, Math.round(col[i+1]*tint[1]*lum*255));
          var cb = Math.min(255, Math.round(col[i+2]*tint[2]*lum*255));
          triQueue.push({ z: depth, x0: x0, y0: y0, x1: x1, y1: y1, x2: x2, y2: y2, fill: 'rgb('+cr+','+cg+','+cb+')' });
        }
      },
      endFrame: function() {
        if (!ctx2d || !triQueue.length) return;
        triQueue.sort(function(a, b) { return b.z - a.z; });
        for (var i = 0; i < triQueue.length; i++) {
          var t = triQueue[i];
          ctx2d.beginPath();
          ctx2d.moveTo(t.x0, t.y0);
          ctx2d.lineTo(t.x1, t.y1);
          ctx2d.lineTo(t.x2, t.y2);
          ctx2d.closePath();
          ctx2d.fillStyle = t.fill;
          ctx2d.fill();
        }
      }
    };
  }

  return {
    M4: M4,
    buildBox: buildBox,
    buildPyramid: buildPyramid,
    buildOctahedron: buildOctahedron,
    buildTorusRing: buildTorusRing,
    mergeMeshes: mergeMeshes,
    createEngine: createEngine
  };
})();
`;
