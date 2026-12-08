import React, { useEffect, useRef } from 'react';

export type AccentMode = 'default' | 'vault';
export type ThemeMode = 'dark' | 'light';

export interface Interactive3DBackgroundProps {
  accentMode?: AccentMode;
  theme?: ThemeMode;
  className?: string;
}

const VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uMouse;
uniform vec2 uVelocity;
uniform float uScroll;
uniform vec3 uBgColor;
uniform vec3 uPlaneColor;
uniform vec3 uAccentColor;
uniform float uLightMode;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float elevationField(vec2 p, float t, vec2 mouse, vec2 vel) {
  float wave1 = sin(p.x * 1.15 + t * 0.22 + mouse.x * 0.65) * cos(p.y * 0.9 - t * 0.16);
  float wave2 = sin(p.x * 2.1 - p.y * 1.3 + t * 0.18 - vel.x * 1.2) * 0.42;
  float n = noise(p * 1.4 + vec2(t * 0.06, -t * 0.04)) * 0.55;
  float dist = length(p - vec2(mouse.x * 1.8, mouse.y * 1.2));
  float ripple = exp(-dist * 1.65) * 0.28 * cos(dist * 5.0 - t * 1.1);
  return wave1 * 0.45 + wave2 * 0.35 + n * 0.35 + ripple;
}

