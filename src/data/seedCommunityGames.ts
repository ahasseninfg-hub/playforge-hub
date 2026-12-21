import type { CommunityGame, GameComment, Profile } from '../types/index.js';
import { buildProceduralCover } from '../utils/coverPresets.js';

export const SEED_DEMO_PROFILES: Profile[] = [
  {
    id: 'demo-user-1',
    username: 'kuro_forge',
    display_name: 'Kuro Architect',
    bio: 'Indie game designer & AI Studio prompt crafter. Building neon arcade experiences.',
    avatar_url: '',
    created_at: '2026-01-05T09:00:00Z',
  },
  {
    id: 'demo-user-2',
    username: 'layla_synth',
    display_name: 'Layla Synth',
    bio: 'Creating minimalist geometric puzzles and synthwave HTML5 games.',
    avatar_url: '',
    created_at: '2026-01-08T12:00:00Z',
  },
];

const NEON_ASTEROID_DODGER_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <title>Neon Asteroid Dodger</title>
  <style>
    * { box-sizing: border-box; user-select: none; -webkit-user-select: none; }
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #070b14; font-family: system-ui, -apple-system, sans-serif; color: #f8fafc; }
    canvas { display: block; width: 100%; height: 100%; touch-action: none; }
    .hud { position: fixed; top: 14px; left: 16px; right: 16px; display: flex; justify-content: space-between; align-items: center; pointer-events: none; z-index: 5; }
    .pill { background: rgba(15, 23, 42, 0.82); border: 1px solid rgba(34, 211, 238, 0.35); padding: 6px 14px; border-radius: 999px; font-size: 13px; font-weight: 700; backdrop-filter: blur(8px); display: flex; gap: 14px; align-items: center; font-variant-numeric: tabular-nums; }
    .controls-top { display: flex; gap: 8px; pointer-events: auto; }
    .btn-sm { background: rgba(15, 23, 42, 0.88); color: #e2e8f0; border: 1px solid rgba(255,255,255,0.18); border-radius: 10px; padding: 6px 11px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .btn-sm:hover { border-color: #22d3ee; color: #22d3ee; }
    .overlay { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(7, 11, 20, 0.78); backdrop-filter: blur(8px); z-index: 10; padding: 20px; }
    .card { max-width: 400px; width: 100%; text-align: center; background: rgba(17, 24, 39, 0.94); border: 1px solid rgba(124, 58, 237, 0.45); border-radius: 20px; padding: 28px 24px; box-shadow: 0 0 40px rgba(124, 58, 237, 0.28); }
    .title { margin: 0 0 8px; font-size: 26px; font-weight: 800; background: linear-gradient(90deg, #22d3ee, #a78bfa); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    .sub { margin: 0 0 18px; color: #94a3b8; font-size: 14px; line-height: 1.5; }
    .cta { width: 100%; padding: 12px 18px; border: none; border-radius: 12px; background: linear-gradient(135deg, #7c3aed, #06b6d4); color: #fff; font-size: 15px; font-weight: 800; cursor: pointer; box-shadow: 0 8px 24px rgba(124, 58, 237, 0.35); }
    .cta:hover { filter: brightness(1.1); }
    .touch-pad { position: fixed; bottom: 16px; left: 16px; right: 16px; display: flex; justify-content: space-between; align-items: flex-end; pointer-events: none; z-index: 6; }
    .touch-group { display: flex; gap: 10px; pointer-events: auto; }
    .tbtn { width: 52px; height: 52px; border-radius: 14px; border: 1px solid rgba(255,255,255,0.2); background: rgba(15, 23, 42, 0.65); color: #f8fafc; font-size: 18px; font-weight: 800; display: flex; align-items: center; justify-content: center; touch-action: none; cursor: pointer; }
    .tbtn:active { background: rgba(6, 182, 212, 0.45); border-color: #22d3ee; }
    @media (min-width: 820px) { .touch-pad { opacity: 0.4; } }
  </style>
</head>
<body>
  <canvas id="c"></canvas>
  <div class="hud">
    <div class="pill">
      <span>SCORE: <strong id="scoreVal">0</strong></span>
      <span>BEST: <strong id="bestVal">0</strong></span>
      <span>SHIELD: <strong id="livesVal">3</strong></span>
    </div>
    <div class="controls-top">
      <button type="button" class="btn-sm" id="muteBtn">SFX: ON</button>
      <button type="button" class="btn-sm" id="pauseBtn">PAUSE</button>
    </div>
  </div>

  <div class="overlay" id="overlay">
    <div class="card">
      <h1 class="title" id="ovTitle">NEON ASTEROID DODGER</h1>
      <p class="sub" id="ovSub">Pilot with WASD / Arrows or Mouse drag, fire plasma with Space / Click, and collect cyan shield orbs!</p>
      <button type="button" class="cta" id="startBtn">LAUNCH MISSION</button>
    </div>
  </div>

  <div class="touch-pad">
    <div class="touch-group">
      <button type="button" class="tbtn" data-key="ArrowLeft">◀</button>
      <button type="button" class="tbtn" data-key="ArrowUp">▲</button>
      <button type="button" class="tbtn" data-key="ArrowDown">▼</button>
      <button type="button" class="tbtn" data-key="ArrowRight">▶</button>
    </div>
    <div class="touch-group">
      <button type="button" class="tbtn" style="width:74px;font-size:13px;" data-key="Space">FIRE</button>
    </div>
  </div>

  <script>
    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    const scoreEl = document.getElementById('scoreVal');
    const bestEl = document.getElementById('bestVal');
    const livesEl = document.getElementById('livesVal');
    const overlay = document.getElementById('overlay');
    const ovTitle = document.getElementById('ovTitle');
    const ovSub = document.getElementById('ovSub');
    const startBtn = document.getElementById('startBtn');
    const muteBtn = document.getElementById('muteBtn');
    const pauseBtn = document.getElementById('pauseBtn');

    let W = 800, H = 600;
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(320, window.innerWidth || canvas.clientWidth || 800);
      H = Math.max(240, window.innerHeight || canvas.clientHeight || 600);
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (ship) {
        ship.x = Math.max(ship.r + 8, Math.min(W - ship.r - 8, ship.x));
        ship.y = Math.max(ship.r + 56, Math.min(H - ship.r - 16, ship.y));
      }
    }
    window.addEventListener('resize', resize);

    let bestScore = 0;
    try { bestScore = Number(localStorage.getItem('pf_neon_asteroids_best') || 0) || 0; } catch (e) {}
    bestEl.textContent = bestScore;

    let audioCtx = null;
    let muted = false;
    function sfx(freq, dur, type = 'sawtooth', vol = 0.08) {
      if (muted) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.35), audioCtx.currentTime + dur);
        gain.gain.setValueAtTime(vol, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(); osc.stop(audioCtx.currentTime + dur);
      } catch (e) {}
    }

    muteBtn.onclick = () => {
      muted = !muted;
      muteBtn.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
      muteBtn.blur();
    };

    const keys = {};
    const pointer = { active: false, x: 0, y: 0 };

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key) || e.code === 'Space') {
        e.preventDefault();
      }
      keys[e.code] = true;
      keys[e.key] = true;
      if (e.key === 'p' || e.key === 'P') togglePause();
      if ((e.code === 'Space' || e.key === 'Enter') && state !== 'playing') {
        if (state === 'paused') togglePause();
        else resetGame();
      }
    }, { passive: false });

    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
      keys[e.key] = false;
    });

    canvas.addEventListener('pointerdown', (e) => {
      pointer.active = true;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      try { window.focus(); } catch (err) {}
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!pointer.active) return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    });
    window.addEventListener('pointerup', () => { pointer.active = false; });
    window.addEventListener('pointercancel', () => { pointer.active = false; });

    document.querySelectorAll('.tbtn').forEach((btn) => {
      const k = btn.dataset.key;
      const set = (v) => { keys[k] = v; };
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); set(true); btn.blur(); });
      btn.addEventListener('pointerup', () => set(false));
      btn.addEventListener('pointerleave', () => set(false));
      btn.addEventListener('pointercancel', () => set(false));
    });

    const stars = Array.from({ length: 85 }, () => ({
      x: Math.random() * 2000,
      y: Math.random() * 1400,
      r: Math.random() * 1.8 + 0.5,
      s: Math.random() * 45 + 18,
    }));

    let state = 'start';
    let ship = null, bullets = [], asteroids = [], particles = [], orbs = [];
    let score = 0, lives = 3, fireCooldown = 0, spawnTimer = 0.25, invulnTimer = 1.2, shake = 0;

    resize();

    function spawnAsteroid(initialOffsetY = -20) {
      const r = 18 + Math.random() * 22;
      const diff = 1 + Math.min(2.4, score / 900);
      const sides = 7 + Math.floor(Math.random() * 4);
      const offsets = Array.from({ length: sides }, () => 0.76 + Math.random() * 0.4);
      asteroids.push({
        x: r + Math.random() * Math.max(40, W - r * 2),
        y: initialOffsetY - r,
        vx: (Math.random() - 0.5) * 95 * diff,
        vy: (125 + Math.random() * 145) * diff,
        r,
        rot: 0,
        vrot: (Math.random() - 0.5) * 2.5,
        hp: r > 32 ? 2 : 1,
        offsets,
      });
    }

    function resetGame() {
      resize();
      ship = { x: W / 2, y: H * 0.78, vx: 0, vy: 0, r: 16 };
      bullets = [];
      asteroids = [];
      particles = [];
      orbs = [];
      score = 0;
      lives = 3;
      fireCooldown = 0;
      spawnTimer = 0.25;
      invulnTimer = 1.2;
      shake = 0;
      scoreEl.textContent = '0';
      livesEl.textContent = '3';
      state = 'playing';
      overlay.style.display = 'none';
      pauseBtn.textContent = 'PAUSE';
      startBtn.blur();
      try { window.focus(); } catch (e) {}
      spawnAsteroid(-10);
      sfx(520, 0.15, 'triangle', 0.1);
    }

    function togglePause() {
      if (state === 'playing') {
        state = 'paused';
        pauseBtn.textContent = 'RESUME';
        ovTitle.textContent = 'PAUSED';
        ovSub.textContent = 'Take a breather, pilot. Ready to resume?';
        startBtn.textContent = 'RESUME MISSION';
        overlay.style.display = 'flex';
      } else if (state === 'paused') {
        state = 'playing';
        pauseBtn.textContent = 'PAUSE';
        overlay.style.display = 'none';
        try { window.focus(); } catch (e) {}
      }
      pauseBtn.blur();
    }
    pauseBtn.onclick = togglePause;
    startBtn.onclick = () => {
      if (state === 'paused') togglePause();
      else resetGame();
    };

    function boom(x, y, color, count = 14) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 50 + Math.random() * 210;
        particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.45 + Math.random() * 0.35, max: 0.8, color, r: 2 + Math.random() * 2.5 });
      }
    }

    let last = performance.now();
    function loop(now) {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;

      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, W, H);

      stars.forEach((st) => {
        st.y += st.s * dt;
        if (st.y > H) { st.y = -4; st.x = Math.random() * W; }
        ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.beginPath();
        ctx.arc(st.x % W, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      });

      if (state === 'playing' && ship) {
        const accel = 430;
        let dx = 0, dy = 0;
        if (keys['ArrowLeft'] || keys['KeyA'] || keys['a'] || keys['A']) dx -= 1;
        if (keys['ArrowRight'] || keys['KeyD'] || keys['d'] || keys['D']) dx += 1;
        if (keys['ArrowUp'] || keys['KeyW'] || keys['w'] || keys['W']) dy -= 1;
        if (keys['ArrowDown'] || keys['KeyS'] || keys['s'] || keys['S']) dy += 1;

        if (dx || dy) {
          if (dx && dy) { dx *= 0.707; dy *= 0.707; }
          ship.vx = dx * accel;
          ship.vy = dy * accel;
          ship.x += ship.vx * dt;
          ship.y += ship.vy * dt;
        } else if (pointer.active) {
          ship.x += (pointer.x - ship.x) * Math.min(1, dt * 12);
          ship.y += (pointer.y - ship.y) * Math.min(1, dt * 12);
        }

        ship.x = Math.max(ship.r + 8, Math.min(W - ship.r - 8, ship.x));
        ship.y = Math.max(ship.r + 56, Math.min(H - ship.r - 16, ship.y));

        if (Math.random() < 0.8) {
          particles.push({ x: ship.x + (Math.random() - 0.5) * 8, y: ship.y + 16, vx: (Math.random() - 0.5) * 30, vy: 90 + Math.random() * 60, life: 0.22, max: 0.22, color: '#22d3ee', r: 2.2 });
        }

        fireCooldown -= dt;
        if ((keys['Space'] || keys[' '] || pointer.active) && fireCooldown <= 0) {
          bullets.push({ x: ship.x, y: ship.y - 18, vy: -640 });
          fireCooldown = 0.16;
          sfx(680, 0.08, 'square', 0.05);
        }

        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnAsteroid();
          spawnTimer = Math.max(0.22, 0.75 - score / 2500);
        }

        if (Math.random() < 0.004 && orbs.length < 2) {
          orbs.push({ x: 30 + Math.random() * Math.max(40, W - 60), y: -20, vy: 120, r: 11 });
        }

        bullets = bullets.filter((b) => {
          b.y += b.vy * dt;
          return b.y > -20;
        });

        for (let i = asteroids.length - 1; i >= 0; i--) {
          const a = asteroids[i];
          a.x += a.vx * dt;
          a.y += a.vy * dt;
          a.rot += a.vrot * dt;
          if (a.x < a.r) { a.x = a.r; a.vx = Math.abs(a.vx); }
          if (a.x > W - a.r) { a.x = W - a.r; a.vx = -Math.abs(a.vx); }
          if (a.y > H + a.r + 20) {
            asteroids.splice(i, 1);
            score += 5;
            scoreEl.textContent = score;
            continue;
          }

          let destroyed = false;
          for (let j = bullets.length - 1; j >= 0; j--) {
            const b = bullets[j];
            if (Math.hypot(b.x - a.x, b.y - a.y) < a.r + 6) {
              bullets.splice(j, 1);
              a.hp -= 1;
              boom(b.x, b.y, '#a78bfa', 6);
              if (a.hp <= 0) {
                boom(a.x, a.y, '#f472b6', 16);
                score += 25;
                scoreEl.textContent = score;
                sfx(190, 0.18, 'sawtooth', 0.09);
                asteroids.splice(i, 1);
                destroyed = true;
                break;
              }
            }
          }
          if (destroyed) continue;

          if (invulnTimer <= 0 && Math.hypot(ship.x - a.x, ship.y - a.y) < ship.r + a.r * 0.78) {
            lives -= 1;
            livesEl.textContent = lives;
            invulnTimer = 1.5;
            shake = 0.25;
            boom(ship.x, ship.y, '#fb7185', 22);
            sfx(110, 0.35, 'sawtooth', 0.12);
            asteroids.splice(i, 1);
            if (lives <= 0) {
              state = 'gameover';
              if (score > bestScore) {
                bestScore = score;
                bestEl.textContent = bestScore;
                try { localStorage.setItem('pf_neon_asteroids_best', String(bestScore)); } catch (e) {}
              }
              ovTitle.textContent = 'SHIP DESTROYED';
              ovSub.textContent = 'Final Score: ' + score + ' | Best: ' + bestScore;
              startBtn.textContent = 'PLAY AGAIN';
              overlay.style.display = 'flex';
            }
          }
        }

        orbs = orbs.filter((o) => {
          o.y += o.vy * dt;
          if (Math.hypot(o.x - ship.x, o.y - ship.y) < o.r + ship.r) {
            lives = Math.min(5, lives + 1);
            livesEl.textContent = lives;
            score += 50;
            scoreEl.textContent = score;
            boom(o.x, o.y, '#22d3ee', 14);
            sfx(880, 0.16, 'sine', 0.09);
            return false;
          }
          return o.y < H + 30;
        });

        if (invulnTimer > 0) invulnTimer -= dt;
        if (shake > 0) shake -= dt;
      }

      ctx.save();
      if (shake > 0) {
        ctx.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
      }

      particles = particles.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) return false;
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        return true;
      });
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#22d3ee';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 10;
      bullets.forEach((b) => {
        ctx.fillRect(b.x - 2, b.y - 10, 4, 16);
      });
      ctx.shadowBlur = 0;

      orbs.forEach((o) => {
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(34,211,238,0.25)';
        ctx.fill();
      });

      asteroids.forEach((a) => {
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.rot);
        ctx.strokeStyle = a.hp > 1 ? '#a855f7' : '#f472b6';
        ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        a.offsets.forEach((off, idx) => {
          const ang = (idx / a.offsets.length) * Math.PI * 2;
          const px = Math.cos(ang) * a.r * off;
          const py = Math.sin(ang) * a.r * off;
          if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      if (ship && (invulnTimer <= 0 || Math.floor(invulnTimer * 12) % 2 === 0)) {
        ctx.save();
        ctx.translate(ship.x, ship.y);
        ctx.strokeStyle = '#22d3ee';
        ctx.fillStyle = '#0f172a';
        ctx.lineWidth = 2.5;
        ctx.shadowColor = '#7c3aed';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(0, -18);
        ctx.lineTo(14, 14);
        ctx.lineTo(0, 8);
        ctx.lineTo(-14, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  </script>
</body>
</html>`;

const PRISM_BRICK_BREAKER_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <title>Prism Brick Breaker</title>
  <style>
    * { box-sizing: border-box; user-select: none; -webkit-user-select: none; }
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #090d16; font-family: system-ui, -apple-system, sans-serif; color: #f8fafc; }
    canvas { display: block; width: 100%; height: 100%; touch-action: none; }
    .hud { position: fixed; top: 12px; left: 16px; right: 16px; display: flex; justify-content: space-between; align-items: center; pointer-events: none; z-index: 5; }
    .pill { background: rgba(15, 23, 42, 0.82); border: 1px solid rgba(167, 139, 250, 0.35); padding: 6px 14px; border-radius: 999px; font-size: 13px; font-weight: 700; display: flex; gap: 14px; font-variant-numeric: tabular-nums; }
    .btn-sm { pointer-events: auto; background: rgba(15, 23, 42, 0.88); color: #e2e8f0; border: 1px solid rgba(255,255,255,0.18); border-radius: 10px; padding: 6px 12px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .overlay { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(9, 13, 22, 0.82); backdrop-filter: blur(8px); z-index: 10; padding: 20px; }
    .card { max-width: 390px; width: 100%; text-align: center; background: #111827; border: 1px solid rgba(6, 182, 212, 0.45); border-radius: 20px; padding: 28px 24px; box-shadow: 0 0 38px rgba(6, 182, 212, 0.22); }
    .title { margin: 0 0 8px; font-size: 25px; font-weight: 800; background: linear-gradient(90deg, #38bdf8, #c084fc); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    .sub { margin: 0 0 18px; color: #94a3b8; font-size: 14px; line-height: 1.5; }
    .cta { width: 100%; padding: 12px 18px; border: none; border-radius: 12px; background: linear-gradient(135deg, #06b6d4, #7c3aed); color: #fff; font-size: 15px; font-weight: 800; cursor: pointer; }
  </style>
</head>
<body>
  <canvas id="c"></canvas>
  <div class="hud">
    <div class="pill">
      <span>SCORE: <strong id="sc">0</strong></span>
      <span>LEVEL: <strong id="lv">1</strong></span>
      <span>BALLS: <strong id="lf">3</strong></span>
    </div>
    <div style="display:flex;gap:8px;">
      <button type="button" class="btn-sm" id="muteBtn">SFX: ON</button>
      <button type="button" class="btn-sm" id="pauseBtn">PAUSE</button>
    </div>
  </div>
  <div class="overlay" id="overlay">
    <div class="card">
      <h1 class="title" id="ovTitle">PRISM BRICK BREAKER</h1>
      <p class="sub" id="ovSub">Move with Mouse, Touch, or Arrow/A-D keys. Shatter glowing prism bricks and catch cyan Wide-Paddle power-ups!</p>
      <button type="button" class="cta" id="startBtn">START BREAKING</button>
    </div>
  </div>
  <script>
    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    const scEl = document.getElementById('sc');
    const lvEl = document.getElementById('lv');
    const lfEl = document.getElementById('lf');
    const overlay = document.getElementById('overlay');
    const ovTitle = document.getElementById('ovTitle');
    const ovSub = document.getElementById('ovSub');
    const startBtn = document.getElementById('startBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const muteBtn = document.getElementById('muteBtn');

    let W = 800, H = 600;
    const palette = ['#22d3ee', '#38bdf8', '#818cf8', '#a855f7', '#ec4899'];
    let state = 'start', score = 0, level = 1, lives = 3;
    let paddle = { x: 400, w: 120, h: 14, wideTimer: 0 };
    let balls = [], bricks = [], particles = [], powerups = [];
    const keys = {};

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(320, window.innerWidth || canvas.clientWidth || 800);
      H = Math.max(240, window.innerHeight || canvas.clientHeight || 600);
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paddle.x = Math.max(paddle.w / 2 + 8, Math.min(W - paddle.w / 2 - 8, paddle.x));
    }
    window.addEventListener('resize', resize);
    resize();

    let audioCtx = null, muted = false;
    function tone(freq, dur = 0.09, type = 'triangle') {
      if (muted) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = type; o.frequency.setValueAtTime(freq, audioCtx.currentTime);
        g.gain.setValueAtTime(0.08, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(); o.stop(audioCtx.currentTime + dur);
      } catch (e) {}
    }
    muteBtn.onclick = () => { muted = !muted; muteBtn.textContent = muted ? 'SFX: OFF' : 'SFX: ON'; muteBtn.blur(); };

    window.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'Space', ' '].includes(e.key) || e.code === 'Space') e.preventDefault();
      keys[e.key] = true; keys[e.code] = true;
      if ((e.code === 'Space' || e.key === 'Enter') && state !== 'playing') {
        if (state === 'paused') pauseBtn.click();
        else startGame();
      }
    }, { passive: false });
    window.addEventListener('keyup', (e) => { keys[e.key] = false; keys[e.code] = false; });
    canvas.addEventListener('pointermove', (e) => { paddle.x = e.clientX; });
    canvas.addEventListener('pointerdown', (e) => { paddle.x = e.clientX; try { window.focus(); } catch (err) {} });

    function buildLevel(lv) {
      bricks = [];
      const cols = Math.max(6, Math.min(11, Math.floor(W / 82)));
      const rows = Math.min(7, 4 + lv);
      const margin = 24;
      const gap = 8;
      const bw = (W - margin * 2 - gap * (cols - 1)) / cols;
      const bh = 22;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          bricks.push({
            x: margin + c * (bw + gap),
            y: 68 + r * (bh + gap),
            w: bw,
            h: bh,
            color: palette[r % palette.length],
            hp: r === 0 && lv > 1 ? 2 : 1,
          });
        }
      }
      balls = [{ x: W / 2, y: H - 80, vx: (Math.random() > 0.5 ? 1 : -1) * 260, vy: -320, r: 8 }];
      paddle.x = W / 2;
      paddle.w = Math.min(150, Math.max(96, W * 0.16));
      paddle.wideTimer = 0;
    }

    function startGame() {
      resize();
      score = 0; level = 1; lives = 3;
      particles = []; powerups = [];
      scEl.textContent = '0'; lvEl.textContent = '1'; lfEl.textContent = '3';
      buildLevel(level);
      state = 'playing';
      overlay.style.display = 'none';
      pauseBtn.textContent = 'PAUSE';
      startBtn.blur();
      try { window.focus(); } catch (e) {}
      tone(440, 0.12);
    }

    pauseBtn.onclick = () => {
      if (state === 'playing') {
        state = 'paused';
        pauseBtn.textContent = 'RESUME';
        ovTitle.textContent = 'GAME PAUSED';
        ovSub.textContent = 'Press Resume when ready to continue.';
        startBtn.textContent = 'RESUME';
        overlay.style.display = 'flex';
      } else if (state === 'paused') {
        state = 'playing';
        pauseBtn.textContent = 'PAUSE';
        overlay.style.display = 'none';
        try { window.focus(); } catch (e) {}
      }
      pauseBtn.blur();
    };

    startBtn.onclick = () => {
      if (state === 'paused') pauseBtn.click();
      else startGame();
    };

    function sparks(x, y, color) {
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2, s = 50 + Math.random() * 170;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.38, color });
      }
    }

    let last = performance.now();
    function loop(now) {
      const dt = Math.min(0.04, Math.max(0, (now - last) / 1000));
      last = now;

      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, W, H);

      if (state === 'playing') {
        if (keys['ArrowLeft'] || keys['KeyA'] || keys['a'] || keys['A']) paddle.x -= 560 * dt;
        if (keys['ArrowRight'] || keys['KeyD'] || keys['d'] || keys['D']) paddle.x += 560 * dt;
        const activeW = paddle.wideTimer > 0 ? paddle.w * 1.45 : paddle.w;
        if (paddle.wideTimer > 0) paddle.wideTimer -= dt;
        paddle.x = Math.max(activeW / 2 + 8, Math.min(W - activeW / 2 - 8, paddle.x));
        const py = H - 36;

        for (let bi = balls.length - 1; bi >= 0; bi--) {
          const b = balls[bi];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); tone(300, 0.05); }
          if (b.x > W - b.r) { b.x = W - b.r; b.vx = -Math.abs(b.vx); tone(300, 0.05); }
          if (b.y < 52 + b.r) { b.y = 52 + b.r; b.vy = Math.abs(b.vy); tone(330, 0.05); }

          if (b.vy > 0 && b.y + b.r >= py && b.y - b.r <= py + paddle.h && Math.abs(b.x - paddle.x) <= activeW / 2 + b.r) {
            const hit = (b.x - paddle.x) / (activeW / 2);
            const speed = Math.min(620, Math.hypot(b.vx, b.vy) * 1.02);
            const angle = hit * (Math.PI / 3);
            b.vx = Math.sin(angle) * speed;
            b.vy = -Math.cos(angle) * speed;
            b.y = py - b.r;
            tone(420, 0.07);
          }

          for (let i = bricks.length - 1; i >= 0; i--) {
            const br = bricks[i];
            if (b.x + b.r > br.x && b.x - b.r < br.x + br.w && b.y + b.r > br.y && b.y - b.r < br.y + br.h) {
              b.vy *= -1;
              br.hp -= 1;
              sparks(b.x, b.y, br.color);
              tone(520 + (i % 6) * 55, 0.08);
              if (br.hp <= 0) {
                score += 20;
                scEl.textContent = score;
                if (Math.random() < 0.16) {
                  powerups.push({ x: br.x + br.w / 2, y: br.y + br.h / 2, type: Math.random() > 0.5 ? 'wide' : 'multi' });
                }
                bricks.splice(i, 1);
              }
              break;
            }
          }

          if (b.y > H + 20) {
            balls.splice(bi, 1);
          }
        }

        if (balls.length === 0) {
          lives -= 1;
          lfEl.textContent = lives;
          tone(150, 0.25, 'sawtooth');
          if (lives <= 0) {
            state = 'gameover';
            ovTitle.textContent = 'GAME OVER';
            ovSub.textContent = 'Final Score: ' + score + ' • Level ' + level;
            startBtn.textContent = 'PLAY AGAIN';
            overlay.style.display = 'flex';
          } else {
            balls.push({ x: paddle.x, y: H - 70, vx: 250, vy: -320, r: 8 });
          }
        }

        if (bricks.length === 0 && state === 'playing') {
          level += 1;
          lvEl.textContent = level;
          tone(760, 0.2);
          buildLevel(level);
        }

        powerups = powerups.filter((p) => {
          p.y += 150 * dt;
          if (Math.abs(p.x - paddle.x) < activeW / 2 + 12 && Math.abs(p.y - (H - 36)) < 20) {
            if (p.type === 'wide') paddle.wideTimer = 10;
            else if (balls[0] && balls.length < 4) balls.push({ ...balls[0], vx: -balls[0].vx });
            tone(880, 0.12, 'sine');
            return false;
          }
          return p.y < H + 20;
        });
      }

      bricks.forEach((br) => {
        ctx.fillStyle = br.color;
        ctx.shadowColor = br.color;
        ctx.shadowBlur = 10;
        ctx.fillRect(br.x, br.y, br.w, br.h);
        if (br.hp > 1) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.strokeRect(br.x + 2, br.y + 2, br.w - 4, br.h - 4);
        }
      });
      ctx.shadowBlur = 0;

      const activeW = paddle.wideTimer > 0 ? paddle.w * 1.45 : paddle.w;
      const grad = ctx.createLinearGradient(paddle.x - activeW / 2, 0, paddle.x + activeW / 2, 0);
      grad.addColorStop(0, '#06b6d4');
      grad.addColorStop(1, '#7c3aed');
      ctx.fillStyle = grad;
      ctx.fillRect(paddle.x - activeW / 2, H - 36, activeW, paddle.h);

      balls.forEach((b) => {
        ctx.fillStyle = '#f8fafc';
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.shadowBlur = 0;

      powerups.forEach((p) => {
        ctx.fillStyle = p.type === 'wide' ? '#22d3ee' : '#f472b6';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
        ctx.fill();
      });

      particles = particles.filter((p) => {
        p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        if (p.life <= 0) return false;
        ctx.globalAlpha = Math.max(0, p.life * 2.5);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
        return true;
      });
      ctx.globalAlpha = 1;

      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  </script>
</body>
</html>`;

export const SEED_COMMUNITY_GAMES: CommunityGame[] = [
  {
    id: 'comm-neon-asteroid-dodger',
    slug: 'neon-asteroid-dodger',
    creator_id: 'demo-user-1',
    creator: SEED_DEMO_PROFILES[0],
    title: 'Neon Asteroid Dodger',
    description:
      'Cyberpunk space shooter and survival dodger forged in Google AI Studio. Blast incoming asteroid waves, grab cyan shield orbs, and chase a new high score.',
    genre: 'Space Shooter',
    art_style: 'Neon Cyberpunk',
    game_language: 'en',
    html_code: NEON_ASTEROID_DODGER_HTML,
    cover_image: buildProceduralCover('NEON ASTEROID DODGER', 'SPACE SHOOTER • AI STUDIO', {
      bg1: '#070B19',
      bg2: '#231144',
      accent1: '#7C3AED',
      accent2: '#22D3EE',
      motif: 'orbit',
    }),
    tags: ['space', 'cyberpunk', 'shooter', 'arcade'],
    plays_count: 428,
    likes_count: 64,
    status: 'published',
    created_at: '2026-01-22T14:30:00Z',
    updated_at: '2026-01-22T14:30:00Z',
  },
  {
    id: 'comm-prism-brick-breaker',
    slug: 'prism-brick-breaker',
    creator_id: 'demo-user-2',
    creator: SEED_DEMO_PROFILES[1],
    title: 'Prism Brick Breaker',
    description:
      'Minimalist glowing arcade breakout with smooth paddle physics, multi-ball and wide-paddle power-ups, and Web Audio synth chimes.',
    genre: 'Retro Arcade',
    art_style: 'Minimalist Geometric',
    game_language: 'en',
    html_code: PRISM_BRICK_BREAKER_HTML,
    cover_image: buildProceduralCover('PRISM BRICK BREAKER', 'RETRO ARCADE • AI STUDIO', {
      bg1: '#120924',
      bg2: '#1D294D',
      accent1: '#EC4899',
      accent2: '#22D3EE',
      motif: 'prism',
    }),
    tags: ['breakout', 'minimalist', 'prism', 'synth'],
    plays_count: 315,
    likes_count: 49,
    status: 'published',
    created_at: '2026-01-24T16:00:00Z',
    updated_at: '2026-01-24T16:00:00Z',
  },
];

export const SEED_COMMENTS: GameComment[] = [
  {
    id: 'cmt-1',
    game_id: 'comm-neon-asteroid-dodger',
    user_id: 'demo-user-2',
    user: SEED_DEMO_PROFILES[1],
    content: 'The shield orbs and screen shake feel super snappy! Reached 1,450 points on my second run.',
    created_at: '2026-01-25T10:00:00Z',
  },
  {
    id: 'cmt-2',
    game_id: 'comm-prism-brick-breaker',
    user_id: 'demo-user-1',
    user: SEED_DEMO_PROFILES[0],
    content: 'Love the multi-ball power-up synth chimes. Clean geometric vibes!',
    created_at: '2026-01-26T12:15:00Z',
  },
];
