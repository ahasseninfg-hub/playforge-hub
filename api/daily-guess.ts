// @ts-expect-error Node's crypto builtin is available in Vercel's server runtime; this client project omits @types/node.
import { createHmac, timingSafeEqual } from 'node:crypto';

interface DailyGuessRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface DailyGuessResponse {
  setHeader(name: string, value: string): void;
  status(code: number): DailyGuessResponse;
  json(body: unknown): void;
  send(body: Uint8Array): void;
}

type YearComparison = 'exact' | 'higher' | 'lower';
type MatchComparison = 'exact' | 'partial' | 'miss';

export interface DailyGuessGame {
  id: string;
  title: string;
  titleAr: string;
  aliases: string[];
  year: number;
  genres_en: string[];
  genres_ar: string[];
  platforms: string[];
  studio: string;
  clue1_en: string;
  clue1_ar: string;
  clue2_en: string;
  clue2_ar: string;
  clue3_en: string;
  clue3_ar: string;
  steamAppId?: number;
  pcCatalogSlug?: string;
}

export interface DailyGuessComparison {
  year: YearComparison;
  genre: MatchComparison;
  platform: MatchComparison;
  studio: 'exact' | 'miss';
}

interface GameSeed {
  id: string;
  title: string;
  titleAr: string;
  year: number;
  genresEn: string;
  genresAr: string;
  platforms: string[];
  studio: string;
  clues: [string, string, string, string, string, string];
  steamAppId?: number;
  aliases?: string[];
  pcCatalogSlug?: string;
}

function makeGame(seed: GameSeed): DailyGuessGame {
  return {
    id: seed.id,
    title: seed.title,
    titleAr: seed.titleAr,
    aliases: seed.aliases ?? [],
    year: seed.year,
    genres_en: seed.genresEn.split('|'),
    genres_ar: seed.genresAr.split('|'),
    platforms: seed.platforms,
    studio: seed.studio,
    clue1_en: seed.clues[0],
    clue1_ar: seed.clues[1],
    clue2_en: seed.clues[2],
    clue2_ar: seed.clues[3],
    clue3_en: seed.clues[4],
    clue3_ar: seed.clues[5],
    steamAppId: seed.steamAppId,
    pcCatalogSlug: seed.pcCatalogSlug,
  };
}