void main() {
  vec2 uv = vUv;
  vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
  vec2 centered = (uv - 0.5) * aspect;

  vec2 tilt = uMouse * 0.16 + uVelocity * 0.08;
  float horizonY = 0.28 - uScroll * 0.18 + tilt.y * 0.12;

  float depthDenom = max(0.22, (horizonY - (uv.y - 0.5)) + 0.62);
  vec2 planeCoord = vec2(
    (centered.x - tilt.x * 0.45) / depthDenom,
    (1.35 / depthDenom) + uScroll * 0.9
  );

  float fog = smoothstep(0.35, 2.8, 1.0 / depthDenom);
  vec3 col = uBgColor;

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float layerOffset = fi * 0.28;
    vec2 lp = planeCoord * (0.72 + fi * 0.16) + vec2(fi * 1.37, -fi * 0.85);
    float h = elevationField(lp, uTime + fi * 1.9, uMouse, uVelocity);

    float bandTarget = -0.18 + fi * 0.22 - (uv.y - 0.5) * 1.15;
    float diff = h * 0.32 - bandTarget;

    float planeMask = smoothstep(-0.02, 0.06, diff) * (1.0 - fog * 0.78);
    float contour = exp(-abs(diff) * 42.0);
    float fineContour = exp(-abs(fract(h * 4.5 + layerOffset) - 0.5) * 28.0) * 0.22;

    vec2 lightDir = normalize(vec2(uMouse.x * 0.8 + 0.25, uMouse.y * 0.6 + 0.55));
    float sheen = clamp(dot(normalize(centered + 0.001), lightDir) * 0.5 + 0.5, 0.0, 1.0);

    vec3 layerTint = mix(uPlaneColor, uAccentColor, (0.06 + 0.08 * sheen) * (1.0 - uLightMode * 0.35));
    col = mix(col, layerTint, planeMask * (0.24 - fi * 0.035));

    float edgeStrength = (0.09 - fi * 0.014) * (1.0 - fog * 0.82);
    col += uAccentColor * contour * edgeStrength * (0.65 + 0.65 * sheen);
    col += mix(uPlaneColor, uAccentColor, 0.35) * fineContour * (0.065 * (1.0 - fog));
  }

  vec2 glowCenter = vec2(0.5 + uMouse.x * 0.18, 0.12 - uScroll * 0.06 + uMouse.y * 0.08);
  float ambientDist = length((uv - glowCenter) * vec2(1.0, 1.45));
  float ambientGlow = exp(-ambientDist * 2.8);
  float glowMix = uLightMode > 0.5 ? 0.045 : 0.075;
  col = mix(col, uAccentColor, ambientGlow * glowMix);

  float cursorDist = length((uv - (uMouse * 0.5 + 0.5)) * aspect);
  float cursorSheen = exp(-cursorDist * 3.4);
  col += uAccentColor * cursorSheen * (uLightMode > 0.5 ? 0.025 : 0.04);

  float vignette = smoothstep(1.25, 0.35, length(centered));
  col = mix(uBgColor, col, 0.55 + 0.45 * vignette);

  float grainStrength = uLightMode > 0.5 ? 0.012 : 0.022;
  float grain = (hash12(gl_FragCoord.xy + fract(uTime * 13.7)) - 0.5) * grainStrength;
  col += grain;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function hexToRgbNormalized(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function getTargetPalette(accentMode: AccentMode, theme: ThemeMode) {
  if (theme === 'light') {
    if (accentMode === 'vault') {
      return {
        bg: hexToRgbNormalized('#F6F5FB'),
        plane: hexToRgbNormalized('#E7E4F5'),
        accent: hexToRgbNormalized('#7C3AED'),
        lightMode: 1.0,
      };
    }
    return {
      bg: hexToRgbNormalized('#F8FAFC'),
      plane: hexToRgbNormalized('#E6ECF5'),
      accent: hexToRgbNormalized('#7C3AED'),
      lightMode: 1.0,
    };
  }

  if (accentMode === 'vault') {
    return {
      bg: hexToRgbNormalized('#0B0B11'),
      plane: hexToRgbNormalized('#191727'),
      accent: hexToRgbNormalized('#8B5CF6'),
      lightMode: 0.0,
    };
  }

  return {
    bg: hexToRgbNormalized('#0B0D10'),
    plane: hexToRgbNormalized('#161B24'),
    accent: hexToRgbNormalized('#8B5CF6'),
    lightMode: 0.0,
  };
}

export const Interactive3DBackground: React.FC<Interactive3DBackgroundProps> = ({
  accentMode = 'default',
  theme = 'dark',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef<{ accentMode: AccentMode; theme: ThemeMode }>({
    accentMode,
    theme,
  });

  useEffect(() => {
    modeRef.current = { accentMode, theme };
  }, [accentMode, theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const motionQuery =
      typeof window !== 'undefined'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const handleMotionPreference = (event: MediaQueryListEvent) => {
      prefersReducedMotion = event.matches;
      if (prefersReducedMotion) {
        if (rafId) window.cancelAnimationFrame(rafId);
      } else {
        lastTime = performance.now();
        if (!document.hidden) {
          rafId = window.requestAnimationFrame(renderFrame);
        }
      }
    };

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
    });

    if (!gl) {
      const ctx2d = canvas.getContext('2d');
      if (!ctx2d) return;

      const drawFallback = () => {
        const w = (canvas.width = window.innerWidth);
        const h = (canvas.height = window.innerHeight);
        const { accentMode: am, theme: th } = modeRef.current;
        const bgHex =
          th === 'light'
            ? am === 'vault'
              ? '#F6F5FB'
              : '#F8FAFC'
            : am === 'vault'
              ? '#0B0B11'
              : '#0B0D10';
        const accentRgb =
          am === 'vault' ? 'rgba(139, 92, 246, 0.10)' : 'rgba(139, 92, 246, 0.10)';
        ctx2d.fillStyle = bgHex;
        ctx2d.fillRect(0, 0, w, h);
        const grad = ctx2d.createRadialGradient(w * 0.5, h * 0.15, 20, w * 0.5, h * 0.15, w * 0.6);
        grad.addColorStop(0, accentRgb);
        grad.addColorStop(1, 'transparent');
        ctx2d.fillStyle = grad;
        ctx2d.fillRect(0, 0, w, h);
      };

      drawFallback();
      window.addEventListener('resize', drawFallback);
      return () => window.removeEventListener('resize', drawFallback);
    }

    const compileShader = (type: number, source: string): WebGLShader | null => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uResolution = gl.getUniformLocation(program, 'uResolution');
    const uTime = gl.getUniformLocation(program, 'uTime');
    const uMouse = gl.getUniformLocation(program, 'uMouse');
    const uVelocity = gl.getUniformLocation(program, 'uVelocity');
    const uScroll = gl.getUniformLocation(program, 'uScroll');
    const uBgColor = gl.getUniformLocation(program, 'uBgColor');
    const uPlaneColor = gl.getUniformLocation(program, 'uPlaneColor');
    const uAccentColor = gl.getUniformLocation(program, 'uAccentColor');
    const uLightMode = gl.getUniformLocation(program, 'uLightMode');

    const resize = () => {
      const isMobile = window.innerWidth < 768;
      const dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();

    let targetMouseX = 0;
    let targetMouseY = 0;
    let mouseX = 0;
    let mouseY = 0;
    let velX = 0;
    let velY = 0;
    let scrollProgress = 0;

    const initial = getTargetPalette(modeRef.current.accentMode, modeRef.current.theme);
    const currentBg = [...initial.bg];
    const currentPlane = [...initial.plane];
    const currentAccent = [...initial.accent];
    let currentLight = initial.lightMode;

    const handlePointerMove = (e: PointerEvent) => {
      if (prefersReducedMotion) return;
      targetMouseX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      targetMouseY = -((e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1);
    };

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let isPaused = document.hidden;

    const renderFrame = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!prefersReducedMotion) {
        elapsed += dt;

        const stiffness = 42.0;
        const damping = 11.5;
        const ax = (targetMouseX - mouseX) * stiffness - velX * damping;
        const ay = (targetMouseY - mouseY) * stiffness - velY * damping;
        velX += ax * dt;
        velY += ay * dt;
        mouseX += velX * dt;
        mouseY += velY * dt;

        const maxScroll = Math.max(
          document.documentElement.scrollHeight - window.innerHeight,
          1
        );
        const targetScroll = Math.min(Math.max(window.scrollY / maxScroll, 0), 1);
        scrollProgress = lerp(scrollProgress, targetScroll, Math.min(1, dt * 7.0));
      }

      const target = getTargetPalette(modeRef.current.accentMode, modeRef.current.theme);
      const colorStep = prefersReducedMotion ? 1 : Math.min(1, dt * 6.5);
      for (let i = 0; i < 3; i++) {
        currentBg[i] = lerp(currentBg[i], target.bg[i], colorStep);
        currentPlane[i] = lerp(currentPlane[i], target.plane[i], colorStep);
        currentAccent[i] = lerp(currentAccent[i], target.accent[i], colorStep);
      }
      currentLight = lerp(currentLight, target.lightMode, colorStep);

      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.uniform2f(uResolution, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsed);
      gl.uniform2f(uMouse, mouseX, mouseY);
      gl.uniform2f(uVelocity, velX * 0.25, velY * 0.25);
      gl.uniform1f(uScroll, scrollProgress);
      gl.uniform3f(uBgColor, currentBg[0], currentBg[1], currentBg[2]);
      gl.uniform3f(uPlaneColor, currentPlane[0], currentPlane[1], currentPlane[2]);
      gl.uniform3f(uAccentColor, currentAccent[0], currentAccent[1], currentAccent[2]);
      gl.uniform1f(uLightMode, currentLight);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!isPaused && !prefersReducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    const handleVisibility = () => {
      isPaused = document.hidden;
      if (!isPaused && !prefersReducedMotion) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(renderFrame);
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('visibilitychange', handleVisibility);
    motionQuery?.addEventListener('change', handleMotionPreference);

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('visibilitychange', handleVisibility);
      motionQuery?.removeEventListener('change', handleMotionPreference);
      gl.deleteBuffer(vbo);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      window.dispatchEvent(new Event('resize'));
    }
  }, [accentMode, theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`fixed inset-0 -z-10 h-full w-full pointer-events-none select-none ${className}`}
    />
  );
};

export default Interactive3DBackground;
