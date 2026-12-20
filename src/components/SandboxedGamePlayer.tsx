import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Maximize2,
  Minimize2,
  Monitor,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { generateTitleCover } from '../utils/coverPresets';
import { sanitizeGameHtml } from '../utils/sanitizeGameHtml';

interface SandboxedGamePlayerProps {
  htmlCode: string;
  title?: string;
  genre?: string;
  theaterMode?: boolean;
  onToggleTheater?: () => void;
  onCaptureCover?: (coverDataUri: string) => void;
  heightClass?: string;
}

const RUNTIME_SHIM_SCRIPT = `<script>
(function () {
  function createMemoryStorage() {
    var map = new Map();
    return {
      get length() { return map.size; },
      key: function (i) {
        var keys = Array.from(map.keys());
        return i >= 0 && i < keys.length ? keys[i] : null;
      },
      getItem: function (k) {
        var key = String(k);
        return map.has(key) ? map.get(key) : null;
      },
      setItem: function (k, v) {
        map.set(String(k), String(v));
      },
      removeItem: function (k) {
        map.delete(String(k));
      },
      clear: function () {
        map.clear();
      }
    };
  }

  ['localStorage', 'sessionStorage'].forEach(function (name) {
    try {
      var s = window[name];
      s.setItem('__pf_test__', '1');
      s.removeItem('__pf_test__');
    } catch (err) {
      try {
        Object.defineProperty(window, name, {
          configurable: true,
          enumerable: true,
          value: createMemoryStorage()
        });
      } catch (innerErr) {}
    }
  });

  window.addEventListener('pointerdown', function () {
    try { window.focus(); } catch (e) {}
  });

  window.addEventListener('keydown', function (e) {
    var tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      e.key === ' ' ||
      e.code === 'Space'
    ) {
      e.preventDefault();
    }
  }, { passive: false });

  window.addEventListener('error', function (e) {
    try {
      if (window.parent) {
        window.parent.postMessage({
          type: 'pf-sandbox-error',
          message: e && e.message ? String(e.message) : 'Runtime error',
          lineno: e && e.lineno ? e.lineno : 0
        }, '*');
      }
    } catch (err) {}
  });

  window.addEventListener('unhandledrejection', function (e) {
    try {
      if (window.parent) {
        window.parent.postMessage({
          type: 'pf-sandbox-error',
          message: e && e.reason ? String(e.reason) : 'Unhandled promise rejection'
        }, '*');
      }
    } catch (err) {}
  });
})();
</script>`;

function injectSafeRuntimeShim(sanitizedHtml: string): string {
  if (!sanitizedHtml) return sanitizedHtml;
  const metaCspMatch = sanitizedHtml.match(/<meta\b[^>]*Content-Security-Policy[^>]*>/i);
  if (metaCspMatch && metaCspMatch.index !== undefined) {
    const insertAt = metaCspMatch.index + metaCspMatch[0].length;
    return (
      sanitizedHtml.slice(0, insertAt) +
      '\n    ' +
      RUNTIME_SHIM_SCRIPT +
      sanitizedHtml.slice(insertAt)
    );
  }
  if (/<head[\s>]/i.test(sanitizedHtml)) {
    return sanitizedHtml.replace(/<head([^>]*)>/i, `<head$1>\n    ${RUNTIME_SHIM_SCRIPT}`);
  }
  if (/<html[\s>]/i.test(sanitizedHtml)) {
    return sanitizedHtml.replace(
      /<html([^>]*)>/i,
      `<html$1>\n  <head>\n    ${RUNTIME_SHIM_SCRIPT}\n  </head>`
    );
  }
  return RUNTIME_SHIM_SCRIPT + sanitizedHtml;
}

