import React, { useEffect, useRef } from 'react';
import { playArcadeCombo, playArcadeTone, playArcadeVictory } from './arcadeSound';
import { createSeededRandom } from './arcadeSeed';
import { getStackComboMultiplier, sliceStack } from './arcadeRules';
import type { DailyArcadeGameProps } from './dailyArcadeTypes';

interface Slab { x: number; width: number; y: number; }
interface FallingSlab extends Slab { vy: number; rotation: number; rotationSpeed: number; }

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
    let hitstop = 0;
    let perfectStreak = 0;
    const fallingSlabs: FallingSlab[] = [];
    const starRandom = createSeededRandom(`${seed}:starfield`);
    const stars = Array.from({ length: 48 }, () => ({ x: starRandom(), y: starRandom(), radius: 0.4 + starRandom() * 1.3, twinkle: starRandom() * Math.PI * 2 }));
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
        playArcadeTone(mutedRef.current, 145, 0.28);
        return;
      }
      const perfect = slice.perfect;
      perfectStreak = perfect ? perfectStreak + 1 : 0;
      const comboMultiplier = getStackComboMultiplier(perfectStreak);
      const widthAfter = perfect ? previous.width : slice.width;
      let slabX = perfect ? previous.x : slice.x;
      if (!perfect) {
        const movingRight = currentX + previous.width;
        const previousRight = previous.x + previous.width;
        const leftoverX = currentX < previous.x ? currentX : previousRight;
        const leftoverWidth = currentX < previous.x ? previous.x - currentX : movingRight - previousRight;
        if (leftoverWidth > 1) fallingSlabs.push({ x: leftoverX, width: leftoverWidth, y: previous.y - slabHeight, vy: -35, rotation: 0, rotationSpeed: currentX < previous.x ? -1.7 : 1.7 });
      } else if (comboMultiplier >= 8) {
        const widened = Math.min(width * 0.74, previous.width + Math.max(12, width * 0.06));
        slabX = Math.max(0, Math.min(width - widened, previous.x - (widened - previous.width) / 2));
      }
      blocks.push({ x: slabX, width: perfect && comboMultiplier >= 8 ? Math.min(width * 0.74, previous.width + Math.max(12, width * 0.06)) : widthAfter, y: previous.y - slabHeight });
      stackHeight += 1;
      const milestone = [10, 25, 50, 100].includes(stackHeight);
      score += perfect ? 100 * comboMultiplier : Math.max(10, Math.round(widthAfter / 3));
      if (milestone) score += stackHeight * 10;
      speed = Math.min(430, speed + 8);
      shake = comboMultiplier >= 8 ? 0.22 : perfect ? 0.1 : 0.05;
      if (comboMultiplier >= 8) hitstop = 0.075;
      scoreRef.current(score);
      if (milestone) playArcadeVictory(mutedRef.current);
      else if (perfect) playArcadeCombo(mutedRef.current, perfectStreak);
      else if (widthAfter < previous.width * 0.35) playArcadeTone(mutedRef.current, 240, 0.16);
      else playArcadeTone(mutedRef.current, 500, 0.075);
      if (mode === 'daily' && stackHeight >= 10) {
        completed = true;
        completeRef.current(score, true);
      }
      currentX = direction > 0 ? -blocks[blocks.length - 1].width : width;
      direction *= -1;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, input, textarea, select, [contenteditable="true"]')) return;
      if (event.code === 'Space' || event.code === 'ArrowDown' || event.code === 'Enter') { event.preventDefault(); drop(); }
    };
    canvas.addEventListener('pointerdown', drop);
    window.addEventListener('keydown', onKeyDown);

    const draw = (timestamp: number) => {
      let dt = lastTime ? Math.min((timestamp - lastTime) / 1000, 0.05) : 0;
      lastTime = timestamp;
      if (hitstop > 0) { hitstop = Math.max(0, hitstop - dt); dt = 0; }
      context.clearRect(0, 0, width, height);
      const gradient = context.createLinearGradient(0, 0, width, height);
      const atmosphere = Math.min(1, stackHeight / 50);
      gradient.addColorStop(0, atmosphere > 0.5 ? '#1b1042' : '#100b2c'); gradient.addColorStop(1, '#080714');
      context.fillStyle = gradient; context.fillRect(0, 0, width, height);
      stars.forEach((star) => {
        context.globalAlpha = 0.2 + ((Math.sin(timestamp / 900 + star.twinkle) + 1) / 2) * 0.42;
        context.fillStyle = '#ddd6fe'; context.beginPath(); context.arc(star.x * width, (star.y * height + stackHeight * 3) % height, star.radius, 0, Math.PI * 2); context.fill();
      });
      context.globalAlpha = 1;
      const cameraOffset = Math.max(0, height * 0.42 - blocks[blocks.length - 1].y);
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
        context.beginPath(); context.roundRect(block.x, block.y + cameraOffset, block.width, slabHeight, 5); context.fill();
      });
      fallingSlabs.forEach((piece) => {
        if (!pausedRef.current && !completed) { piece.vy += 420 * dt; piece.y += piece.vy * dt; piece.rotation += piece.rotationSpeed * dt; }
        context.save(); context.translate(piece.x + piece.width / 2, piece.y + cameraOffset + slabHeight / 2); context.rotate(piece.rotation);
        context.fillStyle = '#fbbf24'; context.shadowBlur = 10; context.shadowColor = '#fbbf24'; context.fillRect(-piece.width / 2, -slabHeight / 2, piece.width, slabHeight); context.restore();
      });
      for (let index = fallingSlabs.length - 1; index >= 0; index -= 1) if (fallingSlabs[index].y > height + 80) fallingSlabs.splice(index, 1);
      if (!completed) {
        const previous = blocks[blocks.length - 1];
        context.fillStyle = 'rgba(196,181,253,.12)'; context.fillRect(currentX, previous.y - slabHeight + cameraOffset, previous.width, slabHeight);
        context.fillStyle = '#e9d5ff'; context.shadowBlur = 20; context.shadowColor = '#a78bfa';
        context.beginPath(); context.roundRect(currentX, previous.y - slabHeight + cameraOffset, previous.width, slabHeight, 5); context.fill();
      }
      context.restore(); context.shadowBlur = 0;
      context.textAlign = 'center'; context.fillStyle = '#ede9fe'; context.font = 'bold 16px system-ui'; context.fillText(lang === 'ar' ? `${score} نقطة` : `${score} PTS`, width / 2, 34);
      context.fillStyle = '#a78bfa'; context.font = '12px system-ui'; context.fillText(mode === 'daily' ? (lang === 'ar' ? `هدف اليوم · ${Math.min(stackHeight, 10)}/10` : `DAILY TARGET · ${Math.min(stackHeight, 10)}/10`) : (lang === 'ar' ? `ارتفاع لا نهائي · ${stackHeight}` : `ENDLESS HEIGHT · ${stackHeight}`), width / 2, 56);
      if (perfectStreak > 1) { context.fillStyle = '#fbbf24'; context.font = 'bold 12px system-ui'; context.fillText(`${lang === 'ar' ? 'مثالي' : 'PERFECT'} ×${getStackComboMultiplier(perfectStreak)}`, width / 2, 78); }
      if (pausedRef.current || completed) {
        context.fillStyle = 'rgba(5,3,15,.62)'; context.fillRect(0, 0, width, height);
        context.fillStyle = '#fff'; context.font = 'bold 24px system-ui'; context.fillText(pausedRef.current ? (lang === 'ar' ? 'متوقف مؤقتاً' : 'PAUSED') : mode === 'daily' && stackHeight >= 10 ? (lang === 'ar' ? 'المدار مستقر!' : 'ORBIT STABLE!') : (lang === 'ar' ? 'انتهى البرج' : 'STACK ENDED'), width / 2, height / 2);
      }
      context.textAlign = 'start';
      if (!completed) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); canvas.removeEventListener('pointerdown', drop); window.removeEventListener('keydown', onKeyDown); };
  }, [mode, seed, lang]);

  return <canvas ref={canvasRef} className="block h-[min(68vh,620px)] w-full touch-none cursor-pointer" aria-label={lang === 'ar' ? 'برج المدار — المس أو اضغط المسافة لإسقاط المنصة' : 'Orbit Stack timing game, tap or press Space to drop'} />;
};