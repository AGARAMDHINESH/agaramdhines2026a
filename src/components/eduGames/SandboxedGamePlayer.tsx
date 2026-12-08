import React, { useEffect, useMemo, useRef } from "react";

export interface EduGameProgressPayload {
  score: number;
  correctAnswers: number;
  incorrectAnswers: number;
  progressPct: number;
}

export interface EduGameFinishPayload {
  score: number;
  correctAnswers: number;
  incorrectAnswers: number;
  timeTakenSec: number;
}

interface SandboxedGamePlayerProps {
  title: string;
  htmlCode: string;
  cssCode: string;
  jsCode: string;
  onProgress?: (payload: EduGameProgressPayload) => void;
  onFinish?: (payload: EduGameFinishPayload) => void;
  className?: string;
}

/**
 * Renders custom HTML/CSS/JavaScript educational games inside a strictly isolated
 * <iframe sandbox="allow-scripts"> with Content-Security-Policy, full UTF-8 Tamil Unicode support,
 * and a validated postMessage bridge (`window.EduGameBridge`).
 * Untrusted game code CANNOT access localStorage, cookies, parent DOM, auth tokens, or Android WebView bridges.
 */
export default function SandboxedGamePlayer({
  title,
  htmlCode,
  cssCode,
  jsCode,
  onProgress,
  onFinish,
  className = "w-full h-[540px]",
}: SandboxedGamePlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const progressRef = useRef(onProgress);
  const finishRef = useRef(onFinish);
  const channelId = useMemo(() => `edu_${Math.random().toString(36).slice(2, 10)}`, []);

  progressRef.current = onProgress;
  finishRef.current = onFinish;

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return;
      const data = event.data;
      if (!data || typeof data !== "object" || data.channel !== channelId) return;

      if (data.type === "EDU_GAME_PROGRESS" && progressRef.current) {
        progressRef.current({
          score: Math.max(0, Number(data.payload?.score) || 0),
          correctAnswers: Math.max(0, Number(data.payload?.correctAnswers) || 0),
          incorrectAnswers: Math.max(0, Number(data.payload?.incorrectAnswers) || 0),
          progressPct: Math.max(0, Math.min(100, Number(data.payload?.progressPct) || 0)),
        });
      } else if (data.type === "EDU_GAME_COMPLETE" && finishRef.current) {
        finishRef.current({
          score: Math.max(0, Number(data.payload?.score) || 0),
          correctAnswers: Math.max(0, Number(data.payload?.correctAnswers) || 0),
          incorrectAnswers: Math.max(0, Number(data.payload?.incorrectAnswers) || 0),
          timeTakenSec: Math.max(1, Number(data.payload?.timeTakenSec) || 1),
        });
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [channelId]);

  const srcDoc = useMemo(() => {
    const safeJs = String(jsCode || "").replace(/<\/script>/gi, "<\\/script>");
    const safeCss = String(cssCode || "").replace(/<\/style>/gi, "<\\/style>");
    const safeHtml = String(htmlCode || "");

    // Allow users who paste a complete <!DOCTYPE html> document in htmlCode as well as separate HTML/CSS/JS tabs
    const bridgeScript = `
<script>
(function() {
  var CHANNEL = ${JSON.stringify(channelId)};
  var startedAt = Date.now();
  window.EduGameBridge = {
    reportProgress: function(payload) {
      try {
        window.parent.postMessage({
          channel: CHANNEL,
          type: 'EDU_GAME_PROGRESS',
          payload: {
            score: Number(payload && payload.score) || 0,
            correctAnswers: Number(payload && (payload.correctAnswers != null ? payload.correctAnswers : payload.correct)) || 0,
            incorrectAnswers: Number(payload && (payload.incorrectAnswers != null ? payload.incorrectAnswers : payload.incorrect)) || 0,
            progressPct: Number(payload && (payload.progressPct != null ? payload.progressPct : payload.progress)) || 0
          }
        }, '*');
      } catch (e) {}
    },
    finishGame: function(payload) {
      try {
        var elapsed = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        window.parent.postMessage({
          channel: CHANNEL,
          type: 'EDU_GAME_COMPLETE',
          payload: {
            score: Number(payload && payload.score) || 0,
            correctAnswers: Number(payload && (payload.correctAnswers != null ? payload.correctAnswers : payload.correct)) || 0,
            incorrectAnswers: Number(payload && (payload.incorrectAnswers != null ? payload.incorrectAnswers : payload.incorrect)) || 0,
            timeTakenSec: Number(payload && payload.timeTakenSec) || elapsed
          }
        }, '*');
      } catch (e) {}
    }
  };
})();
</script>`;

    return `<!doctype html>
<html lang="ta">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:;" />
  <title>${title.replace(/</g, "&lt;")}</title>
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; font-family: 'Noto Sans Tamil', system-ui, -apple-system, sans-serif; }
    ${safeCss}
  </style>
  ${bridgeScript}
</head>
<body>
  ${safeHtml}
  <script>
    try {
      ${safeJs}
    } catch (err) {
      var errBox = document.createElement('div');
      errBox.style.cssText = 'margin:16px;padding:12px 16px;border-radius:12px;background:#7f1d1d;color:#fef2f2;font-family:monospace;font-size:13px;';
      errBox.textContent = 'Game Script Error: ' + (err && err.message ? err.message : String(err));
      document.body.appendChild(errBox);
    }
  </script>
</body>
</html>`;
  }, [title, htmlCode, cssCode, jsCode, channelId]);

  return (
    <div className={`bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 ${className}`}>
      <iframe
        ref={iframeRef}
        title={title || "AGARAM DHINES EDU GAME"}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        srcDoc={srcDoc}
        className="w-full h-full border-0 block bg-slate-950"
      />
    </div>
  );
}
