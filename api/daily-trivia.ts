// @ts-expect-error Node's crypto builtin is available in Vercel's server runtime; this client project omits @types/node.
import { createHmac, timingSafeEqual } from 'node:crypto';

type Difficulty = 'easy' | 'medium' | 'hard';

export interface TriviaQuestion {
  id: string;
  difficulty: Difficulty;
  question_en: string;
  question_ar: string | null;
  options_en: [string, string, string, string];
  options_ar: [string, string, string, string] | null;
  correct_index: number;
  explanation_en: string;
  explanation_ar: string | null;
}

interface DailyTriviaRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface DailyTriviaResponse {
  setHeader(name: string, value: string): void;
  status(code: number): DailyTriviaResponse;
  json(body: unknown): void;
}

interface DailyTriviaSet {
  puzzle_date: string;
  puzzle_number: number;
  source: 'opentdb' | 'curated';
  questions: TriviaQuestion[];
}

interface AnsweredQuestion {
  qIndex: number;
  selectedIndex: number;
  correct: boolean;
}

interface SessionTokenPayload {
  version: 1;
  date: string;
  puzzleNumber: number;
  answered: AnsweredQuestion[];
  exp: number;
}

interface CompletionTokenPayload {
  version: 1;
  date: string;
  puzzleNumber: number;
  won: boolean;
  correctCount: number;
  maxAttempts: 5;
  resultsPattern: boolean[];
  exp: number;
}

type CuratedSeed = [
  string,
  Difficulty,
  string,
  string,
  [string, string, string, string],
  [string, string, string, string],
  number,
  string,
  string,
];

