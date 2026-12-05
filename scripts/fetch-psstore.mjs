// ファミ通の PS5 スケジュールに載っていないゲームを PS Store（日本）から補う。
//   node scripts/fetch-psstore.mjs      （fetch-famitsu.mjs の後に実行）
// やること:
//   1) ストアの「すべてのPS5ゲーム」を発売日の新しい順に読み、games.json の期間（window）に発売のものを集める
//   2) 発売日・ジャンル・発売元は商品ページから取る（psstore-cache.json に保存して次回は取り直さない。未来の発売日は7日ごとに取り直す）
//   3) ファミ通のゲームと同じ名前のものは除き、残りを id "ps-<タイトルID>"・added_by:'psstore' で games.json に追加
// 失敗しても games.json は壊さない（何も書かずに終わる）。ストアの非公式な仕組み（GraphQL）を使うので、変わったら取れなくなる。
// 環境変数（任意）: PSSTORE_MIN_YEN(既定1000: これ未満の価格・無料は入れない) MAX_PAGES(既定40) MAX_DETAIL(既定800) REQUEST_GAP_MS(既定1000)
import fs from 'node:fs/promises';
import { gridItems, parseProductPage, mapGenres, baseName } from './psstore-lib.mjs';
import { isSameTitle, norm } from './psn-lib.mjs';

const GAMES = process.env.GAMES || 'games.json';
const CACHE = 'psstore-cache.json';
const MIN_YEN = +(process.env.PSSTORE_MIN_YEN ?? 1000);
const MAX_PAGES = +(process.env.MAX_PAGES || 40);
const MAX_DETAIL = +(process.env.MAX_DETAIL || 800);
const GAP = +(process.env.REQUEST_GAP_MS || 1000);
const PAGE = 48;
const CATEGORY = '4cbf39e2-5749-4970-ba81-93a489e4570c';   // すべてのPS5ゲーム（cat.gma.x_All_PS5_games）
const HASHES = ['4ce7d410a4db2c8b635a48c1dcec375906ff63b19dadd87e073f8fd0c0481d35', '257713466fc3264850aa473409a29088e3a4115e6e69e9fb3e061c8dd5b9f5c6'];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const STORE = 'https://store.playstation.com/ja-jp';
const today = () => new Date().toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = async (p, d) => { try { return JSON.parse(await fs.readFile(p, 'utf8')); } catch { return d; } };

let last = 0;
async function get(url, headers = {}) {
  const wait = GAP - (Date.now() - last); if (wait > 0) await sleep(wait); last = Date.now();
  const r = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ja-JP,ja;q=0.9', ...headers } });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url.slice(0, 120)}`);
  return r.text();
}

let hash = HASHES[0];
async function gridPage(offset, filter) {
  const vars = { id: CATEGORY, pageArgs: { size: PAGE, offset }, sortBy: { name: 'productReleaseDate', isAscending: false }, filterBy: filter ? ['storeDisplayClassification:FULL_GAME'] : [], facetOptions: [] };
  let err;
  for (const h of [hash, ...HASHES.filter((x) => x !== hash)]) {
    const url = 'https://web.np.playstation.com/api/graphql/v1/op?operationName=categoryGridRetrieve'
      + '&variables=' + encodeURIComponent(JSON.stringify(vars))
      + '&extensions=' + encodeURIComponent(JSON.stringify({ persistedQuery: { version: 1, sha256Hash: h } }));
    try { const res = gridItems(JSON.parse(await get(url, { 'x-psn-store-locale-override': 'ja-JP', 'content-type': 'application/json' }))); hash = h; return res; }
    catch (e) { err = e; }
  }
  throw err;
}

