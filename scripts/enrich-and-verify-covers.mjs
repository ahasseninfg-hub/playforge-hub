import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function loadTs(relPath) {
  const res = await build({
    entryPoints: [path.join(rootDir, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const code = res.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,image/*,*/*;q=0.8',
};

async function verifyImageUrl(url) {
  if (!url || !url.startsWith('http')) return null;
  try {
    const r = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      headers: HEADERS,
      signal: AbortSignal.timeout(5500),
    });
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    const len = parseInt(r.headers.get('content-length') || '0', 10);
    if (r.ok && ct.startsWith('image/') && (len === 0 || len > 800)) {
      return r.url || url;
    }
    // Some CDNs disallow HEAD; retry tiny GET range
    if (r.status === 405 || r.status === 403 || !ct) {
      const r2 = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        headers: { ...HEADERS, Range: 'bytes=0-1024' },
        signal: AbortSignal.timeout(5500),
      });
      const ct2 = (r2.headers.get('content-type') || '').toLowerCase();
      if (r2.ok && ct2.startsWith('image/')) {
        return r2.url || url;
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function findSteamCover(title) {
  const clean = title.replace(/\([^)]*\)/g, '').replace(/[–—:]/g, ' ').trim();
  try {
    const r = await fetch(
      `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(clean)}&l=english&cc=US`,
      { signal: AbortSignal.timeout(5500) }
    );
    if (!r.ok) return null;
    const j = await r.json();
    const appId = j?.items?.[0]?.id;
    if (!appId) return null;
    const cands = [
      `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`,
      `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`,
      `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${appId}/capsule_616x353.jpg`,
    ];
    for (const u of cands) {
      const ok = await verifyImageUrl(u);
      if (ok) return { url: ok, appId };
    }
  } catch {
    return null;
  }
  return null;
}

async function findWikipediaImage(title) {
  const clean = title.replace(/\([^)]*\)/g, '').trim();
  const candidates = [clean, `${clean} (video game)`, clean.replace(/Remastered|Definitive Edition/gi, '').trim()];
  for (const t of candidates) {
    try {
      const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(t)}&redirects=1&prop=pageimages&format=json&pithumbsize=800`;
      const r = await fetch(url, {
        headers: { 'User-Agent': 'PlayForgeHubCoverBot/1.0' },
        signal: AbortSignal.timeout(5500),
      });
      if (!r.ok) continue;
      const j = await r.json();
      const pages = j?.query?.pages || {};
      for (const p of Object.values(pages)) {
        const src = p?.thumbnail?.source;
        if (src) {
          const ok = await verifyImageUrl(src);
          if (ok) return ok;
        }
      }
    } catch {
      // ignore
    }
  }
  return null;
}

async function extractOgImage(pageUrl) {
  try {
    const r = await fetch(pageUrl, {
      redirect: 'follow',
      headers: HEADERS,
      signal: AbortSignal.timeout(6500),
    });
    if (!r.ok) return null;
    const html = await r.text();
    const patterns = [
      /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/i,
      /<meta[^>]+name=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image(?::src)?["']/i,
    ];
    for (const rx of patterns) {
      const m = html.match(rx);
      if (m?.[1]) {
        let resolved = m[1].trim();
        if (resolved.startsWith('//')) resolved = `https:${resolved}`;
        else if (!resolved.startsWith('http')) resolved = new URL(resolved, r.url || pageUrl).href;
        const ok = await verifyImageUrl(resolved);
        if (ok) return ok;
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx], idx);
      }
    })
  );
  return out;
}

async function main() {
  const { PC_VAULT_GAMES } = await loadTs('src/data/catalog/pcGames.ts');
  const { WEB_ARCADE_GAMES } = await loadTs('src/data/catalog/webGames.ts');

  console.log(`Auditing ${PC_VAULT_GAMES.length} PC Vault + ${WEB_ARCADE_GAMES.length} Web Arcade covers...`);

  const pcResults = await pool(PC_VAULT_GAMES, 6, async (g) => {
    if (g.posterUrl.startsWith('http')) {
      const ok = await verifyImageUrl(g.posterUrl);
      if (ok) return { slug: g.slug, title: g.title_en, cover: ok, source: 'existing-steam' };
    }
    const steam = await findSteamCover(g.title_en);
    if (steam) return { slug: g.slug, title: g.title_en, cover: steam.url, source: `steam:${steam.appId}` };
    const wiki = await findWikipediaImage(g.title_en);
    if (wiki) return { slug: g.slug, title: g.title_en, cover: wiki, source: 'wikipedia' };
    return { slug: g.slug, title: g.title_en, cover: null, source: 'procedural-fallback' };
  });

  const webResults = await pool(WEB_ARCADE_GAMES, 8, async (g) => {
    if (g.cover_url.startsWith('http')) {
      const ok = await verifyImageUrl(g.cover_url);
      if (ok) return { slug: g.slug, title: g.title_en, cover: ok, source: 'existing-http' };
    }
    const og = await extractOgImage(g.external_url);
    if (og) return { slug: g.slug, title: g.title_en, cover: og, source: 'og:image' };

    const wiki = await findWikipediaImage(g.title_en);
    if (wiki) return { slug: g.slug, title: g.title_en, cover: wiki, source: 'wikipedia' };

    const steam = await findSteamCover(g.title_en);
    if (steam) return { slug: g.slug, title: g.title_en, cover: steam.url, source: `steam:${steam.appId}` };

    return { slug: g.slug, title: g.title_en, cover: null, source: 'procedural-fallback' };
  });

  const pcVerified = pcResults.filter((x) => x.cover).length;
  const webVerified = webResults.filter((x) => x.cover).length;
  console.log(`PC Vault HTTP-200 Real Covers: ${pcVerified}/${PC_VAULT_GAMES.length}`);
  console.log(`Web Arcade HTTP-200 Real Covers: ${webVerified}/${WEB_ARCADE_GAMES.length}`);
  console.log('PC missing:', pcResults.filter((x) => !x.cover).map((x) => x.slug));
  console.log('Web missing:', webResults.filter((x) => !x.cover).map((x) => `${x.slug} (${x.title})`));

  const outPath = path.join(rootDir, 'scripts/cover-enrichment-cache.json');
  fs.writeFileSync(outPath, JSON.stringify({ pcResults, webResults }, null, 2));
  console.log(`Saved enrichment results to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