const curatedSeeds: CuratedSeed[] = [
  ['minecraft-crafting', 'easy', 'Which studio created Minecraft?', 'أي استوديو ابتكر ماينكرافت؟', ['Mojang Studios', 'Valve', 'Epic Games', 'Rare'], ['موجانغ', 'فالف', 'إيبك غيمز', 'رير'], 0, 'Minecraft was created by Mojang, which Microsoft acquired in 2014.', 'ابتكر استوديو موجانغ لعبة ماينكرافت، واستحوذت عليه مايكروسوفت عام 2014.'],
  ['mario-maker', 'easy', 'Which company created Mario?', 'أي شركة ابتكرت ماريو؟', ['Nintendo', 'Sega', 'Sony', 'Capcom'], ['نينتندو', 'سيغا', 'سوني', 'كابكوم'], 0, 'Mario is Nintendo’s flagship character and first appeared in 1981.', 'ماريو شخصية نينتندو الأشهر وظهر لأول مرة عام 1981.'],
  ['zelda-sword', 'easy', 'What is the name of Link’s iconic sword in The Legend of Zelda?', 'ما اسم سيف لينك الأيقوني في سلسلة زيلدا؟', ['Master Sword', 'Buster Sword', 'Energy Sword', 'Keyblade'], ['السيف الرئيسي', 'سيف باستر', 'سيف الطاقة', 'كي بليد'], 0, 'The Master Sword is a recurring legendary blade in the series.', 'السيف الرئيسي نصل أسطوري يتكرر ظهوره في السلسلة.'],
  ['sonic-speed', 'easy', 'Which animal is Sonic the Hedgehog?', 'ما الحيوان الذي تمثله شخصية سونيك؟', ['Hedgehog', 'Fox', 'Cat', 'Rabbit'], ['قنفذ', 'ثعلب', 'قط', 'أرنب'], 0, 'Sonic is Sega’s blue hedgehog, known for extraordinary speed.', 'سونيك قنفذ سيغا الأزرق المعروف بسرعته الخارقة.'],
  ['pokemon-pikachu', 'easy', 'Which Pokémon is the best-known partner of Ash in the animated series?', 'أي بوكيمون يُعد أشهر رفيق لآش في المسلسل؟', ['Pikachu', 'Eevee', 'Meowth', 'Snorlax'], ['بيكاتشو', 'إيفي', 'مياوث', 'سنورلاكس'], 0, 'Pikachu became the franchise mascot and Ash’s longtime companion.', 'أصبح بيكاتشو تميمة السلسلة ورفيق آش لسنوات طويلة.'],
  ['tetris-creator', 'easy', 'Who designed the original Tetris?', 'من صمّم لعبة تتريس الأصلية؟', ['Alexey Pajitnov', 'Shigeru Miyamoto', 'Hideo Kojima', 'Sid Meier'], ['أليكسي باجيتنوف', 'شيغيرو مياموتو', 'هيديو كوجيما', 'سيد ماير'], 0, 'Soviet software engineer Alexey Pajitnov created Tetris in 1984.', 'ابتكر مهندس البرمجيات السوفيتي أليكسي باجيتنوف لعبة تتريس عام 1984.'],
  ['pacman-maze', 'easy', 'What does Pac-Man navigate while eating dots?', 'ماذا يستكشف باك مان بينما يلتهم النقاط؟', ['A maze', 'A racetrack', 'A castle', 'A space station'], ['متاهة', 'حلبة سباق', 'قلعة', 'محطة فضائية'], 0, 'The arcade classic centers on clearing dots from a maze while avoiding ghosts.', 'تدور اللعبة حول جمع النقاط في متاهة وتجنب الأشباح.'],
  ['streetfighter-ryu', 'easy', 'Which martial artist is a central character in Street Fighter?', 'أي مقاتل فنون قتالية من الشخصيات الرئيسية في ستريت فايتر؟', ['Ryu', 'Cloud', 'Kirby', 'Lara Croft'], ['ريو', 'كلاود', 'كيربي', 'لارا كروفت'], 0, 'Ryu is one of Street Fighter’s original and most recognizable fighters.', 'ريو من أوائل مقاتلي السلسلة وأكثرهم شهرة.'],
  ['mortal-kombat-scorpion', 'easy', 'Which Mortal Kombat fighter is associated with the line “Get over here!”?', 'أي مقاتل في مورتال كومبات اشتهر بعبارة «تعال إلى هنا»؟', ['Scorpion', 'Sub-Zero', 'Liu Kang', 'Raiden'], ['سكوربيون', 'ساب زيرو', 'ليو كانغ', 'رايدن'], 0, 'Scorpion’s spear attack accompanies his famous catchphrase.', 'ترافق عبارة سكوربيون الشهيرة هجومه بالحربة.'],
  ['metroid-samus', 'easy', 'What is the name of the bounty hunter in Metroid?', 'ما اسم صائدة الجوائز في سلسلة ميترويد؟', ['Samus Aran', 'Jill Valentine', 'Aloy', 'Bayonetta'], ['ساموس آران', 'جيل فالنتاين', 'ألوي', 'بايونيتا'], 0, 'Samus Aran is the armored protagonist of Nintendo’s Metroid series.', 'ساموس آران هي بطلة سلسلة ميترويد من نينتندو.'],
  ['halo-master-chief', 'easy', 'What is the title commonly used for Halo’s armored protagonist?', 'ما اللقب الشائع لبطل سلسلة هالو المدرع؟', ['Master Chief', 'Commander Shepard', 'Doom Slayer', 'Captain Price'], ['ماستر شيف', 'القائد شيبرد', 'قاتل الدوم', 'الكابتن برايس'], 0, 'The Master Chief is the central Spartan hero of the Halo series.', 'ماستر شيف هو بطل سبارتان الأساسي في سلسلة هالو.'],
  ['half-life-gordon', 'medium', 'What is the name of Half-Life’s theoretical physicist protagonist?', 'ما اسم بطل هاف لايف، الفيزيائي النظري؟', ['Gordon Freeman', 'Isaac Clarke', 'Gordon Ramsay', 'Chell'], ['غوردون فريمان', 'آيزاك كلارك', 'غوردون رامزي', 'تشيل'], 0, 'Gordon Freeman is a scientist who becomes a resistance hero.', 'غوردون فريمان عالم يتحول إلى بطل في المقاومة.'],
  ['portal-aperture', 'easy', 'What is the name of the research company in Portal?', 'ما اسم شركة الأبحاث في لعبة بورتال؟', ['Aperture Science', 'Black Mesa', 'Umbrella Corporation', 'Abstergo'], ['أبشر ساينس', 'بلاك ميسا', 'شركة أمبريلا', 'أبسترغو'], 0, 'Aperture Science is the facility where the Portal tests take place.', 'أبشر ساينس هي المنشأة التي تجري فيها اختبارات البوابات.'],
  ['counterstrike-bomb', 'medium', 'In classic Counter-Strike modes, what device do attackers plant?', 'ما الجهاز الذي يزرعه المهاجمون في أنماط كاونتر سترايك التقليدية؟', ['A bomb', 'A beacon', 'A flag', 'A portal'], ['قنبلة', 'منارة', 'راية', 'بوابة'], 0, 'The attacking side often wins by planting and defending the bomb.', 'يفوز فريق الهجوم غالباً بزرع القنبلة والدفاع عنها.'],
  ['lol-nexus', 'easy', 'What structure must a team destroy to win a standard League of Legends match?', 'ما المبنى الذي يجب تدميره للفوز بمباراة ليغ أوف ليجندز؟', ['The Nexus', 'The Dragon', 'The Baron', 'The Inhibitor'], ['نيكسوس', 'التنين', 'بارون', 'المثبط'], 0, 'Destroying the opposing Nexus ends a standard match.', 'يؤدي تدمير نيكسوس الخصم إلى إنهاء المباراة المعتادة.'],
  ['dota-ancient', 'easy', 'What is the main objective structure called in Dota 2?', 'ما اسم المبنى الأساسي الذي يمثل هدف المباراة في دوتا 2؟', ['The Ancient', 'The Nexus', 'The Core', 'The Citadel'], ['الأنتشنت', 'نيكسوس', 'النواة', 'القلعة'], 0, 'A team wins by destroying the opposing team’s Ancient.', 'يفوز الفريق بتدمير الأنتشنت الخاص بالفريق المنافس.'],
  ['overwatch-roles', 'medium', 'Which Overwatch role is primarily designed to protect teammates and control space?', 'أي دور في أوفر واتش مخصص أساساً لحماية الفريق والسيطرة على المساحة؟', ['Tank', 'Support', 'Damage', 'Scout'], ['الدبابة', 'الدعم', 'الضرر', 'الكشاف'], 0, 'Tanks absorb pressure and create room for their team to act.', 'تمتص شخصيات الدبابة الضغط وتفتح مساحة لتحرك الفريق.'],
  ['valorant-spike', 'easy', 'What is the name of the device attackers plant in Valorant?', 'ما اسم الجهاز الذي يزرعه المهاجمون في فالورانت؟', ['Spike', 'Bombsite', 'Relic', 'Core'], ['سبايك', 'موقع القنبلة', 'أثر', 'نواة'], 0, 'Attackers plant the Spike at a site and defend it until detonation.', 'يزرع المهاجمون سبايك في الموقع ويدافعون عنه حتى ينفجر.'],
  ['fortnite-bus', 'easy', 'What vehicle carries players over the island at the start of Fortnite Battle Royale?', 'ما المركبة التي تنقل اللاعبين فوق الجزيرة في بداية فورتنايت باتل رويال؟', ['The Battle Bus', 'The Party Van', 'The Supply Truck', 'The Victory Bus'], ['حافلة المعركة', 'شاحنة الحفلة', 'شاحنة الإمداد', 'حافلة النصر'], 0, 'Players jump from the Battle Bus to choose where to land.', 'يقفز اللاعبون من حافلة المعركة لاختيار مكان الهبوط.'],
  ['pubg-bluezone', 'medium', 'What shrinking hazard pushes PUBG survivors toward one another?', 'ما الخطر المتقلص الذي يدفع الناجين في ببجي إلى التقارب؟', ['The Blue Zone', 'The Red Ring', 'The Storm Wall', 'The Fog'], ['المنطقة الزرقاء', 'الحلقة الحمراء', 'جدار العاصفة', 'الضباب'], 0, 'The Blue Zone gradually reduces the playable area.', 'تقلص المنطقة الزرقاء مساحة اللعب تدريجياً.'],
  ['apex-banner', 'medium', 'In Apex Legends, what can teammates retrieve to respawn a fallen squadmate?', 'ما الشيء الذي يسترجعه الزملاء لإعادة لاعب ساقط في أبيكس ليجندز؟', ['A banner', 'A beacon card', 'A medallion', 'A respawn ticket'], ['راية', 'بطاقة منارة', 'ميدالية', 'تذكرة إحياء'], 0, 'A teammate can collect a death box banner and use a respawn beacon.', 'يمكن لزميل جمع راية من صندوق اللاعب واستخدام منارة الإحياء.'],
  ['rocket-league-cars', 'easy', 'What do players control in Rocket League?', 'ماذا يتحكم اللاعبون في روكيت ليغ؟', ['Rocket-powered cars', 'Hoverboards', 'Motorcycles', 'Planes'], ['سيارات تعمل بالصواريخ', 'ألواح طائرة', 'دراجات نارية', 'طائرات'], 0, 'Rocket League combines soccer-style scoring with rocket-powered cars.', 'تمزج روكيت ليغ التسجيل على طريقة كرة القدم بسيارات صاروخية.'],
  ['genshin-elements', 'medium', 'How many characters can be in a standard active party in Genshin Impact?', 'كم شخصية تضم المجموعة النشطة المعتادة في جينشن إمباكت؟', ['Four', 'Three', 'Five', 'Six'], ['أربع', 'ثلاث', 'خمس', 'ست'], 0, 'A party has four characters that can be swapped during combat.', 'تضم المجموعة أربع شخصيات يمكن التبديل بينها أثناء القتال.'],
  ['terraria-eye', 'medium', 'Which boss is famously summoned early in Terraria?', 'أي زعيم مشهور يمكن استدعاؤه مبكراً في تيراريا؟', ['Eye of Cthulhu', 'Moon Lord', 'The Destroyer', 'Plantera'], ['عين كثولو', 'سيد القمر', 'المدمر', 'بلانتيرا'], 0, 'The Eye of Cthulhu is a common early boss encounter.', 'عين كثولو مواجهة زعيم شائعة في مراحل اللعبة الأولى.'],
  ['stardew-farm', 'easy', 'What does the player inherit at the start of Stardew Valley?', 'ماذا يرث اللاعب في بداية ستاردو فالي؟', ['A farm', 'A castle', 'A spaceship', 'A shop in a city'], ['مزرعة', 'قلعة', 'سفينة فضائية', 'متجراً في مدينة'], 0, 'The player leaves office life to restore a farm in Pelican Town.', 'يترك اللاعب حياة المكتب ليعيد بناء مزرعة في بلدة بيليكان.'],
  ['hollow-knight-nail', 'medium', 'What is the Knight’s primary melee weapon in Hollow Knight?', 'ما سلاح الفارس الأساسي في هولو نايت؟', ['A Nail', 'A rapier', 'A lantern', 'A bow'], ['مسمار', 'سيف مبارزة', 'فانوس', 'قوس'], 0, 'The Nail is the Knight’s main weapon and can be upgraded.', 'المسمار هو سلاح الفارس الأساسي ويمكن تطويره.'],
  ['hades-underworld', 'medium', 'Who is the protagonist trying to escape in Hades?', 'من بطل لعبة هاديس الذي يحاول الهروب من العالم السفلي؟', ['Zagreus', 'Kratos', 'Orpheus', 'Perseus'], ['زاغريوس', 'كريتوس', 'أورفيوس', 'بيرسيوس'], 0, 'Zagreus is the son of Hades and the game’s determined escapee.', 'زاغريوس ابن هاديس وهو من يحاول الهروب مراراً.'],
  ['celeste-madeline', 'easy', 'What is the name of Celeste’s protagonist?', 'ما اسم بطلة لعبة سيليست؟', ['Madeline', 'Mae', 'Chloe', 'Alex'], ['مادلين', 'ماي', 'كلوي', 'أليكس'], 0, 'Madeline climbs Celeste Mountain while facing personal challenges.', 'تتسلق مادلين جبل سيليست وتواجه تحديات شخصية.'],
  ['undertale-pacifist', 'medium', 'Which distinctive choice can players make in Undertale battles?', 'ما الخيار المميز الذي يمكن للاعب اتخاذه في معارك أندرتيل؟', ['Spare an enemy', 'Build a weapon', 'Capture a flag', 'Change the weather'], ['العفو عن العدو', 'صناعة سلاح', 'الاستيلاء على راية', 'تغيير الطقس'], 0, 'The MERCY option allows encounters to end without defeating enemies.', 'يتيح خيار الرحمة إنهاء المواجهات من دون هزيمة الأعداء.'],
  ['cuphead-studio', 'medium', 'Which studio developed Cuphead?', 'أي استوديو طوّر لعبة كاب هيد؟', ['Studio MDHR', 'Playdead', 'Team Cherry', 'Mojang'], ['استوديو إم دي إتش آر', 'بلايديد', 'تيم تشيري', 'موجانغ'], 0, 'Cuphead was developed by the independent studio Studio MDHR.', 'طوّر الاستوديو المستقل إم دي إتش آر لعبة كاب هيد.'],
  ['elden-ring-tarnished', 'medium', 'What title describes the player character in Elden Ring?', 'ما اللقب الذي يصف شخصية اللاعب في إلدن رينغ؟', ['Tarnished', 'Dragonborn', 'Witcher', 'Hunter'], ['المشوّه', 'مولود التنين', 'ويتشر', 'الصياد'], 0, 'The player is one of the Tarnished seeking to become Elden Lord.', 'اللاعب أحد المنفيين الذين يسعون ليصبحوا سيد إلدن.'],
  ['witcher-geralt', 'easy', 'What is the profession of Geralt of Rivia?', 'ما مهنة غيرالت من ريفيا؟', ['Monster hunter', 'Royal detective', 'Dragon rider', 'Treasure cartographer'], ['صياد وحوش', 'محقق ملكي', 'راكب تنانين', 'رسام خرائط كنوز'], 0, 'Geralt is a witcher, a trained monster hunter with mutations.', 'غيرالت ويتشر، صياد وحوش مدرّب خضع لطفرات.'],
  ['skyrim-dragonborn', 'easy', 'What title is given to Skyrim’s main character?', 'ما اللقب الذي يُطلق على بطل سكايرم؟', ['Dragonborn', 'Chosen Undead', 'Tarnished', 'Warden'], ['مولود التنين', 'الميت المختار', 'المشوّه', 'الحارس'], 0, 'The Dragonborn can absorb dragon souls and use powerful shouts.', 'يستطيع مولود التنين امتصاص أرواح التنانين واستخدام الصيحات القوية.'],
  ['gta-los-santos', 'medium', 'What is the fictional city based on Los Angeles in Grand Theft Auto V?', 'ما اسم المدينة الخيالية المستوحاة من لوس أنجلوس في جي تي إيه 5؟', ['Los Santos', 'Vice City', 'Liberty City', 'San Fierro'], ['لوس سانتوس', 'فايس سيتي', 'ليبرتي سيتي', 'سان فييرو'], 0, 'Los Santos is the main city in GTA V’s fictional state of San Andreas.', 'لوس سانتوس المدينة الرئيسية في ولاية سان أندرياس الخيالية.'],
  ['rdr2-arthur', 'medium', 'Who is the main playable protagonist for most of Red Dead Redemption 2?', 'من البطل القابل للعب في معظم أحداث ريد ديد ريدمبشن 2؟', ['Arthur Morgan', 'John Marston', 'Dutch van der Linde', 'Sadie Adler'], ['آرثر مورغان', 'جون مارستون', 'داتش فان دير ليند', 'سادي أدلر'], 0, 'Arthur Morgan is a senior member of the Van der Linde gang.', 'آرثر مورغان عضو بارز في عصابة فان دير ليند.'],
  ['cyberpunk-night-city', 'easy', 'What is the name of Cyberpunk 2077’s main city?', 'ما اسم المدينة الرئيسية في سايبربنك 2077؟', ['Night City', 'Neo Tokyo', 'New Dawn', 'San Andreas'], ['مدينة الليل', 'نيو طوكيو', 'الفجر الجديد', 'سان أندرياس'], 0, 'Night City is a fictional metropolis on the west coast of the United States.', 'مدينة الليل حاضرة خيالية على الساحل الغربي للولايات المتحدة.'],
  ['resident-evil-umbrella', 'medium', 'Which corporation is closely tied to the outbreak in Resident Evil?', 'أي شركة ترتبط مباشرة بتفشي العدوى في ريزدنت إيفل؟', ['Umbrella Corporation', 'Aperture Science', 'Abstergo', 'Arasaka'], ['شركة أمبريلا', 'أبشر ساينس', 'أبسترغو', 'أراساكا'], 0, 'Umbrella’s research and bioweapons are central to the series’ early story.', 'تُعد أبحاث أمبريلا وأسلحتها الحيوية محوراً في بدايات القصة.'],
  ['silent-hill-fog', 'easy', 'Which atmospheric feature is strongly associated with Silent Hill?', 'أي عنصر جوي يرتبط بقوة بسيلنت هيل؟', ['Thick fog', 'Desert sand', 'Heavy snowfall', 'Tropical rain'], ['ضباب كثيف', 'رمال الصحراء', 'ثلوج كثيفة', 'أمطار استوائية'], 0, 'The town’s dense fog became an iconic way to build tension and conceal distance.', 'أصبح ضباب البلدة الكثيف وسيلة أيقونية لبناء التوتر وإخفاء الرؤية.'],
  ['ff7-cloud', 'easy', 'What is the name of Final Fantasy VII’s iconic spiky-haired hero?', 'ما اسم بطل فاينل فانتسي 7 ذي الشعر الشائك؟', ['Cloud Strife', 'Squall Leonhart', 'Noctis Lucis', 'Tidus'], ['كلاود سترايف', 'سكوال ليونهارت', 'نوكتيس', 'تيدوس'], 0, 'Cloud Strife is the protagonist of the original Final Fantasy VII.', 'كلاود سترايف هو بطل فاينل فانتسي 7 الأصلية.'],
  ['persona5-joker', 'medium', 'What codename does Persona 5’s protagonist use?', 'ما الاسم الحركي الذي يستخدمه بطل بيرسونا 5؟', ['Joker', 'Fox', 'Skull', 'Mona'], ['جوكر', 'فوكس', 'سكَل', 'مونا'], 0, 'The protagonist leads the Phantom Thieves under the codename Joker.', 'يقود البطل لصوص الأشباح تحت الاسم الحركي جوكر.'],
  ['dark-souls-bonfire', 'easy', 'What checkpoint is a familiar safe point in Dark Souls?', 'ما نقطة الحفظ والراحة المعروفة في دارك سولز؟', ['Bonfire', 'Save crystal', 'Warp gate', 'Campfire token'], ['موقد النار', 'بلورة حفظ', 'بوابة انتقال', 'رمز المخيم'], 0, 'Bonfires let players rest, level up, and return after defeat.', 'تتيح مواقد النار الراحة ورفع المستوى والعودة بعد الهزيمة.'],
  ['sekiro-posture', 'hard', 'Which enemy meter is central to Sekiro’s sword duels?', 'أي مقياس لدى الخصم أساسي في مبارزات سيكيرو؟', ['Posture', 'Mana', 'Poise', 'Stamina rank'], ['الوضعية', 'المانا', 'الثبات', 'رتبة التحمل'], 0, 'Breaking posture creates an opening for a decisive deathblow.', 'كسر التوازن يفتح فرصة لتوجيه ضربة حاسمة.'],
  ['godofwar-axe', 'easy', 'What is the name of Kratos’s returning axe in the 2018 God of War?', 'ما اسم فأس كريتوس العائد في غود أوف وور 2018؟', ['Leviathan Axe', 'Blades of Chaos', 'Stormbreaker', 'Frostmourne'], ['فأس ليفياثان', 'شفرات الفوضى', 'ستورم بريكر', 'فروستمورن'], 0, 'The Leviathan Axe can be thrown and magically recalled to Kratos.', 'يمكن رمي فأس ليفياثان واستدعاؤه سحرياً إلى كريتوس.'],
  ['lastofus-ellie', 'medium', 'Who is the teenage companion Joel protects in The Last of Us?', 'من الفتاة المراهقة التي يحميها جويل في ذا لاست أوف أس؟', ['Ellie', 'Aloy', 'Clementine', 'Jesse'], ['إيلي', 'ألوي', 'كليمنتين', 'جيسي'], 0, 'Ellie travels with Joel across a post-apocalyptic United States.', 'تسافر إيلي مع جويل عبر الولايات المتحدة بعد نهاية العالم.'],
  ['uncharted-nathan', 'easy', 'What is the first name of Uncharted’s adventurer Drake?', 'ما الاسم الأول للمغامر دريك في أنشارتد؟', ['Nathan', 'Noah', 'Nate', 'Ethan'], ['ناثان', 'نوح', 'نيت', 'إيثان'], 0, 'Nathan Drake is the treasure-hunting protagonist of Uncharted.', 'ناثان دريك هو بطل أنشارتد الباحث عن الكنوز.'],
  ['assassins-creed-eagle', 'medium', 'What bird is commonly used for reconnaissance in many modern Assassin’s Creed games?', 'أي طائر يُستخدم للاستطلاع في كثير من أجزاء أساسنز كريد الحديثة؟', ['Eagle', 'Raven', 'Owl', 'Falcon'], ['نسر', 'غراب', 'بومة', 'صقر'], 0, 'An eagle companion can reveal locations and mark targets from above.', 'يكشف رفيق النسر المواقع ويحدد الأهداف من السماء.'],
  ['aoe2-ages', 'medium', 'What type of game is Age of Empires II?', 'ما نوع لعبة إيج أوف إمبايرز 2؟', ['Real-time strategy', 'Racing simulator', 'Fighting game', 'Puzzle platformer'], ['استراتيجية آنية', 'محاكاة سباق', 'قتال', 'منصات وألغاز'], 0, 'Players gather resources, build civilizations, and command armies in real time.', 'يجمع اللاعبون الموارد ويبنون الحضارات ويقودون الجيوش في الوقت الفعلي.'],
  ['civ6-settlers', 'medium', 'What do settlers found in Civilization VI?', 'ماذا يؤسس المستوطنون في لعبة سيفيلايزيشن 6؟', ['Cities', 'Castles', 'Guilds', 'Space stations'], ['مدناً', 'قلاعاً', 'نقابات', 'محطات فضائية'], 0, 'Settlers establish cities that expand a civilization across the map.', 'يؤسس المستوطنون مدناً توسع الحضارة عبر الخريطة.'],
  ['starcraft-races', 'medium', 'Which three factions headline StarCraft?', 'ما الفصائل الثلاثة الرئيسية في ستاركرافت؟', ['Terran, Zerg, Protoss', 'Human, Orc, Elf', 'Alliance, Horde, Undead', 'Marine, Scout, Mage'], ['تيران وزيرغ وبروتوس', 'بشر وأورك وإلف', 'التحالف والحشد والأموات', 'جندي وكشاف وساحر'], 0, 'The series is known for its asymmetric Terran, Zerg, and Protoss factions.', 'تشتهر السلسلة بفصائل تيران وزيرغ وبروتوس غير المتكافئة.'],
  ['warcraft-factions', 'medium', 'Which two groups are the central rivals in World of Warcraft?', 'ما المجموعتان المتنافستان الأساسيتان في وورلد أوف ووركرافت؟', ['Alliance and Horde', 'Order and Chaos', 'Empire and Rebels', 'Knights and Dragons'], ['التحالف والحشد', 'النظام والفوضى', 'الإمبراطورية والمتمردون', 'الفرسان والتنانين'], 0, 'The Alliance and Horde are the MMO’s long-running playable factions.', 'التحالف والحشد فصيلان قابلان للعب ويتنافسان منذ سنوات.'],
  ['sims-plumbob', 'easy', 'What green diamond-shaped icon is associated with The Sims?', 'ما الرمز الأخضر الماسي المرتبط بلعبة ذا سيمز؟', ['Plumbob', 'Simstone', 'Life gem', 'Mood shard'], ['بلَمبوب', 'حجر سيم', 'جوهرة الحياة', 'شظية المزاج'], 0, 'The Plumbob appears above Sims and reflects the selected character.', 'يظهر رمز بلَمبوب فوق شخصيات سيمز ويشير إلى الشخصية المحددة.'],
  ['doom-slayer', 'easy', 'What is the player character commonly called in the modern Doom games?', 'ما الاسم الشائع لشخصية اللاعب في أجزاء دووم الحديثة؟', ['Doom Slayer', 'Space Marine', 'Demon Hunter', 'Hellwalker'], ['قاتل دووم', 'جندي الفضاء', 'صائد الشياطين', 'جوّال الجحيم'], 0, 'The Doom Slayer fights demonic forces across the series.', 'يقاتل قاتل دووم قوى الشياطين عبر السلسلة.'],
  ['quake-arena', 'hard', 'Which early 3D shooter series helped popularize arena deathmatch?', 'أي سلسلة تصويب ثلاثية الأبعاد مبكرة ساعدت على نشر قتال الساحة؟', ['Quake', 'Myst', 'SimCity', 'The Sims'], ['كويك', 'ميست', 'سيم سيتي', 'ذا سيمز'], 0, 'Quake’s multiplayer modes became influential in competitive arena shooters.', 'أصبحت أنماط كويك الجماعية مؤثرة في ألعاب التصويب التنافسية.'],
  ['overcooked-kitchen', 'easy', 'What do players coordinate in Overcooked?', 'ما الذي ينسقه اللاعبون في أوفركوكيد؟', ['A chaotic kitchen', 'A racing pit crew', 'A space station', 'A farm'], ['مطبخ فوضوي', 'فريق صيانة سباق', 'محطة فضائية', 'مزرعة'], 0, 'Teams prepare and serve dishes together under time pressure.', 'يحضر الفريق الأطباق ويقدمها معاً تحت ضغط الوقت.'],
  ['amongus-impostor', 'easy', 'What hidden role tries to sabotage the crew in Among Us?', 'ما الدور السري الذي يحاول تخريب الطاقم في أمونغ آس؟', ['Impostor', 'Detective', 'Captain', 'Engineer'], ['المحتال', 'المحقق', 'القبطان', 'المهندس'], 0, 'The Impostor sabotages tasks while crew members try to identify them.', 'يخرب المحتال المهام فيما يحاول أفراد الطاقم كشفه.'],
  ['fallguys-beans', 'easy', 'What do players guide through obstacle courses in Fall Guys?', 'ما الذي يوجهه اللاعبون عبر مسارات العقبات في فول غايز؟', ['Bean-shaped contestants', 'Tiny robots', 'Race cars', 'Toy dinosaurs'], ['متسابقين بشكل حبوب', 'روبوتات صغيرة', 'سيارات سباق', 'ديناصورات لعبة'], 0, 'Fall Guys features colorful bean-like contestants in party rounds.', 'تضم فول غايز متسابقين ملونين يشبهون حبوب الفاصولياء.'],
  ['animal-crossing-tom', 'easy', 'Which tanuki-like character runs a shop and business in Animal Crossing?', 'أي شخصية شبيهة بكلب الراكون تدير المتجر والأعمال في أنيمال كروسينغ؟', ['Tom Nook', 'K.K. Slider', 'Isabelle', 'Blathers'], ['توم نوك', 'كي كي سلايدر', 'إيزابيل', 'بلاذرز'], 0, 'Tom Nook helps players settle in and manages the island’s shop.', 'يساعد توم نوك اللاعبين على الاستقرار ويدير متجر الجزيرة.'],
  ['splatoon-ink', 'easy', 'What do teams primarily use to cover territory in Splatoon?', 'بماذا تغطي الفرق المناطق أساساً في سبلاتون؟', ['Colored ink', 'Painted snow', 'Magic dust', 'Water balloons'], ['حبر ملون', 'ثلج مطلي', 'غبار سحري', 'بالونات ماء'], 0, 'In Turf War, teams spread their color ink across the arena.', 'تنشر الفرق حبرها الملون في الساحة خلال حرب المناطق.'],
  ['mariokart-shell', 'easy', 'Which item is a famous projectile in Mario Kart?', 'أي أداة مقذوفة شهيرة في ماريو كارت؟', ['Koopa Shell', 'Power Star', 'Fire Flower', 'Bob-omb'], ['قوقعة كوبا', 'نجمة القوة', 'زهرة النار', 'قنبلة بوب-أومب'], 0, 'Koopa Shells can be thrown to hit racers ahead or behind.', 'يمكن رمي قواقع كوبا لضرب المتسابقين أمامك أو خلفك.'],
  ['pokemon-go-pokestop', 'easy', 'What real-world location can players visit to collect items in Pokémon GO?', 'ما الموقع الحقيقي الذي يزوره اللاعب لجمع الأدوات في بوكيمون غو؟', ['PokéStop', 'Gymnasium', 'PokéPort', 'Trainer Tower'], ['بوكي ستوب', 'صالة رياضية', 'ميناء بوكيمون', 'برج المدربين'], 0, 'PokéStops are real-world points where players collect items.', 'بوكي ستوب نقاط في العالم الحقيقي يجمع منها اللاعبون الأدوات.'],
  ['dont-starve-charlie', 'hard', 'What is the name of the shadow figure associated with darkness in Don’t Starve?', 'ما اسم شخصية الظل المرتبطة بالظلام في دونت ستارف؟', ['Charlie', 'Maxwell', 'Wendy', 'Wilson'], ['تشارلي', 'ماكسويل', 'ويندي', 'ويلسون'], 0, 'Charlie attacks characters who remain in darkness for too long.', 'تهاجم تشارلي الشخصيات التي تبقى في الظلام وقتاً طويلاً.'],
  ['factorio-belts', 'medium', 'What do players build extensively to automate production in Factorio?', 'ماذا يبني اللاعبون بكثرة لأتمتة الإنتاج في فاكتورو؟', ['Conveyor belts', 'Magic portals', 'Railway stations only', 'Water wheels'], ['سيور ناقلة', 'بوابات سحرية', 'محطات قطار فقط', 'عجلات مائية'], 0, 'Conveyor belts move resources through increasingly complex factories.', 'تنقل السيور الموارد عبر مصانع تزداد تعقيداً.'],
  ['disco-elysium-detective', 'hard', 'What profession does the protagonist have in Disco Elysium?', 'ما مهنة بطل ديسكو إليسيوم؟', ['Detective', 'Bounty hunter', 'Pilot', 'Chef'], ['محقق', 'صائد جوائز', 'طيار', 'طاهٍ'], 0, 'The protagonist is a detective investigating a murder in Revachol.', 'البطل محقق يحقق في جريمة قتل بمدينة ريفاشول.'],
  ['helldivers-democracy', 'medium', 'What ideal do Helldivers 2 soldiers claim to spread across the galaxy?', 'ما الفكرة التي يدّعي جنود هيل دايفرز 2 نشرها في المجرة؟', ['Managed democracy', 'Perfect harmony', 'Free trade', 'Universal peace'], ['الديمقراطية المُدارة', 'الانسجام الكامل', 'التجارة الحرة', 'السلام الشامل'], 0, 'The game’s satire centers on spreading “managed democracy” for Super Earth.', 'تدور سخرية اللعبة حول نشر «الديمقراطية المُدارة» لصالح سوبر إيرث.'],
  ['destiny-ghost', 'medium', 'What small companion can revive a Guardian in Destiny?', 'ما الرفيق الصغير الذي يستطيع إحياء الحارس في ديستني؟', ['Ghost', 'Drone', 'Sprite', 'Echo'], ['الشبح', 'درون', 'جني', 'صدى'], 0, 'A Ghost is a companion that can revive its Guardian and provide support.', 'الشبح رفيق يستطيع إحياء حارسه وتقديم الدعم.'],
  ['warframe-frames', 'medium', 'What are the biomechanical suits controlled by players in Warframe called?', 'ما اسم البدلات الحيوية التي يتحكم بها اللاعبون في وورفريم؟', ['Warframes', 'Exosuits', 'Guardians', 'Shells'], ['وورفريمز', 'بدلات خارجية', 'حراس', 'أصداف'], 0, 'Each Warframe has distinct abilities and a different combat style.', 'لكل وورفريم قدرات مميزة وأسلوب قتال مختلف.'],
  ['wow-azeroth', 'easy', 'What is the name of World of Warcraft’s fantasy world?', 'ما اسم عالم الفانتازيا في وورلد أوف ووركرافت؟', ['Azeroth', 'Tamriel', 'Thedas', 'Runeterra'], ['أزيروث', 'تامريل', 'ثيداس', 'رونتيرا'], 0, 'Azeroth is the central world explored throughout World of Warcraft.', 'أزيروث العالم الأساسي الذي تستكشفه وورلد أوف ووركرافت.'],
  ['runescape-gielinor', 'medium', 'What is the world of RuneScape called?', 'ما اسم عالم لعبة رونسكيب؟', ['Gielinor', 'Azeroth', 'Mundus', 'Norrath'], ['غيلينور', 'أزيروث', 'موندوس', 'نوراث'], 0, 'Gielinor is RuneScape’s fantasy setting, divided into many regions.', 'غيلينور عالم رونسكيب الخيالي المقسم إلى مناطق عديدة.'],
];

