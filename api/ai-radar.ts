interface AiRadarRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface AiRadarResponse {
  setHeader(name: string, value: string): void;
  status(code: number): AiRadarResponse;
  json(body: unknown): void;
}

type NewsCategory = 'models' | 'gamedev_ai' | 'dev_tools' | 'open_source';
type OfferCategory = 'coding' | 'models_api' | 'art_audio' | 'hosting';
type StudentCategory = 'ai_coding' | 'domains_cloud' | 'gamedev_design';

interface NewsItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  source: string;
  category: NewsCategory;
  publishedAt: string | null;
}

interface RadarPayload {
  fetchedAt: string;
  sourceMode: 'live' | 'fallback';
  news: NewsItem[];
  offers: Array<{
    id: string;
    title_en: string;
    title_ar: string;
    provider: string;
    category: OfferCategory;
    perk_badge_en: string;
    perk_badge_ar: string;
    summary_en: string;
    summary_ar: string;
    url: string;
    free_forever: boolean;
  }>;
  studentPack: {
    url: string;
    perks: Array<{
      id: string;
      title_en: string;
      title_ar: string;
      provider: string;
      category: StudentCategory;
      summary_en: string;
      summary_ar: string;
      url: string;
    }>;
    activationGuide: Array<{ title_en: string; title_ar: string; description_en: string; description_ar: string }>;
  };
  sources: Record<string, 'ok' | 'error'>;
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const SOURCE_TIMEOUT_MS = 3500;
const RESPONSE_CACHE = 'public, s-maxage=900, stale-while-revalidate=3600';
const FEEDS = [
  { url: 'https://openai.com/news/rss.xml', host: 'openai.com', source: 'OpenAI' },
  { url: 'https://huggingface.co/blog/feed.xml', host: 'huggingface.co', source: 'Hugging Face' },
  { url: 'https://github.blog/feed/', host: 'github.blog', source: 'GitHub' },
  { url: 'https://blog.google/technology/ai/rss/', host: 'blog.google', source: 'Google AI' },
  { url: 'https://deepmind.google/blog/rss.xml', host: 'deepmind.google', source: 'Google DeepMind' },
] as const;

const OFFERS: RadarPayload['offers'] = [
  { id: 'gemini-api', title_en: 'Gemini API Free Tier', title_ar: 'الخطة المجانية لواجهة Gemini', provider: 'Google AI', category: 'models_api', perk_badge_en: 'Free request quota', perk_badge_ar: 'حصة مجانية للاستخدام', summary_en: 'Prototype game NPCs, dialogue, and creator workflows with a no-cost API tier subject to current rate limits.', summary_ar: 'أنشئ نماذج أولية لحوارات الشخصيات وأدوات المبدعين عبر حصة API مجانية وفق حدود الاستخدام الحالية.', url: 'https://ai.google.dev/gemini-api/docs/pricing', free_forever: true },
  { id: 'github-copilot-free', title_en: 'GitHub Copilot Free', title_ar: 'GitHub Copilot المجاني', provider: 'GitHub', category: 'coding', perk_badge_en: 'Free monthly usage', perk_badge_ar: 'استخدام شهري مجاني', summary_en: 'AI coding assistance with a free monthly allowance; usage and eligibility limits apply.', summary_ar: 'مساعدة برمجية بالذكاء الاصطناعي مع حصة شهرية مجانية، وتُطبق حدود الاستخدام والأهلية.', url: 'https://github.com/features/copilot', free_forever: true },
  { id: 'groq-api', title_en: 'Groq Developer API', title_ar: 'واجهة Groq للمطورين', provider: 'Groq', category: 'models_api', perk_badge_en: 'Free developer tier', perk_badge_ar: 'خطة مطورين مجانية', summary_en: 'Experiment with fast inference using available free developer limits and published rate caps.', summary_ar: 'جرّب الاستدلال السريع ضمن حدود المطورين المجانية وسقوف الاستخدام المنشورة.', url: 'https://console.groq.com/docs/rate-limits', free_forever: true },
  { id: 'cloudflare-workers-ai', title_en: 'Cloudflare Workers AI', title_ar: 'Cloudflare Workers AI', provider: 'Cloudflare', category: 'models_api', perk_badge_en: 'Daily free allocation', perk_badge_ar: 'حصة مجانية يومية', summary_en: 'Run supported open models at the edge with a daily allowance before usage-based billing.', summary_ar: 'شغّل نماذج مفتوحة مدعومة على الحافة مع حصة يومية قبل احتساب الاستخدام.', url: 'https://developers.cloudflare.com/workers-ai/platform/pricing/', free_forever: true },
  { id: 'huggingface-spaces', title_en: 'Hugging Face Spaces', title_ar: 'مساحات Hugging Face', provider: 'Hugging Face', category: 'hosting', perk_badge_en: 'Free community hardware', perk_badge_ar: 'استضافة مجتمعية مجانية', summary_en: 'Host and share small demos for game tools and AI creator experiments on available free hardware.', summary_ar: 'استضف وشارك نماذج صغيرة لأدوات الألعاب وتجارب المبدعين باستخدام الموارد المجانية المتاحة.', url: 'https://huggingface.co/spaces', free_forever: true },
  { id: 'openrouter-free', title_en: 'OpenRouter Free Models', title_ar: 'النماذج المجانية في OpenRouter', provider: 'OpenRouter', category: 'models_api', perk_badge_en: 'Selected free models', perk_badge_ar: 'نماذج مجانية محددة', summary_en: 'Try a rotating selection of free models; availability and request limits vary by model.', summary_ar: 'جرّب مجموعة متغيرة من النماذج المجانية؛ يختلف التوفر وحدود الطلبات حسب النموذج.', url: 'https://openrouter.ai/models?free=true', free_forever: true },
  { id: 'leonardo-free', title_en: 'Leonardo AI Free Plan', title_ar: 'خطة Leonardo AI المجانية', provider: 'Leonardo AI', category: 'art_audio', perk_badge_en: 'Daily token allowance', perk_badge_ar: 'رصيد يومي', summary_en: 'Create concept art and visual references with the free plan’s daily token allowance.', summary_ar: 'أنشئ رسومات مفاهيمية ومراجع بصرية باستخدام الرصيد اليومي للخطة المجانية.', url: 'https://leonardo.ai/pricing/', free_forever: true },
  { id: 'elevenlabs-free', title_en: 'ElevenLabs Free Tier', title_ar: 'الخطة المجانية من ElevenLabs', provider: 'ElevenLabs', category: 'art_audio', perk_badge_en: 'Monthly starter credits', perk_badge_ar: 'رصيد شهري للبدء', summary_en: 'Prototype voice and audio experiences with a limited monthly free allowance.', summary_ar: 'أنشئ نماذج أولية للصوت والتعليق باستخدام حصة شهرية مجانية محدودة.', url: 'https://elevenlabs.io/pricing', free_forever: true },
  { id: 'godot', title_en: 'Godot Engine', title_ar: 'محرك Godot', provider: 'Godot Foundation', category: 'coding', perk_badge_en: 'Free & open source', perk_badge_ar: 'مجاني ومفتوح المصدر', summary_en: 'Build 2D and 3D games with a community-driven engine under the MIT license.', summary_ar: 'طوّر ألعاباً ثنائية وثلاثية الأبعاد بمحرك مجتمعي مرخّص وفق MIT.', url: 'https://godotengine.org/license/', free_forever: true },
  { id: 'unity-personal', title_en: 'Unity Personal', title_ar: 'Unity Personal', provider: 'Unity', category: 'coding', perk_badge_en: 'Free eligible plan', perk_badge_ar: 'خطة مجانية للمؤهلين', summary_en: 'Start building with Unity Personal when your organization meets Unity’s current eligibility terms.', summary_ar: 'ابدأ التطوير عبر Unity Personal عند استيفاء شروط الأهلية الحالية من Unity.', url: 'https://unity.com/products/unity-personal', free_forever: true },
  { id: 'replit-starter', title_en: 'Replit Starter', title_ar: 'خطة Replit Starter', provider: 'Replit', category: 'hosting', perk_badge_en: 'Free starter tools', perk_badge_ar: 'أدوات بداية مجانية', summary_en: 'Explore browser-based coding and small prototypes on the current Starter plan limits.', summary_ar: 'جرّب البرمجة عبر المتصفح والنماذج الصغيرة ضمن حدود خطة Starter الحالية.', url: 'https://replit.com/pricing', free_forever: true },
  { id: 'vercel-hobby', title_en: 'Vercel Hobby', title_ar: 'خطة Vercel Hobby', provider: 'Vercel', category: 'hosting', perk_badge_en: 'Free personal projects', perk_badge_ar: 'مشاريع شخصية مجانية', summary_en: 'Deploy personal web projects on a free plan subject to Vercel’s usage and fair-use limits.', summary_ar: 'انشر مشاريع الويب الشخصية مجاناً وفق حدود الاستخدام وسياسة الاستخدام العادل لدى Vercel.', url: 'https://vercel.com/pricing', free_forever: true },
  { id: 'blender', title_en: 'Blender', title_ar: 'Blender', provider: 'Blender Foundation', category: 'art_audio', perk_badge_en: 'Free & open source', perk_badge_ar: 'مجاني ومفتوح المصدر', summary_en: 'Create 3D assets, animation, and renders for games with the free open-source Blender suite.', summary_ar: 'أنشئ أصولاً ثلاثية الأبعاد ورسومًا متحركة ومشاهد للألعاب باستخدام Blender المفتوح المصدر.', url: 'https://www.blender.org/about/license/', free_forever: true },
  { id: 'cloudflare-pages', title_en: 'Cloudflare Pages', title_ar: 'Cloudflare Pages', provider: 'Cloudflare', category: 'hosting', perk_badge_en: 'Free static hosting tier', perk_badge_ar: 'استضافة ثابتة مجانية', summary_en: 'Publish static game pages and portfolio projects with limits defined by the current plan.', summary_ar: 'انشر صفحات ألعاب ثابتة ومشاريعك ضمن حدود الخطة الحالية.', url: 'https://pages.cloudflare.com/', free_forever: true },
  { id: 'lm-studio', title_en: 'LM Studio', title_ar: 'LM Studio', provider: 'LM Studio', category: 'models_api', perk_badge_en: 'Run local models', perk_badge_ar: 'تشغيل نماذج محلياً', summary_en: 'Explore local model workflows on your own hardware; model licenses and hardware requirements vary.', summary_ar: 'جرّب تشغيل النماذج محلياً على جهازك؛ تختلف التراخيص ومتطلبات العتاد حسب النموذج.', url: 'https://lmstudio.ai/', free_forever: true },
];

const STUDENT_PACK: RadarPayload['studentPack'] = {
  url: 'https://education.github.com/pack',
  perks: [
    { id: 'gh-copilot', title_en: 'GitHub Copilot Pro', title_ar: 'GitHub Copilot Pro', provider: 'GitHub', category: 'ai_coding', summary_en: 'Eligible verified students can access Copilot benefits through the Pack; confirm current terms.', summary_ar: 'قد يحصل الطلاب المؤهلون والموثقون على مزايا Copilot عبر الباقة؛ تحقق من الشروط الحالية.', url: 'https://github.com/features/copilot' },
    { id: 'gh-codespaces', title_en: 'GitHub Codespaces', title_ar: 'GitHub Codespaces', provider: 'GitHub', category: 'ai_coding', summary_en: 'Cloud development environments with student allowances that may vary over time.', summary_ar: 'بيئات تطوير سحابية مع حصص للطلاب قد تتغير بمرور الوقت.', url: 'https://github.com/features/codespaces' },
    { id: 'jetbrains', title_en: 'JetBrains Student Pack', title_ar: 'باقة JetBrains للطلاب', provider: 'JetBrains', category: 'ai_coding', summary_en: 'Student access to JetBrains IDEs after verification through the official education program.', summary_ar: 'وصول الطلاب إلى أدوات JetBrains بعد التحقق عبر برنامج التعليم الرسمي.', url: 'https://www.jetbrains.com/community/education/' },
    { id: 'digitalocean', title_en: 'DigitalOcean Credits', title_ar: 'أرصدة DigitalOcean', provider: 'DigitalOcean', category: 'domains_cloud', summary_en: 'Cloud credits may be available through current student offers and regional eligibility.', summary_ar: 'قد تتوفر أرصدة سحابية عبر عروض الطلاب الحالية وبحسب أهلية المنطقة.', url: 'https://www.digitalocean.com/github-students' },
    { id: 'azure-students', title_en: 'Microsoft Azure for Students', title_ar: 'Microsoft Azure للطلاب', provider: 'Microsoft', category: 'domains_cloud', summary_en: 'Student cloud credit offer with eligibility, renewal, and region-specific terms.', summary_ar: 'عرض رصيد سحابي للطلاب وفق شروط الأهلية والتجديد والمنطقة.', url: 'https://azure.microsoft.com/free/students/' },
    { id: 'namecheap', title_en: 'Namecheap Domains', title_ar: 'نطاقات Namecheap', provider: 'Namecheap', category: 'domains_cloud', summary_en: 'A domain offer may be included in the Pack; check the current TLD and redemption terms.', summary_ar: 'قد تتضمن الباقة عرض نطاق؛ تحقق من الامتداد وشروط الاسترداد الحالية.', url: 'https://www.namecheap.com/github-students/' },
    { id: 'unity-student', title_en: 'Unity Student Plan', title_ar: 'خطة Unity للطلاب', provider: 'Unity', category: 'gamedev_design', summary_en: 'Student learning resources and plan access subject to Unity’s current eligibility requirements.', summary_ar: 'موارد تعليمية وإمكانية الوصول للخطة وفق شروط Unity الحالية.', url: 'https://unity.com/products/unity-student' },
    { id: 'figma-education', title_en: 'Figma for Education', title_ar: 'Figma للتعليم', provider: 'Figma', category: 'gamedev_design', summary_en: 'Education plans for eligible students and educators, subject to Figma verification.', summary_ar: 'خطط تعليمية للطلاب والمعلمين المؤهلين بعد التحقق من Figma.', url: 'https://www.figma.com/education/' },
    { id: 'canva-education', title_en: 'Canva Education', title_ar: 'Canva للتعليم', provider: 'Canva', category: 'gamedev_design', summary_en: 'Education tools for eligible school communities; availability depends on status and region.', summary_ar: 'أدوات تعليمية للمجتمعات المدرسية المؤهلة؛ يختلف التوفر بحسب الحالة والمنطقة.', url: 'https://www.canva.com/education/' },
    { id: 'bootstrap-studio', title_en: 'Bootstrap Studio', title_ar: 'Bootstrap Studio', provider: 'Bootstrap Studio', category: 'gamedev_design', summary_en: 'A web design tool offer may be available through the Pack; check the current redemption page.', summary_ar: 'قد يتوفر عرض لأداة تصميم الويب عبر الباقة؛ راجع صفحة الاسترداد الحالية.', url: 'https://bootstrapstudio.io/' },
    { id: 'termius', title_en: 'Termius', title_ar: 'Termius', provider: 'Termius', category: 'domains_cloud', summary_en: 'Student developer access may be offered through GitHub Education; check included benefits.', summary_ar: 'قد تتوفر مزايا للمطورين الطلاب عبر GitHub Education؛ تحقق من تفاصيل الباقة.', url: 'https://termius.com/education' },
    { id: 'mongodb-atlas', title_en: 'MongoDB Atlas', title_ar: 'MongoDB Atlas', provider: 'MongoDB', category: 'domains_cloud', summary_en: 'Cloud database credits or student benefits may be available through the current Pack listing.', summary_ar: 'قد تتوفر أرصدة قواعد بيانات أو مزايا للطلاب ضمن قائمة الباقة الحالية.', url: 'https://www.mongodb.com/students' },
    { id: 'github-pages', title_en: 'GitHub Pages', title_ar: 'GitHub Pages', provider: 'GitHub', category: 'domains_cloud', summary_en: 'Publish a portfolio or project site directly from a GitHub repository.', summary_ar: 'انشر معرض أعمالك أو موقع مشروعك مباشرة من مستودع GitHub.', url: 'https://pages.github.com/' },
  ],
  activationGuide: [
    { title_en: 'Prepare student proof', title_ar: 'جهّز إثبات الدراسة', description_en: 'Use a school-issued email when available; otherwise prepare a clear current student ID or enrollment document.', description_ar: 'استخدم بريداً تعليمياً إن توفر، وإلا جهّز بطاقة طالب سارية أو وثيقة تسجيل واضحة.' },
    { title_en: 'Secure your GitHub account', title_ar: 'أمّن حساب GitHub', description_en: 'Sign in, verify your email, and enable two-factor authentication before applying.', description_ar: 'سجّل الدخول، وثّق بريدك، وفعّل المصادقة الثنائية قبل التقديم.' },
    { title_en: 'Apply through GitHub Education', title_ar: 'قدّم عبر GitHub Education', description_en: 'Submit the application at education.github.com/pack and follow the requested verification steps.', description_ar: 'قدّم طلبك عبر education.github.com/pack واتبع خطوات التحقق المطلوبة.' },
    { title_en: 'Track approvals and renewals', title_ar: 'تابع الموافقة والتجديد', description_en: 'Check the dashboard for review status, activate each perk on its official page, and set a renewal reminder.', description_ar: 'تابع حالة الطلب، وفعّل كل ميزة من موقعها الرسمي، واضبط تذكيراً للتجديد.' },
  ],
};

let warmCache: { expiresAt: number; payload: RadarPayload } | null = null;

function safeHttpsUrl(value: unknown): string {
  if (typeof value !== 'string' || value.length > 2048) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return '';
    return url.href;
  } catch {
    return '';
  }
}

