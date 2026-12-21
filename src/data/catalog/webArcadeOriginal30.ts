import type { ExternalGame } from '../../types/index.js';
import { buildProceduralCover } from '../../utils/coverPresets.js';

const RAW_WEB_ARCADE_ORIGINAL_30: ExternalGame[] = [
  {
    id: 'ext-krunker',
    slug: 'krunker-io',
    title_ar: 'كرونكر (Krunker.io)',
    title_en: 'Krunker.io',
    summary_ar:
      'لعبة تصويب منظور شخص أول فائقة السرعة تعمل مباشرة في المتصفح مع فئات أسلحة متعددة وحركة انزلاق بهلوانية.',
    summary_en:
      'Ultra-fast browser FPS featuring pixelated arenas, distinct weapon classes, and skill-based slide-hopping movement.',
    guide_ar:
      'أتقن القفز المتتابع مع الانزلاق (Slide-Hopping) عبر النقر على Shift قبل الهبوط مباشرة للانطلاق بسرعة فائقة عبر الزوايا.',
    guide_en:
      'Master slide-hopping by tapping Crouch just before touching the ground to carry high momentum around arena corners.',
    tips_ar: [
      'صوّب دائماً بمستوى الرأس عند مخارج الممرات.',
      'جرّب فئة Triggerman أو Hunter حسب حجم الخريطة.',
      'اضبط مجال الرؤية (FOV) وحساسية الماوس من الإعدادات.',
    ],
    tips_en: [
      'Keep crosshairs at head height when peeking corners.',
      'Pick Triggerman for versatility or Hunter for quick-scope picks.',
      'Tune FOV and mouse sensitivity in settings for crisp tracking.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Move', actionAr: 'الحركة' },
      { keys: ['Space'], actionEn: 'Jump', actionAr: 'القفز' },
      { keys: ['Shift'], actionEn: 'Crouch / Slide', actionAr: 'الانحناء والانزلاق' },
      { keys: ['Left Click', 'Right Click'], actionEn: 'Shoot / Aim', actionAr: 'إطلاق النار / التصويب' },
      { keys: ['R'], actionEn: 'Reload', actionAr: 'إعادة التلقيم' },
    ],
    external_url: 'https://krunker.io/',
    platform: 'Web',
    genre: 'Action',
    difficulty: 'Medium',
    playtime_label: '10-25 min',
    cover_url: 'https://assets.krunker.io/promo/og_1200x630.jpg',
    screenshots: ['https://assets.krunker.io/promo/og_1200x630.jpg'],
    tags: ['fps', 'arena', 'multiplayer', 'free'],
    created_at: '2026-02-20T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-shell-shockers',
    slug: 'shell-shockers',
    title_ar: 'شيل شوكرز (Shell Shockers)',
    title_en: 'Shell Shockers',
    summary_ar:
      'لعبة تصويب جماعية ثلاثية الأبعاد بالمتصفح تتحكم فيها ببيضة مسلحة بسبعة أسلحة متنوعة.',
    summary_en:
      'Chaotic multiplayer 3D egg shooter in the browser with seven distinct weapons and instant arena matchmaking.',
    guide_ar:
      'استخدم الحواجز بذكاء ولا تبقَ في المساحات المكشوفة؛ أعد التلقيم خلف ساتر واستفد من القنابل لإخراج الخصوم.',
    guide_en:
      'Use arena cover carefully because your egg shell cracks fast in open lanes. Reload safely behind walls and toss grenades to clear rooms.',
    tips_ar: [
      'أعد التلقيم (R) دائماً خلف ساتر.',
      'استخدم القنابل (Q) في الغرف الضيقة.',
      'تحرّك بشكل جانبي متعرج أمام القناصين.',
    ],
    tips_en: [
      'Always reload behind cover with R.',
      'Toss grenades with Q to flush opponents out.',
      'Strafe unpredictably between shots.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Move', actionAr: 'الحركة' },
      { keys: ['Space'], actionEn: 'Jump', actionAr: 'القفز' },
      { keys: ['Left Click', 'Shift'], actionEn: 'Fire / Aim', actionAr: 'الإطلاق / التصويب' },
      { keys: ['Q'], actionEn: 'Throw Grenade', actionAr: 'رمي قنبلة' },
      { keys: ['E'], actionEn: 'Switch Weapon', actionAr: 'تبديل السلاح' },
    ],
    external_url: 'https://shellshock.io/',
    platform: 'Web',
    genre: 'Action',
    difficulty: 'Medium',
    playtime_label: '10-20 min',
    cover_url: 'https://www.shellshock.io/img/previewImage_shellShockers.webp',
    screenshots: ['https://www.shellshock.io/img/previewImage_shellShockers.webp'],
    tags: ['fps', 'multiplayer', 'arena', 'free'],
    created_at: '2026-02-19T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-deadshot',
    slug: 'deadshot-io',
    title_ar: 'ديدشوت (Deadshot.io)',
    title_en: 'Deadshot.io',
    summary_ar:
      'لعبة تصويب تكتيكية سريعة بالمتصفح برسوم نظيفة ومواجهات فرق وحلبات مباشرة دون تحميل.',
    summary_en:
      'Snappy tactical browser FPS with crisp low-poly maps, tight gunplay, and instant multiplayer lobbies.',
    guide_ar:
      'سيطر على نقاط الارتفاع والممرات الضيقة، وبدّل بين البندقية الرئيسية والمسدس الثانوي عند نفاد الذخيرة وسط الاشتباك.',
    guide_en:
      'Hold high-ground angles and swap cleanly to your sidearm instead of reloading mid-duel.',
    tips_ar: [
      'بدّل للسلاح الثانوي بسرعة إذا فرغ المخزن.',
      'راقب الرادار لمعرفة مواقع القتال النشطة.',
      'توقف لجزء من الثانية عند القنص لثبات الطلقة.',
    ],
    tips_en: [
      'Swap to your secondary weapon to finish low-HP foes.',
      'Read teammate positions to anticipate enemy flanks.',
      'Pause briefly while scoping sniper shots for accuracy.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Move', actionAr: 'الحركة' },
      { keys: ['Left Click', 'Right Click'], actionEn: 'Shoot / ADS', actionAr: 'إطلاق / تصويب' },
      { keys: ['Space'], actionEn: 'Jump', actionAr: 'قفز' },
      { keys: ['Shift'], actionEn: 'Crouch / Slide', actionAr: 'انحناء' },
    ],
    external_url: 'https://deadshot.io/',
    platform: 'Web',
    genre: 'Action',
    difficulty: 'Medium',
    playtime_label: '10-20 min',
    cover_url: 'https://deadshot.io/promo/thumbnail.png',
    screenshots: ['https://deadshot.io/promo/thumbnail.png'],
    tags: ['tactical', 'fps', 'multiplayer', 'shooter'],
    created_at: '2026-02-18T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-1v1-lol',
    slug: '1v1-lol',
    title_ar: '1v1.LOL (بناء وقتال)',
    title_en: '1v1.LOL',
    summary_ar:
      'ساحة باتل رويال وتحديات بناء وتصويب فورية في المتصفح لاختبار سرعة البناء والدقة ضد اللاعبين.',
    summary_en:
      'Instant browser battle-royale and build-fight arena testing rapid ramp building, edits, and shotgun duels.',
    guide_ar:
      'ابنِ جداراً ومنحدراً فور تعرضك لإطلاق النار لتحصل على أفضلية الارتفاع، ثم افتح تعديل البناء (Edit) لتسديد ضربة مفاجئة.',
    guide_en:
      'Drop walls and ramps the instant shots ring out to take high ground, then edit clean windows for shotgun peaks.',
    tips_ar: [
      'خصّص أزرار الجدار والمنحدر لتكون قريبة من WASD.',
      'تدرّب في وضع Freebuild قبل الدخول لتحديات 1v1.',
      'استخدم البندقية القريبة عند اقتحام الصناديق.',
    ],
    tips_en: [
      'Bind walls and ramps close to WASD for muscle memory.',
      'Warm up edits in Freebuild mode.',
      'Switch from AR pressure to shotgun up close.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Move', actionAr: 'الحركة' },
      { keys: ['Z', 'X', 'C'], actionEn: 'Build Wall / Floor / Ramp', actionAr: 'بناء جدار / أرضية / منحدر' },
      { keys: ['G'], actionEn: 'Edit Structure', actionAr: 'تعديل البناء' },
      { keys: ['Left Click'], actionEn: 'Shoot / Place', actionAr: 'إطلاق / وضع' },
    ],
    external_url: 'https://1v1.lol/',
    platform: 'Web',
    genre: 'Action',
    difficulty: 'Hard',
    playtime_label: '10-25 min',
    cover_url: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2305790/header.jpg',
    screenshots: [],
    tags: ['battle-royale', 'building', '1v1', 'shooter'],
    hidden: true,
    created_at: '2026-02-17T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-suroi-io',
    slug: 'suroi-io',
    title_ar: 'سوروي (Suroi.io)',
    title_en: 'Suroi.io',
    summary_ar:
      'لعبة باتل رويال ثنائية الأبعاد مفتوحة المصدر وسريعة الإيقاع في المتصفح مع أسلحة ودروع وعاصفة متقلصة.',
    summary_en:
      'Open-source 2D browser battle royale featuring loot crates, scopes, armor, and frantic shrinking-zone skirmishes.',
    guide_ar:
      'اكسر الصناديق والبراميل مبكراً لجمع الأسلحة والدروع والعدسات المكبرة التي توسّع مجال رؤيتك للخريطة.',
    guide_en:
      'Smash crates immediately after landing to grab armor, scopes for wider map vision, and healing items before the gas closes.',
    tips_ar: [
      'التقط العدسات المكبرة (Scopes) لزيادة مدى الرؤية فوراً.',
      'احذر من البراميل المتفجرة القريبة أثناء القتال.',
      'تحرّك دائماً مع حافة المنطقة الآمنة.',
    ],
    tips_en: [
      'Equip higher-tier scopes early to spot rivals first.',
      'Watch out for explosive red barrels during firefights.',
      'Use trees and rocks as cover while reloading.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Move', actionAr: 'الحركة' },
      { keys: ['Mouse'], actionEn: 'Aim & Shoot', actionAr: 'التصويب والإطلاق' },
      { keys: ['F'], actionEn: 'Loot / Interact', actionAr: 'جمع / تفاعل' },
      { keys: ['R'], actionEn: 'Reload', actionAr: 'إعادة التلقيم' },
    ],
    external_url: 'https://suroi.io/',
    platform: 'Web',
    genre: 'Action',
    difficulty: 'Medium',
    playtime_label: '5-15 min',
    cover_url: 'https://suroi.io/img/backgrounds/embed_background.png',
    screenshots: [],
    tags: ['battle-royale', '2d', 'survival', 'multiplayer'],
    created_at: '2026-02-16T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-smash-karts',
    slug: 'smash-karts',
    title_ar: 'سماش كارتس (Smash Karts)',
    title_en: 'Smash Karts',
    summary_ar:
      'حلبة سباق وقتال سيارات ثلاثية الأبعاد عبر المتصفح تجمع فيها الصناديق لإطلاق الصواريخ والألغام على المنافسين.',
    summary_en:
      'Colorful 3D multiplayer kart battle arena where you drift around courses, snag mystery weapons, and blast rivals.',
    guide_ar:
      'اجمع الصناديق المضيئة باستمرار للحصول على صواريخ أو ألغام، واستغل المنحدرات لتفادي الكمائن.',
    guide_en:
      'Keep sweeping mystery item boxes to stay armed with homing rockets or mines while drifting cleanly off ramps.',
    tips_ar: [
      'انتظر انتهاء درع الخصم قبل إطلاق الصاروخ.',
      'ازرع الألغام قرب المنعطفات الضيقة.',
      'استمر بالحركة الدائمة لتفادي الرشاشات.',
    ],
    tips_en: [
      'Hold rockets until enemy shields fade.',
      'Drop mines right around tight corners.',
      'Never park stationary in the center lane.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Drive & Steer', actionAr: 'القيادة والتوجيه' },
      { keys: ['Space'], actionEn: 'Fire Weapon', actionAr: 'إطلاق السلاح' },
    ],
    external_url: 'https://smashkarts.io/',
    platform: 'Web',
    genre: 'Arcade',
    difficulty: 'Easy',
    playtime_label: '10-15 min',
    cover_url: 'https://smashkarts.io/images/SmashKartsBackground.jpg',
    screenshots: ['https://smashkarts.io/images/SmashKartsBackground.jpg'],
    tags: ['kart', 'multiplayer', 'combat', 'racing'],
    created_at: '2026-02-15T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-slow-roads',
    slug: 'slow-roads',
    title_ar: 'الطرق الهادئة (Slow Roads)',
    title_en: 'Slow Roads',
    summary_ar:
      'رحلة قيادة لا نهائية ومريحة عبر مناظر طبيعية مولّدة تلقائياً، تتيح لك الاسترخاء وتبديل الطقس والوقت.',
    summary_en:
      'Meditative endless driving escape through procedurally generated hills, coastlines, and seasons in your browser.',
    guide_ar:
      'استمتع بالقيادة السلسة عبر التلال والمنعطفات، وبدّل الطقس أو الكوكب أو فعّل القيادة التلقائية عبر زر F.',
    guide_en:
      'Cruise endless procedural roads at your own pace, switch seasons/biomes anytime, or toggle auto-drive with F.',
    tips_ar: [
      'اضغط F لتفعيل القيادة التلقائية.',
      'اضغط R للعودة الفورية للطريق.',
      'جرّب تبديل الطقس والمركبات من الأعلى.',
    ],
    tips_en: [
      'Toggle auto-drive with F for pure scenic cruising.',
      'Tap R to snap smoothly back onto the road.',
      'Switch seasons and vehicles from the HUD.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Drive & Steer', actionAr: 'القيادة والتوجيه' },
      { keys: ['Space'], actionEn: 'Handbrake', actionAr: 'فرامل اليد' },
      { keys: ['F'], actionEn: 'Auto-Drive', actionAr: 'قيادة تلقائية' },
      { keys: ['R'], actionEn: 'Reset Road', actionAr: 'العودة للطريق' },
    ],
    external_url: 'https://slowroads.io/',
    platform: 'Web',
    genre: 'Arcade',
    difficulty: 'Easy',
    playtime_label: '15-30 min',
    cover_url: 'https://slowroads.io/meta-winter-01.jpg',
    screenshots: ['https://slowroads.io/meta-winter-01.jpg'],
    tags: ['zen', 'driving', 'procedural', 'relaxing'],
    created_at: '2026-02-14T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-polytrack',
    slug: 'polytrack',
    title_ar: 'بولي تراك (PolyTrack)',
    title_en: 'PolyTrack',
    summary_ar:
      'لعبة سباق سريعة ثلاثية الأبعاد مستوحاة من TrackMania مع حلقات بهلوانية ومحرر مسارات ومنافسة الزمن.',
    summary_en:
      'Sleek low-poly 3D time-trial racer inspired by TrackMania, featuring loops, ghost replays, and a track editor.',
    guide_ar:
      'خفّف البنزين لحظة قبل المنعطفات الضيقة للحفاظ على الثبات، واضغط R لإعادة المحاولة الفورية لتحطيم الزمن.',
    guide_en:
      'Feather throttle slightly before sharp hairpins to keep clean exit speed, and press R for instant zero-wait restarts.',
    tips_ar: [
      'ادخل الحلقات والمنحدرات بالسيارة مستقيمة.',
      'تعلّم خطوط القطع من الشبح الأسرع.',
      'صمّم مساراتك الخاصة في المحرر.',
    ],
    tips_en: [
      'Align straight before entering loops and ramps.',
      'Follow ghost replays to optimize corner lines.',
      'Build custom tracks in the built-in editor.',
    ],
    controls_json: [
      { keys: ['W', '↑'], actionEn: 'Accelerate', actionAr: 'تسارع' },
      { keys: ['S', '↓'], actionEn: 'Brake / Reverse', actionAr: 'فرامل / رجوع' },
      { keys: ['A', 'D'], actionEn: 'Steer', actionAr: 'توجيه' },
      { keys: ['R'], actionEn: 'Quick Restart', actionAr: 'إعادة فورية' },
    ],
    external_url: 'https://www.kodub.com/apps/polytrack',
    platform: 'Web',
    genre: 'Arcade',
    difficulty: 'Medium',
    playtime_label: '15-30 min',
    cover_url: 'https://img.itch.zone/aW1nLzI2MDUxNTMzLnBuZw==/original/AEnurg.png',
    screenshots: ['https://img.itch.zone/aW1nLzI2MDUxNTMzLnBuZw==/original/AEnurg.png'],
    tags: ['racing', 'time-trial', '3d', 'track-editor'],
    created_at: '2026-02-13T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-drift-hunters',
    slug: 'drift-hunters',
    title_ar: 'دريفت هنترز (Drift Hunters)',
    title_en: 'Drift Hunters',
    summary_ar:
      'لعبة تفحيط وتعديل سيارات ثلاثية الأبعاد بالمتصفح تتيح لك تخصيص التيربو والمحرك وجمع نقاط الانجراف.',
    summary_en:
      '3D browser car drifting simulator with deep tuning upgrades, multiple tracks, and long drift-combo multipliers.',
    guide_ar:
      'ابدأ بسيارة متوازنة، واطوّل مدة الانجراف عبر موازنة التوجيه العكسي مع فرامل اليد للحصول على مضاعفات نقاط ضخمة.',
    guide_en:
      'Chain smooth counter-steered drifts across sweeping bends without spinning out to build massive point multipliers for upgrades.',
    tips_ar: [
      'طوّر التيربو وناقل الحركة أولاً لزيادة السيطرة.',
      'حافظ على الانجراف متصلاً دون الاصطدام بالحواجز.',
      'جرّب ضبط زوايا الإطارات من قائمة Tuning.',
    ],
    tips_en: [
      'Upgrade turbo and weight reduction early.',
      'Keep combos alive without hitting walls.',
      'Adjust brake balance and camber in Tuning.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Drive & Countersteer', actionAr: 'القيادة والتوجيه' },
      { keys: ['Space'], actionEn: 'Handbrake Drift', actionAr: 'فرامل اليد للانجراف' },
      { keys: ['C'], actionEn: 'Change Camera', actionAr: 'تبديل الكاميرا' },
    ],
    external_url: 'https://www.crazygames.com/game/drift-hunters',
    platform: 'Web',
    genre: 'Arcade',
    difficulty: 'Medium',
    playtime_label: '15-30 min',
    cover_url: 'https://imgs.crazygames.com/games/drift-hunters/cover-1656950639575.png?metadata=none&quality=100&width=1200&height=630&fit=crop0&width=1200&height=630&fit=crop',
    screenshots: [],
    tags: ['drifting', 'cars', '3d', 'tuning'],
    created_at: '2026-02-12T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-hexgl',
    slug: 'hexgl',
    title_ar: 'هيكس جي إل (HexGL)',
    title_en: 'HexGL',
    summary_ar:
      'سباق مركبات مستقبلية فائق السرعة مبني بتقنية WebGL ومستوحى من Wipeout بأجواء إلكترونية مذهلة.',
    summary_en:
      'Futuristic anti-gravity WebGL browser racer inspired by Wipeout & F-Zero with glowing neon tracks.',
    guide_ar:
      'استخدم المكابح الهوائية الجانبية (Q / E) في المنعطفات الحادة لتجنب الارتطام بجدران المضمار والحفاظ على سرعتك القصوى.',
    guide_en:
      'Use side airbrakes on tight futuristic hairpins to keep your hull off the walls and protect your boost speed.',
    tips_ar: [
      'مرّ فوق منصات التسريع الزرقاء باستمرار.',
      'استخدم Q و E للالتفاف الحاد.',
      'راقب درع المركبة في الحواف الضيقة.',
    ],
    tips_en: [
      'Hit glowing speed pads down straightaways.',
      'Tap airbrakes gently instead of slamming into walls.',
      'Keep ship alignment centered after jumps.',
    ],
    controls_json: [
      { keys: ['↑', '↓'], actionEn: 'Thrust / Brake', actionAr: 'الدفع / الكبح' },
      { keys: ['←', '→'], actionEn: 'Steer Ship', actionAr: 'توجيه المركبة' },
      { keys: ['Q', 'E'], actionEn: 'Left / Right Airbrake', actionAr: 'مكابح هوائية' },
    ],
    external_url: 'https://hexgl.bkcore.com/play/',
    platform: 'Web',
    genre: 'Sci-Fi',
    difficulty: 'Medium',
    playtime_label: '5-15 min',
    cover_url: 'https://hexgl.bkcore.com/image.png',
    screenshots: [],
    tags: ['webgl', 'sci-fi', 'futuristic', 'racing'],
    created_at: '2026-02-11T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-bloxd-io',
    slug: 'bloxd-io',
    title_ar: 'بلوكسد (Bloxd.io)',
    title_en: 'Bloxd.io',
    summary_ar:
      'عالم مكعبات جماعي مجاني بالمتصفح يضم أوضاع الباركور والبقاء والبناء الحر وحروب السرير (BedWars).',
    summary_en:
      'Multiplayer browser voxel sandbox packed with parkour obbies, survival worlds, creative building, and BedWars.',
    guide_ar:
      'ابدأ بأوضاع BloxdHop لتطوير دقة القفز على المكعبات، أو انضم لسيرفرات البقاء والقتال الجماعي دون أي تسجيل إلزامي.',
    guide_en:
      'Jump straight into BloxdHop parkour runs to dial in momentum jumps, or team up in BedWars and Survival servers instantly.',
    tips_ar: [
      'اضغط Shift للانحناء على حواف المكعبات دون سقوط.',
      'جرّب وضع EvilTower أو CubeWarfare للتنوع.',
      'اجمع الموارد مبكراً قبل حلول التحديات.',
    ],
    tips_en: [
      'Hold Shift at block edges to avoid slipping off.',
      'Try BloxdHop, BedWars, and Survival modes.',
      'Keep blocks in your hotbar for emergency saves.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Move', actionAr: 'الحركة' },
      { keys: ['Space'], actionEn: 'Jump', actionAr: 'قفز' },
      { keys: ['Left Click', 'Right Click'], actionEn: 'Break / Place Block', actionAr: 'كسر / وضع مكعب' },
      { keys: ['Shift'], actionEn: 'Crouch / Sprint', actionAr: 'انحناء' },
    ],
    external_url: 'https://bloxd.io/',
    platform: 'Web',
    genre: 'Platformer',
    difficulty: 'Easy',
    playtime_label: '15-45 min',
    cover_url: 'https://bloxd.io/textures/miscImages/bloxd_io_free_online_games.jpg',
    screenshots: ['https://bloxd.io/textures/miscImages/bloxd_io_free_online_games.jpg'],
    tags: ['voxel', 'parkour', 'sandbox', 'multiplayer'],
    created_at: '2026-02-10T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-minecraft-classic',
    slug: 'minecraft-classic',
    title_ar: 'ماينكرافت كلاسيك (Minecraft Classic)',
    title_en: 'Minecraft Classic',
    summary_ar:
      'النسخة الرسمية المجانية في المتصفح من ماينكرافت الكلاسيكية (2009) للبناء الحر بالمكعبات ومشاركة رابط العالم.',
    summary_en:
      'The official free browser edition of 2009 Minecraft Creative mode—build voxel worlds instantly and invite friends via link.',
    guide_ar:
      'اختر المكعبات بالأرقام 1-9 واضغط B لفتح حقيبة المكعبات الكاملة؛ كما يمكنك نسخ رابط الغرفة ودعوة أصدقائك للبناء معاً.',
    guide_en:
      'Select blocks with 1-9 or press B for the full classic inventory, and copy the session invite link to build collaboratively in seconds.',
    tips_ar: [
      'اضغط B لعرض كل أنواع المكعبات المتاحة.',
      'اضغط Right Click للتبديل بين وضع البناء والهدم.',
      'اضغط R لإعادة موقعك فوق الخريطة.',
    ],
    tips_en: [
      'Press B to open the complete classic block palette.',
      'Right Click toggles between placing and breaking.',
      'Press Enter to save a respawn point.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Move', actionAr: 'الحركة' },
      { keys: ['Space'], actionEn: 'Jump', actionAr: 'قفز' },
      { keys: ['B'], actionEn: 'Block Inventory', actionAr: 'قائمة المكعبات' },
      { keys: ['1', '9'], actionEn: 'Hotbar Slots', actionAr: 'شريط الأدوات' },
    ],
    external_url: 'https://classic.minecraft.net/',
    platform: 'Web',
    genre: 'Platformer',
    difficulty: 'Easy',
    playtime_label: '15-60 min',
    cover_url: buildProceduralCover('MINECRAFT CLASSIC', 'OFFICIAL FREE BROWSER SANDBOX', {
      bg1: '#07170C',
      bg2: '#14331E',
      accent1: '#22C55E',
      accent2: '#38BDF8',
      motif: 'circuit',
    }),
    screenshots: [],
    tags: ['sandbox', 'voxel', 'creative', 'official'],
    created_at: '2026-02-09T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-celeste-classic',
    slug: 'celeste-classic',
    title_ar: 'سيليست كلاسيك (Celeste Classic PICO-8)',
    title_en: 'Celeste Classic (PICO-8)',
    summary_ar:
      'النسخة الرسمية المجانية لمتصفح PICO-8 من لعبة المنصات الدقيقة سيليست؛ تسلق الجبل بالقفز والاندفاع الهوائي.',
    summary_en:
      'Official free PICO-8 browser edition of the razor-sharp precision platformer—master wall-jumps and air-dashes up Mount Celeste.',
    guide_ar:
      'تعتمد على القفز والتسلق والاندفاع الهوائي في 8 اتجاهات؛ يتجدد الاندفاع عند ملامسة الأرض أو البلورات الخضراء.',
    guide_en:
      'Combine wall-clinging with an eight-directional air dash that refreshes upon touching solid ground or green crystals.',
    tips_ar: [
      'استخدم الاندفاع القطري للأعلى لتجاوز الفجوات الواسعة.',
      'راقب المسار الآمن قبل مطاردة الفراولة الاختيارية.',
      'اقفز من قمة النوابض لاكتساب ارتفاع مضاعف.',
    ],
    tips_en: [
      'Use diagonal up-dashes for max height and distance.',
      'Map safe landings before chasing optional berries.',
      'Jump at the peak of spring blocks for extra boost.',
    ],
    controls_json: [
      { keys: ['←', '→'], actionEn: 'Move', actionAr: 'التحرك' },
      { keys: ['C', 'Z'], actionEn: 'Jump / Wall Jump', actionAr: 'القفز / قفز الجدران' },
      { keys: ['X'], actionEn: 'Air Dash', actionAr: 'الاندفاع الهوائي' },
    ],
    external_url: 'https://www.lexaloffle.com/bbs/?tid=2145',
    platform: 'Web',
    genre: 'Platformer',
    difficulty: 'Hard',
    playtime_label: '20-40 min',
    cover_url: 'https://www.lexaloffle.com/bbs/preview/pico15133.png',
    screenshots: ['https://www.lexaloffle.com/bbs/preview/pico15133.png'],
    tags: ['precision', 'pico-8', 'retro', 'platformer'],
    created_at: '2026-02-08T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-spelunky-html5',
    slug: 'spelunky-html5',
    title_ar: 'سبيلانكي (Spelunky HTML5)',
    title_en: 'Spelunky HTML5',
    summary_ar:
      'لعبة منصات روجلايك مجانية بالمتصفح تستكشف فيها كهوفاً عشوائية مليئة بالفخاخ والكنوز والقنابل.',
    summary_en:
      'Free HTML5 browser port of the classic roguelike cave-exploring platformer packed with traps, whips, ropes, and treasure.',
    guide_ar:
      'احمل صخرة أو جرة معك لاختبار فخاخ السهام من بعيد قبل العبور، واحتفظ بالحبال والقنابل للغرف الصعبة.',
    guide_en:
      'Carry a rock or pot to trigger arrow traps safely from afar, and save ropes and bombs for treasure vaults.',
    tips_ar: [
      'ارمِ حجراً أمام الفخاخ قبل القفز أمامها.',
      'لا تغضب صاحب المتجر إلا إذا كنت مستعداً لقتاله.',
      'استخدم الحبال للتسلق والهبوط الآمن.',
    ],
    tips_en: [
      'Toss rocks to disarm dart traps safely.',
      'Save bombs to shortcut straight to golden chests.',
      'Look down before dropping into unseen ledges.',
    ],
    controls_json: [
      { keys: ['←', '→', '↑', '↓'], actionEn: 'Move & Aim', actionAr: 'الحركة والتوجيه' },
      { keys: ['Z'], actionEn: 'Jump', actionAr: 'قفز' },
      { keys: ['X'], actionEn: 'Whip / Use Item', actionAr: 'السوط / استخدام أداة' },
      { keys: ['C'], actionEn: 'Throw Bomb', actionAr: 'رمي قنبلة' },
    ],
    external_url: 'https://tinysubversions.com/game/spelunky/',
    platform: 'Web',
    genre: 'Platformer',
    difficulty: 'Hard',
    playtime_label: '15-30 min',
    cover_url: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/239350/header.jpg',
    screenshots: [],
    tags: ['roguelike', 'platformer', 'classic', 'html5'],
    created_at: '2026-02-07T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-vampire-survivors',
    slug: 'vampire-survivors-web',
    title_ar: 'ناجي مصاصي الدماء (Vampire Survivors Web)',
    title_en: 'Vampire Survivors (Web Classic)',
    summary_ar:
      'النسخة الكلاسيكية الرسمية المجانية في المتصفح؛ تحرّك وتفادَ موجات الوحوش بينما تطلق أسلحتك تلقائياً وتتطور.',
    summary_en:
      'Free official web edition of the gothic bullet-heaven roguelite where auto-firing weapons evolve into super builds.',
    guide_ar:
      'تحرك في دوائر واسعة لتجميع جواهر الخبرة بأمان، وطوّر سلاحين إلى ثلاثة مع أدواتها السلبية للوصول للتطوير الأقصى.',
    guide_en:
      'Kite swarms in wide circles to sweep XP gems cleanly and pair core weapons with matching passive evolutions.',
    tips_ar: [
      'ركّز ترقياتك على أسلحة محددة مبكراً.',
      'Empty Tome يقلل وقت التهدئة لكل الأسلحة.',
      'اكسر المشاعل للحصول على الشفاء والعملات.',
    ],
    tips_en: [
      'Level 2-3 core weapons early for survival power.',
      'Empty Tome scales cooldowns across nearly all builds.',
      'Smash light sources for healing items and magnets.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Move & Dodge', actionAr: 'التحرك والمراوغة' },
      { keys: ['Mouse'], actionEn: 'Virtual Joystick', actionAr: 'التحريك بالماوس' },
      { keys: ['Esc'], actionEn: 'Pause', actionAr: 'إيقاف مؤقت' },
    ],
    external_url: 'https://poncle.itch.io/vampire-survivors',
    platform: 'Itch.io',
    genre: 'Action',
    difficulty: 'Medium',
    playtime_label: '20-30 min',
    cover_url: 'https://img.itch.zone/aW1nLzcyNDkxNTIucG5n/original/%2BFkg5j.png',
    screenshots: ['https://img.itch.zone/aW1nLzcyNDkxNTIucG5n/original/%2BFkg5j.png'],
    tags: ['roguelite', 'survival', 'bullet-heaven', 'free'],
    created_at: '2026-02-06T12:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-lichess',
    slug: 'lichess',
    title_ar: 'ليتشيس (Lichess - شطرنج مجاني)',
    title_en: 'Lichess',
    summary_ar:
      'أفضل منصة شطرنج مجانية 100% ومفتوحة المصدر دون إعلانات؛ العب ضد لاعبين حول العالم أو حل الألغاز التكتيكية.',
    summary_en:
      'The 100% free, ad-free, open-source online chess server with instant matchmaking, tactical puzzles, and Stockfish analysis.',
    guide_ar:
      'سيطر على وسط الرقعة في الافتتاحية، وحصّن الملك بالتبييت (Castling) مبكراً، ثم راجع أخطاءك مجاناً بالمحلل الذكي بعد كل مباراة.',
    guide_en:
      'Control central squares early, castle your king to safety, and review every game for free with built-in Stockfish analysis.',
    tips_ar: [
      'ابدأ بالألغاز اليومية لتقوية الرؤية التكتيكية.',
      'جرب أوضاع Bullet أو Rapid 10+0 للمتعة المتوازنة.',
      'فعّل ميزة Premoves في الألعاب السريعة.',
    ],
    tips_en: [
      'Solve daily tactical puzzles to sharpen pattern recognition.',
      'Play 10+0 Rapid for balanced thinking time.',
      'Use free computer analysis after every match.',
    ],
    controls_json: [
      { keys: ['Drag', 'Click'], actionEn: 'Move Pieces', actionAr: 'تحريك القطع' },
      { keys: ['←', '→'], actionEn: 'Step Through Moves', actionAr: 'مراجعة النقلات' },
    ],
    external_url: 'https://lichess.org/',
    platform: 'Web',
    genre: 'Strategy',
    difficulty: 'Medium',
    playtime_label: '5-30 min',
    cover_url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a2/Lichess_homepage.png/960px-Lichess_homepage.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
    screenshots: [],
    tags: ['chess', 'strategy', 'board-game', 'free'],
    created_at: '2026-02-05T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-tetrio',
    slug: 'tetr-io',
    title_ar: 'تتريو (TETR.IO)',
    title_en: 'TETR.IO',
    summary_ar:
      'أشهر منصة حديثة لتحدي تتريس السريع عبر المتصفح مع وضع السرعة 40 خطاً والمنافسات التنافسية المباشرة.',
    summary_en:
      'Sleek, ultra-responsive modern block-stacker featuring 40-Line sprints, Blitz score attacks, and competitive multiplayer.',
    guide_ar:
      'تدرّب على الإسقاط الفوري بالمسافة وتدوير القطع في الاتجاهين، واترك عموداً جانبياً مفتوحاً لتصفية 4 صفوف معاً.',
    guide_en:
      'Build muscle memory for Spacebar Hard Drops and dual rotation keys while keeping one edge column open for clean Tetrises.',
    tips_ar: [
      'استخدم خانة الحفظ (Hold) لترتيب القطع الصعبة.',
      'ابدأ بوضع 40 Lines Sprint لتطوير سرعتك.',
      'حافظ على سطح الكتل مستوياً.',
    ],
    tips_en: [
      'Use Hold (Shift/C) to fix awkward stack shapes.',
      'Grind 40 Lines Sprint to boost preview speed.',
      'Keep your stack flat without single-cell holes.',
    ],
    controls_json: [
      { keys: ['←', '→'], actionEn: 'Move Piece', actionAr: 'تحريك القطعة' },
      { keys: ['↑', 'Z'], actionEn: 'Rotate CW / CCW', actionAr: 'تدوير يمين / يسار' },
      { keys: ['Space'], actionEn: 'Hard Drop', actionAr: 'إسقاط فوري' },
      { keys: ['C', 'Shift'], actionEn: 'Hold Piece', actionAr: 'حفظ القطعة' },
    ],
    external_url: 'https://tetr.io/',
    platform: 'Web',
    genre: 'Puzzle',
    difficulty: 'Medium',
    playtime_label: '10-30 min',
    cover_url: 'https://tetr.io/res/tetrio_social.png',
    screenshots: [],
    tags: ['puzzle', 'competitive', 'arcade', 'reflex'],
    created_at: '2026-02-04T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-2048',
    slug: '2048-puzzle',
    title_ar: '2048 (لغز الأرقام الكلاسيكي)',
    title_en: '2048',
    summary_ar:
      'لعبة الأرقام والمنطق الإدمانية؛ ادمج المربعات المتطابقة بالأسهم أو السحب للوصول إلى الرقم 2048.',
    summary_en:
      'The iconic minimalist number-sliding puzzle—merge matching powers of two until you forge the 2048 tile.',
    guide_ar:
      'حافظ دائماً على أكبر رقم في إحدى الزوايا الثابتة ولا تضغط في الاتجاه المعاكس لها إلا للضرورة القصوى.',
    guide_en:
      'Anchor your highest tile inside one chosen corner and avoid swiping away from that edge unless forced.',
    tips_ar: [
      'اختر زاوية ثابتة لأكبر رقم (مثلاً الزاوية السفلية اليمنى).',
      'رتّب الأرقام تنازلياً على طول الصف المجاور للزاوية.',
      'تجنب الحركات العشوائية للأعلى إذا كانت الزاوية في الأسفل.',
    ],
    tips_en: [
      'Pick one corner and keep your biggest tile locked there.',
      'Build descending chains along that edge row.',
      'Never break your anchor edge unless out of moves.',
    ],
    controls_json: [
      { keys: ['↑', '↓', '←', '→'], actionEn: 'Slide Tiles', actionAr: 'تحريك المربعات' },
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Slide (Alt)', actionAr: 'تحريك (بديل)' },
    ],
    external_url: 'https://play2048.co/',
    platform: 'Web',
    genre: 'Puzzle',
    difficulty: 'Easy',
    playtime_label: '5-15 min',
    cover_url: 'https://play2048.co/ogImage.jpg',
    screenshots: [],
    tags: ['numbers', 'puzzle', 'logic', 'classic'],
    created_at: '2026-02-03T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-wordle',
    slug: 'wordle-nytimes',
    title_ar: 'ووردل (Wordle - لغز الكلمة اليومي)',
    title_en: 'Wordle',
    summary_ar:
      'لغز الكلمات اليومي الشهير عالمياً؛ خمن الكلمة السرية المكونة من 5 أحرف خلال 6 محاولات باستخدام الألوان الإرشادية.',
    summary_en:
      'The global daily 5-letter word puzzle—deduce the secret word within six guesses using color-coded letter feedback.',
    guide_ar:
      'ابدأ بكلمة تحتوي على أكبر عدد من الحروف المتحركة والأحرف الشائعة مثل CRANE أو SLATE لتضييق الاحتمالات من المحاولة الأولى.',
    guide_en:
      'Open with vowel-rich common-consonant words like CRANE or SLATE to eliminate or lock key letters immediately.',
    tips_ar: [
      'استخدم كلمة ثانية مختلفة الأحرف لكشف الحروف المتبقية.',
      'الحرف الأخضر في مكانه الصحيح، والأصفر موجود بمكان آخر.',
      'احذر من تكرار الحروف في بعض الكلمات الصعبة.',
    ],
    tips_en: [
      'Use distinct letters in guesses 1 and 2 for coverage.',
      'Remember letters can appear twice in valid solutions.',
      'Track greyed-out letters carefully.',
    ],
    controls_json: [
      { keys: ['A-Z'], actionEn: 'Type Letters', actionAr: 'كتابة الحروف' },
      { keys: ['Enter'], actionEn: 'Submit Guess', actionAr: 'إرسال التخمين' },
      { keys: ['Backspace'], actionEn: 'Delete Letter', actionAr: 'مسح حرف' },
    ],
    external_url: 'https://www.nytimes.com/games/wordle/index.html',
    platform: 'Web',
    genre: 'Puzzle',
    difficulty: 'Easy',
    playtime_label: '3-10 min',
    cover_url: 'https://www.nytimes.com/games-assets/v2/assets/wordle/wordle_og_1200x630.png',
    screenshots: ['https://www.nytimes.com/games-assets/v2/assets/wordle/wordle_og_1200x630.png'],
    tags: ['words', 'daily', 'puzzle', 'brain-teaser'],
    created_at: '2026-02-02T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-territorial',
    slug: 'territorial-io',
    title_ar: 'تيريتوريال (Territorial.io)',
    title_en: 'Territorial.io',
    summary_ar:
      'لعبة استراتيجية جماعية سريعة للسيطرة على الخرائط؛ توازن فيها بين التوسع الاقتصادي والهجوم في التوقيت الحاسم.',
    summary_en:
      'Fast-paced multiplayer map conquest strategy balancing troop interest, border expansion, and decisive attacks.',
    guide_ar:
      'لا تنفق كل قواتك مبكراً؛ احتفظ برصيد يولّد فائدة (Interest) وأرسل موجات بنسبة 20%-30% للاستحواذ الذكي.',
    guide_en:
      'Hold reserves for compound troop interest and send lean 20%-30% waves during the early land grab.',
    tips_ar: [
      'اضبط شريط الهجوم بين 20% و35% في البداية.',
      'استغل التحالفات المؤقتة مع الجيران الأقوياء.',
      'هاجم البوتات الضعيفة لتعظيم مساحتك.',
    ],
    tips_en: [
      'Keep your attack slider around 25% early on.',
      'Clean up weaker neighbors before duking out rivals.',
      'Watch border troop counts before committing.',
    ],
    controls_json: [
      { keys: ['Left Click'], actionEn: 'Attack / Expand', actionAr: 'هجوم / توسع' },
      { keys: ['Slider', 'Scroll'], actionEn: 'Troop Percentage', actionAr: 'نسبة القوات' },
      { keys: ['Right Click'], actionEn: 'Boat / Diplomacy', actionAr: 'قارب / تحالف' },
    ],
    external_url: 'https://territorial.io/',
    platform: 'Web',
    genre: 'Strategy',
    difficulty: 'Medium',
    playtime_label: '5-15 min',
    cover_url:
      'https://play-lh.googleusercontent.com/jzLRWQ4M6iLr6OpUGNWrmlZ3hvdeNI90UAjNL6J66mOeFCrle_iSi1WFXQDS9hKHnYrx6KQI80Zpxq0yeNwLRg=s0-br30',
    screenshots: [],
    tags: ['strategy', 'conquest', 'multiplayer', 'io'],
    created_at: '2026-02-01T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-a-dark-room',
    slug: 'a-dark-room',
    title_ar: 'غرفة مظلمة (A Dark Room)',
    title_en: 'A Dark Room',
    summary_ar:
      'تحفة نصية غامضة تبدأ بإشعال نار صغيرة في غرفة مظلمة وتتطور تدريجياً إلى بناء قرية واستكشاف خريطة شاسعة.',
    summary_en:
      'Atmospheric minimalist text RPG unfolding from stoking a small fire into village management and wasteland survival.',
    guide_ar:
      'أشعل النار واجمع الحطب لبناء الأكواخ وتوظيف القرويين، ثم جهز الماء واللحم المملح قبل استكشاف الخريطة.',
    guide_en:
      'Stoke the fire, build huts to automate resources, and pack waterskins and cured meat before exploring the wasteland.',
    tips_ar: [
      'وسّع سعة الماء قبل الخروج في رحلات بعيدة.',
      'وازن توزيع القرويين حسب الموارد المطلوبة.',
      'عد للقرية قبل نفاد الماء إلى النصف.',
    ],
    tips_en: [
      'Upgrade your waterskin and rucksack early.',
      'Rebalance villagers between wood, traps, and leather.',
      'Retreat when water hits half to survive.',
    ],
    controls_json: [
      { keys: ['Left Click'], actionEn: 'Gather & Craft', actionAr: 'جمع الموارد والبناء' },
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Explore Map', actionAr: 'استكشاف الخريطة' },
    ],
    external_url: 'https://adarkroom.doublespeakgames.com/',
    platform: 'Web',
    genre: 'Strategy',
    difficulty: 'Medium',
    playtime_label: '1-2 hrs',
    cover_url: 'https://adarkroom.doublespeakgames.com/img/adr.png',
    screenshots: [],
    tags: ['narrative', 'survival', 'minimalist', 'rpg'],
    created_at: '2026-01-31T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-cookie-clicker',
    slug: 'cookie-clicker',
    title_ar: 'كوكي كليكر (Cookie Clicker)',
    title_en: 'Cookie Clicker',
    summary_ar:
      'اللعبة الكلاسيكية الأشهر في فئة ألعاب النقر والتطور التدريجي؛ ابنِ إمبراطورية إنتاج كوكيز بأرقام فلكية.',
    summary_en:
      'The iconic incremental idle classic where a single cookie click grows into grandmas, factories, and cosmic bakeries.',
    guide_ar:
      'استثمر في المباني والترقيات ذات العائد الأعلى، واضغط دائماً على الكوكيز الذهبية المتوهجة للحصول على مضاعفات هائلة.',
    guide_en:
      'Invest in top CpS multipliers and click every Golden Cookie before it vanishes for huge frenzy boosts.',
    tips_ar: [
      'اشترِ ترقيات المضاعفة فور توفرها.',
      'لا تفوّت الكوكيز الذهبية العابرة.',
      'انتظر جمع مئات Heavenly Chips قبل الارتقاء.',
    ],
    tips_en: [
      'Prioritize percentage CpS upgrades.',
      'Stack Golden Cookie frenzies whenever active.',
      'Save solid Heavenly Chips before first Ascension.',
    ],
    controls_json: [
      { keys: ['Left Click'], actionEn: 'Bake & Upgrade', actionAr: 'صنع الكوكيز والترقية' },
      { keys: ['Ctrl+S'], actionEn: 'Manual Save', actionAr: 'حفظ يدوي' },
    ],
    external_url: 'https://orteil.dashnet.org/cookieclicker/',
    platform: 'Web',
    genre: 'Strategy',
    difficulty: 'Easy',
    playtime_label: 'Endless',
    cover_url: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1454400/header.jpg',
    screenshots: [],
    tags: ['idle', 'clicker', 'strategy', 'incremental'],
    created_at: '2026-01-30T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-slither-io',
    slug: 'slither-io',
    title_ar: 'سليذر (Slither.io)',
    title_en: 'Slither.io',
    summary_ar:
      'منافسة أركيد جماعية شهيرة تتحكم فيها بثعبان مضيء يجمع النقاط ويلتف حول الخصوم لإسقاطهم وتناول طاقتهم.',
    summary_en:
      'Viral multiplayer snake arena where nimble boosts let even tiny worms topple the largest serpent on the leaderboard.',
    guide_ar:
      'اجعل الخصوم يصطدمون بجسمك ليتركوا كرات طاقة لامعة، واستخدم التسريع لقطع الطريق أمامهم فجأة.',
    guide_en:
      'Cut cleanly across opponent paths so their head hits your body, then feast on the glowing orbs they leave behind.',
    tips_ar: [
      'لا تستهلك طولك في التسريع العشوائي بالبداية.',
      'التفّ في دائرة حول الثعابين الأصغر عندما تكبر.',
      'ابتعد عن الجدار الأحمر المحيط بالساحة.',
    ],
    tips_en: [
      'Conserve boost early to preserve mass.',
      'Coil tightly around smaller worms once large.',
      'Stay well inside the red outer border.',
    ],
    controls_json: [
      { keys: ['Mouse'], actionEn: 'Steer Direction', actionAr: 'توجيه الثعبان' },
      { keys: ['Left Click', 'Space'], actionEn: 'Speed Boost', actionAr: 'تسريع مؤقت' },
    ],
    external_url: 'https://slither.io/',
    platform: 'Web',
    genre: 'Arcade',
    difficulty: 'Easy',
    playtime_label: '5-20 min',
    cover_url: 'https://slither.io/s/fbthumb5.jpg',
    screenshots: ['https://slither.io/s/fbthumb5.jpg'],
    tags: ['snake', 'multiplayer', 'arcade', 'io'],
    created_at: '2026-01-29T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-agar-io',
    slug: 'agar-io',
    title_ar: 'أغار (Agar.io)',
    title_en: 'Agar.io',
    summary_ar:
      'اللعبة الجماعية الأيقونية التي تتحكم فيها بخلية تكبر عبر التهام النقاط والخلايا الأصغر مع الانقسام السريع.',
    summary_en:
      'The legendary multiplayer cell-survival arena—absorb pellets, split-kill smaller rivals, and dodge spiky viruses.',
    guide_ar:
      'اضغط Space للانقسام والقفز نحو الخلايا الأصغر التي تعادل نصف حجمك، واستخدم W لقذف جزء من الكتلة نحو الفيروسات.',
    guide_en:
      'Press Space to split-launch into cells half your mass, and feed viruses with W to launch green traps at giant leaders.',
    tips_ar: [
      'تجنب لمس الفيروسات الخضراء الشائكة عندما تكون كبيراً.',
      'لا تنقسم إذا كان هناك خصم أكبر قريب منك.',
      'استفد من حواف الخريطة لحصر الخصوم.',
    ],
    tips_en: [
      'Avoid green spiky viruses once larger than them.',
      'Only split-attack when big predators are far away.',
      'Pin fleeing targets against map corners.',
    ],
    controls_json: [
      { keys: ['Mouse'], actionEn: 'Guide Cell', actionAr: 'توجيه الخلية' },
      { keys: ['Space'], actionEn: 'Split Cell', actionAr: 'انقسام سريع' },
      { keys: ['W'], actionEn: 'Eject Mass', actionAr: 'إطلاق كتلة' },
    ],
    external_url: 'https://agar.io/',
    platform: 'Web',
    genre: 'Arcade',
    difficulty: 'Easy',
    playtime_label: '5-20 min',
    cover_url:
      'https://imgs.crazygames.com/auto-covers/agario_1x1?format=auto&quality=100&metadata=none&width=1200',
    screenshots: [],
    tags: ['multiplayer', 'io', 'arcade', 'survival'],
    created_at: '2026-01-28T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-diep-io',
    slug: 'diep-io',
    title_ar: 'ديب (Diep.io - ساحة الدبابات)',
    title_en: 'Diep.io',
    summary_ar:
      'حلبة دبابات جماعية تدمّر فيها الأشكال الهندسية لترقية فئة دبابتك وقدراتها القتالية المتنوعة.',
    summary_en:
      'Multiplayer browser tank shooter—blast geometric shapes to level up stats and evolve into specialized multi-barrel tanks.',
    guide_ar:
      'ارفع سرعة الحركة واختراق الرصاص (Bullet Penetration) مبكراً؛ فاختراق الرصاص يحدد من يكسب تبادل الطلقات المباشر.',
    guide_en:
      'Invest early skill points into Bullet Penetration and Reload—penetration dictates who wins head-on bullet clashes.',
    tips_ar: [
      'الخماسيات الزرقاء في الوسط تمنح أكبر قدر من الخبرة.',
      'اضغط E لتفعيل الإطلاق التلقائي.',
      'اختر تطوّر الدبابة عند المستوى 15 و30 و45.',
    ],
    tips_en: [
      'Center pentagons give huge XP—watch for snipers.',
      'Press E to toggle auto-fire cleanly.',
      'Plan stat points around your Level 45 class goal.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Drive Tank', actionAr: 'تحريك الدبابة' },
      { keys: ['Mouse'], actionEn: 'Aim & Fire', actionAr: 'تصويب وإطلاق' },
      { keys: ['E'], actionEn: 'Auto-Fire Toggle', actionAr: 'إطلاق تلقائي' },
    ],
    external_url: 'https://diep.io/',
    platform: 'Web',
    genre: 'Action',
    difficulty: 'Medium',
    playtime_label: '10-25 min',
    cover_url: buildProceduralCover('DIEP.IO', 'TANK ARENA SHOOTER • FREE', {
      bg1: '#09141C',
      bg2: '#1E293B',
      accent1: '#06B6D4',
      accent2: '#F43F5E',
      motif: 'prism',
    }),
    screenshots: [],
    tags: ['tanks', 'shooter', 'upgrade', 'io'],
    created_at: '2026-01-27T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-haxball',
    slug: 'haxball',
    title_ar: 'هاكس بول (HaxBall)',
    title_en: 'HaxBall',
    summary_ar:
      'لعبة كرة قدم فيزيائية ثنائية الأبعاد تعتمد على المهارة والتمرير الجماعي في غرف فورية بالمتصفح.',
    summary_en:
      'Skill-based 2D multiplayer physics soccer played inside low-latency browser rooms—pure positioning and passing mastery.',
    guide_ar:
      'التمرير والزوايا أهم من الركض خلف الكرة؛ اضغط X أو مسطرة المسافة للتسديد وتوجيه الكرة عبر الحواف.',
    guide_en:
      'Play clean one-two passes and wall bounces instead of ball-chasing—use Space or X to kick cleanly into open corners.',
    tips_ar: [
      'ابقَ خلف الكرة دائماً عند الدفاع.',
      'استخدم الجدران لتجاوز المدافعين.',
      'العب في غرف 3v3 أو 4v4 لأفضل تكتيك.',
    ],
    tips_en: [
      'Stay goal-side of the ball on defense.',
      'Bank wall passes around aggressive defenders.',
      '3v3 and 4v4 rooms offer peak teamplay.',
    ],
    controls_json: [
      { keys: ['W', 'A', 'S', 'D'], actionEn: 'Move Player', actionAr: 'تحريك اللاعب' },
      { keys: ['Space', 'X'], actionEn: 'Kick Ball', actionAr: 'ركل الكرة' },
    ],
    external_url: 'https://www.haxball.com/play',
    platform: 'Web',
    genre: 'Arcade',
    difficulty: 'Medium',
    playtime_label: '10-25 min',
    cover_url: 'https://www.haxball.com/JPDEx8Ti/s/landing-video-cover-min.jpg',
    screenshots: [],
    tags: ['soccer', 'physics', 'multiplayer', 'competitive'],
    created_at: '2026-01-26T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-gartic-phone',
    slug: 'gartic-phone',
    title_ar: 'غارتيك فون (Gartic Phone)',
    title_en: 'Gartic Phone',
    summary_ar:
      'لعبة رسم وتخمين جماعية مرحة مع الأصدقاء تحوّل الجمل المكتوبة إلى رسومات متتالية ونتائج مضحكة.',
    summary_en:
      'Beloved multiplayer Telephone-meets-Pictionary party game where prompts morph hilariously through drawings and guesses.',
    guide_ar:
      'اكتب جملة طريفة ومحددة بصرياً ثم ارسم ما يصلك قبل انتهاء الوقت وشاهد التحولات الكوميدية في نهاية الجولة.',
    guide_en:
      'Write vivid visual prompts, sketch friend descriptions fast before the timer ends, and laugh through the reveal album.',
    tips_ar: [
      'اكتب جملاً واضحة يسهل رسمها سريعاً.',
      'ارسم الملامح الرئيسية أولاً.',
      'جرّب وضع Animation مع المجموعات الكبيرة.',
    ],
    tips_en: [
      'Write visual prompts rather than abstract puns.',
      'Block in big shapes before small details.',
      'Try Animation or Knock-off modes with friends.',
    ],
    controls_json: [
      { keys: ['Mouse', 'Touch'], actionEn: 'Draw', actionAr: 'الرسم' },
      { keys: ['Keyboard'], actionEn: 'Write Prompts', actionAr: 'كتابة الجمل' },
      { keys: ['Ctrl+Z'], actionEn: 'Undo Stroke', actionAr: 'تراجع' },
    ],
    external_url: 'https://garticphone.com/',
    platform: 'Web',
    genre: 'Arcade',
    difficulty: 'Easy',
    playtime_label: '15-40 min',
    cover_url: 'https://garticphone.com/images/thumb.png',
    screenshots: ['https://garticphone.com/images/thumb.png'],
    tags: ['party', 'drawing', 'multiplayer', 'friends'],
    created_at: '2026-01-25T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-skribbl-io',
    slug: 'skribbl-io',
    title_ar: 'سكريبل (skribbl.io)',
    title_en: 'skribbl.io',
    summary_ar:
      'لعبة رسم وتخمين سريعة بالمتصفح يتناوب فيها اللاعبون على رسم الكلمة المختارة بينما يسارع البقية لتخمينها.',
    summary_en:
      'Classic browser Pictionary party game where one player illustrates a secret word while others race to guess it in chat.',
    guide_ar:
      'كلما خمنت الكلمة بشكل أسرع حصلت على نقاط أعلى؛ وفي الغرف الخاصة يمكنك إضافة قائمة كلمات عربية مخصصة.',
    guide_en:
      'Faster guesses earn bigger scores, and private rooms let you paste custom word lists for friends.',
    tips_ar: [
      'راقب عدد الحروف والتلميحات أعلى اللوحة.',
      'استخدم أداة الدلو (F) لتعبئة الخلفيات بسرعة.',
      'استفد من تنبيه "is close!" في الدردشة.',
    ],
    tips_en: [
      'Watch word dashes and revealed letters at the top.',
      'Use F (Fill) to color big regions quickly.',
      'Watch chat for "is close!" hints.',
    ],
    controls_json: [
      { keys: ['Mouse'], actionEn: 'Draw on Canvas', actionAr: 'الرسم' },
      { keys: ['B', 'E', 'F'], actionEn: 'Brush / Eraser / Fill', actionAr: 'فرشاة / ممحاة / دلو' },
      { keys: ['Enter'], actionEn: 'Submit Guess', actionAr: 'إرسال التخمين' },
    ],
    external_url: 'https://skribbl.io/',
    platform: 'Web',
    genre: 'Puzzle',
    difficulty: 'Easy',
    playtime_label: '10-30 min',
    cover_url: 'https://skribbl.io/img/thumbnail.png',
    screenshots: ['https://skribbl.io/img/thumbnail.png'],
    tags: ['drawing', 'guessing', 'party', 'word-game'],
    created_at: '2026-01-24T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-geofs',
    slug: 'geofs-flight-sim',
    title_ar: 'جيو إف إس (GeoFS - محاكي طيران 3D)',
    title_en: 'GeoFS',
    summary_ar:
      'محاكي طيران ثلاثي الأبعاد مجاني بالكامل في المتصفح يتيح لك التحليق فوق خريطة العالم الحقيقية بصور الأقمار الصناعية.',
    summary_en:
      'Free global 3D browser flight simulator powered by satellite terrain—fly airliners, jets, or gliders anywhere on Earth.',
    guide_ar:
      'اختر الطائرة والمطار من القائمة السفلية، ثم ارفع طاقة المحرك تدريجياً بالأرقام أو مفتاح + واستعد للإقلاع السلس.',
    guide_en:
      'Pick any airport or aircraft from the bottom bar, throttle up smoothly with 0-9 or +/-, and pull back gently to lift off.',
    tips_ar: [
      'اضغط G لرفع أو إنزال عجلات الهبوط.',
      'اضغط C لتبديل زوايا الكاميرا الخارجية وقمرة القيادة.',
      'جرّب التحليق فوق مدينتك بكتابة اسمها في Location.',
    ],
    tips_en: [
      'Press G to toggle landing gear after takeoff.',
      'Tap C to switch cockpit and chase cameras.',
      'Fly over real landmarks via Location search.',
    ],
    controls_json: [
      { keys: ['↑', '↓', '←', '→'], actionEn: 'Pitch & Roll', actionAr: 'التوجيه والارتفاع' },
      { keys: ['0', '9'], actionEn: 'Throttle Power', actionAr: 'قوة المحرك' },
      { keys: ['G'], actionEn: 'Landing Gear', actionAr: 'عجلات الهبوط' },
      { keys: ['C'], actionEn: 'Switch Camera', actionAr: 'تبديل الكاميرا' },
    ],
    external_url: 'https://www.geo-fs.com/geofs.php',
    platform: 'Web',
    genre: 'Sci-Fi',
    difficulty: 'Medium',
    playtime_label: '15-45 min',
    cover_url: 'https://www.geo-fs.com/images/poster.jpg',
    screenshots: [],
    tags: ['flight-sim', '3d', 'simulation', 'free'],
    created_at: '2026-01-23T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
  {
    id: 'ext-townscaper-web',
    slug: 'townscaper-web',
    title_ar: 'تاون سكايبر (Townscaper Web)',
    title_en: 'Townscaper (Web)',
    summary_ar:
      'تجربة بناء مدن ساحلية مريحة وفنية بالمتصفح؛ انقر لإنشاء بيوت وقباب وأبراج ملونة تنبض بالحياة تلقائياً.',
    summary_en:
      'Cozy instant island town builder in the browser—click anywhere on the grid to conjure colorful cottages, arches, and spires.',
    guide_ar:
      'لا توجد أهداف معقدة أو موارد؛ انقر بالزر الأيسر لإضافة مكعبات ملونة وبالزر الأيمن للإزالة لتشكيل جسور وحدائق تلقائياً.',
    guide_en:
      'Pure relaxing creativity with zero timers—Left Click to build pastel blocks and Right Click to carve arches, alleys, and gardens.',
    tips_ar: [
      'أحط فناءً مغلقاً بالمنازل ليظهر بداخله حديقة وشجر تلقائياً.',
      'ارفع البناء فوق الماء على أعمدة لإنشاء قلاع عائمة.',
      'اختر ألواناً متناسقة من القائمة الجانبية.',
    ],
    tips_en: [
      'Enclose a courtyard to spawn charming gardens.',
      'Create rings over water to trigger floating propeller islands.',
      'Drag to orbit and inspect alleys from street level.',
    ],
    controls_json: [
      { keys: ['Left Click'], actionEn: 'Place Block', actionAr: 'بناء' },
      { keys: ['Right Click'], actionEn: 'Remove Block', actionAr: 'إزالة' },
      { keys: ['Drag', 'Scroll'], actionEn: 'Orbit & Zoom', actionAr: 'تدوير وتكبير' },
    ],
    external_url: 'https://oskarstalberg.com/Townscaper/',
    platform: 'Web',
    genre: 'Sci-Fi',
    difficulty: 'Easy',
    playtime_label: '10-30 min',
    cover_url: 'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1291340/header.jpg',
    screenshots: [],
    tags: ['cozy', 'city-builder', 'creative', 'sandbox'],
    created_at: '2026-01-22T10:00:00Z',
    playMode: 'external',
    category: 'browser',
  },
];


const EMBEDDABLE_ORIGINALS = new Set(["krunker-io","shell-shockers","deadshot-io","suroi-io","smash-karts","hexgl","bloxd-io","celeste-classic","spelunky-html5","territorial-io","a-dark-room","slither-io","diep-io","skribbl-io","townscaper-web"]);
const FEATURED_ORIGINALS = new Set([
  "krunker-io", "shell-shockers", "smash-karts", "slow-roads", "polytrack", "tetr-io", "lichess"
]);

export const WEB_ARCADE_ORIGINAL_30: ExternalGame[] = RAW_WEB_ARCADE_ORIGINAL_30.map((g, idx) => ({
  ...g,
  embeddable: EMBEDDABLE_ORIGINALS.has(g.slug),
  allow_iframe: EMBEDDABLE_ORIGINALS.has(g.slug),
  featured: FEATURED_ORIGINALS.has(g.slug),
  rating: Number((4.9 - (idx % 5) * 0.1).toFixed(1)),
  releaseYear: "2024",
  genres: g.tags.some((t) => ["3d", "webgl", "rpg"].includes(t))
    ? [g.genre, "3D & RPG"]
    : [g.genre],
}));