export const CURATED_QUESTIONS: TriviaQuestion[] = curatedSeeds.map((seed) => ({
  id: seed[0],
  difficulty: seed[1],
  question_en: seed[2],
  question_ar: seed[3],
  options_en: seed[4],
  options_ar: seed[5],
  correct_index: seed[6],
  explanation_en: seed[7],
  explanation_ar: seed[8],
}));

const EPOCH_DATE = '2026-12-21';
const TOTAL_QUESTIONS = 5;
const PASS_THRESHOLD = 3;
const TOKEN_VERSION = 1;
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const COMPLETION_TTL_SECONDS = 48 * 60 * 60;
const OPENTDB_TIMEOUT_MS = 3500;
const GEMINI_TIMEOUT_MS = 5000;
const SUPABASE_TIMEOUT_MS = 3000;
const AUTH_TIMEOUT_MS = 4000;
const OPENTDB_URL = 'https://opentdb.com/api.php?amount=5&category=15&type=multiple&encode=base64';
const DAILY_CACHE_CONTROL = 'public, s-maxage=300, stale-while-revalidate=1800';
const dailyMemoryCache = new Map<string, DailyTriviaSet>();

function getServerEnv(name: string): string | undefined {
  const runtime = globalThis as typeof globalThis & { process?: { env?: Record<string, string | undefined> } };
  return runtime.process?.env?.[name];
}

