import React, { useEffect, useRef } from 'react';
import { playArcadeTone } from './arcadeSound';
import { createSeededRandom } from './arcadeSeed';
import { sliceStack } from './arcadeRules';
import type { DailyArcadeGameProps } from './dailyArcadeTypes';

interface Slab { x: number; width: number; y: number; }

export const OrbitStack: React.FC<DailyArcadeGameProps> = ({ mode, seed, lang, muted, paused, onScore, onComplete }) => {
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
    let width = 480;
    let height = 560;
    let frame = 0;
    let lastTime = 0;
    let stackHeight = 0;
    let score = 0;
    let speed = 180;
    let currentX = 0;
    let direction = createSeededRandom(seed)() > 0.5 ? 1 : -1;
    let completed = false;
    let shake = 0;
    const baseWidth = 210;
    const slabHeight = 24;
    const blocks: Slab[] = [{ x: (width - baseWidth) / 2, width: baseWidth, y: height - 90 }];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width; height = rect.height;
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      blocks[0].x = (width - Math.min(baseWidth, width * 0.62)) / 2;
      blocks[0].width = Math.min(baseWidth, width * 0.62);
      currentX = direction > 0 ? 0 : width - blocks[0].width;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const drop = () => {
      if (pausedRef.current || completed) return;
      const previous = blocks[blocks.length - 1];
      const slice = sliceStack(currentX, previous.width, previous.x, previous.width);
      if (!slice) {
        completed = true;
        completeRef.current(score, false);
        playArcadeTone(mutedRef.current, 180, 0.24);
        return;
      }
      const perfect = slice.perfect;
      const widthAfter = slice.width;
      blocks.push({ x: slice.x, width: widthAfter, y: previous.y - slabHeight });
      stackHeight += 1;
      score += perfect ? 100 : Math.max(10, Math.round(widthAfter / 3));
      speed = Math.min(430, speed + 8);
      shake = perfect ? 0.1 : 0.035;
      scoreRef.current(score);
      playArcadeTone(mutedRef.current, perfect ? 990 : 590, perfect ? 0.18 : 0.08);
      if (mode === 'daily' && stackHeight >= 10) {
        completed = true;
        completeRef.current(score, true);
      }
      currentX = direction > 0 ? -widthAfter : width;
      direction *= -1;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space' || event.code === 'ArrowDown' || event.code === 'Enter') { event.preventDefault(); drop(); }
    };
    canvas.addEventListener('pointerdown', drop);
    window.addEventListener('keydown', onKeyDown);

    const draw = (timestamp: number) => {
      frame = requestAnimationFrame(draw);
      const dt = lastTime ? Math.min((timestamp - lastTime) / 1000, 0.05) : 0;
      lastTime = timestamp;
      context.clearRect(0, 0, width, height);
      const gradient = context.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, '#100b2c'); gradient.addColorStop(1, '#080714');
      context.fillStyle = gradient; context.fillRect(0, 0, width, height);
      if (!pausedRef.current && !completed) {
        currentX += direction * speed * dt;
        if (currentX > width) direction = -1;
        if (currentX + blocks[blocks.length - 1].width < 0) direction = 1;
      }
      const shift = shake > 0 ? Math.sin(timestamp * 0.08) * shake * 18 : 0;
      shake = Math.max(0, shake - dt);
      context.save(); context.translate(shift, 0);
      blocks.forEach((block, index) => {
        const hue = index === blocks.length - 1 ? '#c4b5fd' : index % 4 === 0 ? '#fbbf24' : '#7c3aed';
        context.fillStyle = hue; context.shadowBlur = index === blocks.length - 1 ? 18 : 8; context.shadowColor = hue;
        context.beginPath(); context.roundRect(block.x, block.y, block.width, slabHeight, 5); context.fill();
      });
      if (!completed) {
        const previous = blocks[blocks.length - 1];
        context.fillStyle = 'rgba(196,181,253,.12)'; context.fillRect(currentX, previous.y - slabHeight, previous.width, slabHeight);
        context.fillStyle = '#e9d5ff'; context.shadowBlur = 20; context.shadowColor = '#a78bfa';
        context.beginPath(); context.roundRect(currentX, previous.y - slabHeight, previous.width, slabHeight, 5); context.fill();
      }
      context.restore(); context.shadowBlur = 0;
      context.textAlign = 'center'; context.fillStyle = '#ede9fe'; context.font = 'bold 16px system-ui'; context.fillText(lang === 'ar' ? `${score} نقطة` : `${score} PTS`, width / 2, 34);
      context.fillStyle = '#a78bfa'; context.font = '12px system-ui'; context.fillText(mode === 'daily' ? (lang === 'ar' ? `هدف اليوم · ${Math.min(stackHeight, 10)}/10` : `DAILY TARGET · ${Math.min(stackHeight, 10)}/10`) : (lang === 'ar' ? `ارتفاع لا نهائي · ${stackHeight}` : `ENDLESS HEIGHT · ${stackHeight}`), width / 2, 56);
      if (pausedRef.current || completed) {
        context.fillStyle = 'rgba(5,3,15,.62)'; context.fillRect(0, 0, width, height);
        context.fillStyle = '#fff'; context.font = 'bold 24px system-ui'; context.fillText(pausedRef.current ? (lang === 'ar' ? 'متوقف مؤقتاً' : 'PAUSED') : mode === 'daily' && stackHeight >= 10 ? (lang === 'ar' ? 'المدار مستقر!' : 'ORBIT STABLE!') : (lang === 'ar' ? 'انتهى البرج' : 'STACK ENDED'), width / 2, height / 2);
      }
      context.textAlign = 'start';
    };
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); canvas.removeEventListener('pointerdown', drop); window.removeEventListener('keydown', onKeyDown); };
  }, [mode, seed, lang]);

  return <canvas ref={canvasRef} className="block h-[min(68vh,620px)] w-full touch-none cursor-pointer" aria-label="Orbit Stack timing game, tap or press Space to drop" />;
};