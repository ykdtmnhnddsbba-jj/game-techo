// PS Store から何が取れるかを調べる一時スクリプト（probe ブランチ専用。結果は probe-out/ に保存するだけ）
import fs from 'node:fs/promises';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
await fs.mkdir('probe-out', { recursive: true });
const log = [];
const w = (n, s) => fs.writeFile('probe-out/' + n, s);
async function get(url, h = {}) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ja-JP,ja;q=0.9', ...h } });
    const t = await r.text();
    log.push(`${r.status} ${t.length} ${url}`);
    return t;
  } catch (e) { log.push(`ERR ${e.message} ${url}`); return ''; }
}
const nd = (t) => { const m = t.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/); return m ? m[1] : ''; };

// 1. 作品ページ（ストラテジーオブリリィ）
const t = await get('https://store.playstation.com/ja-jp/concept/10018081');
await w('concept.html.txt', t.slice(0, 300000));
await w('concept.next.json', nd(t));

// 2. 一覧ページ → カテゴリID → カテゴリページ
for (const p of ['pages/latest', 'pages/browse']) {
  const s = await get('https://store.playstation.com/ja-jp/' + p);
  const cats = [...new Set([...s.matchAll(/category\/([0-9a-f-]{36})/g)].map((m) => m[1]))];
  const titles = [...s.matchAll(/"(?:name|title)":"([^"]{2,60})"/g)].map((m) => m[1]).slice(0, 200);
  const base = p.replace('/', '_');
  await w(base + '.txt', JSON.stringify({ cats, titles }, null, 1));
  await w(base + '.html.txt', s.slice(0, 300000));
  for (const c of cats.slice(0, 12)) {
    const cs = await get(`https://store.playstation.com/ja-jp/category/${c}/1`);
    await w(`cat_${c}.html.txt`, cs.slice(0, 300000));
  }
}

// 3. GraphQL（よく知られたハッシュで試す）
const hashes = ['4ce7d410a4db2c8b635a48c1dcec375906ff63b19dadd87e073f8fd0c0481d35', '257713466fc3264850aa473409a29088e3a4115e6e69e9fb3e061c8dd5b9f5c6'];
for (const h of hashes) {
  const v = { id: '4cbf39e2-5749-4970-ba81-93a489e4570c', pageArgs: { size: 24, offset: 0 }, sortBy: { name: 'productReleaseDate', isAscending: false }, filterBy: [], facetOptions: [] };
  const u = 'https://web.np.playstation.com/api/graphql/v1/op?operationName=categoryGridRetrieve&variables=' + encodeURIComponent(JSON.stringify(v)) + '&extensions=' + encodeURIComponent(JSON.stringify({ persistedQuery: { version: 1, sha256Hash: h } }));
  const r = await get(u, { 'x-psn-store-locale-override': 'ja-JP', 'content-type': 'application/json' });
  await w('gql_' + h.slice(0, 6) + '.json', r.slice(0, 100000));
}

// 4. ストアのJSから GraphQL の操作名とハッシュを探す
const js = [...new Set([...t.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]))];
log.push('js:' + js.length);
const found = {};
for (const j of js.slice(0, 80)) {
  const s = await get(j.startsWith('http') ? j : 'https://store.playstation.com' + j);
  for (const m of s.matchAll(/["']?([a-zA-Z]+(?:Retrieve|Query|Retrieval))["']?[\s\S]{0,300}?([0-9a-f]{64})/g)) (found[m[1]] ??= new Set()).add(m[2]);
}
await w('hashes.json', JSON.stringify(Object.fromEntries(Object.entries(found).map(([k, v]) => [k, [...v]])), null, 1));
await w('log.txt', log.join('\n'));