function signingSecret(): string | null {
  return getServerEnv('DAILY_TRIVIA_SECRET')?.trim() || getServerEnv('DAILY_GUESS_SECRET')?.trim() || null;
}

function signingError(): string {
  return 'DAILY_TRIVIA_SECRET or DAILY_GUESS_SECRET is not configured on the server.';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function queryValue(request: DailyTriviaRequest, key: string): string | undefined {
  const value = request.query?.[key];
  return Array.isArray(value) ? value[0] : value;
}

function parseBody(value: unknown): Record<string, unknown> | null {
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return isRecord(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return isRecord(value) ? value : null;
}

function parseDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value ? value : null;
}

function getUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isFutureDate(date: string, today = getUtcDate()): boolean {
  return date > today;
}

export function getPuzzleNumber(date: string): number {
  const days = Math.floor((Date.parse(`${date}T00:00:00.000Z`) - Date.parse(`${EPOCH_DATE}T00:00:00.000Z`)) / 86_400_000);
  return Math.max(days + 1, 1);
}

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seedText: string): () => number {
  let seed = hashSeed(seedText);
  return () => {
    seed += 0x6d2b79f5;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const result = [...items];
  const random = seededRandom(seed);
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export function selectCuratedQuestions(date: string): TriviaQuestion[] {
  return seededShuffle(CURATED_QUESTIONS, `${date}:playforge-curated`).slice(0, TOTAL_QUESTIONS).map((question) => {
    const optionOrder = seededShuffle([0, 1, 2, 3], `${date}:curated-options:${question.id}`);
    return {
      ...question,
      options_en: optionOrder.map((index) => question.options_en[index]) as TriviaQuestion['options_en'],
      options_ar: optionOrder.map((index) => question.options_ar![index]) as TriviaQuestion['options_ar'],
      correct_index: optionOrder.indexOf(question.correct_index),
    };
  });
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(value: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid base64url');
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function hmacSignature(payload: string, secret: string): Uint8Array {
  return new Uint8Array(createHmac('sha256', secret).update(payload).digest());
}

function signPayload(value: unknown): string {
  const secret = signingSecret();
  if (!secret) throw new Error(signingError());
  const payload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(value)));
  return `${payload}.${bytesToBase64Url(hmacSignature(payload, secret))}`;
}

function verifySignedPayload(value: unknown): Record<string, unknown> | null {
  const secret = signingSecret();
  if (!secret || typeof value !== 'string' || value.length > 8192) return null;
  const [payload, signature, extra] = value.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  try {
    const expected = hmacSignature(payload, secret);
    const provided = base64UrlToBytes(signature);
    if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return null;
    const decoded: unknown = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload)));
    return isRecord(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

function createSessionToken(date: string, answered: AnsweredQuestion[]): string {
  const payload: SessionTokenPayload = {
    version: TOKEN_VERSION,
    date,
    puzzleNumber: getPuzzleNumber(date),
    answered,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  return signPayload(payload);
}

function verifySessionToken(value: unknown, date: string): SessionTokenPayload | null {
  const parsed = verifySignedPayload(value);
  if (!parsed || parsed.version !== TOKEN_VERSION || parsed.date !== date
    || parsed.puzzleNumber !== getPuzzleNumber(date)
    || !Number.isSafeInteger(parsed.exp) || (parsed.exp as number) <= Math.floor(Date.now() / 1000)
    || !Array.isArray(parsed.answered) || parsed.answered.length > TOTAL_QUESTIONS) return null;
  const answered: AnsweredQuestion[] = [];
  for (let index = 0; index < parsed.answered.length; index += 1) {
    const entry: unknown = parsed.answered[index];
    if (!isRecord(entry) || entry.qIndex !== index
      || !Number.isInteger(entry.selectedIndex) || (entry.selectedIndex as number) < 0 || (entry.selectedIndex as number) > 3
      || typeof entry.correct !== 'boolean') return null;
    answered.push({ qIndex: index, selectedIndex: entry.selectedIndex as number, correct: entry.correct });
  }
  return {
    version: TOKEN_VERSION,
    date,
    puzzleNumber: getPuzzleNumber(date),
    answered,
    exp: parsed.exp as number,
  };
}

function createCompletionToken(date: string, resultsPattern: boolean[]): string {
  const correctCount = resultsPattern.filter(Boolean).length;
  const payload: CompletionTokenPayload = {
    version: TOKEN_VERSION,
    date,
    puzzleNumber: getPuzzleNumber(date),
    won: correctCount >= PASS_THRESHOLD,
    correctCount,
    maxAttempts: TOTAL_QUESTIONS,
    resultsPattern,
    exp: Math.floor(Date.now() / 1000) + COMPLETION_TTL_SECONDS,
  };
  return signPayload(payload);
}

function verifyCompletionToken(value: unknown): CompletionTokenPayload | null {
  const parsed = verifySignedPayload(value);
  if (!parsed || parsed.version !== TOKEN_VERSION || typeof parsed.date !== 'string'
    || parseDate(parsed.date) !== parsed.date || parsed.puzzleNumber !== getPuzzleNumber(parsed.date)
    || !Number.isSafeInteger(parsed.exp) || (parsed.exp as number) <= Math.floor(Date.now() / 1000)
    || !Number.isInteger(parsed.correctCount) || (parsed.correctCount as number) < 0 || (parsed.correctCount as number) > TOTAL_QUESTIONS
    || parsed.maxAttempts !== TOTAL_QUESTIONS || typeof parsed.won !== 'boolean'
    || parsed.won !== ((parsed.correctCount as number) >= PASS_THRESHOLD)
    || !Array.isArray(parsed.resultsPattern) || parsed.resultsPattern.length !== TOTAL_QUESTIONS
    || parsed.resultsPattern.some((result) => typeof result !== 'boolean')
    || parsed.resultsPattern.filter(Boolean).length !== parsed.correctCount) return null;
  return parsed as unknown as CompletionTokenPayload;
}

function getBearerToken(request: DailyTriviaRequest): string | null {
  const authorization = Object.entries(request.headers ?? {}).find(([name]) => name.toLowerCase() === 'authorization')?.[1];
  const value = Array.isArray(authorization) ? authorization[0] : authorization;
  return typeof value === 'string' ? /^Bearer\s+([^\s]+)$/i.exec(value.trim())?.[1] ?? null : null;
}

function getSupabaseConfig(): { url: string; serviceRoleKey: string } | null {
  const url = (getServerEnv('SUPABASE_URL') || getServerEnv('VITE_SUPABASE_URL') || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = (getServerEnv('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  return url && serviceRoleKey ? { url, serviceRoleKey } : null;
}

async function fetchJsonWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<{ ok: boolean; status: number; data: unknown }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const data: unknown = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, data };
  } finally {
    clearTimeout(timeout);
  }
}

function isDifficulty(value: unknown): value is Difficulty {
  return value === 'easy' || value === 'medium' || value === 'hard';
}

function isStringTuple(value: unknown): value is [string, string, string, string] {
  return Array.isArray(value) && value.length === 4 && value.every((part) => typeof part === 'string' && part.length > 0 && part.length <= 500);
}

function isTriviaQuestion(value: unknown): value is TriviaQuestion {
  return isRecord(value)
    && typeof value.id === 'string' && value.id.length > 0 && value.id.length <= 100
    && isDifficulty(value.difficulty)
    && typeof value.question_en === 'string' && value.question_en.length > 0 && value.question_en.length <= 1000
    && (value.question_ar === null || (typeof value.question_ar === 'string' && value.question_ar.length <= 1000))
    && isStringTuple(value.options_en)
    && (value.options_ar === null || isStringTuple(value.options_ar))
    && Number.isInteger(value.correct_index) && (value.correct_index as number) >= 0 && (value.correct_index as number) <= 3
    && typeof value.explanation_en === 'string' && value.explanation_en.length <= 1000
    && (value.explanation_ar === null || (typeof value.explanation_ar === 'string' && value.explanation_ar.length <= 1000));
}

function normalizeDailySet(value: unknown, date: string): DailyTriviaSet | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!isRecord(candidate) || candidate.puzzle_date !== date
    || candidate.puzzle_number !== getPuzzleNumber(date)
    || (candidate.source !== 'opentdb' && candidate.source !== 'curated')
    || !Array.isArray(candidate.questions) || candidate.questions.length !== TOTAL_QUESTIONS
    || !candidate.questions.every(isTriviaQuestion)) return null;
  return {
    puzzle_date: date,
    puzzle_number: getPuzzleNumber(date),
    source: candidate.source,
    questions: candidate.questions as TriviaQuestion[],
  };
}

function getMemorySet(date: string): DailyTriviaSet | null {
  const cached = dailyMemoryCache.get(date);
  if (!cached) return null;
  dailyMemoryCache.delete(date);
  dailyMemoryCache.set(date, cached);
  return cached;
}

function setMemorySet(set: DailyTriviaSet): void {
  dailyMemoryCache.delete(set.puzzle_date);
  dailyMemoryCache.set(set.puzzle_date, set);
  while (dailyMemoryCache.size > 14) {
    const oldest = dailyMemoryCache.keys().next().value as string | undefined;
    if (!oldest) break;
    dailyMemoryCache.delete(oldest);
  }
}

export function clearDailyTriviaMemoryCache(): void {
  dailyMemoryCache.clear();
}

async function readPersistedSet(date: string, config: { url: string; serviceRoleKey: string }): Promise<DailyTriviaSet | null> {
  const url = `${config.url}/rest/v1/daily_trivia_sets?puzzle_date=eq.${encodeURIComponent(date)}&select=puzzle_date,puzzle_number,source,questions`;
  try {
    const response = await fetchJsonWithTimeout(url, {
      headers: {
        apikey: config.serviceRoleKey,
        Authorization: `Bearer ${config.serviceRoleKey}`,
        Accept: 'application/json',
      },
    }, SUPABASE_TIMEOUT_MS);
    return response.ok ? normalizeDailySet(response.data, date) : null;
  } catch {
    return null;
  }
}

function decodeBase64Text(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 12000 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) return null;
  try {
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim();
  } catch {
    return null;
  }
}