async function main() {
  const gj = await readJson(GAMES, null);
  if (!gj?.window) { console.error(`${GAMES} が読めません`); process.exit(1); }
  const { from, to } = gj.window;
  console.log(`PS Store から補完: ${from} 〜 ${to}（${MIN_YEN}円未満・無料は除く）`);
  const cache = await readJson(CACHE, { products: {} });
  const prods = cache.products || (cache.products = {});

  // 1) 一覧（FULL_GAME だけに絞る。絞り込みが通らなければ絞らずに読んで手元で除く）
  let filter = true, offset = 0, pages = 0, details = 0, olderStreak = 0, seen = 0, total = null;
  const inWindow = [];
  outer: while (pages < MAX_PAGES) {
    let res;
    try { res = await gridPage(offset, filter); }
    catch (e) {
      if (filter && pages === 0) { console.warn('絞り込み付きの一覧が読めません。絞り込みなしで読み直します:', e.message); filter = false; continue; }
      if (pages === 0) { console.error('PS Store の一覧が読めませんでした:', e.message); process.exit(0); }
      console.warn(`一覧の ${offset} 件目以降が読めません: ${e.message}`); break;
    }
    pages++; total = res.total;
    for (const it of res.items) {
      seen++;
      if (it.cls && it.cls !== 'FULL_GAME') continue;
      if (!it.platforms.includes('PS5')) continue;
      if (it.yen == null || it.yen < MIN_YEN) continue;
      let d = prods[it.pid];
      const stale = d && d.release && d.release >= today() && (Date.now() - Date.parse(d.checked)) / 86400e3 >= 7;
      if ((!d || stale || !d.release) && details < MAX_DETAIL && !(d && !d.release && (Date.now() - Date.parse(d.checked)) / 86400e3 < 7)) {
        details++;
        try { d = { ...parseProductPage(await get(`${STORE}/product/${it.pid}`), it.pid), checked: today() }; prods[it.pid] = d; }
        catch (e) { console.warn(`  商品ページ取得失敗 ${it.pid} ${it.name}: ${e.message}`); continue; }
        if (!d.release) console.warn(`  発売日が読めません ${it.pid} ${it.name}`);
      }
      if (!d?.release) continue;
      if (d.release >= to) { olderStreak = 0; continue; }
      if (d.release < from) { if (++olderStreak >= 40) break outer; continue; }
      olderStreak = 0;
      inWindow.push({ ...it, ...d });
    }
    if (res.isLast || !res.items.length) break;
    offset += PAGE;
  }
  console.log(`一覧 ${pages}ページ（${seen}件／全${total ?? '?'}件）、商品ページ取得 ${details}件、期間内 ${inWindow.length}件`);
  await fs.writeFile(CACHE, JSON.stringify(cache, null, 1) + '\n');
  if (!pages) return;

  // 2) 同じゲームの別エディションをまとめる（タイトルIDか本編名が同じなら1本。安い方＝通常版を代表にする）
  const groups = new Map();
  for (const it of inWindow) {
    const key = norm(baseName(it.name));
    const k = [...groups.keys()].find((x) => x === key || groups.get(x).tid === it.tid) || key;
    const cur = groups.get(k);
    if (!cur || it.yen < cur.yen || (it.yen === cur.yen && it.name.length < cur.name.length)) groups.set(k, { ...it, release: cur && cur.release < it.release ? cur.release : it.release });
  }

  // 3) ファミ通に載っているものは除く
  const famitsu = gj.games.filter((g) => g.added_by !== 'psstore');
  const add = [];
  for (const it of groups.values()) {
    const names = [it.name, baseName(it.name)];
    if (famitsu.some((g) => names.some((n) => isSameTitle(n, g.name)))) continue;
    add.push({
      id: 'ps-' + it.tid.replace(/_00$/, ''), name: it.name, native: '', cover: it.cover, release: it.release, region: 'JP',
      genres: mapGenres(it.genres), tags: [], developer: it.publisher || '', series: '', avg: null, pop: 0, desc: it.desc || '',
      price: it.yen ? `${it.yen.toLocaleString('ja-JP')}円[税込]` : (it.price || ''),
      url: it.concept ? `${STORE}/concept/${it.concept}` : `${STORE}/product/${it.pid}`, added_by: 'psstore',
    });
  }

  // 4) マージ: 前回の補完分は今回の結果で置き換える。今回見つからなかった分は、期間内なら残す（一時的な取りこぼし対策）、
  //    期間より前になったもの・ファミ通に載ったものは外す
  const addIds = new Set(add.map((g) => g.id));
  const dropped = [];
  const kept = gj.games.filter((g) => {
    if (g.added_by !== 'psstore') return true;
    if (addIds.has(g.id)) return false;
    const gone = g.release < from || famitsu.some((f) => isSameTitle(g.name, f.name) || isSameTitle(baseName(g.name), f.name));
    if (gone) dropped.push(g.name);
    return !gone;
  });
  const merged = [...kept, ...add].sort((a, b) => a.release.localeCompare(b.release) || a.name.localeCompare(b.name, 'ja'));
  const before = new Set(gj.games.filter((g) => g.added_by === 'psstore').map((g) => g.id));
  const newOnes = add.filter((g) => !before.has(g.id));
  console.log(`PS Store から補完: ${add.length}本（新規 ${newOnes.length}本）${dropped.length ? `、外した ${dropped.length}本` : ''}`);
  for (const g of newOnes) console.log(`  + ${g.release} ${g.name}（${g.genres.join('/') || 'ジャンルなし'}、${g.price}）`);
  for (const n of dropped) console.log(`  - ${n}`);

  if (JSON.stringify(merged) === JSON.stringify(gj.games)) { console.log('変更なし'); return; }
  gj.games = merged;
  gj.psstore_at = new Date().toISOString();
  await fs.writeFile(GAMES, JSON.stringify(gj, null, 1) + '\n');
  console.log(`games.json を更新: ${merged.length}本`);
}

main().catch((e) => { console.error(e); process.exit(1); });
