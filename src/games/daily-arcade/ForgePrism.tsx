import React, { useEffect, useRef } from 'react';
import { createSeededRandom, seededInteger } from './arcadeSeed';
import { playArcadeTone } from './arcadeSound';
import { circleIntersectsRect, getPaddleBounce } from './arcadeRules';
import type { DailyArcadeGameProps } from './dailyArcadeTypes';

interface Brick { x: number; y: number; width: number; height: number; hits: number; maxHits: number; }
interface Ball { x: number; y: number; vx: number; vy: number; radius: number; active: boolean; }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string; }
interface TrailPoint { x: number; y: number; life: number; }
interface Powerup { x: number; y: number; vy: number; kind: 'multi' | 'wide' | 'laser'; }

export const ForgePrism: React.FC<DailyArcadeGameProps> = ({ mode, seed, lang, muted, paused, onScore, onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scoreRef = useRef(onScore);
  const completeRef = useRef(onComplete);
  const pausedRef = useRef(paused);
  const mutedRef = useRef(muted);
  scoreRef.current = onScore;
  completeRef.current = onComplete;
  pausedRef.current = paused;
  mutedRef.current = muted;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const random = createSeededRandom(seed);
    let width = 480;
    let height = 640;
    let paddleWidth = 94;
    let paddleX = (width - paddleWidth) / 2;
    let score = 0;
    let lives = 3;
    let combo = 0;
    let level = 1;
    let laserCharges = 0;
    let completed = false;
    let frame = 0;
    let lastTime = 0;
    let pointerX: number | null = null;
    const balls: Ball[] = [{ x: width / 2, y: height - 90, vx: 155, vy: -255, radius: 7, active: true }];
    const particles: Particle[] = [];
    const trail: TrailPoint[] = [];
    const powerups: Powerup[] = [];
    let bricks: Brick[] = [];

    const buildBricks = (levelSeed: string) => {
      const rng = createSeededRandom(levelSeed);
      const cols = 8;
      const rows = 5;
      const gap = 5;
      const margin = 18;
      const brickWidth = (width - margin * 2 - gap * (cols - 1)) / cols;
      const brickHeight = 19;
      bricks = [];
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          if (rng() < 0.1 && row > 0) continue;
          const hits = 1 + Math.floor(rng() * (row < 2 ? 3 : 2));
          bricks.push({
            x: margin + col * (brickWidth + gap), y: 58 + row * (brickHeight + gap),
            width: brickWidth, height: brickHeight, hits, maxHits: hits,
          });
        }
      }
    };
    buildBricks(seed);

    const syncCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      paddleWidth = Math.max(70, width * 0.2);
      paddleX = Math.min(Math.max(0, paddleX), width - paddleWidth);
      buildBricks(seed);
    };
    const observer = new ResizeObserver(syncCanvas);
    observer.observe(canvas);
    syncCanvas();

    const setPaddle = (clientX: number) => {
      const rect = canvas.getBoundingClientRect();
      pointerX = Math.max(0, Math.min(width - paddleWidth, clientX - rect.left - paddleWidth / 2));
    };
    const onPointerMove = (event: PointerEvent) => setPaddle(event.clientX);
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (['ArrowLeft', 'ArrowRight', 'a', 'd', 'A', 'D', ' '].includes(event.key)) event.preventDefault();
      if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'a') pointerX = Math.max(0, paddleX - 28);
      if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'd') pointerX = Math.min(width - paddleWidth, paddleX + 28);
      if ((event.key === ' ' || event.key.toLowerCase() === 'f') && laserCharges > 0) {
        laserCharges -= 1;
        const targets = bricks.filter((brick) => Math.abs((brick.x + brick.width / 2) - (paddleX + paddleWidth / 2)) < 22);
        targets.forEach((brick) => { brick.hits -= 1; if (brick.hits <= 0) score += 15; });
        bricks = bricks.filter((brick) => brick.hits > 0);
        scoreRef.current(score);
        playArcadeTone(mutedRef.current, 780, 0.14);
      }
    };
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('keydown', onKeyDown);

    const addBurst = (x: number, y: number, color: string) => {
      for (let index = 0; index < 12; index += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 25 + Math.random() * 100;
        particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.5 + Math.random() * 0.25, color });
      }
    };

    const draw = (timestamp: number) => {
      frame = requestAnimationFrame(draw);
      const dt = lastTime ? Math.min((timestamp - lastTime) / 1000, 0.05) : 0;
      lastTime = timestamp;
      context.clearRect(0, 0, width, height);
      const background = context.createLinearGradient(0, 0, width, height);
      background.addColorStop(0, '#130b2e');
      background.addColorStop(1, '#080714');
      context.fillStyle = background;
      context.fillRect(0, 0, width, height);

      if (!pausedRef.current && !completed) {
        if (pointerX !== null) paddleX += (pointerX - paddleX) * Math.min(1, dt * 18);
        balls.forEach((ball) => {
          ball.x += ball.vx * dt;
          ball.y += ball.vy * dt;
          trail.push({ x: ball.x, y: ball.y, life: 0.22 });
          if (ball.x < ball.radius || ball.x > width - ball.radius) ball.vx *= -1;
          if (ball.y < ball.radius) ball.vy = Math.abs(ball.vy);
          if (ball.vy > 0 && ball.y + ball.radius >= height - 52 && ball.x >= paddleX && ball.x <= paddleX + paddleWidth) {
            const speed = Math.min(410, Math.hypot(ball.vx, ball.vy) + 4);
            const bounce = getPaddleBounce(ball.x, paddleX, paddleWidth, speed);
            ball.vx = bounce.vx;
            ball.vy = bounce.vy;
            combo += 1;
            playArcadeTone(mutedRef.current, 440 + combo * 16);
          }
          for (let index = bricks.length - 1; index >= 0; index -= 1) {
            const brick = bricks[index];
            if (circleIntersectsRect(ball.x, ball.y, ball.radius, brick)) {
              const centerX = brick.x + brick.width / 2;
              const centerY = brick.y + brick.height / 2;
              const dx = ball.x - centerX;
              const dy = ball.y - centerY;
              if (Math.abs(dx) > Math.abs(dy)) ball.vx *= -1;
              else ball.vy *= -1;
              brick.hits -= 1;
              combo += 1;
              score += 10 * Math.max(1, combo > 4 ? 2 : 1);
              if (brick.hits <= 0) {
                addBurst(brick.x + brick.width / 2, brick.y + brick.height / 2, '#c4b5fd');
                if (random() < 0.13) powerups.push({ x: brick.x + brick.width / 2, y: brick.y, vy: 90, kind: (['multi', 'wide', 'laser'] as const)[seededInteger(random, 0, 2)] });
                bricks.splice(index, 1);
              }
              scoreRef.current(score);
              playArcadeTone(mutedRef.current, 580 + Math.min(combo, 10) * 28, 0.045);
              break;
            }
          }
        });
        powerups.forEach((item, index) => {
          item.y += item.vy * dt;
          if (item.y > height - 55 && item.x > paddleX && item.x < paddleX + paddleWidth) {
            if (item.kind === 'wide') paddleWidth = Math.min(width * 0.38, paddleWidth * 1.32);
            if (item.kind === 'laser') laserCharges += 2;
            if (item.kind === 'multi' && balls.length < 5) {
              const original = balls[0];
              if (original) balls.push({ ...original, vx: -original.vx, active: true });
            }
            powerups.splice(index, 1);
            playArcadeTone(mutedRef.current, 920, 0.12);
          }
        });
        for (let index = balls.length - 1; index >= 0; index -= 1) {
          if (balls[index].y > height + 12) balls.splice(index, 1);
        }
        for (let index = particles.length - 1; index >= 0; index -= 1) {
          const particle = particles[index];
          particle.x += particle.vx * dt; particle.y += particle.vy * dt; particle.life -= dt;
          if (particle.life <= 0) particles.splice(index, 1);
        }
        for (let index = trail.length - 1; index >= 0; index -= 1) {
          trail[index].life -= dt;
          if (trail[index].life <= 0) trail.splice(index, 1);
        }
        if (balls.length === 0) {
          lives -= 1; combo = 0; paddleWidth = Math.max(70, width * 0.2);
          if (lives <= 0) { completed = true; completeRef.current(score, false); }
          else balls.push({ x: paddleX + paddleWidth / 2, y: height - 90, vx: 150 * (random() > 0.5 ? 1 : -1), vy: -260, radius: 7, active: true });
        }
        if (bricks.length === 0) {
          if (mode === 'daily') { completed = true; completeRef.current(score + 500, true); }
          else { level += 1; score += 250; balls.forEach((ball) => { ball.vx *= 1.06; ball.vy *= 1.06; }); buildBricks(`${seed}:level:${level}`); scoreRef.current(score); }
        }
      }

      bricks.forEach((brick) => {
        const hue = brick.hits === 3 ? '#fbbf24' : brick.hits === 2 ? '#a78bfa' : '#7c3aed';
        context.shadowBlur = 12; context.shadowColor = hue; context.fillStyle = hue;
        context.beginPath(); context.roundRect(brick.x, brick.y, brick.width, brick.height, 5); context.fill();
        context.shadowBlur = 0;
        if (brick.maxHits > 1) { context.fillStyle = '#fff'; context.font = '10px sans-serif'; context.fillText(String(brick.hits), brick.x + brick.width / 2 - 3, brick.y + 13); }
      });
      powerups.forEach((item) => {
        context.fillStyle = '#fbbf24'; context.shadowBlur = 12; context.shadowColor = '#fbbf24';
        context.beginPath(); context.arc(item.x, item.y, 8, 0, Math.PI * 2); context.fill(); context.shadowBlur = 0;
      });
      balls.forEach((ball) => { context.fillStyle = '#fff'; context.shadowBlur = 16; context.shadowColor = '#c4b5fd'; context.beginPath(); context.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2); context.fill(); });
      trail.forEach((point) => { context.globalAlpha = Math.max(0, point.life / 0.22) * 0.35; context.fillStyle = '#c4b5fd'; context.beginPath(); context.arc(point.x, point.y, 3.5, 0, Math.PI * 2); context.fill(); });
      particles.forEach((particle) => { context.globalAlpha = Math.max(0, particle.life * 2); context.fillStyle = particle.color; context.fillRect(particle.x, particle.y, 3, 3); });
      context.globalAlpha = 1; context.shadowBlur = 18; context.shadowColor = '#8b5cf6'; context.fillStyle = '#c4b5fd';
      context.beginPath(); context.roundRect(paddleX, height - 43, paddleWidth, 12, 8); context.fill(); context.shadowBlur = 0;
      context.fillStyle = '#ddd6fe'; context.font = 'bold 12px system-ui'; context.textAlign = lang === 'ar' ? 'right' : 'left';
      context.fillText(lang === 'ar' ? `محاولات ${lives} · سلسلة ×${Math.max(1, Math.floor(combo / 4) + 1)} · ليزر ${laserCharges}` : `LIVES ${lives} · COMBO ×${Math.max(1, Math.floor(combo / 4) + 1)} · LASER ${laserCharges}`, lang === 'ar' ? width - 16 : 16, height - 16);
      if (pausedRef.current || completed) {
        context.fillStyle = 'rgba(5, 3, 15, .66)'; context.fillRect(0, 0, width, height);
        context.fillStyle = '#fff'; context.textAlign = 'center'; context.font = 'bold 24px system-ui';
        context.fillText(pausedRef.current ? (lang === 'ar' ? 'متوقف مؤقتاً' : 'PAUSED') : (bricks.length === 0 ? (lang === 'ar' ? 'اكتمل المنشور!' : 'PRISM CLEARED!') : (lang === 'ar' ? 'انتهت الجولة' : 'RUN OVER')), width / 2, height / 2);
        context.textAlign = lang === 'ar' ? 'right' : 'left';
      }
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mode, seed, lang]);

  return <canvas ref={canvasRef} className="block h-[min(74vh,720px)] w-full touch-none" aria-label="Forge Prism canvas game" />;
};