function decodeHtmlEntities(value: string): string {
  return value.replace(/&(?:amp|quot|apos|#039|lt|gt);|&#(?:x[\da-f]{1,6}|\d{1,7});/gi, (entity) => {
    const named: Record<string, string> = { '&amp;': '&', '&quot;': '"', '&apos;': "'", '&#039;': "'", '&lt;': '<', '&gt;': '>' };
    const lower = entity.toLowerCase();
    if (named[lower]) return named[lower];
    const numeric = /^&#(x[\da-f]+|\d+);$/i.exec(entity);
    if (!numeric) return entity;
    const code = numeric[1].toLowerCase().startsWith('x') ? Number.parseInt(numeric[1].slice(1), 16) : Number.parseInt(numeric[1], 10);
    try {
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    } catch {
      return entity;
    }
  });
}

function decodeOpenTriviaQuestion(value: unknown, date: string, index: number): TriviaQuestion | null {
  if (!isRecord(value)) return null;
  const category = decodeBase64Text(value.category);
  const question = decodeBase64Text(value.question);
  const correctAnswer = decodeBase64Text(value.correct_answer);
  const incorrect = Array.isArray(value.incorrect_answers) ? value.incorrect_answers.map(decodeBase64Text) : [];
  if (!category || !question || !correctAnswer || incorrect.length !== 3 || incorrect.some((answer) => !answer)) return null;
  const choices = [correctAnswer, ...(incorrect as string[])].map(decodeHtmlEntities);
  if (new Set(choices.map((choice) => choice.toLocaleLowerCase())).size !== 4) return null;
  const shuffled = seededShuffle(choices, `${date}:opentdb:${index}`) as [string, string, string, string];
  const correctIndex = shuffled.indexOf(decodeHtmlEntities(correctAnswer));
  const rawDifficulty = value.difficulty;
  const difficulty: Difficulty = isDifficulty(rawDifficulty) ? rawDifficulty : 'medium';
  const cleanQuestion = decodeHtmlEntities(question);
  return {
    id: `opentdb-${date}-${index + 1}`,
    difficulty,
    question_en: cleanQuestion,
    question_ar: null,
    options_en: shuffled,
    options_ar: null,
    correct_index: correctIndex,
    explanation_en: `The correct answer is ${shuffled[correctIndex]}.`,
    explanation_ar: null,
  };
}