function decodeEntities(value: string): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) => {
      const point = parseInt(code, 16);
      return Number.isFinite(point) && point <= 0x10ffff ? String.fromCodePoint(point) : '';
    })
    .replace(/&#(\d+);/g, (_match, code: string) => {
      const point = Number(code);
      return Number.isFinite(point) && point <= 0x10ffff ? String.fromCodePoint(point) : '';
    })
    .replace(/&([a-z]+);/gi, (match, name: string) => named[name.toLowerCase()] ?? match);
}

function cleanXmlText(value: string, maximum: number): string {
  const decoded = decodeEntities(value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ');
  return decodeEntities(decoded).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maximum).trim();
}

function xmlText(block: string, names: string[], maximum: number): string {
  for (const name of names) {
    const tag = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i').exec(block)?.[1];
    if (tag) {
      const value = cleanXmlText(tag, maximum);
      if (value) return value;
    }
  }
  return '';
}

function xmlLink(block: string): string {
  const links = [...block.matchAll(/<link\b([^>]*)>([\s\S]*?)<\/link\s*>|<link\b([^>]*)\/?\s*>/gi)];
  for (const match of links) {
    const attributes = match[1] ?? match[3] ?? '';
    const href = /\bhref\s*=\s*(["'])(.*?)\1/i.exec(attributes)?.[2];
    const rel = /\brel\s*=\s*(["'])(.*?)\1/i.exec(attributes)?.[2];
    const content = match[2] ? cleanXmlText(match[2], 2048) : '';
    const url = safeHttpsUrl(decodeEntities(href ?? content));
    if (url && (!rel || rel.toLowerCase() === 'alternate')) return url;
  }
  return '';
}

function normalizeUrl(value: string): string {
  try {
    const url = new URL(value);
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_.+|ref|source|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
    }
    url.hash = '';
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
    return url.href.toLowerCase();
  } catch {
    return '';
  }
}

function classifyNews(text: string): NewsCategory {
  const value = text.toLowerCase();
  if (/game|gaming|unity|unreal|godot|npc|creator|playable|interactive|roblox/.test(value)) return 'gamedev_ai';
  if (/open source|open-source|hugging face|github|dataset|weights|license|community model/.test(value)) return 'open_source';
  if (/api|developer|coding|code|software|agent|copilot|tool|sdk|programming/.test(value)) return 'dev_tools';
  return 'models';
}

export function parseNewsFeed(xml: string, source: string): NewsItem[] {
  const blocks = xml.match(/<(?:item|entry)\b[^>]*>[\s\S]*?<\/(?:item|entry)\s*>/gi) ?? [];
  const items: NewsItem[] = [];
  for (const block of blocks) {
    const title = xmlText(block, ['title'], 240);
    const url = xmlLink(block);
    const normalized = normalizeUrl(url);
    if (!title || !url || !normalized) continue;
    const summary = xmlText(block, ['description', 'summary', 'content:encoded', 'content'], 600);
    const dateValue = xmlText(block, ['pubDate', 'published', 'updated', 'dc:date'], 80);
    const timestamp = Date.parse(dateValue);
    const publishedAt = Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
    items.push({
      id: normalized,
      title,
      summary,
      url,
      source,
      category: classifyNews(`${title} ${summary}`),
      publishedAt,
    });
  }
  return items;
}

function fallbackNews(): NewsItem[] {
  return [
    { id: 'fallback-openai', title: 'OpenAI Newsroom', summary: 'Official announcements and research updates from OpenAI.', url: 'https://openai.com/news/', source: 'OpenAI', category: 'models', publishedAt: null },
    { id: 'fallback-huggingface', title: 'Hugging Face Blog', summary: 'Open machine-learning research, community models, and creator tools.', url: 'https://huggingface.co/blog', source: 'Hugging Face', category: 'open_source', publishedAt: null },
    { id: 'fallback-github', title: 'GitHub Blog', summary: 'Developer news, tools, open source, and software engineering updates.', url: 'https://github.blog/', source: 'GitHub', category: 'dev_tools', publishedAt: null },
    { id: 'fallback-google-ai', title: 'Google AI Updates', summary: 'Official updates from Google’s AI and research teams.', url: 'https://blog.google/technology/ai/', source: 'Google AI', category: 'models', publishedAt: null },
  ];
}

function offersAndPack(): Pick<RadarPayload, 'offers' | 'studentPack'> {
  return { offers: OFFERS, studentPack: STUDENT_PACK };
}

async function fetchFeed(feed: typeof FEEDS[number]): Promise<NewsItem[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SOURCE_TIMEOUT_MS);
  try {
    const response = await fetch(feed.url, {
      headers: { Accept: 'application/atom+xml, application/rss+xml, application/xml, text/xml;q=0.9' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error('Feed unavailable');
    const items = parseNewsFeed((await response.text()).slice(0, 1_500_000), feed.source);
    if (!items.length) throw new Error('Feed contained no parseable entries');
    return items;
  } finally {
    clearTimeout(timeout);
  }
}

async function loadPayload(): Promise<RadarPayload> {
  const settled = await Promise.allSettled(FEEDS.map((feed) => fetchFeed(feed)));
  const sources: Record<string, 'ok' | 'error'> = {};
  const allItems: NewsItem[] = [];
  settled.forEach((result, index) => {
    sources[FEEDS[index].source] = result.status === 'fulfilled' ? 'ok' : 'error';
    if (result.status === 'fulfilled') allItems.push(...result.value);
  });

  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const news = allItems
    .sort((a, b) => (Date.parse(b.publishedAt ?? '') || 0) - (Date.parse(a.publishedAt ?? '') || 0))
    .filter((item) => {
      const url = normalizeUrl(item.url);
      const title = item.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      if (!url || seenUrls.has(url) || !title || seenTitles.has(title)) return false;
      seenUrls.add(url);
      seenTitles.add(title);
      return true;
    })
    .slice(0, 24);

  const live = news.length > 0;
  return {
    fetchedAt: new Date().toISOString(),
    sourceMode: live ? 'live' : 'fallback',
    news: live ? news : fallbackNews(),
    ...offersAndPack(),
    sources,
  };
}

export function clearAiRadarCache(): void {
  warmCache = null;
}

export default async function handler(request: AiRadarRequest, response: AiRadarResponse): Promise<void> {
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', RESPONSE_CACHE);
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    response.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const rawSection = Array.isArray(request.query?.section) ? request.query?.section[0] : request.query?.section;
  const section = rawSection ?? '';
  if (section && !['news', 'offers', 'student-pack'].includes(section)) {
    response.status(400).json({ error: 'Invalid section.' });
    return;
  }

  try {
    if (!warmCache || warmCache.expiresAt <= Date.now()) {
      warmCache = { payload: await loadPayload(), expiresAt: Date.now() + CACHE_TTL_MS };
    }
    const payload = warmCache.payload;
    if (section === 'news') response.status(200).json({ fetchedAt: payload.fetchedAt, sourceMode: payload.sourceMode, news: payload.news, sources: payload.sources });
    else if (section === 'offers') response.status(200).json({ fetchedAt: payload.fetchedAt, offers: payload.offers });
    else if (section === 'student-pack') response.status(200).json({ fetchedAt: payload.fetchedAt, studentPack: payload.studentPack });
    else response.status(200).json(payload);
  } catch {
    response.status(200).json({
      fetchedAt: new Date().toISOString(),
      sourceMode: 'fallback',
      news: fallbackNews(),
      ...offersAndPack(),
      sources: Object.fromEntries(FEEDS.map((feed) => [feed.source, 'error'])),
    });
  }
}