export const SandboxedGamePlayer: React.FC<SandboxedGamePlayerProps> = ({
  htmlCode,
  title = 'AI Game',
  genre = 'Arcade',
  theaterMode = false,
  onToggleTheater,
  onCaptureCover,
  heightClass = 'h-[480px] sm:h-[560px]',
}) => {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [restartKey, setRestartKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const sanitized = useMemo(() => sanitizeGameHtml(htmlCode), [htmlCode]);
  const runtimeHtml = useMemo(
    () => (sanitized.ok ? injectSafeRuntimeShim(sanitized.sanitizedHtml) : ''),
    [sanitized]
  );

  const focusIframe = () => {
    try {
      iframeRef.current?.focus();
      iframeRef.current?.contentWindow?.focus();
    } catch {
      // Ignore cross-origin focus timing errors
    }
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        event.source === iframeRef.current?.contentWindow &&
        event.data &&
        event.data.type === 'pf-sandbox-error'
      ) {
        if (import.meta.env.DEV) {
          console.error('[PlayForge Sandbox Runtime Error]:', event.data.message);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const handleRestart = () => {
    setRestartKey((k) => k + 1);
    window.setTimeout(focusIframe, 60);
  };

  const handleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
      window.setTimeout(focusIframe, 60);
    } catch {
      // Fullscreen denied or unsupported
    }
  };

  const handleCaptureCover = () => {
    if (!onCaptureCover) return;
    // Sandbox intentionally forbids allow-same-origin so parent DOM/canvas inspection
    // is blocked by CORS; generate a crisp, zero-CORS procedural arcade cover snapshot.
    const cover = generateTitleCover(title, genre);
    onCaptureCover(cover);
    showToast(t.player.coverCaptured, 'success');
  };

  return (
    <div className="relative">
      {/* Cinema-Grade Ambient Backlight Glow (Non-Blocking, deepens in Theater Mode) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-3 rounded-3xl bg-gradient-to-tr from-violet-600/25 via-cyan-500/20 to-fuchsia-500/20 blur-2xl transition-all duration-500 dark:from-violet-600/35 dark:via-cyan-500/30 dark:to-fuchsia-500/25 ${
          theaterMode ? 'scale-[1.03] opacity-100 blur-3xl' : 'opacity-65'
        }`}
      />

      <div
        ref={containerRef}
        className={`relative z-10 overflow-hidden rounded-2xl border bg-[#070B14] shadow-2xl transition-all duration-300 ${
          theaterMode
            ? 'border-violet-400/35 ring-1 ring-cyan-400/20'
            : 'border-slate-300/80 dark:border-white/15'
        }`}
      >
        {/* Top Arcade Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0B1220]/95 px-3 py-2.5 text-xs text-slate-200 backdrop-blur-md sm:px-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {t.player.sandboxBadge}
            </span>
            <span className="hidden max-w-[220px] truncate font-semibold text-slate-300 sm:inline">
              {title}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={focusIframe}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 font-semibold text-emerald-200 hover:bg-emerald-500/20"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{t.player.play}</span>
            </button>

            {onCaptureCover && (
              <button
                type="button"
                onClick={handleCaptureCover}
                className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-1.5 font-semibold text-cyan-200 hover:bg-cyan-500/25"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{t.player.captureCover}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRestart}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1.5 font-semibold text-slate-200 hover:border-violet-400/50 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.player.restart}</span>
            </button>

            {onToggleTheater && (
              <button
                type="button"
                onClick={onToggleTheater}
                className={`btn-tactile inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold ${
                  theaterMode
                    ? 'border-violet-400/60 bg-violet-500/25 text-violet-100 shadow-glow-sm'
                    : 'border-white/10 bg-white/[0.06] text-slate-200 hover:bg-white/10'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>{theaterMode ? t.player.theaterOff : t.player.theaterOn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleFullscreen}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.06] px-2.5 py-1.5 font-semibold text-slate-200 hover:bg-white/10"
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{t.player.fullscreen}</span>
            </button>
          </div>
        </div>

        {/* Sandboxed Iframe Container */}
        <div
          onPointerDown={focusIframe}
          className={`relative w-full bg-[#050810] ${isFullscreen ? 'h-[calc(100vh-48px)]' : heightClass}`}
        >
          {sanitized.ok ? (
            <iframe
              ref={iframeRef}
              key={restartKey}
              title={title}
              srcDoc={runtimeHtml}
              sandbox="allow-scripts"
              className="h-full w-full border-0"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center text-slate-300">
              <p className="font-semibold text-rose-400">{t.studio.sandbox.invalidBadge}</p>
              <ul className="mt-2 space-y-1 text-xs text-slate-400">
                {sanitized.errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