async function fetchOpenTriviaSet(date: string): Promise<TriviaQuestion[] | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), OPENTDB_TIMEOUT_MS);
  try {
    const response = await fetch(OPENTDB_URL, { signal: controller.signal, redirect: 'error', headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    if (!isRecord(payload) || payload.response_code !== 0 || !Array.isArray(payload.results) || payload.results.length < TOTAL_QUESTIONS) return null;
    const questions = payload.results.slice(0, TOTAL_QUESTIONS).map((question, index) => decodeOpenTriviaQuestion(question, date, index));
    if (questions.some((question) => question === null)) return null;
    const completed = questions as TriviaQuestion[];
    await translateOpenTriviaQuestions(completed);
    return completed;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function parseGeminiJson(value: unknown): unknown {
  if (!isRecord(value) || !Array.isArray(value.candidates)) return null;
  const candidate = value.candidates[0];
  if (!isRecord(candidate) || !isRecord(candidate.content) || !Array.isArray(candidate.content.parts)) return null;
  const text = candidate.content.parts.map((part) => isRecord(part) && typeof part.text === 'string' ? part.text : '').join('').trim();
  if (!text || text.length > 30000) return null;
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')) as unknown;
  } catch {
    return null;
  }
}

async function translateOpenTriviaQuestions(questions: TriviaQuestion[]): Promise<void> {
  const apiKey = getServerEnv('GEMINI_API_KEY')?.trim();
  if (!apiKey) return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);
  try {
    const model = getServerEnv('GEMINI_MODEL')?.trim() || 'gemini-2.5-flash';
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'Translate gaming trivia into clear, natural Modern Standard Arabic. Preserve factual meaning and game names. Return only JSON: an array of exactly 5 objects, each with question_ar, options_ar (exactly 4 strings in the same order), and explanation_ar (one concise factual sentence). Do not alter the English or answer ordering.' }] },
        contents: [{
          role: 'user',
          parts: [{
            text: JSON.stringify(questions.map((question) => ({
              question_en: question.question_en,
              options_en: question.options_en,
              explanation_en: question.explanation_en,
            }))),
          }],
        }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
      }),
    });
    if (!response.ok) return;
    const translated = parseGeminiJson(await response.json());
    if (!Array.isArray(translated) || translated.length !== TOTAL_QUESTIONS) return;
    const normalized = translated.map((item) => {
      if (!isRecord(item) || typeof item.question_ar !== 'string' || item.question_ar.length < 1 || item.question_ar.length > 1000
        || !Array.isArray(item.options_ar) || item.options_ar.length !== 4
        || item.options_ar.some((option) => typeof option !== 'string' || !option || option.length > 500)
        || typeof item.explanation_ar !== 'string' || item.explanation_ar.length > 1000) return null;
      return { question_ar: item.question_ar, options_ar: item.options_ar as [string, string, string, string], explanation_ar: item.explanation_ar };
    });
    if (normalized.some((item) => item === null)) return;
    questions.forEach((question, index) => {
      const translation = normalized[index]!;
      question.question_ar = translation.question_ar;
      question.options_ar = translation.options_ar;
      question.explanation_ar = translation.explanation_ar;
    });
  } catch {
    // Translation is optional; the English question remains valid and is labeled in the UI.
  } finally {
    clearTimeout(timeout);
  }
}

