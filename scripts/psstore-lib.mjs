// PS Store 補完の純粋関数（ネットワークなし）: 一覧(GraphQL)と商品ページ(HTML)の読み取り、ジャンルの読み替え。

// ストアのジャンル → ファミ通の呼び方（好み分析でファミ通のゲームと同じ特徴として扱うため）。無いものはそのまま使う
const GENRE_MAP = {
  'ロールプレイングゲーム': 'RPG', 'ロールプレイング': 'RPG', 'RPG': 'RPG',
  'ストラテジー': 'シミュレーション', 'シミュレーション': 'シミュレーション',
  'シューティング': 'シューティング', 'シューター': 'シューティング',
  'レース': 'レース', 'レーシング': 'レース', 'ドライビング/レーシング': 'レース',
  'ファイティング': '格闘', '格闘': '格闘', 'ミュージック/リズム': '音楽', '音楽/リズム': '音楽', 'ミュージック': '音楽',
  'パズル': 'パズル', 'スポーツ': 'スポーツ', 'アクション': 'アクション', 'アドベンチャー': 'アドベンチャー',
};
export function mapGenres(list) {
  const out = [];
  for (const g of list || []) { const v = GENRE_MAP[g] || g; if (v && !out.includes(v)) out.push(v); }
  return out;
}

// "¥3,290" → 3290。無料は 0、読めなければ null
export function yen(price) {
  if (!price) return null;
  if (price.isFree) return 0;
  const m = String(price.basePrice || price.discountedPrice || '').replace(/[,，]/g, '').match(/\d+/);
  return m ? +m[0] : null;
}

const pickCover = (media = []) => {
  for (const role of ['MASTER', 'GAMEHUB_COVER_ART', 'EDITION_KEY_ART', 'PORTRAIT_BANNER']) {
    const m = media.find((x) => x.role === role && x.type === 'IMAGE');
    if (m) return m.url.split('?')[0] + '?w=400';
  }
  return '';
};

// categoryGridRetrieve の products → 必要な項目だけ
export function gridItems(json) {
  const g = json?.data?.categoryGridRetrieve;
  if (!g) throw new Error('categoryGridRetrieve がありません: ' + JSON.stringify(json?.errors || json).slice(0, 300));
  return {
    total: g.pageInfo?.totalCount ?? null, isLast: !!g.pageInfo?.isLast,
    items: (g.products || []).map((p) => ({
      pid: p.id, tid: p.npTitleId || p.id.split('-')[1] || p.id, name: p.name || '',
      platforms: p.platforms || [], cls: p.storeDisplayClassification || '',
      yen: yen(p.price), price: p.price?.basePrice || '', cover: pickCover(p.media),
    })),
  };
}

const unesc = (s) => s.replace(/\\"/g, '"').replace(/\\u003c/g, '<').replace(/\\u003e/g, '>').replace(/\\u0026/g, '&');
const strip = (s) => s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

// 商品ページ（/ja-jp/product/<id>）の HTML から発売日・ジャンル・発売元・説明・コンセプトID を取り出す
export function parseProductPage(html, pid) {
  const s = unesc(html);
  // その商品のデータ塊（"Product:<pid>":{ …）の中から先に探す。無ければページ全体
  let scope = s;
  const blocks = [...s.matchAll(new RegExp(`"Product:${pid.replace(/[-]/g, '\\-')}":\\{`, 'g'))].map((m) => m.index);
  for (const i of blocks) { const part = s.slice(i, i + 40000); if (/"releaseDate":"/.test(part.slice(0, 20000))) { scope = part; break; } }
  const first = (re, src = scope) => (src.match(re) || s.match(re) || [])[1] || '';
  const release = first(/"releaseDate":"(\d{4}-\d{2}-\d{2}T[\d:.]+Z?)"/);
  const genresRaw = first(/"localizedGenres":\[([^\]]*)\]/);
  const genres = [...genresRaw.matchAll(/"value":"([^"]+)"/g)].map((m) => m[1]);
  const publisher = first(/"publisherName":"([^"]*)"/);
  const concept = first(/"concept":\{"__ref":"Concept:(\d+)"/) || first(/"conceptId":"(\d+)"/);
  const short = first(/"type":"SHORT","value":"((?:[^"\\]|\\.)*)"/);
  const long = first(/"type":"LONG","value":"((?:[^"\\]|\\.)*)"/);
  return { release: release ? jstDate(release) : '', genres, publisher, concept, desc: strip(short || long).slice(0, 400) };
}

// ストアの発売日は UTC（日本の0時 = 前日15:00Z）。日本時間の日付にする
export function jstDate(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  return new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
}

// 名前の末尾のエディション表記を除いた「本編名」（同じゲームの別エディションをまとめる・照合用）
export function baseName(name) {
  return String(name || '')
    .replace(/[\s　]*[-–—:：]?[\s　]*(?:デジタル|Digital)?[\s　]*(?:デラックス|Deluxe|プレミアム|Premium|アルティメット|Ultimate|ゴールド|Gold|スタンダード|Standard|コンプリート|Complete|コレクターズ|Collector'?s|スペシャル|Special|限定|Limited)[^\s　]*[\s　]*(?:エディション|Edition|版)?[\s　]*$/i, '')
    .replace(/^『(.+)』/, '$1')
    .trim();
}

// ストアの名前の飾り（「PS4 & PS5」「PS5®版」）を除き、日英併記・括弧書きの別名も候補にする
export function nameVariants(name) {
  const t = baseName(String(name || '')
    .replace(/\bPS4\s*(?:&|＆|and)\s*PS5\b/gi, '').replace(/\bPS5\s*(?:&|＆|and)\s*PS4\b/gi, '')
    .replace(/PS[45]®?\s*版/g, '').replace(/\s+for\s+PS[45]\s*$/i, '').trim());
  const out = new Set([t]);
  for (const p of t.split(/[（()）]/)) if (p.trim()) out.add(baseName(p.trim()));
  // 「Dune: Awakening デューン：アウェイクニング」のような英日併記 → ラテン文字の部分と日本語の部分
  const latin = t.match(/^[\x20-\x7e•’]+(?=\s+[^\x20-\x7e])/);
  if (latin) { out.add(latin[0].trim()); out.add(t.slice(latin[0].length).trim()); }
  return [...out].filter(Boolean);
}

// ストアのゲームとファミ通のゲームが同じか。発売日が1週間以内なら、名前の一方が他方を含むだけで同じとみなす
export function sameGame(ps, fam, normFn) {
  const a = nameVariants(ps.name).map(normFn).filter((x) => x.length >= 3);
  const b = nameVariants(fam.name).map(normFn).filter((x) => x.length >= 3);
  if (a.some((x) => b.includes(x))) return true;
  const near = ps.release && fam.release && Math.abs(Date.parse(ps.release) - Date.parse(fam.release)) <= 7 * 86400e3;
  if (!near) return false;
  // 短い英字だけの名前（LIGHT と LightQb など）は含むだけでは別物のことが多いので、8文字以上のときだけ
  const ok = (short, long) => short.length >= 5 && (!/^[\x20-\x7e]+$/.test(short) || short.length >= 8) && long.includes(short);
  return a.some((x) => b.some((y) => ok(x, y) || ok(y, x)));
}