const seeds: GameSeed[] = [
  { id: 'minecraft', title: 'Minecraft', titleAr: 'ماينكرافت', aliases: ['Mine Craft', 'ماين كرافت'], year: 2011, genresEn: 'Sandbox|Survival', genresAr: 'عالم مفتوح|بقاء', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'], studio: 'Mojang Studios', clues: ['A world made of blocks invites you to build almost anything.', 'عالم من المكعبات يدعوك لبناء أي شيء تقريباً.', 'A rare underground material can power a portal to a fiery dimension.', 'مادة نادرة تحت الأرض تفتح بوابة إلى بُعد ناري.', 'A green, silent visitor is famous for arriving with a hiss.', 'زائر أخضر صامت يشتهر بقدومه مصحوباً بفحيح.'] },
  { id: 'grand-theft-auto-v', title: 'Grand Theft Auto V', titleAr: 'جراند ثفت أوتو 5', aliases: ['GTA V', 'GTA 5', 'Grand Theft Auto 5'], year: 2013, genresEn: 'Action|Open World', genresAr: 'أكشن|عالم مفتوح', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Rockstar North', clues: ['Three very different criminals share one sprawling West Coast city.', 'ثلاثة مجرمين مختلفين يتشاركون مدينة مترامية على الساحل الغربي.', 'Players can switch between protagonists during missions and free roam.', 'يمكن التبديل بين الأبطال أثناء المهمات والتجوال الحر.', 'A fictional city inspired by Los Angeles is its defining playground.', 'مدينة خيالية مستوحاة من لوس أنجلوس هي ساحة اللعب الأبرز.'], steamAppId: 271590 },
  { id: 'red-dead-redemption-2', title: 'Red Dead Redemption 2', titleAr: 'ريد ديد ريدمبشن 2', aliases: ['RDR2', 'Red Dead 2'], year: 2018, genresEn: 'Action|Western', genresAr: 'أكشن|ويسترن', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Rockstar Games', clues: ['An outlaw gang struggles to survive as the frontier era fades.', 'عصابة خارجة عن القانون تحاول النجاة مع أفول عصر الغرب.', 'A wanted system reacts to witnesses, bounties, and the law.', 'نظام المطاردة يتفاعل مع الشهود والمكافآت ورجال القانون.', 'A loyal horse and a camp full of companions make the journey personal.', 'حصان وفيّ ومخيم مليء بالرفاق يجعلان الرحلة شخصية.'], steamAppId: 1174180 },
  { id: 'elden-ring', title: 'Elden Ring', titleAr: 'إلدن رينغ', aliases: ['Eldenring'], year: 2022, genresEn: 'Action RPG|Dark Fantasy', genresAr: 'أكشن تقمص أدوار|فانتازيا مظلمة', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'FromSoftware', clues: ['A shattered golden order leaves a vast realm without a ruler.', 'نظام ذهبي محطم يترك مملكة شاسعة بلا حاكم.', 'A spectral steed helps its rider explore a dangerous open world.', 'جواد طيفي يساعد فارسه على استكشاف عالم مفتوح خطير.', 'A mysterious ring is broken into shards carried by demigods.', 'خاتم غامض تحطم إلى شظايا يحملها أنصاف الآلهة.'], steamAppId: 1245620 },
  { id: 'the-witcher-3', title: 'The Witcher 3: Wild Hunt', titleAr: 'ذا ويتشر 3: وايلد هانت', aliases: ['The Witcher 3', 'Witcher 3', 'Wild Hunt'], year: 2015, genresEn: 'RPG|Dark Fantasy', genresAr: 'تقمص أدوار|فانتازيا مظلمة', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'CD Projekt Red', clues: ['A monster hunter searches a war-torn continent for his adopted child.', 'صياد وحوش يبحث في قارة مزقتها الحرب عن طفلته بالتبني.', 'Two swords are carried: one for people and one for creatures.', 'يحمل سيفين: أحدهما للبشر والآخر للمخلوقات.', 'A silver-haired professional often accepts contracts on a notice board.', 'محترف ذو شعر فضي يقبل غالباً العقود من لوحة إعلانات.'], steamAppId: 292030 },
  { id: 'cyberpunk-2077', title: 'Cyberpunk 2077', titleAr: 'سايبربنك 2077', aliases: ['Cyberpunk'], year: 2020, genresEn: 'RPG|Sci-Fi', genresAr: 'تقمص أدوار|خيال علمي', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'CD Projekt Red', clues: ['A mercenary chases immortality in a neon-soaked megacity.', 'مرتزق يطارد الخلود في مدينة ضخمة يغمرها النيون.', 'A digital engram of a legendary rocker shares the protagonist’s mind.', 'نسخة رقمية لموسيقي أسطوري تشارك البطل عقله.', 'Night City is the setting, and chrome upgrades are everywhere.', 'مدينة الليل هي المكان، والتعديلات المعدنية في كل مكان.'], steamAppId: 1091500 },
  { id: 'overwatch-2', title: 'Overwatch 2', titleAr: 'أوفر واتش 2', aliases: ['Overwatch', 'OW2'], year: 2022, genresEn: 'Hero Shooter|Team Action', genresAr: 'تصويب بالأبطال|أكشن جماعي', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Blizzard Entertainment', clues: ['Teams of colorful heroes compete around payloads and objectives.', 'فرق من الأبطال الملونين تتنافس حول الحمولة والأهداف.', 'Each character has a distinct role and a signature ultimate ability.', 'لكل شخصية دور مميز وقدرة نهائية خاصة.', 'A time-jumping British pilot is one of its best-known faces.', 'طيارة بريطانية تقفز عبر الزمن من أشهر شخصياته.'], steamAppId: 2357570 },
  { id: 'valorant', title: 'Valorant', titleAr: 'فالورانت', aliases: ['VALORANT'], year: 2020, genresEn: 'Tactical Shooter|Hero Shooter', genresAr: 'تصويب تكتيكي|تصويب بالأبطال', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Riot Games', clues: ['Attackers and defenders contest sites in precise round-based matches.', 'يتنافس المهاجمون والمدافعون على المواقع في جولات دقيقة.', 'Agents combine gunplay with signature abilities and an ultimate.', 'يمزج العملاء بين التصويب وقدرات خاصة وقدرة نهائية.', 'A small robotic scout and a healing archer are among its agents.', 'كشاف آلي صغير ورامية سهام معالجة من بين عملائه.'] },
  { id: 'counter-strike-2', title: 'Counter-Strike 2', titleAr: 'كاونتر سترايك 2', aliases: ['CS2', 'Counter Strike 2', 'Counter-Strike'], year: 2023, genresEn: 'Tactical Shooter|Competitive', genresAr: 'تصويب تكتيكي|تنافسي', platforms: ['PC'], studio: 'Valve', clues: ['Two opposing sides fight over planted devices and rescue objectives.', 'يتواجه فريقان حول زرع الأجهزة وإنقاذ الرهائن.', 'Economy decisions between rounds matter almost as much as aim.', 'قرارات شراء المعدات بين الجولات لا تقل أهمية عن التصويب.', 'A familiar desert map and a long green tunnel are esports landmarks.', 'خريطة صحراوية مألوفة ونفق أخضر طويل من معالم الرياضات الإلكترونية.'], steamAppId: 730 },
  { id: 'league-of-legends', title: 'League of Legends', titleAr: 'ليغ أوف ليجندز', aliases: ['League', 'LoL'], year: 2009, genresEn: 'MOBA|Strategy', genresAr: 'موبا|استراتيجية', platforms: ['PC'], studio: 'Riot Games', clues: ['Two teams battle through lanes toward a powerful central structure.', 'يتقاتل فريقان عبر المسارات للوصول إلى هيكل مركزي قوي.', 'Champions level up, buy items, and coordinate a five-player strategy.', 'يطور الأبطال مستوياتهم ويشترون الأدوات وينسقون استراتيجية خماسية.', 'A magical land called Runeterra is home to hundreds of champions.', 'أرض سحرية تُدعى رونتيرا موطن لمئات الأبطال.'] },
  { id: 'fortnite', title: 'Fortnite', titleAr: 'فورتنايت', aliases: ['Fort Night'], year: 2017, genresEn: 'Battle Royale|Action', genresAr: 'باتل رويال|أكشن', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'], studio: 'Epic Games', clues: ['A colorful island shrinks as players search for the last safe zone.', 'جزيرة ملونة تنكمش بينما يبحث اللاعبون عن آخر منطقة آمنة.', 'Building ramps and walls can turn a firefight into a construction duel.', 'بناء المنحدرات والجدران قد يحول الاشتباك إلى مبارزة بناء.', 'A bright bus flies over the island before everyone drops in.', 'حافلة زاهية تحلق فوق الجزيرة قبل هبوط الجميع.'] },
  { id: 'pubg-battlegrounds', title: 'PUBG: Battlegrounds', titleAr: 'ببجي: ساحات القتال', aliases: ['PUBG', 'PlayerUnknown’s Battlegrounds'], year: 2017, genresEn: 'Battle Royale|Shooter', genresAr: 'باتل رويال|تصويب', platforms: ['PC', 'PlayStation', 'Xbox', 'Mobile'], studio: 'Krafton', clues: ['A large group parachutes onto an island and searches for equipment.', 'تقفز مجموعة كبيرة بالمظلات إلى جزيرة بحثاً عن العتاد.', 'A shrinking blue boundary forces survivors into closer fights.', 'حد أزرق متقلص يدفع الناجين إلى مواجهات أقرب.', 'A frying pan became an unexpectedly iconic piece of gear.', 'مقلاة أصبحت قطعة عتاد أيقونية على نحو غير متوقع.'], steamAppId: 578080 },
  { id: 'apex-legends', title: 'Apex Legends', titleAr: 'أبيكس ليجندز', aliases: ['Apex'], year: 2019, genresEn: 'Battle Royale|Hero Shooter', genresAr: 'باتل رويال|تصويب بالأبطال', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Respawn Entertainment', clues: ['Squads of three compete in a fast-moving science-fiction arena.', 'فرق ثلاثية تتنافس في ساحة خيال علمي سريعة الحركة.', 'A teammate can be brought back by retrieving a banner.', 'يمكن إعادة زميل إلى المباراة عبر استرجاع رايته.', 'A portal-making scientist and a grappling masked hunter are fan favorites.', 'عالمة تصنع البوابات وصياد مقنّع يستخدم الخطاف من الشخصيات المحبوبة.'], steamAppId: 1172470 },
  { id: 'dota-2', title: 'Dota 2', titleAr: 'دوتا 2', aliases: ['Dota'], year: 2013, genresEn: 'MOBA|Strategy', genresAr: 'موبا|استراتيجية', platforms: ['PC'], studio: 'Valve', clues: ['Two teams of five defend ancient structures at opposite ends of a map.', 'فريقان من خمسة يدافعان عن مبانٍ أثرية عند طرفي الخريطة.', 'A courier delivers purchased items while heroes battle across lanes.', 'ناقل يوصل الأدوات المشتراة بينما يتقاتل الأبطال عبر المسارات.', 'The International is known for one of esports’ largest prize pools.', 'بطولة إنترناشونال معروفة بأحد أكبر جوائز الرياضات الإلكترونية.'], steamAppId: 570 },
  { id: 'rocket-league', title: 'Rocket League', titleAr: 'روكيت ليغ', aliases: ['RocketLeague'], year: 2015, genresEn: 'Sports|Arcade', genresAr: 'رياضة|أركيد', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Psyonix', clues: ['Teams compete to score goals in an arena with rocket-powered vehicles.', 'تتنافس الفرق لتسجيل الأهداف في ساحة بمركبات تعمل بالصواريخ.', 'Boost pads and aerial flips turn the field into a three-dimensional sport.', 'وسادات الدفع والقفزات الهوائية تحول الملعب إلى رياضة ثلاثية الأبعاد.', 'A giant ball is the only thing players need to send toward the net.', 'كرة ضخمة هي كل ما يحتاج اللاعبون لإرساله نحو المرمى.'], steamAppId: 252950 },
  { id: 'genshin-impact', title: 'Genshin Impact', titleAr: 'جينشن إمباكت', aliases: ['Genshin'], year: 2020, genresEn: 'Action RPG|Open World', genresAr: 'أكشن تقمص أدوار|عالم مفتوح', platforms: ['PC', 'PlayStation', 'Mobile'], studio: 'HoYoverse', clues: ['A traveler explores a fantasy world while searching for a lost sibling.', 'مسافر يستكشف عالماً خيالياً بحثاً عن شقيقه المفقود.', 'Four party members can be switched in to combine elemental powers.', 'يمكن التبديل بين أربعة أعضاء لدمج قوى العناصر.', 'A floating companion gives advice and is often joked about as emergency food.', 'رفيق طائر يقدم النصائح ويُمازَح بأنه طعام الطوارئ.'] },
  { id: 'hollow-knight', title: 'Hollow Knight', titleAr: 'هولو نايت', aliases: ['HollowKnight'], year: 2017, genresEn: 'Metroidvania|Action', genresAr: 'ميترويدفينيا|أكشن', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Team Cherry', clues: ['A tiny masked wanderer descends into a fallen underground kingdom.', 'رحّالة صغير مقنّع يهبط إلى مملكة جوفية ساقطة.', 'A nail serves as both weapon and focus for a resource called soul.', 'مسمار يعمل كسلاح ومصدر للتركيز على طاقة تُسمى الروح.', 'A cartographer hums while sketching the halls of Hallownest.', 'رسام خرائط يدندن أثناء رسم ممرات هالونست.'], steamAppId: 367520 },
  { id: 'hades', title: 'Hades', titleAr: 'هاديس', aliases: ['Hades Game'], year: 2020, genresEn: 'Roguelike|Action', genresAr: 'روجلايك|أكشن', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Supergiant Games', clues: ['A determined prince tries again and again to escape the underworld.', 'أمير مصمم يحاول مراراً الهروب من العالم السفلي.', 'Olympian gods offer temporary boons that reshape every run.', 'آلهة الأولمب تقدم هبات مؤقتة تغير كل محاولة.', 'A talking weapon and a family dispute drive this fast-paced escape.', 'سلاح ناطق وخلاف عائلي يحركان محاولة الهروب السريعة.'], steamAppId: 1145360 },
  { id: 'terraria', title: 'Terraria', titleAr: 'تيراريا', aliases: ['Terraria Game'], year: 2011, genresEn: 'Sandbox|Adventure', genresAr: 'عالم مفتوح|مغامرة', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'], studio: 'Re-Logic', clues: ['A side-view world invites digging, crafting, building, and exploration.', 'عالم جانبي المنظور يدعو للحفر والصناعة والبناء والاستكشاف.', 'A strange eye may descend from the sky after dark.', 'قد تهبط عين غريبة من السماء بعد حلول الظلام.', 'Thousands of items and bosses fit inside a pixel-art sandbox.', 'آلاف الأدوات والزعماء يجتمعون في عالم بكسلي مفتوح.'], steamAppId: 105600 },
  { id: 'stardew-valley', title: 'Stardew Valley', titleAr: 'ستاردو فالي', aliases: ['Stardew'], year: 2016, genresEn: 'Simulation|Farming', genresAr: 'محاكاة|زراعة', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'], studio: 'ConcernedApe', clues: ['A new resident inherits an overgrown farm in a quiet country town.', 'ساكن جديد يرث مزرعة مهملة في بلدة ريفية هادئة.', 'Seasonal crops, fishing, relationships, and a community center shape each year.', 'محاصيل موسمية وصيد وعلاقات ومركز مجتمعي تشكل كل عام.', 'A mysterious forest spirit and a purple-haired carpenter live nearby.', 'روح غابة غامضة ونجارة ذات شعر بنفسجي تسكنان بالقرب.'], steamAppId: 413150 },
  { id: 'portal-2', title: 'Portal 2', titleAr: 'بورتال 2', aliases: ['Portal Two'], year: 2011, genresEn: 'Puzzle|Sci-Fi', genresAr: 'ألغاز|خيال علمي', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Valve', clues: ['A test subject solves physics puzzles inside a strange research facility.', 'مختبرة تحل ألغاز الفيزياء داخل منشأة أبحاث غريبة.', 'Two linked colored gateways let momentum become a tool.', 'بوابتان ملونتان مترابطتان تجعل الزخم أداة.', 'A sarcastic computer and a chatty spherical robot share the story.', 'حاسوب ساخر وروبوت كروي كثير الكلام يشاركان في القصة.'], steamAppId: 620 },
  { id: 'half-life-2', title: 'Half-Life 2', titleAr: 'هاف لايف 2', aliases: ['Half Life 2', 'HL2'], year: 2004, genresEn: 'First-Person Shooter|Sci-Fi', genresAr: 'تصويب منظور أول|خيال علمي', platforms: ['PC', 'Xbox'], studio: 'Valve', clues: ['A silent theoretical physicist returns to a city under alien occupation.', 'فيزيائي نظري صامت يعود إلى مدينة تحت احتلال فضائي.', 'A gravity-manipulating tool turns ordinary objects into weapons.', 'أداة تتحكم بالجاذبية تحول الأشياء العادية إلى أسلحة.', 'A crowbar-wielding scientist wears an orange hazard suit.', 'عالم يحمل عتلة ويرتدي بدلة واقية برتقالية.'], steamAppId: 220 },
  { id: 'skyrim', title: 'The Elder Scrolls V: Skyrim', titleAr: 'ذا إلدر سكرولز 5: سكايرم', aliases: ['Skyrim', 'Elder Scrolls Skyrim'], year: 2011, genresEn: 'RPG|Open World', genresAr: 'تقمص أدوار|عالم مفتوح', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Bethesda Game Studios', clues: ['A prisoner discovers a destiny tied to ancient dragons.', 'سجين يكتشف قدراً مرتبطاً بتنانين قديمة.', 'Shouting in a dragon language can knock enemies backward.', 'الصراخ بلغة التنانين قادر على دفع الأعداء للخلف.', 'A mountain monastery and a famously hungry giant are memorable landmarks.', 'دير جبلي وعملاق جائع شهير من المعالم التي لا تُنسى.'], steamAppId: 489830 },
  { id: 'god-of-war-2018', title: 'God of War', titleAr: 'غود أوف وور', aliases: ['God of War 2018', 'GOW'], year: 2018, genresEn: 'Action|Adventure', genresAr: 'أكشن|مغامرة', platforms: ['PC', 'PlayStation'], studio: 'Santa Monica Studio', clues: ['A father and his son travel through the realms of Norse mythology.', 'أب وابنه يسافران عبر عوالم الأساطير الإسكندنافية.', 'A returning weapon can be called back to its owner’s hand.', 'سلاح عائد يمكن استدعاؤه إلى يد صاحبه.', 'A red-tattooed warrior tries to scatter his wife’s ashes from a peak.', 'محارب بوشم أحمر يحاول نثر رماد زوجته من قمة جبل.'], steamAppId: 159350 },
  { id: 'sekiro', title: 'Sekiro: Shadows Die Twice', titleAr: 'سيكيرو: الظلال تموت مرتين', aliases: ['Sekiro', 'Shadows Die Twice'], year: 2019, genresEn: 'Action|Stealth', genresAr: 'أكشن|تسلل', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'FromSoftware', clues: ['A one-armed shinobi seeks to rescue a young lord in feudal Japan.', 'نينجا بذراع واحدة يسعى لإنقاذ سيد شاب في اليابان الإقطاعية.', 'Breaking an enemy’s posture is often more important than draining health.', 'كسر توازن الخصم أهم غالباً من استنزاف صحته.', 'A prosthetic arm hides tools such as a grappling hook and firecracker.', 'ذراع اصطناعية تخفي أدوات مثل الخطاف والمفرقعات.'], steamAppId: 814380 },
  { id: 'dark-souls-3', title: 'Dark Souls III', titleAr: 'دارك سولز 3', aliases: ['Dark Souls 3', 'DS3'], year: 2016, genresEn: 'Action RPG|Dark Fantasy', genresAr: 'أكشن تقمص أدوار|فانتازيا مظلمة', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'FromSoftware', clues: ['A fading age of fire draws the last guardians toward a throne.', 'عصر نار آفل يجذب آخر الحراس نحو عرش.', 'A flask restores health, but each bonfire resets many foes.', 'قارورة تستعيد الصحة لكن كل نار تعيد كثيراً من الأعداء.', 'Ashen travelers seek the Lords of Cinder.', 'مسافرون رماديون يبحثون عن أسياد الرماد.'], steamAppId: 374320 },
  { id: 'resident-evil-4', title: 'Resident Evil 4', titleAr: 'ريزدنت إيفل 4', aliases: ['RE4', 'Resident Evil Four'], year: 2023, genresEn: 'Survival Horror|Action', genresAr: 'رعب وبقاء|أكشن', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Capcom', clues: ['A government agent searches a remote European village for a kidnapped daughter.', 'عميل حكومي يبحث في قرية أوروبية نائية عن ابنة مخطوفة.', 'A briefcase grid makes inventory management part of the tension.', 'شبكة الحقيبة تجعل إدارة الأدوات جزءاً من التوتر.', 'A merchant offers upgrades and greets visitors with a familiar question.', 'تاجر يعرض الترقيات ويستقبل الزوار بسؤال مألوف.'], steamAppId: 2050650 },
  { id: 'assassins-creed-2', title: "Assassin's Creed II", titleAr: 'أساسينز كريد 2', aliases: ['AC2', 'Assassins Creed 2'], year: 2009, genresEn: 'Action|Stealth', genresAr: 'أكشن|تسلل', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Ubisoft Montreal', clues: ['A young nobleman seeks justice across Renaissance Italy.', 'نبيل شاب يسعى للعدالة في إيطاليا عصر النهضة.', 'Hidden blades and rooftop parkour are central to the adventure.', 'النصل المخفي والباركور فوق الأسطح أساس المغامرة.', 'A white-hooded Florentine is guided by a family of inventors.', 'فلورنسي بقلنسوة بيضاء ترشده عائلة من المخترعين.'], steamAppId: 33230 },
  { id: 'among-us', title: 'Among Us', titleAr: 'أمونغ آس', aliases: ['AmongUs'], year: 2018, genresEn: 'Social Deduction|Party', genresAr: 'استنتاج اجتماعي|حفلات', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'], studio: 'Innersloth', clues: ['A small crew completes tasks while hidden saboteurs stalk the ship.', 'طاقم صغير ينجز المهام بينما يتربص مخربون مختبئون بالسفينة.', 'Emergency meetings let players vote someone out based on suspicions.', 'اجتماعات الطوارئ تتيح التصويت لطرد مشتبه به.', 'A tiny astronaut’s simple shape became a familiar internet icon.', 'هيئة رائد فضاء صغير وبسيطة أصبحت أيقونة معروفة على الإنترنت.'], steamAppId: 945360 },
  { id: 'fall-guys', title: 'Fall Guys', titleAr: 'فال غايز', aliases: ['FallGuys'], year: 2020, genresEn: 'Battle Royale|Party', genresAr: 'باتل رويال|حفلات', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Mediatonic', clues: ['Bouncy contestants race through obstacle courses in a chaotic show.', 'متسابقون مرحون يركضون في مسارات عوائق ضمن عرض فوضوي.', 'Each round eliminates part of the crowd until a final winner remains.', 'كل جولة تقصي جزءاً من الحشد حتى يبقى فائز أخير.', 'Jellybean-shaped runners wear silly costumes and chase a crown.', 'متسابقون بشكل حبوب الهلام يرتدون أزياء مضحكة ويطاردون تاجاً.'], steamAppId: 1097150 },
  { id: 'lethal-company', title: 'Lethal Company', titleAr: 'ليثال كومباني', aliases: ['Lethal Co'], year: 2023, genresEn: 'Co-op Horror|Survival', genresAr: 'رعب تعاوني|بقاء', platforms: ['PC'], studio: 'Zeekerss', clues: ['A crew scavenges abandoned moons to meet a corporate quota.', 'طاقم يجمع الخردة من أقمار مهجورة لتحقيق حصة الشركة.', 'Proximity chat can make distant teammates sound dangerously close.', 'الدردشة القريبة قد تجعل الرفاق البعيدين يبدون قريبين بشكل خطير.', 'A terminal operator guides helmeted workers through deadly facilities.', 'مشغل طرفية يرشد عمالاً بخوذات داخل منشآت قاتلة.'], steamAppId: 1966720 },
  { id: 'palworld', title: 'Palworld', titleAr: 'بال وورلد', aliases: ['Pal World'], year: 2024, genresEn: 'Survival|Creature Collection', genresAr: 'بقاء|جمع المخلوقات', platforms: ['PC', 'Xbox'], studio: 'Pocketpair', clues: ['Players build bases and befriend creatures across a vast wilderness.', 'يبني اللاعبون قواعد ويصادقون مخلوقات في برية شاسعة.', 'Companions can help with farming, crafting, and combat.', 'يمكن للرفاق المساعدة في الزراعة والصناعة والقتال.', 'A cheerful blue dragon-like companion is often seen wielding a minigun.', 'رفيق أزرق شبيه بالتنين يُرى كثيراً وهو يحمل رشاشاً.'], steamAppId: 1623730 },
  { id: 'baldurs-gate-3', title: "Baldur's Gate 3", titleAr: 'بالدورز غيت 3', aliases: ['Baldurs Gate 3', 'BG3'], year: 2023, genresEn: 'RPG|Fantasy', genresAr: 'تقمص أدوار|فانتازيا', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Larian Studios', clues: ['A band of unlikely companions carries a dangerous parasite in their minds.', 'مجموعة رفاق غير متوقعة تحمل طفيلياً خطيراً في عقولها.', 'Choices and dice rolls can turn a conversation into an epic battle.', 'الخيارات ورميات النرد قد تحول حواراً إلى معركة ملحمية.', 'A lovable vampire spawn and a tiefling engine-heart are fan favorites.', 'مصاص دماء محبوب وذات قرن بقلب محرك من الشخصيات المحبوبة.'], steamAppId: 1086940 },
  { id: 'helldivers-2', title: 'Helldivers 2', titleAr: 'هيلدايفرز 2', aliases: ['Helldivers'], year: 2024, genresEn: 'Co-op Shooter|Action', genresAr: 'تصويب تعاوني|أكشن', platforms: ['PC', 'PlayStation'], studio: 'Arrowhead Game Studios', clues: ['Elite volunteers spread managed democracy across hostile planets.', 'متطوعون نخبة ينشرون الديمقراطية المُدارة عبر كواكب معادية.', 'Players call support weapons and orbital strikes using button sequences.', 'يستدعي اللاعبون أسلحة الدعم والضربات المدارية عبر تسلسلات أزرار.', 'A yellow cape and a salute accompany the defense of Super Earth.', 'عباءة صفراء وتحيات عسكرية ترافق الدفاع عن الأرض العليا.'], steamAppId: 553850 },
  { id: 'destiny-2', title: 'Destiny 2', titleAr: 'ديستني 2', aliases: ['Destiny'], year: 2017, genresEn: 'MMO|First-Person Shooter', genresAr: 'لعبة جماعية ضخمة|تصويب منظور أول', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Bungie', clues: ['Guardians defend humanity’s last city against forces across the solar system.', 'حراس يحمون آخر مدن البشرية من قوى عبر النظام الشمسي.', 'Three classes use Light powers and collect increasingly powerful gear.', 'ثلاث فئات تستخدم قوى النور وتجمع معدات متزايدة القوة.', 'A small floating machine revives its chosen warrior.', 'آلة طائرة صغيرة تعيد محاربها المختار إلى الحياة.'], steamAppId: 1085660 },
  { id: 'warframe', title: 'Warframe', titleAr: 'وورفريم', aliases: ['War Frame'], year: 2013, genresEn: 'Action RPG|Co-op Shooter', genresAr: 'أكشن تقمص أدوار|تصويب تعاوني', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Digital Extremes', clues: ['Ancient biomechanical warriors awaken in a distant solar system.', 'محاربون حيويون آليون قدماء يستيقظون في نظام شمسي بعيد.', 'Sliding, wall-running, and bullet jumps make movement exceptionally fast.', 'الانزلاق والجري على الجدران والقفزات تجعل الحركة سريعة للغاية.', 'A silent operator pilots a sleek suit called a frame.', 'مشغّل صامت يقود بذلة انسيابية تُسمى إطاراً.'], steamAppId: 230410 },
  { id: 'brawlhalla', title: 'Brawlhalla', titleAr: 'براولهالا', aliases: ['Brawl Halla'], year: 2017, genresEn: 'Fighting|Platformer', genresAr: 'قتال|منصات', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'], studio: 'Blue Mammoth Games', clues: ['Legends battle on floating platforms in a free-to-play arena.', 'تتقاتل الأساطير على منصات طائرة في ساحة مجانية.', 'Weapons drop from above, and fighters try to knock rivals off the stage.', 'تسقط الأسلحة من الأعلى ويحاول المقاتلون إخراج الخصوم من الساحة.', 'A crossover roster includes a blue-clad cyber ninja and many guest heroes.', 'تضم القائمة نينجا آلياً بملابس زرقاء وأبطالاً ضيوفاً كثيرين.'], steamAppId: 291550 },
  { id: 'team-fortress-2', title: 'Team Fortress 2', titleAr: 'تيم فورترس 2', aliases: ['TF2', 'Team Fortress'], year: 2007, genresEn: 'Team Shooter|Comedy', genresAr: 'تصويب جماعي|كوميديا', platforms: ['PC'], studio: 'Valve', clues: ['Two mercenary teams compete in colorful objective-based matches.', 'فريقان من المرتزقة يتنافسان في مباريات أهداف ملونة.', 'Nine classes include a fast scout, a heavy gunner, and a sneaky spy.', 'تضم تسع فئات كشافاً سريعاً ومدفعياً ثقيلاً وجاسوساً متخفياً.', 'A briefcase full of intelligence and a gravelly announcer are iconic.', 'حقيبة معلومات ومذيعة ذات صوت خشن من العلامات الأيقونية.'], steamAppId: 440 },
  { id: 'left-4-dead-2', title: 'Left 4 Dead 2', titleAr: 'ليفت فور ديد 2', aliases: ['Left 4 Dead', 'L4D2'], year: 2009, genresEn: 'Co-op Shooter|Survival Horror', genresAr: 'تصويب تعاوني|رعب وبقاء', platforms: ['PC', 'Xbox'], studio: 'Valve', clues: ['Four survivors travel through a zombie outbreak in the American South.', 'أربعة ناجين يعبرون تفشي زومبي في جنوب الولايات المتحدة.', 'A director changes enemy waves and supplies to shape each run.', 'مخرج يغير موجات الأعداء والإمدادات ليشكل كل محاولة.', 'A guitar can be wielded as a melee weapon against the infected.', 'يمكن استخدام غيتار كسلاح اشتباك ضد المصابين.'], steamAppId: 550 },
  { id: 'rainbow-six-siege', title: 'Tom Clancy’s Rainbow Six Siege', titleAr: 'توم كلانسيز رينبو 6 سيج', aliases: ['Rainbow Six Siege', 'R6 Siege', 'Siege'], year: 2015, genresEn: 'Tactical Shooter|Team Action', genresAr: 'تصويب تكتيكي|أكشن جماعي', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Ubisoft Montreal', clues: ['Small teams of operators attack or defend a destructible building.', 'فرق صغيرة من العملاء تهاجم أو تدافع عن مبنى قابل للتدمير.', 'Drones, cameras, reinforcements, and breaching tools reward preparation.', 'الطائرات الصغيرة والكاميرات والتدعيم وأدوات الاختراق تكافئ التحضير.', 'Rounds can be decided by a single wall breach or carefully placed trap.', 'قد تحسم جولة فتحة في جدار أو فخ موضوع بعناية.'], steamAppId: 359550 },
  { id: 'dead-by-daylight', title: 'Dead by Daylight', titleAr: 'ديد باي دايلايت', aliases: ['DbD'], year: 2016, genresEn: 'Survival Horror|Multiplayer', genresAr: 'رعب وبقاء|متعددة اللاعبين', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Behaviour Interactive', clues: ['One player hunts while four others try to escape an eerie trial.', 'لاعب واحد يطارد بينما يحاول أربعة الهرب من تجربة مرعبة.', 'Repairing generators powers exit gates and triggers a final chase.', 'إصلاح المولدات يشغل بوابات الخروج ويطلق مطاردة أخيرة.', 'The Entity watches as survivors face famous horror villains.', 'الكيان يراقب الناجين وهم يواجهون أشرار الرعب المشهورين.'], steamAppId: 381210 },
  { id: 'rust', title: 'Rust', titleAr: 'رست', aliases: ['Rust Game'], year: 2018, genresEn: 'Survival|Sandbox', genresAr: 'بقاء|عالم مفتوح', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Facepunch Studios', clues: ['Stranded survivors gather resources and build shelters in a harsh world.', 'ناجون عالقون يجمعون الموارد ويبنون الملاجئ في عالم قاسٍ.', 'Other players can raid a base while its owners are offline.', 'قد يداهم لاعبون آخرون قاعدة أصحابها أثناء غيابهم.', 'A stone, a torch, and a very uncertain first encounter set the tone.', 'حجر وشعلة ولقاء أول غير مضمون تحدد أجواء اللعبة.'], steamAppId: 252490 },
  { id: 'subnautica', title: 'Subnautica', titleAr: 'سبناوتيكا', aliases: ['Sub Nautica'], year: 2018, genresEn: 'Survival|Adventure', genresAr: 'بقاء|مغامرة', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Unknown Worlds', clues: ['A crash survivor explores an ocean covering an alien planet.', 'ناجٍ من تحطم يستكشف محيطاً يغطي كوكباً غريباً.', 'Oxygen, depth, and a handheld scanner guide underwater exploration.', 'الأكسجين والعمق والماسح اليدوي توجه الاستكشاف تحت الماء.', 'A huge blue reefback carries a tiny ecosystem on its back.', 'مخلوق أزرق ضخم يحمل نظاماً بيئياً صغيراً على ظهره.'], steamAppId: 264710 },
  { id: 'celeste', title: 'Celeste', titleAr: 'سيليست', aliases: ['Celeste Game'], year: 2018, genresEn: 'Platformer|Puzzle', genresAr: 'منصات|ألغاز', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Maddy Makes Games', clues: ['A determined climber attempts to reach the summit of a mountain.', 'متسلقة مصممة تحاول الوصول إلى قمة جبل.', 'A midair dash resets when the character touches a safe surface.', 'الاندفاع في الهواء يتجدد عند لمس سطح آمن.', 'A strawberry-haired reflection represents a difficult inner struggle.', 'انعكاس ذو شعر فراولي يجسد صراعاً داخلياً صعباً.'], steamAppId: 504230 },
  { id: 'undertale', title: 'Undertale', titleAr: 'أندرتيل', aliases: ['Under Tale'], year: 2015, genresEn: 'RPG|Bullet Hell', genresAr: 'تقمص أدوار|جحيم الرصاص', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Toby Fox', clues: ['A child falls below the surface into a world of monsters.', 'طفل يسقط تحت سطح الأرض إلى عالم من الوحوش.', 'Some encounters can be solved through mercy instead of fighting.', 'يمكن حل بعض المواجهات بالرحمة بدلاً من القتال.', 'A smiling skeleton enjoys puns and a plate of spaghetti.', 'هيكل عظمي مبتسم يحب التورية وطبقاً من السباغيتي.'], steamAppId: 391540 },
  { id: 'cuphead', title: 'Cuphead', titleAr: 'كاب هيد', aliases: ['Cup Head'], year: 2017, genresEn: 'Run and Gun|Boss Rush', genresAr: 'تصويب وجري|زعماء متتالون', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Studio MDHR', clues: ['Two siblings battle bizarre foes in hand-drawn cartoon worlds.', 'شقيقان يواجهان خصوماً غريبين في عوالم رسوم مرسومة يدوياً.', 'Parries on pink objects help build a powerful super meter.', 'التصدي للأشياء الوردية يساعد على ملء مقياس خارق قوي.', 'Its animation deliberately evokes 1930s rubber-hose cartoons.', 'تحاكي رسومها عمداً كرتون الثلاثينيات ذي الأطراف المطاطية.'], steamAppId: 268910 },
  { id: 'factorio', title: 'Factorio', titleAr: 'فاكتورو', aliases: ['Factorio Game'], year: 2020, genresEn: 'Automation|Strategy', genresAr: 'أتمتة|استراتيجية', platforms: ['PC', 'Nintendo'], studio: 'Wube Software', clues: ['A stranded engineer builds an ever-expanding industrial production line.', 'مهندس عالق يبني خط إنتاج صناعي يتوسع باستمرار.', 'Belts, inserters, and trains move resources between machines.', 'السيور والأذرع والقطارات تنقل الموارد بين الآلات.', 'Local wildlife may attack when the factory pollutes too much.', 'قد تهاجم الحياة البرية المحلية عندما يلوث المصنع كثيراً.'], steamAppId: 427520 },
  { id: 'satisfactory', title: 'Satisfactory', titleAr: 'ساتيسفاكتوري', aliases: ['Satisfactory Game'], year: 2024, genresEn: 'Factory Building|Exploration', genresAr: 'بناء المصانع|استكشاف', platforms: ['PC'], studio: 'Coffee Stain Studios', clues: ['A pioneer lands on an alien world to construct a massive factory.', 'رائدة تهبط على عالم غريب لتبني مصنعاً ضخماً.', 'Conveyor belts and long-distance pipes connect sprawling production lines.', 'السيور والأنابيب الطويلة تربط خطوط إنتاج مترامية.', 'A friendly corporate voice encourages ever-greater efficiency.', 'صوت شركة ودود يشجع على كفاءة أكبر باستمرار.'], steamAppId: 526870 },
  { id: 'civilization-vi', title: 'Civilization VI', titleAr: 'سيفيليزيشن 6', aliases: ['Civilization 6', 'Civ 6', 'Civ VI'], year: 2016, genresEn: 'Turn-Based Strategy|4X', genresAr: 'استراتيجية تناوب الأدوار|4X', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'], studio: 'Firaxis Games', clues: ['A civilization grows from a small settlement into a world power.', 'حضارة تنمو من مستوطنة صغيرة إلى قوة عالمية.', 'Players can pursue scientific, cultural, religious, or military victory.', 'يمكن تحقيق الفوز العلمي أو الثقافي أو الديني أو العسكري.', 'A familiar narrator announces each age and milestone.', 'راوٍ مألوف يعلن كل عصر وإنجاز.'], steamAppId: 289070 },
  { id: 'age-of-empires-2', title: 'Age of Empires II: Definitive Edition', titleAr: 'عصر الإمبراطوريات 2', aliases: ['Age of Empires 2', 'AoE2', 'Aoe II'], year: 2019, genresEn: 'Real-Time Strategy|History', genresAr: 'استراتيجية آنية|تاريخ', platforms: ['PC', 'Xbox'], studio: 'World’s Edge', clues: ['Historical civilizations gather resources and advance through the ages.', 'حضارات تاريخية تجمع الموارد وتتقدم عبر العصور.', 'Villagers build towns while armies use cavalry, archers, and siege engines.', 'يبني القرويون المدن بينما تستخدم الجيوش الفرسان والرماة وآلات الحصار.', 'A famous campaign follows a Frankish heroine who hears divine voices.', 'حملة شهيرة تتبع بطلة فرنسية تسمع أصواتاً إلهية.'], steamAppId: 813780 },
  { id: 'euro-truck-simulator-2', title: 'Euro Truck Simulator 2', titleAr: 'محاكي الشاحنات الأوروبية 2', aliases: ['ETS2', 'Euro Truck Simulator'], year: 2012, genresEn: 'Driving|Simulation', genresAr: 'قيادة|محاكاة', platforms: ['PC'], studio: 'SCS Software', clues: ['Drivers deliver freight across a detailed map of Europe.', 'السائقون يوصلون البضائع عبر خريطة مفصلة لأوروبا.', 'Managing fuel, fatigue, and company garages is part of the long haul.', 'إدارة الوقود والتعب ومرائب الشركة جزء من الرحلة الطويلة.', 'A calm highway radio and a reversing challenge make many trips memorable.', 'إذاعة طريق هادئة وتحدي الرجوع للخلف يجعلان رحلات كثيرة لا تُنسى.'], steamAppId: 227300 },
  { id: 'forza-horizon-5', title: 'Forza Horizon 5', titleAr: 'فورزا هورايزن 5', aliases: ['Forza 5', 'Forza Horizon Five'], year: 2021, genresEn: 'Racing|Open World', genresAr: 'سباق|عالم مفتوح', platforms: ['PC', 'Xbox'], studio: 'Playground Games', clues: ['A driving festival unfolds across a vibrant landscape inspired by Mexico.', 'مهرجان قيادة يجري عبر مناظر حيوية مستوحاة من المكسيك.', 'A rewind feature lets racers undo a missed corner or collision.', 'ميزة الإرجاع تسمح للسائقين بتصحيح منعطف أو اصطدام.', 'An enormous volcano, jungle roads, and hundreds of cars fill the map.', 'بركان ضخم وطرق غابة ومئات السيارات تملأ الخريطة.'], steamAppId: 1551360 },
  { id: 'street-fighter-6', title: 'Street Fighter 6', titleAr: 'ستريت فايتر 6', aliases: ['Street Fighter Six', 'SF6'], year: 2023, genresEn: 'Fighting|Action', genresAr: 'قتال|أكشن', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Capcom', clues: ['World warriors face off in a modern fighting game with three control styles.', 'محاربو العالم يتواجهون في لعبة قتال حديثة بثلاثة أنماط تحكم.', 'A drive gauge powers parries, rushes, and armor-breaking impacts.', 'مقياس القيادة يشغل التصدي والاندفاع والضربات الكاسرة للدروع.', 'A red headband and a spinning hurricane kick belong to a famous rival.', 'عصابة رأس حمراء وركلة إعصار دوارة تخص منافساً شهيراً.'], steamAppId: 1364780 },
  { id: 'tekken-8', title: 'Tekken 8', titleAr: 'تيكن 8', aliases: ['Tekken Eight'], year: 2024, genresEn: 'Fighting|Action', genresAr: 'قتال|أكشن', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Bandai Namco Studios', clues: ['A family feud between powerful martial artists reaches another chapter.', 'نزاع عائلي بين مقاتلي فنون قتالية أقوياء يصل إلى فصل جديد.', 'An aggressive heat system rewards players who keep pressing forward.', 'نظام حماسي هجومي يكافئ اللاعبين الذين يواصلون الضغط.', 'A red-suited devil and a lightning-fast electric punch are well known.', 'شيطان ببدلة حمراء ولكمة كهربائية سريعة معروفان للجميع.'], steamAppId: 1778820 },
  { id: 'mortal-kombat-11', title: 'Mortal Kombat 11', titleAr: 'مورتال كومبات 11', aliases: ['Mortal Kombat 11', 'MK11'], year: 2019, genresEn: 'Fighting|Fantasy', genresAr: 'قتال|فانتازيا', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'NetherRealm Studios', clues: ['Earthrealm champions face supernatural rivals in a time-bending saga.', 'أبطال عالم الأرض يواجهون خصوماً خارقين في ملحمة تتلاعب بالزمن.', 'A finishing move can end a duel with a highly cinematic sequence.', 'حركة ختامية قد تنهي النزال بمشهد سينمائي للغاية.', 'A yellow-clad ninja and a masked ice warrior are long-running icons.', 'نينجا بملابس صفراء ومحارب جليدي مقنّع من الأيقونات القديمة.'], steamAppId: 976310 },
  { id: 'payday-2', title: 'PAYDAY 2', titleAr: 'باي داي 2', aliases: ['Payday 2', 'PAYDAY'], year: 2013, genresEn: 'Co-op Shooter|Heist', genresAr: 'تصويب تعاوني|سرقة', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'OVERKILL Software', clues: ['A masked crew plans and executes high-stakes robberies together.', 'طاقم مقنّع يخطط وينفذ عمليات سرقة عالية المخاطر معاً.', 'Stealth can collapse into a loud shootout when an alarm is triggered.', 'قد يتحول التسلل إلى اشتباك صاخب عند إطلاق الإنذار.', 'A clown mask and the phrase “time to go to work” are familiar clues.', 'قناع مهرج وعبارة عن بدء العمل من الإشارات المألوفة.'], steamAppId: 218620 },
  { id: 'monster-hunter-world', title: 'Monster Hunter: World', titleAr: 'مونستر هنتر: وورلد', aliases: ['Monster Hunter World', 'MHW'], year: 2018, genresEn: 'Action RPG|Hunting', genresAr: 'أكشن تقمص أدوار|صيد', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Capcom', clues: ['Hunters track enormous creatures through a living ecosystem.', 'صيادون يتعقبون مخلوقات هائلة عبر نظام بيئي حي.', 'Fourteen weapon types offer dramatically different combat rhythms.', 'أربعة عشر نوعاً من الأسلحة تقدم إيقاعات قتال مختلفة جداً.', 'A tiny feline companion cooks meals and assists on expeditions.', 'رفيق قططي صغير يطبخ الوجبات ويساعد في الرحلات.'], steamAppId: 582010 },
  { id: 'persona-5-royal', title: 'Persona 5 Royal', titleAr: 'بيرسونا 5 رويال', aliases: ['Persona 5', 'P5R'], year: 2019, genresEn: 'JRPG|Turn-Based Strategy', genresAr: 'تقمص أدوار ياباني|استراتيجية تناوب الأدوار', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'P-Studio', clues: ['Students balance everyday school life with supernatural adventures.', 'طلاب يوازنون بين الحياة المدرسية اليومية ومغامرات خارقة.', 'A group enters distorted palaces to change corrupt hearts.', 'مجموعة تدخل قصوراً مشوهة لتغيير القلوب الفاسدة.', 'A black cat-like guide and a red-gloved leader join a phantom crew.', 'مرشد يشبه القط الأسود وقائد بقفازات حمراء ينضمان إلى فرقة الأشباح.'], steamAppId: 1687950 },
  { id: 'final-fantasy-vii-remake', title: 'Final Fantasy VII Remake Intergrade', titleAr: 'فاينل فانتسي 7 ريميك', aliases: ['Final Fantasy VII Remake', 'FF7 Remake', 'FFVII'], year: 2021, genresEn: 'Action RPG|JRPG', genresAr: 'أكشن تقمص أدوار|تقمص أدوار ياباني', platforms: ['PC', 'PlayStation'], studio: 'Square Enix', clues: ['A former soldier joins an eco-group resisting a powerful energy company.', 'جندي سابق ينضم إلى جماعة بيئية تقاوم شركة طاقة قوية.', 'Real-time combat can pause for tactical choices and magic.', 'يمكن إيقاف القتال الآني مؤقتاً للاختيارات التكتيكية والسحر.', 'A huge sword and a flower-selling friend stand out in a city called Midgar.', 'سيف ضخم وصديقة تبيع الزهور يبرزان في مدينة تُدعى ميدغار.'], steamAppId: 1462040 },
  { id: 'metal-gear-solid-v', title: 'Metal Gear Solid V: The Phantom Pain', titleAr: 'ميتال غير سوليد 5: ذا فانتوم بين', aliases: ['Metal Gear Solid 5', 'MGSV', 'The Phantom Pain'], year: 2015, genresEn: 'Stealth|Action', genresAr: 'تسلل|أكشن', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Kojima Productions', clues: ['A legendary soldier rebuilds a private army after waking from a long coma.', 'جندي أسطوري يعيد بناء جيش خاص بعد الاستيقاظ من غيبوبة طويلة.', 'A cardboard box can be surprisingly useful for sneaking past guards.', 'صندوق كرتوني قد يكون مفيداً بشكل مفاجئ للتسلل بجانب الحراس.', 'A bionic arm, a wolf companion, and a desert base define the journey.', 'ذراع آلية ورفيق ذئب وقاعدة صحراوية تحدد الرحلة.'], steamAppId: 287700 },
  { id: 'doom-eternal', title: 'DOOM Eternal', titleAr: 'دوم إترنال', aliases: ['Doom Eternal', 'DOOM'], year: 2020, genresEn: 'First-Person Shooter|Action', genresAr: 'تصويب منظور أول|أكشن', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'id Software', clues: ['A lone warrior fights through a demon invasion of Earth.', 'محارب وحيد يقاتل خلال غزو الشياطين للأرض.', 'Glory kills, chainsaws, and flame belches feed different resources.', 'القتل الاستعراضي والمنشار والنفث الناري توفر موارد مختلفة.', 'A green-armored slayer carries a super shotgun with a hooked chain.', 'قاتل بدرع أخضر يحمل بندقية فائقة بخطاف وسلسلة.'], steamAppId: 782330 },
  { id: 'halo-infinite', title: 'Halo Infinite', titleAr: 'هالو إنفينيت', aliases: ['Halo'], year: 2021, genresEn: 'First-Person Shooter|Sci-Fi', genresAr: 'تصويب منظور أول|خيال علمي', platforms: ['PC', 'Xbox'], studio: '343 Industries', clues: ['A super-soldier explores a vast ring-shaped alien installation.', 'جندي خارق يستكشف منشأة فضائية ضخمة على شكل حلقة.', 'A grappling hook lets the protagonist swing, climb, or pull objects closer.', 'خطاف يسمح للبطل بالتأرجح والتسلق وسحب الأشياء.', 'A green-armored Spartan and a friendly AI companion lead the campaign.', 'محارب سبارتن بدرع أخضر ورفيقة ذكاء اصطناعي يقودان الحملة.'], steamAppId: 1240440 },
  { id: 'battlefield-1', title: 'Battlefield 1', titleAr: 'باتلفيلد 1', aliases: ['Battlefield One', 'BF1'], year: 2016, genresEn: 'First-Person Shooter|War', genresAr: 'تصويب منظور أول|حرب', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'DICE', clues: ['A collection of war stories takes place during the First World War.', 'مجموعة قصص حربية تجري خلال الحرب العالمية الأولى.', 'Horses, armored trains, and early aircraft share the battlefield.', 'خيول وقطارات مدرعة وطائرات مبكرة تتقاسم ساحة المعركة.', 'The title’s numeral refers to the first global conflict of the twentieth century.', 'رقم العنوان يشير إلى أول صراع عالمي في القرن العشرين.'], steamAppId: 1238840 },
  { id: 'call-of-duty-warzone', title: 'Call of Duty: Warzone', titleAr: 'كول أوف ديوتي: وورزون', aliases: ['Warzone', 'Call of Duty Warzone'], year: 2020, genresEn: 'Battle Royale|Shooter', genresAr: 'باتل رويال|تصويب', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Infinity Ward', clues: ['Operators drop into a large combat zone and fight to be the last squad.', 'يهبط العملاء في منطقة قتال كبيرة ويتنافسون لتكون فرقهم الأخيرة.', 'A losing player may earn another chance in a small one-on-one arena.', 'قد يحصل اللاعب الخاسر على فرصة أخرى في ساحة صغيرة لمواجهة فردية.', 'A gas circle steadily closes around a map filled with contracts and loadouts.', 'دائرة غاز تنغلق تدريجياً حول خريطة مليئة بالعقود والعتاد.'], steamAppId: 1962663 },
  { id: 'marvel-rivals', title: 'Marvel Rivals', titleAr: 'مارفل رايفلز', aliases: ['MarvelRivals'], year: 2024, genresEn: 'Hero Shooter|Team Action', genresAr: 'تصويب بالأبطال|أكشن جماعي', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'NetEase Games', clues: ['Superheroes and villains form teams in a destructible arena.', 'أبطال خارقون وأشرار يشكلون فرقاً في ساحة قابلة للتدمير.', 'Characters can combine abilities through special team-up attacks.', 'يمكن للشخصيات دمج قدراتها عبر هجمات تعاونية خاصة.', 'A web-slinging hero, a thunder god, and a talking raccoon share the roster.', 'بطل يتأرجح بالشبكة وإله الرعد وراكون متكلم في قائمة الشخصيات.'], steamAppId: 2767030 },
  { id: 'animal-crossing-new-horizons', title: 'Animal Crossing: New Horizons', titleAr: 'أنيمال كروسينغ: نيو هورايزنز', aliases: ['Animal Crossing', 'New Horizons'], year: 2020, genresEn: 'Life Simulation|Social', genresAr: 'محاكاة حياة|اجتماعي', platforms: ['Nintendo'], studio: 'Nintendo', clues: ['A resident turns a deserted island into a peaceful home.', 'ساكن يحول جزيرة مهجورة إلى منزل هادئ.', 'Fishing, decorating, and collecting seasonal items fill the real-time days.', 'الصيد والتزيين وجمع العناصر الموسمية تملأ الأيام بالوقت الحقيقي.', 'A tanuki shopkeeper offers a loan that can be paid back at your own pace.', 'تاجر راكوني يعرض قرضاً يمكن سداده على مهل.'] },
  { id: 'pokemon-red-blue', title: 'Pokémon Red and Blue', titleAr: 'بوكيمون الأحمر والأزرق', aliases: ['Pokemon Red', 'Pokemon Blue', 'Pokémon Red'], year: 1996, genresEn: 'RPG|Creature Collection', genresAr: 'تقمص أدوار|جمع المخلوقات', platforms: ['Nintendo'], studio: 'Game Freak', clues: ['A young trainer travels a region to complete a creature encyclopedia.', 'مدرب صغير يسافر عبر منطقة لإكمال موسوعة المخلوقات.', 'Turn-based battles and elemental types reward careful team building.', 'المعارك التناوبية والأنواع العنصرية تكافئ بناء الفريق بعناية.', 'A round yellow electric mascot is one of gaming’s most recognized faces.', 'تميمة كهربائية صفراء مستديرة من أشهر وجوه الألعاب.'] },
  { id: 'the-legend-of-zelda-breath-of-the-wild', title: 'The Legend of Zelda: Breath of the Wild', titleAr: 'ذا ليجند أوف زيلدا: بريث أوف ذا وايلد', aliases: ['Breath of the Wild', 'BOTW', 'Zelda BOTW'], year: 2017, genresEn: 'Action Adventure|Open World', genresAr: 'مغامرة أكشن|عالم مفتوح', platforms: ['Nintendo'], studio: 'Nintendo EPD', clues: ['A hero awakens after a century to explore a kingdom in ruins.', 'بطل يستيقظ بعد قرن لاستكشاف مملكة مدمرة.', 'Almost every surface can be climbed, and weather affects travel.', 'يمكن تسلق معظم الأسطح ويؤثر الطقس في التنقل.', 'A tiny blue tablet helps solve ancient shrines and control machinery.', 'لوح أزرق صغير يساعد على حل المزارات القديمة والتحكم بالآلات.'] },
  { id: 'tetris', title: 'Tetris', titleAr: 'تتريس', aliases: ['Tetris Game'], year: 1984, genresEn: 'Puzzle|Arcade', genresAr: 'ألغاز|أركيد', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'], studio: 'Alexey Pajitnov', clues: ['Players rotate falling geometric pieces to complete solid rows.', 'يدير اللاعبون قطعاً هندسية ساقطة لإكمال صفوف متراصة.', 'Cleared lines make room, but an uneven stack can end the round.', 'الصفوف المحذوفة تفسح مساحة لكن التكدس غير المتوازن ينهي الجولة.', 'A long straight piece is often saved to clear four lines at once.', 'تُحفظ قطعة مستقيمة طويلة غالباً لمسح أربعة صفوف دفعة واحدة.'] },
  { id: 'sonic-mania', title: 'Sonic Mania', titleAr: 'سونيك مانيا', aliases: ['Sonic Mania Plus'], year: 2017, genresEn: 'Platformer|Action', genresAr: 'منصات|أكشن', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'PagodaWest Games', clues: ['A speedy blue hero races through colorful side-scrolling zones.', 'بطل أزرق سريع يركض عبر مناطق جانبية ملونة.', 'Golden rings protect the hero from a single hit.', 'الحلقات الذهبية تحمي البطل من ضربة واحدة.', 'A red echidna and a two-tailed fox join the familiar cast.', 'إيكيدنا أحمر وثعلب بذيليْن ينضمان إلى الشخصيات المعروفة.'], steamAppId: 584400 },
  { id: 'ori-and-the-will-of-the-wisps', title: 'Ori and the Will of the Wisps', titleAr: 'أوري وإرادة الخصل', aliases: ['Ori and the Will of the Wisps', 'Ori 2'], year: 2020, genresEn: 'Metroidvania|Platformer', genresAr: 'ميترويدفينيا|منصات', platforms: ['PC', 'Xbox', 'Nintendo'], studio: 'Moon Studios', clues: ['A small glowing forest spirit searches for a missing owl friend.', 'روح غابة صغيرة متوهجة تبحث عن صديقها البومة المفقود.', 'Fluid movement chains wall jumps, glides, and aerial dashes.', 'حركة انسيابية تجمع قفز الجدران والانزلاق والاندفاع الجوي.', 'A white guardian navigates a world painted with luminous forests.', 'حارس أبيض يتنقل في عالم مرسوم بغابات مضيئة.'], steamAppId: 1057090 },
  { id: 'the-sims-4', title: 'The Sims 4', titleAr: 'ذا سيمز 4', aliases: ['Sims 4', 'The Sims'], year: 2014, genresEn: 'Life Simulation|Sandbox', genresAr: 'محاكاة حياة|عالم مفتوح', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Maxis', clues: ['Players create virtual people and guide their daily lives.', 'ينشئ اللاعبون أشخاصاً افتراضيين ويوجهون حياتهم اليومية.', 'Needs, relationships, careers, and homes shape each household story.', 'الاحتياجات والعلاقات والمهن والمنازل تشكل قصة كل أسرة.', 'A green diamond hovering above a character signals their active control.', 'ماسة خضراء تحوم فوق الشخصية وتشير إلى التحكم النشط بها.'], steamAppId: 1222670 },
  { id: 'final-fantasy-xiv', title: 'Final Fantasy XIV Online', titleAr: 'فاينل فانتسي 14 أونلاين', aliases: ['Final Fantasy 14', 'FFXIV', 'FF14'], year: 2013, genresEn: 'MMORPG|Fantasy', genresAr: 'لعبة تقمص أدوار جماعية ضخمة|فانتازيا', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'Square Enix', clues: ['Adventurers from many lands unite to protect a world called Eorzea.', 'مغامرون من أراضٍ عديدة يتحدون لحماية عالم يُدعى إيورزيا.', 'One character can switch between many combat jobs and crafting classes.', 'يمكن لشخصية واحدة التبديل بين وظائف قتالية وفئات صناعة عديدة.', 'A cheerful moogle and a dramatic recurring theme are familiar sights and sounds.', 'مخلوق موغل مرح وموسيقى درامية متكررة من العلامات المعروفة.'], steamAppId: 39210 },
  { id: 'journey', title: 'Journey', titleAr: 'جورني', aliases: ['Journey Game'], year: 2012, genresEn: 'Adventure|Art Game', genresAr: 'مغامرة|لعبة فنية', platforms: ['PC', 'PlayStation'], studio: 'Thatgamecompany', clues: ['A lone traveler crosses a vast desert toward a distant mountain.', 'مسافر وحيد يعبر صحراء شاسعة نحو جبل بعيد.', 'A scarf grants brief flights and grows as hidden symbols are found.', 'وشاح يمنح طيراناً قصيراً ويطول عند العثور على الرموز المخفية.', 'Wordless online companions can communicate only through a musical chime.', 'رفاق عبر الإنترنت بلا كلمات لا يتواصلون إلا بنغمة موسيقية.'], steamAppId: 638230 },
  { id: 'dark-souls-remastered', title: 'Dark Souls Remastered', titleAr: 'دارك سولز ريماسترد', aliases: ['Dark Souls', 'Dark Souls 1'], year: 2018, genresEn: 'Action RPG|Dark Fantasy', genresAr: 'أكشن تقمص أدوار|فانتازيا مظلمة', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'FromSoftware', clues: ['An undead wanderer journeys through a kingdom caught in a fading age.', 'رحّالة غير ميت يجوب مملكة عالقة في عصر آفل.', 'Bonfires offer rest, but most defeated foes return after resting.', 'النيران توفر الراحة لكن معظم الأعداء يعودون بعد الاستراحة.', 'A quiet knight with a sun emblem inspires a famous gesture of praise.', 'فارس هادئ بشعار الشمس ألهم إيماءة شهيرة للمديح.'], steamAppId: 570940 },
  { id: 'mass-effect-legendary-edition', title: 'Mass Effect Legendary Edition', titleAr: 'ماس إفكت ليجندري إديشن', aliases: ['Mass Effect', 'Mass Effect Legendary'], year: 2021, genresEn: 'RPG|Sci-Fi', genresAr: 'تقمص أدوار|خيال علمي', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'BioWare', clues: ['A commander assembles a diverse crew to face a galaxy-wide threat.', 'قائد يجمع طاقماً متنوعاً لمواجهة تهديد يشمل المجرة.', 'Dialogue choices can shape friendships, loyalty, and future events.', 'خيارات الحوار قد تشكل الصداقات والولاء والأحداث القادمة.', 'A blue-skinned asari scientist and a gruff turian veteran join the crew.', 'عالمة أزرقاء من الأساري ومحارب تورياتي فظ ينضمان إلى الطاقم.'], steamAppId: 1328670 },
  { id: 'hades-2', title: 'Hades II', titleAr: 'هاديس 2', aliases: ['Hades 2'], year: 2024, genresEn: 'Roguelike|Action', genresAr: 'روجلايك|أكشن', platforms: ['PC'], studio: 'Supergiant Games', clues: ['A young witch ventures through the underworld to challenge a titan.', 'ساحرة شابة تخوض العالم السفلي لتتحدى جبّاراً.', 'Incantations and gathering ingredients complement fast combat runs.', 'التعاويذ وجمع المكونات يكملان جولات القتال السريعة.', 'The protagonist is the sister of a prince known for repeated escape attempts.', 'البطلة أخت أمير معروف بمحاولات الهروب المتكررة.'], steamAppId: 1145350 },
  { id: 'the-last-of-us-part-i', title: 'The Last of Us Part I', titleAr: 'ذا لاست أوف أس الجزء الأول', aliases: ['The Last of Us', 'Last of Us Part 1', 'TLOU'], year: 2022, genresEn: 'Action Adventure|Survival', genresAr: 'مغامرة أكشن|بقاء', platforms: ['PC', 'PlayStation'], studio: 'Naughty Dog', clues: ['A hardened smuggler escorts a teenager across a post-pandemic country.', 'مهرب قاسٍ يرافق مراهقة عبر بلاد ما بعد الوباء.', 'Infected enemies react to sound, making stealth and listening vital.', 'الأعداء المصابون يتفاعلون مع الصوت مما يجعل التسلل والإنصات مهمين.', 'A guitar, a broken watch, and a cordyceps outbreak shape the story.', 'غيتار وساعة مكسورة وتفشي فطر كورديسيبس تشكل القصة.'] },
  { id: 'uncharted-4', title: 'Uncharted 4: A Thief’s End', titleAr: 'أنشارتد 4: نهاية لص', aliases: ['Uncharted 4', 'A Thief’s End'], year: 2016, genresEn: 'Action Adventure|Platformer', genresAr: 'مغامرة أكشن|منصات', platforms: ['PC', 'PlayStation'], studio: 'Naughty Dog', clues: ['A retired treasure hunter returns for one last adventure with his brother.', 'صياد كنوز متقاعد يعود لمغامرة أخيرة مع شقيقه.', 'A grappling hook helps swing across cliffs and pull objects.', 'خطاف يساعد على التأرجح بين المنحدرات وسحب الأشياء.', 'A pirate utopia and a journal full of clues lead the expedition.', 'يوتوبيا قراصنة ومذكرات مليئة بالدلائل تقود الرحلة.'], steamAppId: 1659420 },
  { id: 'ghost-of-tsushima', title: 'Ghost of Tsushima', titleAr: 'غوست أوف تسوشيما', aliases: ['Ghost of Tsushima'], year: 2020, genresEn: 'Action Adventure|Open World', genresAr: 'مغامرة أكشن|عالم مفتوح', platforms: ['PC', 'PlayStation'], studio: 'Sucker Punch Productions', clues: ['A samurai defends an island during a Mongol invasion.', 'ساموراي يدافع عن جزيرة أثناء غزو مغولي.', 'Wind gusts and foxes guide exploration instead of a crowded compass.', 'هبّات الرياح والثعالب توجه الاستكشاف بدلاً من بوصلة مزدحمة.', 'A white fox leads the warrior to shrines across a Japanese landscape.', 'ثعلب أبيض يقود المحارب إلى المزارات في مشهد ياباني.'], steamAppId: 2215430 },
  { id: 'the-elder-scrolls-online', title: 'The Elder Scrolls Online', titleAr: 'ذا إلدر سكرولز أونلاين', aliases: ['Elder Scrolls Online', 'ESO'], year: 2014, genresEn: 'MMORPG|Fantasy', genresAr: 'لعبة تقمص أدوار جماعية ضخمة|فانتازيا', platforms: ['PC', 'PlayStation', 'Xbox'], studio: 'ZeniMax Online Studios', clues: ['Adventurers explore the continent of Tamriel together online.', 'مغامرون يستكشفون قارة تامريل معاً عبر الإنترنت.', 'Characters can combine skill lines and weapons in flexible builds.', 'يمكن للشخصيات دمج مسارات المهارات والأسلحة في تشكيلات مرنة.', 'A daedric prince threatens the world from a realm called Coldharbour.', 'أمير ديدري يهدد العالم من عالم يُدعى كولد هاربور.'], steamAppId: 306130 },
  { id: 'no-mans-sky', title: 'No Man’s Sky', titleAr: 'نو مانز سكاي', aliases: ['No Mans Sky', 'NMS'], year: 2016, genresEn: 'Survival|Exploration', genresAr: 'بقاء|استكشاف', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Hello Games', clues: ['A lone explorer travels among a practically endless number of planets.', 'مستكشف وحيد يتنقل بين عدد هائل من الكواكب.', 'A handheld multitool scans, mines, and helps defend against dangers.', 'أداة يدوية متعددة الاستخدامات تمسح وتستخرج الموارد وتدافع عن الأخطار.', 'A colorful starship and a mysterious atlas guide interstellar travel.', 'سفينة فضائية ملونة وأطلس غامض يوجهان السفر بين النجوم.'], steamAppId: 275850 },
  { id: 'the-forest', title: 'The Forest', titleAr: 'ذا فورست', aliases: ['Forest Game'], year: 2018, genresEn: 'Survival Horror|Open World', genresAr: 'رعب وبقاء|عالم مفتوح', platforms: ['PC', 'PlayStation'], studio: 'Endnight Games', clues: ['A plane-crash survivor searches a wooded peninsula for a missing child.', 'ناجٍ من تحطم طائرة يبحث في شبه جزيرة حرجية عن طفل مفقود.', 'Players build shelters while strange inhabitants stalk the woods.', 'يبني اللاعبون الملاجئ بينما يطاردهم سكان غريبون في الغابة.', 'A red paint disguise and a cave network offer unsettling clues.', 'طلاء أحمر للتخفي وشبكة كهوف يقدمان دلائل مقلقة.'], steamAppId: 242760 },
  { id: 'sons-of-the-forest', title: 'Sons of the Forest', titleAr: 'أبناء الغابة', aliases: ['Sons Of The Forest'], year: 2024, genresEn: 'Survival Horror|Open World', genresAr: 'رعب وبقاء|عالم مفتوح', platforms: ['PC'], studio: 'Endnight Games', clues: ['A search team investigates a remote island after a helicopter crash.', 'فريق بحث يحقق في جزيرة نائية بعد تحطم مروحية.', 'A companion can be given simple tasks while the player builds a base.', 'يمكن تكليف رفيق بمهام بسيطة بينما يبني اللاعب قاعدة.', 'A three-armed woman and a loyal companion named Kelvin are memorable.', 'امرأة بثلاثة أذرع ورفيق وفي اسمه كلفن من الشخصيات اللافتة.'], steamAppId: 1326470 },
  { id: 'outer-wilds', title: 'Outer Wilds', titleAr: 'أوتر وايلدز', aliases: ['OuterWilds'], year: 2019, genresEn: 'Exploration|Puzzle', genresAr: 'استكشاف|ألغاز', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Mobius Digital', clues: ['A curious astronaut explores a tiny solar system full of secrets.', 'رائد فضاء فضولي يستكشف نظاماً شمسياً صغيراً مليئاً بالأسرار.', 'Knowledge is the only progression carried between repeated loops.', 'المعرفة هي التقدم الوحيد الذي ينتقل بين الحلقات المتكررة.', 'A campfire, a banjo, and a star that repeatedly goes supernova frame the mystery.', 'نار مخيم وبانجو ونجم ينفجر مراراً يحيط بالغموض.'], steamAppId: 753640 },
  { id: 'disco-elysium', title: 'Disco Elysium', titleAr: 'ديسكو إليسيوم', aliases: ['Disco Elysium The Final Cut'], year: 2019, genresEn: 'RPG|Mystery', genresAr: 'تقمص أدوار|غموض', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'ZA/UM', clues: ['A detective wakes with amnesia in a politically divided seaside district.', 'محقق يستيقظ فاقداً للذاكرة في حي ساحلي منقسم سياسياً.', 'A skill system lets inner voices argue with the protagonist.', 'نظام المهارات يسمح للأصوات الداخلية بالجدال مع البطل.', 'A necktie, a karaoke song, and a strange insect become unforgettable.', 'ربطة عنق وأغنية كاريوكي وحشرة غريبة تصبح تفاصيل لا تُنسى.'], steamAppId: 632470 },
  { id: 'risk-of-rain-2', title: 'Risk of Rain 2', titleAr: 'ريسك أوف رين 2', aliases: ['Risk of Rain', 'RoR2'], year: 2020, genresEn: 'Roguelike|Third-Person Shooter', genresAr: 'روجلايك|تصويب منظور ثالث', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Hopoo Games', clues: ['Survivors battle escalating alien threats on a mysterious planet.', 'ناجون يقاتلون أخطاراً فضائية متصاعدة على كوكب غامض.', 'The longer a run lasts, the more difficult enemies and bosses become.', 'كلما طالت المحاولة ازدادت صعوبة الأعداء والزعماء.', 'A lunar teleporter and dozens of stacking items reshape every run.', 'ناقل قمري وعشرات الأدوات المتراكمة تغير كل محاولة.'], steamAppId: 632360 },
  { id: 'the-binding-of-isaac-rebirth', title: 'The Binding of Isaac: Rebirth', titleAr: 'ذا بايندنغ أوف آيزاك: ريبيرث', aliases: ['The Binding of Isaac', 'Isaac Rebirth'], year: 2014, genresEn: 'Roguelike|Bullet Hell', genresAr: 'روجلايك|جحيم الرصاص', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo'], studio: 'Nicalis', clues: ['A frightened child escapes through a basement filled with bizarre creatures.', 'طفل خائف يهرب عبر قبو مليء بمخلوقات غريبة.', 'Tears are used as projectiles, and item combinations can be unpredictable.', 'تُستخدم الدموع كمقذوفات وقد تكون تركيبات الأدوات غير متوقعة.', 'A biblical story of sacrifice inspires a very strange dungeon crawler.', 'قصة كتابية عن التضحية تلهم لعبة زحف غريبة جداً.'], steamAppId: 250900 },
  { id: 'slay-the-spire', title: 'Slay the Spire', titleAr: 'سلاي ذا سباير', aliases: ['Slay the Spire'], year: 2019, genresEn: 'Deck-Building|Roguelike', genresAr: 'بناء أوراق|روجلايك', platforms: ['PC', 'PlayStation', 'Xbox', 'Nintendo', 'Mobile'], studio: 'Mega Crit', clues: ['Adventurers climb a dangerous tower using a deck of cards.', 'مغامرون يتسلقون برجاً خطيراً باستخدام مجموعة أوراق.', 'Each victory adds a card or relic that changes future battles.', 'كل انتصار يضيف بطاقة أو قطعة أثرية تغير المعارك اللاحقة.', 'A silent hunter, ironclad warrior, and defecting automaton are playable.', 'صياد صامت ومحارب مدرع وآلة متمردة شخصيات قابلة للعب.'], steamAppId: 646570 },
  { id: 'inscryption', title: 'Inscryption', titleAr: 'إنسكريپشن', aliases: ['Inscryption Game'], year: 2021, genresEn: 'Deck-Building|Horror', genresAr: 'بناء أوراق|رعب', platforms: ['PC', 'PlayStation', 'Nintendo'], studio: 'Daniel Mullins Games', clues: ['A card game unfolds in a dim cabin under the gaze of a masked host.', 'لعبة أوراق تجري في كوخ خافت تحت نظر مضيف مقنع.', 'Cards can be sacrificed to pay the cost of stronger creatures.', 'يمكن التضحية بالبطاقات لدفع تكلفة مخلوقات أقوى.', 'A talking stoat and a camera puzzle hint that the table is only part of the mystery.', 'قاقم متكلم وألغاز كاميرا تلمح إلى أن الطاولة جزء من اللغز فقط.'], steamAppId: 1092790 },
];

export const GAME_POOL: DailyGuessGame[] = seeds.map(makeGame);

const EPOCH_DATE = '2026-12-21';
const MAX_ATTEMPTS = 5;
const TOKEN_VERSION = 1;
const COVER_TIMEOUT_MS = 3000;
const SUPABASE_TIMEOUT_MS = 4000;
const COMPLETION_TOKEN_TTL_SECONDS = 48 * 60 * 60;
const DAILY_CACHE_CONTROL = 'public, s-maxage=86400, stale-while-revalidate=86400';

class DailyGuessSecretNotConfigured extends Error {}

function getServerEnv(name: string): string | undefined {
  const runtime = globalThis as typeof globalThis & { process?: { env?: Record<string, string | undefined> } };
  return runtime.process?.env?.[name];
}

function signingSecret(): string {
  const secret = getServerEnv('DAILY_GUESS_SECRET')?.trim();
  if (!secret) throw new DailyGuessSecretNotConfigured();
  return secret;
}

function parseDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) return null;
  return value;
}

export function getUtcDate(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function getPuzzleNumber(date: string): number {
  const parsedDate = parseDate(date);
  const parsedEpoch = parseDate(EPOCH_DATE);
  if (!parsedDate || !parsedEpoch) return 1;
  const daysSinceEpoch = Math.floor((Date.parse(`${parsedDate}T00:00:00.000Z`) - Date.parse(`${parsedEpoch}T00:00:00.000Z`)) / 86_400_000);
  return Math.max(daysSinceEpoch + 1, 1);
}

export function isFutureDate(date: string, todayUtc = getUtcDate()): boolean {
  return !parseDate(date) || !parseDate(todayUtc) || date > todayUtc;
}

function dailyOrder(): DailyGuessGame[] {
  const ordered = [...GAME_POOL];
  let state = 0x6d2b79f5;
  const random = () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
  for (let index = ordered.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [ordered[index], ordered[swapIndex]] = [ordered[swapIndex], ordered[index]];
  }
  return ordered;
}

const ORDERED_GAMES = dailyOrder();

export function selectDailyGame(date: string): DailyGuessGame {
  const puzzleNumber = getPuzzleNumber(date);
  return ORDERED_GAMES[(puzzleNumber - 1) % ORDERED_GAMES.length];
}

function normalizeText(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[®™:’'“”".!?,\-–—_]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function resolveGuess(value: unknown): DailyGuessGame | null {
  if (typeof value !== 'string' || value.length < 1 || value.length > 180) return null;
  const normalized = normalizeText(value);
  if (!normalized) return null;
  return GAME_POOL.find((game) => [game.id, game.title, game.titleAr, ...game.aliases]
    .some((candidate) => normalizeText(candidate) === normalized)) ?? null;
}

function overlapComparison(guessed: string[], answer: string[]): MatchComparison {
  const guessedSet = new Set(guessed.map(normalizeText));
  const answerSet = new Set(answer.map(normalizeText));
  const overlap = [...guessedSet].filter((value) => answerSet.has(value)).length;
  if (overlap === answerSet.size && overlap === guessedSet.size) return 'exact';
  return overlap > 0 ? 'partial' : 'miss';
}

export function compareGames(guess: DailyGuessGame, answer: DailyGuessGame): DailyGuessComparison {
  return {
    year: guess.year === answer.year ? 'exact' : guess.year > answer.year ? 'higher' : 'lower',
    genre: overlapComparison(guess.genres_en, answer.genres_en),
    platform: overlapComparison(guess.platforms, answer.platforms),
    studio: normalizeText(guess.studio) === normalizeText(answer.studio) ? 'exact' : 'miss',
  };
}

function maskTitle(title: string): string {
  return title.split(/(\s+|[:–—-])/).map((part) => {
    if (!part.trim() || /^\s+$/.test(part) || /^[:–—-]$/.test(part)) return part;
    const characters = Array.from(part);
    return characters.map((character, index) => index === 0 || !/[\p{L}\p{N}]/u.test(character) ? character : '_').join(' ');
  }).join('');
}

function buildUnlockedClues(answer: DailyGuessGame, attemptNumber: number, correct: boolean): Record<string, unknown> {
  const misses = correct ? Math.max(attemptNumber - 1, 0) : attemptNumber;
  const finished = correct || attemptNumber >= MAX_ATTEMPTS;
  const blurLevels = [24, 18, 12, 7, 3];
  const clues: Record<string, unknown> = {
    blurLevel: finished ? 0 : blurLevels[Math.min(attemptNumber, MAX_ATTEMPTS - 1)],
    genres_ar: answer.genres_ar,
    genres_en: answer.genres_en,
    platforms: answer.platforms,
  };
  if (misses >= 1) {
    clues.releaseYear = answer.year;
    clues.clue1_ar = answer.clue1_ar;
    clues.clue1_en = answer.clue1_en;
  }
  if (misses >= 2) {
    clues.studio = answer.studio;
    clues.clue2_ar = answer.clue2_ar;
    clues.clue2_en = answer.clue2_en;
  }
  if (misses >= 3) {
    clues.clue3_ar = answer.clue3_ar;
    clues.clue3_en = answer.clue3_en;
  }
  if (misses >= 4 && !correct) clues.maskedTitle = maskTitle(answer.title);
  return clues;
}

interface AttemptState {
  version: number;
  date: string;
  guesses: string[];
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function hmacSignature(payload: string, secret = signingSecret()): Uint8Array {
  return new Uint8Array(createHmac('sha256', secret).update(payload).digest());
}

function createAttemptToken(date: string, guesses: string[]): string {
  const payload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ version: TOKEN_VERSION, date, guesses })));
  const signature = bytesToBase64Url(hmacSignature(payload));
  return `${payload}.${signature}`;
}

function verifyAttemptToken(value: unknown, date: string): AttemptState | null {
  const secret = signingSecret();
  if (typeof value !== 'string' || value.length > 2048) return null;
  const [payload, signature, extra] = value.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  try {
    const expected = hmacSignature(payload, secret);
    const provided = base64UrlToBytes(signature);
    if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return null;
    const parsed: unknown = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload)));
    if (!isRecord(parsed) || parsed.version !== TOKEN_VERSION || parsed.date !== date || !Array.isArray(parsed.guesses)) return null;
    const guesses = parsed.guesses;
    if (guesses.length >= MAX_ATTEMPTS || guesses.some((id) => typeof id !== 'string' || !GAME_POOL.some((game) => game.id === id))) return null;
    if (new Set(guesses).size !== guesses.length) return null;
    return { version: TOKEN_VERSION, date, guesses: [...guesses] as string[] };
  } catch {
    return null;
  }
}

interface CompletionTokenPayload {
  version: number;
  date: string;
  puzzleNumber: number;
  won: boolean;
  attemptsUsed: number;
  maxAttempts: number;
  summary: { guesses: string[] };
  exp: number;
}

function createCompletionToken(input: Omit<CompletionTokenPayload, 'version' | 'exp'>): string {
  const tokenPayload: CompletionTokenPayload = {
    ...input,
    version: TOKEN_VERSION,
    exp: Math.floor(Date.now() / 1000) + COMPLETION_TOKEN_TTL_SECONDS,
  };
  const payload = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(tokenPayload)));
  const signature = bytesToBase64Url(hmacSignature(payload));
  return `${payload}.${signature}`;
}

function verifyCompletionToken(value: unknown): CompletionTokenPayload | null {
  const secret = signingSecret();
  if (typeof value !== 'string' || value.length > 8192) return null;
  const [payload, signature, extra] = value.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  try {
    const expected = hmacSignature(payload, secret);
    const provided = base64UrlToBytes(signature);
    if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return null;
    const parsed: unknown = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload)));
    if (!isRecord(parsed)
      || parsed.version !== TOKEN_VERSION
      || typeof parsed.date !== 'string'
      || parseDate(parsed.date) !== parsed.date
      || !Number.isSafeInteger(parsed.puzzleNumber)
      || parsed.puzzleNumber !== getPuzzleNumber(parsed.date)
      || typeof parsed.won !== 'boolean'
      || !Number.isInteger(parsed.attemptsUsed)
      || (parsed.attemptsUsed as number) < 1
      || (parsed.attemptsUsed as number) > MAX_ATTEMPTS
      || parsed.maxAttempts !== MAX_ATTEMPTS
      || !Number.isSafeInteger(parsed.exp)
      || (parsed.exp as number) <= Math.floor(Date.now() / 1000)
      || !isRecord(parsed.summary)
      || !Array.isArray(parsed.summary.guesses)
      || parsed.summary.guesses.length !== parsed.attemptsUsed
      || parsed.summary.guesses.some((id) => typeof id !== 'string' || !GAME_POOL.some((game) => game.id === id))
      || new Set(parsed.summary.guesses).size !== parsed.summary.guesses.length
      || (parsed.won && parsed.summary.guesses[parsed.summary.guesses.length - 1] !== selectDailyGame(parsed.date).id)) return null;
    return parsed as unknown as CompletionTokenPayload;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function queryValue(request: DailyGuessRequest, key: string): string | undefined {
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

function getBearerToken(request: DailyGuessRequest): string | null {
  const authorization = Object.entries(request.headers ?? {})
    .find(([name]) => name.toLowerCase() === 'authorization')?.[1];
  const value = Array.isArray(authorization) ? authorization[0] : authorization;
  if (typeof value !== 'string') return null;
  return /^Bearer\s+([^\s]+)$/i.exec(value.trim())?.[1] ?? null;
}

function getSupabaseConfig(): { url: string; serviceRoleKey: string } | null {
  const url = (getServerEnv('SUPABASE_URL') || getServerEnv('VITE_SUPABASE_URL'))?.trim().replace(/\/+$/, '');
  const serviceRoleKey = getServerEnv('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  return url && serviceRoleKey ? { url, serviceRoleKey } : null;
}

async function fetchSupabaseJson(url: string, init: RequestInit): Promise<{ ok: boolean; data: unknown }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SUPABASE_TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const data: unknown = await response.json().catch(() => null);
    return { ok: response.ok, data };
  } finally {
    clearTimeout(timeout);
  }
}

type AccessTokenVerification =
  | { userId: string }
  | { error: 'AUTH_REQUIRED' | 'RESULT_RECORDING_UNAVAILABLE' };

async function verifyAccessToken(accessToken: string): Promise<AccessTokenVerification> {
  const config = getSupabaseConfig();
  if (!config) return { error: 'RESULT_RECORDING_UNAVAILABLE' };
  try {
    const response = await fetchSupabaseJson(`${config.url}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: config.serviceRoleKey,
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });
    return response.ok && isRecord(response.data) && typeof response.data.id === 'string'
      ? { userId: response.data.id }
      : { error: 'AUTH_REQUIRED' };
  } catch {
    return { error: 'RESULT_RECORDING_UNAVAILABLE' };
  }
}

async function recordCompletionForUser(
  userId: string,
  completion: Omit<CompletionTokenPayload, 'version' | 'exp'>
): Promise<Record<string, unknown>> {
  const config = getSupabaseConfig();
  if (!config) throw new Error('RESULT_RECORDING_UNAVAILABLE');
  const response = await fetchSupabaseJson(`${config.url}/rest/v1/rpc/record_daily_challenge_result_for_user`, {
    method: 'POST',
    headers: {
      apikey: config.serviceRoleKey,
      Authorization: `Bearer ${config.serviceRoleKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      p_user_id: userId,
      p_challenge_type: 'guess_game',
      p_puzzle_date: completion.date,
      p_puzzle_number: completion.puzzleNumber,
      p_won: completion.won,
      p_attempts_used: completion.attemptsUsed,
      p_max_attempts: completion.maxAttempts,
      p_result_summary: completion.summary,
    }),
  });
  if (!response.ok || !isRecord(response.data)) throw new Error('RESULT_RECORDING_UNAVAILABLE');
  return response.data;
}

async function handleClaim(request: DailyGuessRequest, response: DailyGuessResponse, body: Record<string, unknown>): Promise<void> {
  const accessToken = getBearerToken(request);
  if (!accessToken) {
    sendJson(response, 401, { error: 'AUTH_REQUIRED' });
    return;
  }
  const verification = await verifyAccessToken(accessToken);
  if ('error' in verification) {
    const status = verification.error === 'AUTH_REQUIRED' ? 401 : 503;
    sendJson(response, status, { error: verification.error });
    return;
  }
  const completion = verifyCompletionToken(body.completionToken);
  if (!completion || isFutureDate(completion.date)) {
    sendJson(response, 400, { error: 'INVALID_COMPLETION_TOKEN' });
    return;
  }
  try {
    const recordedProfile = await recordCompletionForUser(verification.userId, completion);
    sendJson(response, 200, { recordedProfile });
  } catch {
    sendJson(response, 503, { error: 'RESULT_RECORDING_UNAVAILABLE' });
  }
}

function sendJson(response: DailyGuessResponse, status: number, body: unknown): void {
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.status(status).json(body);
}

function getAnswerPayload(answer: DailyGuessGame): Record<string, unknown> {
  return {
    title: answer.title,
    titleAr: answer.titleAr,
    year: answer.year,
    studio: answer.studio,
    genres_ar: answer.genres_ar,
    genres_en: answer.genres_en,
    funFact_ar: answer.clue3_ar,
    funFact_en: answer.clue3_en,
    blurLevel: 0,
    pcCatalogSlug: answer.pcCatalogSlug,
  };
}

async function handleGet(request: DailyGuessRequest, response: DailyGuessResponse): Promise<void> {
  const date = parseDate(queryValue(request, 'date') ?? getUtcDate());
  if (!date) {
    sendJson(response, 400, { error: 'INVALID_DATE' });
    return;
  }
  if (isFutureDate(date)) {
    sendJson(response, 400, { error: 'FUTURE_DATE_NOT_ALLOWED' });
    return;
  }
  const answer = selectDailyGame(date);

  if (queryValue(request, 'asset') === 'cover') {
    if (!answer.steamAppId) {
      sendJson(response, 404, { error: 'COVER_UNAVAILABLE' });
      return;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), COVER_TIMEOUT_MS);
    try {
      const upstream = await fetch(`https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${answer.steamAppId}/header.jpg`, {
        signal: controller.signal,
        redirect: 'error',
        headers: { Accept: 'image/jpeg' },
      });
      if (!upstream.ok || !upstream.headers.get('content-type')?.toLowerCase().startsWith('image/')) {
        sendJson(response, 404, { error: 'COVER_UNAVAILABLE' });
        return;
      }
      const bytes = new Uint8Array(await upstream.arrayBuffer());
      if (!bytes.length) {
        sendJson(response, 404, { error: 'COVER_UNAVAILABLE' });
        return;
      }
      response.setHeader('Content-Type', 'image/jpeg');
      response.setHeader('Cache-Control', 'public, s-maxage=86400');
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.status(200).send(bytes);
    } catch {
      sendJson(response, 404, { error: 'COVER_UNAVAILABLE' });
    } finally {
      clearTimeout(timeout);
    }
    return;
  }

  const attemptToken = createAttemptToken(date, []);
  response.setHeader('Cache-Control', DAILY_CACHE_CONTROL);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  sendJson(response, 200, {
    puzzleNumber: getPuzzleNumber(date),
    date,
    maxAttempts: MAX_ATTEMPTS,
    // Exclude the selected game so its title, aliases, and slug are not disclosed by the public endpoint.
    candidates: GAME_POOL.filter((game) => game.id !== answer.id).map(({ id, title, titleAr, aliases }) => ({ id, title, titleAr, aliases })),
    initialClue: {
      genres_ar: answer.genres_ar,
      genres_en: answer.genres_en,
      platforms: answer.platforms,
      blurLevel: 24,
    },
    hasCoverImage: Boolean(answer.steamAppId),
    nextResetUtc: `${new Date(Date.parse(`${date}T00:00:00.000Z`) + 86_400_000).toISOString().slice(0, 10)}T00:00:00.000Z`,
    attemptToken,
  });
}

async function handlePost(request: DailyGuessRequest, response: DailyGuessResponse): Promise<void> {
  const body = parseBody(request.body);
  if (!body) {
    sendJson(response, 400, { error: 'INVALID_REQUEST' });
    return;
  }
  if (body.action === 'claim') {
    await handleClaim(request, response, body);
    return;
  }
  const date = parseDate(typeof body.date === 'string' ? body.date : getUtcDate());
  if (!date) {
    sendJson(response, 400, { error: 'INVALID_DATE' });
    return;
  }
  if (isFutureDate(date)) {
    sendJson(response, 400, { error: 'FUTURE_DATE_NOT_ALLOWED' });
    return;
  }
  const state = verifyAttemptToken(body.attemptToken, date);
  if (!state) {
    sendJson(response, 400, { error: 'INVALID_ATTEMPT_TOKEN' });
    return;
  }
  if (body.previousGuesses !== undefined) {
    if (!Array.isArray(body.previousGuesses) || body.previousGuesses.length !== state.guesses.length || body.previousGuesses.some((id, index) => id !== state.guesses[index])) {
      sendJson(response, 400, { error: 'INVALID_GUESS_HISTORY' });
      return;
    }
  }
  if (state.guesses.length >= MAX_ATTEMPTS) {
    sendJson(response, 400, { error: 'ATTEMPTS_EXHAUSTED' });
    return;
  }
  const guess = resolveGuess(body.guessId);
  if (!guess) {
    sendJson(response, 400, { error: 'UNKNOWN_GUESS' });
    return;
  }
  if (state.guesses.includes(guess.id)) {
    sendJson(response, 400, { error: 'DUPLICATE_GUESS' });
    return;
  }

  const answer = selectDailyGame(date);
  const correct = guess.id === answer.id;
  const attemptNumber = state.guesses.length + 1;
  const finished = correct || attemptNumber >= MAX_ATTEMPTS;
  const nextGuesses = [...state.guesses, guess.id];
  const nextToken = createAttemptToken(date, nextGuesses);

  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  const result: Record<string, unknown> = {
    correct,
    guessMeta: {
      id: guess.id,
      title: guess.title,
      titleAr: guess.titleAr,
      year: guess.year,
      genres_ar: guess.genres_ar,
      genres_en: guess.genres_en,
      platforms: guess.platforms,
      studio: guess.studio,
    },
    comparison: compareGames(guess, answer),
    unlockedClues: buildUnlockedClues(answer, attemptNumber, correct),
    finished,
    attemptNumber,
    attemptsRemaining: Math.max(MAX_ATTEMPTS - attemptNumber, 0),
    attemptToken: nextToken,
  };
  if (finished) {
    const completion = {
      date,
      puzzleNumber: getPuzzleNumber(date),
      won: correct,
      attemptsUsed: attemptNumber,
      maxAttempts: MAX_ATTEMPTS,
      summary: { guesses: nextGuesses },
    };
    const completionToken = createCompletionToken(completion);
    result.answer = getAnswerPayload(answer);
    result.completionToken = completionToken;

    const accessToken = getBearerToken(request);
    if (accessToken) {
      const verification = await verifyAccessToken(accessToken);
      if ('error' in verification) {
        result.recordingError = verification.error;
      } else {
        try {
          result.recordedProfile = await recordCompletionForUser(verification.userId, completion);
        } catch {
          result.recordingError = 'RESULT_RECORDING_UNAVAILABLE';
        }
      }
    }
  }
  sendJson(response, 200, result);
}

export default async function handler(request: DailyGuessRequest, response: DailyGuessResponse): Promise<void> {
  try {
    const method = (request.method ?? 'GET').toUpperCase();
    if (method === 'GET') {
      await handleGet(request, response);
      return;
    }
    if (method === 'POST') {
      await handlePost(request, response);
      return;
    }
    sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
  } catch (error) {
    if (error instanceof DailyGuessSecretNotConfigured) {
      sendJson(response, 500, { error: 'DAILY_GUESS_SECRET is not configured on the server.' });
      return;
    }
    sendJson(response, 500, { error: 'DAILY_CHALLENGE_UNAVAILABLE' });
  }
}