async function persistDailySet(set: DailyTriviaSet, config: { url: string; serviceRoleKey: string }): Promise<DailyTriviaSet | null> {
  const insertUrl = `${config.url}/rest/v1/daily_trivia_sets?on_conflict=puzzle_date`;
  try {
    await fetchJsonWithTimeout(insertUrl, {
      method: 'POST',
      headers: {
        apikey: config.serviceRoleKey,
        Authorization: `Bearer ${config.serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=ignore-duplicates,return=minimal',
      },
      body: JSON.stringify(set),
    }, SUPABASE_TIMEOUT_MS);
  } catch {
    return null;
  }
  return readPersistedSet(set.puzzle_date, config);
}

async function resolveDailySet(date: string): Promise<DailyTriviaSet> {
  const warm = getMemorySet(date);
  if (warm) return warm;
  const config = getSupabaseConfig();
  if (config) {
    const persisted = await readPersistedSet(date, config);
    if (persisted) {
      setMemorySet(persisted);
      return persisted;
    }
  }

  const openTriviaQuestions = await fetchOpenTriviaSet(date);
  let generated: DailyTriviaSet = {
    puzzle_date: date,
    puzzle_number: getPuzzleNumber(date),
    source: openTriviaQuestions ? 'opentdb' : 'curated',
    questions: openTriviaQuestions ?? selectCuratedQuestions(date),
  };

  if (config) {
    const persisted = await persistDailySet(generated, config);
    if (persisted) generated = persisted;
    else {
      // Avoid different server instances serving different random upstream questions if persistence fails.
      generated = {
        puzzle_date: date,
        puzzle_number: getPuzzleNumber(date),
        source: 'curated',
        questions: selectCuratedQuestions(date),
      };
    }
  } else {
    generated = {
      puzzle_date: date,
      puzzle_number: getPuzzleNumber(date),
      source: 'curated',
      questions: selectCuratedQuestions(date),
    };
  }
  setMemorySet(generated);
  return generated;
}

type AuthVerification = { userId: string } | { error: 'AUTH_REQUIRED' | 'RESULT_RECORDING_UNAVAILABLE' };

async function verifyAccessToken(accessToken: string): Promise<AuthVerification> {
  const config = getSupabaseConfig();
  if (!config) return { error: 'RESULT_RECORDING_UNAVAILABLE' };
  try {
    const response = await fetchJsonWithTimeout(`${config.url}/auth/v1/user`, {
      headers: { apikey: config.serviceRoleKey, Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
    }, AUTH_TIMEOUT_MS);
    return response.ok && isRecord(response.data) && typeof response.data.id === 'string'
      ? { userId: response.data.id }
      : { error: 'AUTH_REQUIRED' };
  } catch {
    return { error: 'RESULT_RECORDING_UNAVAILABLE' };
  }
}

async function recordTriviaCompletion(userId: string, completion: CompletionTokenPayload): Promise<Record<string, unknown>> {
  const config = getSupabaseConfig();
  if (!config) throw new Error('RESULT_RECORDING_UNAVAILABLE');
  const response = await fetchJsonWithTimeout(`${config.url}/rest/v1/rpc/record_daily_challenge_result_for_user`, {
    method: 'POST',
    headers: {
      apikey: config.serviceRoleKey,
      Authorization: `Bearer ${config.serviceRoleKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      p_user_id: userId,
      p_challenge_type: 'daily_trivia',
      p_puzzle_date: completion.date,
      p_puzzle_number: completion.puzzleNumber,
      p_won: completion.won,
      p_attempts_used: TOTAL_QUESTIONS,
      p_max_attempts: TOTAL_QUESTIONS,
      p_result_summary: { correct_count: completion.correctCount, results_pattern: completion.resultsPattern },
    }),
  }, AUTH_TIMEOUT_MS);
  if (!response.ok || !isRecord(response.data)) throw new Error('RESULT_RECORDING_UNAVAILABLE');
  return response.data;
}

function sendJson(response: DailyTriviaResponse, status: number, body: unknown): void {
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.status(status).json(body);
}

async function handleGet(request: DailyTriviaRequest, response: DailyTriviaResponse): Promise<void> {
  const date = parseDate(queryValue(request, 'date') ?? getUtcDate());
  if (!date) {
    sendJson(response, 400, { error: 'INVALID_DATE' });
    return;
  }
  if (isFutureDate(date)) {
    sendJson(response, 400, { error: 'FUTURE_DATE_NOT_ALLOWED' });
    return;
  }
  const dailySet = await resolveDailySet(date);
  const sessionToken = createSessionToken(date, []);
  response.setHeader('Cache-Control', DAILY_CACHE_CONTROL);
  sendJson(response, 200, {
    puzzleNumber: dailySet.puzzle_number,
    date,
    totalQuestions: TOTAL_QUESTIONS,
    passThreshold: PASS_THRESHOLD,
    source: dailySet.source,
    nextResetUtc: `${new Date(Date.parse(`${date}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10)}T00:00:00.000Z`,
    sessionToken,
    questions: dailySet.questions.map((question, index) => ({
      index,
      difficulty: question.difficulty,
      question_en: question.question_en,
      question_ar: question.question_ar,
      options_en: question.options_en,
      options_ar: question.options_ar,
    })),
  });
}

async function handleClaim(request: DailyTriviaRequest, response: DailyTriviaResponse, body: Record<string, unknown>): Promise<void> {
  const accessToken = getBearerToken(request);
  if (!accessToken) {
    sendJson(response, 401, { error: 'AUTH_REQUIRED' });
    return;
  }
  const completion = verifyCompletionToken(body.completionToken);
  if (!completion || isFutureDate(completion.date)) {
    sendJson(response, 400, { error: 'INVALID_COMPLETION_TOKEN' });
    return;
  }
  const verification = await verifyAccessToken(accessToken);
  if ('error' in verification) {
    sendJson(response, verification.error === 'AUTH_REQUIRED' ? 401 : 503, { error: verification.error });
    return;
  }
  try {
    const recordedProfile = await recordTriviaCompletion(verification.userId, completion);
    sendJson(response, 200, { recordedProfile });
  } catch {
    sendJson(response, 503, { error: 'RESULT_RECORDING_UNAVAILABLE' });
  }
}

async function handleAnswer(request: DailyTriviaRequest, response: DailyTriviaResponse, body: Record<string, unknown>): Promise<void> {
  const date = parseDate(typeof body.date === 'string' ? body.date : getUtcDate());
  if (!date) {
    sendJson(response, 400, { error: 'INVALID_DATE' });
    return;
  }
  if (isFutureDate(date)) {
    sendJson(response, 400, { error: 'FUTURE_DATE_NOT_ALLOWED' });
    return;
  }
  if (!Number.isInteger(body.questionIndex) || (body.questionIndex as number) < 0 || (body.questionIndex as number) >= TOTAL_QUESTIONS
    || !Number.isInteger(body.selectedIndex) || (body.selectedIndex as number) < 0 || (body.selectedIndex as number) > 3) {
    sendJson(response, 400, { error: 'INVALID_ANSWER' });
    return;
  }

  const dailySet = await resolveDailySet(date);
  const state = body.sessionToken === undefined
    ? { version: TOKEN_VERSION as 1, date, puzzleNumber: getPuzzleNumber(date), answered: [] as AnsweredQuestion[], exp: 0 }
    : verifySessionToken(body.sessionToken, date);
  if (!state) {
    sendJson(response, 400, { error: 'INVALID_SESSION_TOKEN' });
    return;
  }
  const questionIndex = body.questionIndex as number;
  const selectedIndex = body.selectedIndex as number;
  if (questionIndex !== state.answered.length) {
    sendJson(response, 400, { error: state.answered.length >= TOTAL_QUESTIONS ? 'QUIZ_FINISHED' : 'ANSWERS_MUST_BE_SEQUENTIAL' });
    return;
  }

  const question = dailySet.questions[questionIndex];
  const correct = selectedIndex === question.correct_index;
  const answered = [...state.answered, { qIndex: questionIndex, selectedIndex, correct }];
  const correctCount = answered.filter((entry) => entry.correct).length;
  const finished = answered.length === TOTAL_QUESTIONS;
  const updatedSessionToken = createSessionToken(date, answered);
  const result: Record<string, unknown> = {
    questionIndex,
    selectedIndex,
    correct,
    correctIndex: question.correct_index,
    explanation_en: question.explanation_en,
    explanation_ar: question.explanation_ar,
    updatedSessionToken,
    answeredCount: answered.length,
    correctCount,
    finished,
  };

  if (finished) {
    const resultsPattern = answered.map((entry) => entry.correct);
    const completionToken = createCompletionToken(date, resultsPattern);
    const completion = verifyCompletionToken(completionToken)!;
    result.won = completion.won;
    result.completionToken = completionToken;
    result.results = resultsPattern;
    const accessToken = getBearerToken(request);
    if (accessToken) {
      const verification = await verifyAccessToken(accessToken);
      if ('error' in verification) {
        result.recordingError = verification.error;
      } else {
        try {
          result.recordedProfile = await recordTriviaCompletion(verification.userId, completion);
        } catch {
          result.recordingError = 'RESULT_RECORDING_UNAVAILABLE';
        }
      }
    }
  }
  response.setHeader('Cache-Control', 'no-store');
  sendJson(response, 200, result);
}

export default async function handler(request: DailyTriviaRequest, response: DailyTriviaResponse): Promise<void> {
  if (!signingSecret()) {
    sendJson(response, 500, { error: signingError() });
    return;
  }
  try {
    const method = (request.method ?? 'GET').toUpperCase();
    if (method === 'GET') {
      await handleGet(request, response);
      return;
    }
    if (method === 'POST') {
      const body = parseBody(request.body);
      if (!body) {
        sendJson(response, 400, { error: 'INVALID_REQUEST' });
        return;
      }
      if (body.action === 'claim') {
        await handleClaim(request, response, body);
        return;
      }
      if (body.action !== 'answer') {
        sendJson(response, 400, { error: 'INVALID_ACTION' });
        return;
      }
      await handleAnswer(request, response, body);
      return;
    }
    response.setHeader('Allow', 'GET, POST');
    sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
  } catch {
    sendJson(response, 500, { error: 'DAILY_TRIVIA_UNAVAILABLE' });
  }
}