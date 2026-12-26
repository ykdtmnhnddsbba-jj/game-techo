# ゲーム手帖 引継ぎ資料

## 最新ソースの場所（まずここを読む）
- **正本は GitHub リポジトリ**。ローカルフォルダはその複製で、`games.json` は GitHub Actions が毎日更新するため、ローカルのものは古いことがある（最新が必要なら git pull か GitHub から取得）。
- 続きの作業でリポジトリに push するには、セッションにリポジトリ `ykdtmnhnddsbba-jj/game-techo` を追加する。
- `.github/workflows` は編集内容をローカルへ書けない。ワークフローを直すときはリポジトリ側へ直接 push する。
- リポジトリ: https://github.com/ykdtmnhnddsbba-jj/game-techo （main / root。公開サイトは GitHub Pages）
- ローカル: `G:\マイドライブ\App\apps\media-db\ゲームデータベース`（index.html / games.json / scripts/ / README.md / handover.md）
- 元になったサイト: アニメ手帖（`G:\マイドライブ\App\apps\media-db\アニメデータベース` / リポジトリ anime-techo）。レイアウト・評価UI・Drive同期はこれを踏襲。
- 参考: `G:\マイドライブ\App\apps\media-db\PS5-Game-Radar`（PowerShell製のローカルアプリ。同じファミ通ページから取得している）
- 注意: ローカルフォルダの `.github` は書き込みが保護されている。ワークフローは**リポジトリ側**（`.github/workflows/update-games.yml`）が正本。

## 構成
- `index.html` 単一ファイル（CSS/JS同梱、ビルドなし）。タブ: 発売月 / マイ評価 / 好み分析 / 設定。
- `games.json` ゲームデータ（ファミ通.com の PS5 発売日スケジュール）。画面はこれを fetch するだけ。
- `scripts/famitsu-parse.mjs` ファミ通HTMLの解析（純粋関数）。`scripts/fetch-famitsu.mjs` が取得・マージ・書き出し。
- `.github/workflows/update-games.yml` 毎日 04:17 JST に取得 → games.json を commit。
- `scripts/fetch-igdb.mjs`（ローカルのみに残る）は旧IGDB版で不使用。リポジトリには無い。消してよい。
- ローカルの `github-workflows/update-games.yml` はリポジトリ側ワークフローの控え。

## データ形式
- games.json: `{source, platform, generated_at, window:{from,to}, excluded_ids, games:[{id(ファミ通のタイトルID), name, native(空), cover, release(YYYY-MM-DD), region:'JP', genres[], tags[], developer(メーカー), series(空), avg:null, pop:0, desc:'', price, url, detail_at}]}`
- game-db.json（Drive/書き出し）: `{_readme, schema_version, updated_at, ratings:{<id>:{title, cover, release, score, memo, played, fav, want, genres, tags, developer, series, rated_at, updated_at, deleted?}}, custom_games:{<c…>:{…}}}`
- 削除は `deleted:true`。同期は `updated_at` の新しい方を採用してマージ。
- localStorage キー: `gamedb.v1` / `gamedb.settings.v1` / `gamedb.gamesimport.v1`（アニメ手帖の `animedb.*` とは別）。Driveのファイル名は `game-db.json`。
- OAuthクライアントIDはアニメ手帖と同じものを index.html に埋め込み済み（github.io ユーザーが同じため使い回せる）。

## 仕様メモ
- 取得: 月別ページ `/schedule/ps5/YYYYMM` を24か月前〜12か月先、1秒間隔（個別ページは1回あたり最大1000件。初回は2回に分けて取得されることがある）。ジャンル・メーカーは新規ゲームの個別ページ `/game/title/ID/page/1` のみ取得して games.json に保存。ジャンルが空のままのゲームだけ7日ごとに取り直す。同じIDが複数日にあれば早い日付を採用。PS5本体・周辺機器は除外（タイトルが `NON_GAME` に一致、またはジャンルが「本体・周辺商品」だけのとき。ファミ通には「本体・周辺商品 / アクションRPG」のようにゲームへ混在登録された例があり、これは除外しない）。取得失敗の月は前回の内容を残し、全月失敗なら exit 1 で games.json を触らない。
- ジャンルが空のゲームは「相性%」が出ず、好み分析にも入らない（ファミ通側で未登録の作品。数本のみ）。
- 画像はファミ通の商品画像サーバー（`image.kagali.kgl-systems.io`、`?w=400&h=400&func=bound`）を `referrerpolicy="no-referrer"` で表示。
- 数字で終わるタイトルの価格にタイトル末尾の数字がくっつく不具合を修正済み（`stripTags` はタグを空白に置換）。

## 画面が勝手に動かない仕様（アニメ手帖と同じ考え方）
- 評価・メモ・ボタン操作は、そのカードだけをその場で更新する（一覧を作り直さない）。
- 一覧の並びと絞り込みは `visibleItems()` の `viewKey`（年・月・検索語・並び・状態・未評価のみ・ゲーム総数）が変わったとき、または `loadGames()`（起動・再読込）のときだけ作り直す。それ以外（評価、タブの行き来、Drive同期）は `ui.rank` / `ui.shown` で並びと表示を固定する。
- Drive同期の完了で画面を作り直さない。他端末の変更があったときだけ、表示中のカードをその場で更新する（`refreshCard`。入力中のメモ欄は触らない）。
- `renderGrid()` は再描画時にメモ欄の入力中の文字とカーソルを保つ。

## 現状（2026-11-08 時点）
- 公開サイト・GitHub Actions（毎日 + 手動実行）・Drive 同期は動作確認済み。ファミ通の画像もサイト上で表示される。
- 取得範囲は前後2か月（2026-11-08に変更。初回だけ24か月前〜12か月先で取得し、フラグの無い過去分は2026-11-08に games.json から削除済み。フラグ付き・PSNプレイ済み・直近2か月以降は残している）。games.json は約2,300本、ジャンルは約2,290本に入っている（好み分析のため過去分を広げた）。
- 検証できていない点: スマホ実機での見た目、評価が数百件になったときの動作、games.json（約1MB）の読み込み速度。

## PSN連携（2026-11-08 追加・Actionsで動作確認済み: 153本中99本照合、81本追加）
- `scripts/fetch-psn.mjs` + `scripts/psn-lib.mjs`（照合・暗号化の純粋関数、テスト済み）。ワークフローで famitsu 取得の後に実行（`continue-on-error`、`PSN_STATE_KEY` Secret があるときだけ）。
- 出力: `psn-played.json`（`{generated_at, ids:[ファミ通ID]}` のみ）/ `psn-cache.json`（PSN concept→ファミ通ID。見つからなければ id:null で30日再検索しない）/ `psn-state.enc`（暗号化済みリフレッシュトークン）。
- games.json に無いゲームは、ファミ通の**過去の月別スケジュール**（PS5: 2020-11〜games.json範囲の手前 / PS4: 2014-02〜先12か月、約214ページ・4分）を走査してタイトル照合し、個別ページでジャンル・メーカーを取って追加（`added_by:'psn'`。fetch-famitsu のマージで保持）。ファミ通の検索ページ(`/search/?q=…&type=game-title`)はブラウザ描画でHTMLに結果が無いため使えない。見つからないものは `psn-cache.json` に id:null で記録し30日は再走査しない。
- index.html の `applyPsn()` が読み込み時に未プレイ・未削除・`psn_off`なしの記録だけ `played:true, psn:true` にする。手動で外すと `psn_off:true`。
- 残り: PSN名が英語表記でファミ通名(日本語)と合わないものは未照合(約50本)。`【海外】`付きの名前が混ざる。スマホ実機・サイト上の表示は未確認。

## 次の候補
- Switch 2 / PS4 など他機種の追加（`/schedule/switch2/` などは未確認）。
- シリーズ名の推定（タイトルの共通プレフィックスから）で好み分析を強化。
- 「気になる」だけの一覧（購入予定リスト）、発売日が近いものの通知。
- 発売日の変更検知（前回の games.json との差分表示）。

## 2026-11-08 追記
- PSN: 153本中144本を照合（残り: プロサッカークラブをつくろう！/龍が如く8外伝/NFS Payback/FIFA 22/ASTRO's PLAYROOM/十三機兵防衛圏/MH:World/DQヒーローズ闇竜）。別名は `psn-aliases.enc`（鍵=PSN_STATE_KEY）。未照合はファミ通の月別スケジュールに載っていない or 名前が大きく違うもの。
- マイ評価に「点数別（10→1）」表示を追加（既定）。アニメ手帖と同じ作り。
- ワークフローの push は pull --rebase で3回まで再試行（別セッションの push と競合して失敗した前例あり）。
- トロフィー進捗(2026-11-08追加): `getUserTitles`（Accept-Language: ja-JP でトロフィータイトル名を日本語に）→ PSNプレイ履歴の名前で紐付け → `psn-trophies.json`。195タイトル中121本を紐付け（残りはPS3/Vita・DB外のゲーム中心）。UIは `trophyHtml()` と マイ評価の絞り込み `trodone`/`tropend`。


## 攻略手帖（kouryaku/）— 2026-11-08 追加
- ゲーム手帖とは別の静的サイト。同じリポジトリの `kouryaku/` にあり、公開URLは `https://ykdtmnhnddsbba-jj.github.io/game-techo/kouryaku/`。ゲーム手帖へのリンクは入れない方針（本人の指示）。
- 構成: `kouryaku/index.html`（共通ビューア）、`kouryaku/games/index.json`（ゲーム一覧）、`kouryaku/games/<slug>.json`（トロフィー一覧＋チャート。id=ファミ通ID）。ゲームを足すときは JSON を1つ作って index.json に追記する。
- 取得状況: `scripts/fetch-psn.mjs` の `fetchKouryaku` が、index.json のゲームについて PSN の定義と取得状況を取り、`psn-lib.mjs` の `mapTrophies` で攻略データのID（t01…）に対応づけて `kouryaku/psn-earned.json` に保存する（IDだけ。トロフィー名・日時は書かない）。名前一致が基本で、取れないときだけトロフィー種別の並びが完全一致する場合に限り並び順で対応づける（`how` に記録）。ワークフローの commit 対象にも追加済み。毎日の Actions で更新される。
- サイト側: 手動チェックは localStorage キー `kouryaku.v1`（バックアップはJSON書き出し/読み込み）。PSN取得済みは自動でチェック済みになり、チャートのステップも関連トロフィーが全部取得済みなら自動完了する。
- 検証済み: 2026-11-08 の実行で タクティクスオウガ リボーン 28/34 を対応づけ（個数が psn-trophies.json の 16/9/3/0 と一致）。

## 2026-11-21 追記: カリギュラ2 を攻略手帖に追加
- `kouryaku/games/caligula-2.json`（id=53003、トロフィー49個＝金3/銀7/銅38＋プラチナ）。index.json に追記済み。公開URL: https://ykdtmnhnddsbba-jj.github.io/game-techo/kouryaku/#caligula-2
- 進行状況: ほぼ未プレイ（本人申告）。PSNの psn-trophies.json に 53003 の記録なし。psn-earned.json にも未登録（名前一致の自動取得は未確認）。取得は手動チェック。
- チャートは「1周目=6章バッドエンドでクリアデータ→2周目(NG+)で序章〜8章→2周目8章で塔」の1.5周方針。6章の選択肢・ネームドクエストの発生章・WIREの達人の必要数・キィの楽曲数(1曲/3曲)は未確認で、チャートに警告を付けている。
- 金/銀の振り分けはEpic版の配点とブログからの推定。取り逃し扱い(世話焼き上手/心地よい世界/幸せな世界)も一部推定。


## 共通Googleログイン（2026-11）
- Googleログインと Drive 同期の処理は `../portal/lib/techo-google.js`（portalリポジトリ）に1本化した。各手帖は `TechoGoogle.create({site,...})` を呼ぶだけ。
- トークンは同じオリジン（ykdtmnhnddsbba-jj.github.io）の localStorage `techo_gauth_tok` に共有で保存。どれか1つの手帖でログインすれば、他の手帖も認証画面なしで同期できる。
- 同期は `GA.syncFile(ファイル名, id, マージ関数, 本文関数)`。Drive の読み込みに失敗したら上書きせずに中止する（データ消失防止）。ファイルが404なら id を忘れて次回検索し直す。
- portal の lib が読めない時もページ自体は表示される（同期だけ無効）。
## 2026-11-21 追記: PS5-Game-Radar の良い所を統合
- **好きなシリーズ**: Radar の判定ルール（軌跡・ペルソナ・FF・ドラクエ・龍が如く など）を `DEF_SERIES` として移植。ファミ通データにシリーズ名が無いので `seriesOf()` がタイトルから当てる。当たると ①カードに紫のシリーズバッジ ②`feats` に `s:<ラベル>` が入り好み分析で学習 ③相性%に上乗せ（強さ46で約+25%）。設定タブ「⭐ 好きなシリーズ」で編集（localStorage の `settings.series_rules`。端末ごと）。
- **✕ 興味なし**（`nope:true`）: 発売月の一覧では非表示（検索時と「状態: 興味なしのみ」では出る）。好み分析には「平均−2点・重さ半分」で入る。気になると排他。
- **🛒 購入予定**（`buy:true`）: 「気になる」の中の印。押すと気になるも付く。☆気になるタブに「購入予定のみ」の絞り込み。
- Radar の評価11件は `radar-import.json`（G: のこのフォルダ。個人データなのでリポジトリには入れない）を 設定 →「JSONを読み込む（統合）」で取り込める。
- Radar 本体（G:\マイドライブ\App\apps\media-db\PS5-Game-Radar）は引退予定（archive へ移すのは本人確認後）。

## 2026-11-21 追記: 幻想水滸伝 STAR LEAP（スマホ）を攻略手帖に追加
- 「幻想水滸伝SP」はスマホの『幻想水滸伝 STAR LEAP（スターリープ）』（本人の指摘）。最初に PS5 の I&II HDリマスターと間違えて追加したが、差し替えた（HDリマスター版の JSON は削除。必要なら PR #3 の履歴から戻せる）。
- `kouryaku/games/suikoden-star-leap.json`（id=suikoden-star-leap、platform=スマホ）。トロフィーが無いので `trophies` は空、チャート6章（このゲームについて／リセマラ／序盤／毎日／期間限定／育成）。
- ビューア: `trophies` が空のゲームは、トロフィータブを隠して、上の進み具合を「チャート 済/全」で出す。fetch-psn.mjs は PSN と紐付かないゲームをスキップするので影響なし。
- ④期間限定は 2026-11-21 時点の日付。イベントやガチャが変わったら更新する。

## 2026-11-17 追記: Ghost of Yōtei を攻略手帖に追加
- `kouryaku/games/ghost-of-yotei.json`（id=57849、トロフィー56個＝本編54＋2周目2個）。index.json に追記済み。公開URL: https://ykdtmnhnddsbba-jj.github.io/game-techo/kouryaku/#ghost-of-yotei
- PSNの取得状況: 名前一致56/56、取得済み30個（2026-11-16）。ゴールド0（閑話・一流賞金稼ぎ未）。ストーリーは「打倒 鬼・狐」まで、「打倒 龍」は未取得。チャートは取得済みを省いた「残りだけ」版。
- PSN側の表記に注意: 「酒吞童子」（吞）。ほかの攻略サイトは「酒呑童子」表記で、一文字違うと名前一致が外れる。
- ビューア(kouryaku/index.html)を「ルート無しのゲーム」に対応: routes が空なら、ルート絞り込みの代わりに分類(chapter)で絞り込み、ルートタブは「注意・出典」表記。likely が空なら推定一括チェックは非表示。
- scripts/fetch-psn.mjs: 名前が合わなかったとき、未一致の名前（ゲーム側の公開情報のみ）をActionsログに出す。DLC(Legends等)のトロフィーは未一致として並ぶが問題なし。
- 未確認: 2周目の2個（珍品奇品・いまひとたび）がプラチナ条件に入るか。本編をほぼ終えてもプラチナが出ない場合に確認。
- 攻略ポータル(artifacts)にGhost of Yōteiのリンクを追加済み。

## 2026-11-19 追記: Ghost of Yōtei のチャートを具体手順に更新
- ストーリークリア後(PSN 36/56、2026-11-18)に、残りだけのチャートを地域別に作り直した: ①戦闘系3つ→②準備(三味線・火矢)→③羊蹄平→④石狩ヶ原→⑤十勝ヶ峰→⑥名寄→⑦天塩ヶ丘(からくり箱12個)→⑧渡島ヶ浦→⑨収集物の仕上げ→⑩賞金首・鎧の最終確認→⑪足溜まり22→⑫プラチナ確認・2周目。
- 賞金首31件は日本語名(こつこつトロフィーコンプ、ゲームウィズ)で1人1ステップ。羊蹄平6/十勝ヶ峰6/石狩ヶ原6/天塩ヶ丘5/渡島ヶ浦8。討伐状況はゲーム内で見えないので手動チェック。
- 狐の巣・狼の巣穴・からくり箱の場所名は日本語の資料が見つからず英語表記(PowerPyx)。見つかれば日本語に直す。
- 取得済みのトロフィーに関わるステップは生成時に省く。再生成するには、リポジトリの psn-earned.json を読んで同じ処理をする(生成スクリプトはセッション内の一時ファイルで、リポジトリには入れていない)。
- 手帖ポータルは2か所(GitHub repo portal / claude.aiの手帖ポータル)に「攻略手帖」カードを追加済み。

## 2026-11-21 追記: 「☆ 気になる」タブ（購入予定リスト）
- タブ順: 発売月 / ☆ 気になる / マイ評価 / 好み分析 / 設定。`renderWant()`。
- 対象は `want:true` かつ未プレイ・未評価の記録。発売日の古い順（未定は最後）に並べ、月ごとに見出し。発売日は games.json の最新値を優先（延期に追従）し、無ければ記録時の `release`。
- バッジ: 「あと◯日」「今日発売」「発売中」＋価格。絞り込み: すべて / これから発売のみ / 発売済み（未購入）のみ。
- ボタン操作はほかのタブと同じくカードをその場で更新（☆を外しても一覧から即消えない。タブを開き直すと消える）。
- ※この変更はローカルの index.html にのみ反映（リポジトリ版に追加したものをローカルへ上書き）。リポジトリへは未 push。

## 2026-11-21 追記: Drive同期の安全対策（モノレポ横断の点検）
- Driveのファイルの読み込みに失敗したら保存を中止するようにした（以前は手元のデータで上書きして、他の端末の変更が消えるおそれがあった）。謎解き手帖と同じ対策。404 のときはファイルIDを忘れて次回に検索し直す。
- GitHub main にマージ済み（PR #1）。このフォルダの index.html もマージ後の版に更新済み。
- Google認証の state とトークンを localStorage にも保存（スマホで sessionStorage が消えてログインが通らない件。アニメ手帖と同じ gSt 方式）。state のキーは手帖ごとに分けた。
- 「☆ 気になる」タブもリポジトリに反映済み（上の 2026-11-21 追記の「未 push」は解消）。

## 2026-11-28 追記: ゼノバース2 と BLEACH Rebirth of Souls を攻略手帖に追加（PS Plus 2026年12月フリープレイ）
- `kouryaku/games/dragon-ball-xenoverse-2.json`（id=33683 ※PS4版のファミ通IDを仮置き、トロフィー61個＝本編50＋無料アプデ5＋有料DLC6）と `kouryaku/games/bleach-rebirth-of-souls.json`（id=bleach-rebirth-of-souls ※仮ID、36個＝白1/金5/銀10/銅20）。index.json に追記。
- 公開URL: https://ykdtmnhnddsbba-jj.github.io/game-techo/kouryaku/#dragon-ball-xenoverse-2 / #bleach-rebirth-of-souls
- 進行状況: どちらも未プレイ（フリープレイ提供 2026-12-01〜2027-01-04）。PSN反映は遊び始めてから確認する。
- **次の作業（PSN反映）**: 遊び始めた翌日以降に Actions のログ「攻略手帖: <slug> …」を見る。「PSNのトロフィー一覧と紐付いていません」なら、psn-cache.json / games.json(added_by:'psn') でファミ通IDを調べて、index.json と各JSONの id を差し替える（ゼノバース2はPS5版のIDになる可能性が高い）。名前が合わない分はログの「未一致」を見て直す。
- ゼノバース2の未確認: PS5版のプラチナに無料アプデ(Ver.1.12/1.14)の5個が入るか（公式の注意書きでは入るように読める）、神龍の願い事の強化手順、SSGSS変身の覚え方、覚醒技全習得に必要な種族数、本編の金銀銅の一部（銀11個の内訳が資料で食い違う）。
- BLEACHの未確認: プレイレベルの最大値、シークレットストーリーの解放条件、MISSIONS ★★★ の解放条件。金銀銅は一覧の並びからの推定。
- ファミ通・Exophase・PSNProfilesはこのセッションから取得できなかった（プロキシで拒否）。トロフィー名は Gamerch / ひまトロ / ゲームブログ 等から。
- 2026-11-28: Ghost of Yōtei の DLC 3本（Legends / Echoes of Sekigahara / Most Wanted）の攻略ページを削除（本人の指示）。index.json からも外した。本編 ghost-of-yotei.json は残す。戻すなら git の履歴から。
- 2026-11-28: GitHub は確認なしで push してよい（本人の指示）。
- 2026-11-28: ゼノバース2/BLEACHのチャートを具体的な手順に書き直し（本人の要望：キャラ名・場所・クエスト番号まで）。出典は PSNProfiles のトロフィーガイド（Claude in Chrome で閲覧。このセッションの WebFetch からは開けなかった）。BLEACH: 最大Lv100、★★★は卍解一護の月牙連発、20HITは恋次、魄晶石は1個7,500〜12,000pt・MISSIONS★で8,000pt、シークレットモーメントはシークレットストーリーを進めると解放。ゼノバース2: 5種族の覚醒技の取り方、SSGSSはサイヤ人LV90＋ウイス友好度MAX、昇格試験の推奨LVと相手、先生25人、EMは17個でOK など。英語版の名前のまま載せた箇所（バトル名・NPC名の一部）は caveats に記載。

## 2026-11-28 追記: FF レゾナンスのトロフィーがゲーム手帖に出ない件
- 症状: psn-played.json には 72137（ファイナルファンタジー レゾナンス）があるのに、psn-trophies.json に入っていない（psn-trophies.json は 2026-11-20 から更新なし）。Actions 自体は毎日動いている。
- 原因（推定）: トロフィーは PSN の「トロフィーのタイトル名」をプレイ履歴の名前と照合していた。レゾナンスはトロフィー側の名前の表記が違って外れていたとみられる（暗号化ファイルの中身は鍵が無いので未確認）。
- 対策: scripts/fetch-psn.mjs で、プレイ履歴のタイトルID（PPSA…/CUSA…）から getUserTrophiesForSpecificTitle で npCommunicationId を引き、名前より先にこれで紐付けるようにした。名前照合は従来どおり予備として残す。ログに「タイトルIDで紐付いたトロフィー: N件」が出る。
- 模擬データで動作確認済み（トロフィー名 "FINAL FANTASY RESONANCE" でも 72137 に紐付く）。
- **次の作業**: 次回の Actions（毎日 04:17）または手動実行のあと、psn-trophies.json に 72137 が入ったか確認する。入らなければ Actions ログの「タイトルIDで紐付いたトロフィー」の件数と失敗メッセージを見る。
- ※ 2026-11-28 時点で未 push（このセッションからGitHubへ書き込めなかった）。G: のこのフォルダの scripts/fetch-psn.mjs と handover.md は修正済み。リポジトリへ反映してから Actions を手動実行する。
- 2026-11-28 解決: push して Actions を手動実行。タイトルIDで144件紐付き、トロフィーの紐付けは 121本→137本。72137 は 100%（白金1/金4/銀7/銅28）で psn-trophies.json に反映された（上の「未 push」は解消）。

## 2026-11-28 追記: 検索で発売日に関係なくゲームを出す（catalog.json）
- 以前の検索は games.json（2026-09〜2027-02 の発売分と、PSNで遊んだゲーム）の中だけだった。そのため、ゼノバース2やBLEACHのような昔のゲームは出なかった。
- `scripts/build-catalog.mjs` を追加した。ファミ通の月別スケジュール（PS5 2020-11〜、PS4 2014-02〜、どちらも先12か月まで）から `catalog.json` を作る。中身はID・名前・発売日・画像・価格・機種だけ（13,706本、約2MB、gzipで約350KB）。Actions で毎日実行するが、前回から7日未満なら何もしない（`FORCE=1` で作り直し）。前回より2割以上減ったときは上書きしない。
- index.html: 検索したときだけ catalog.json を読み込み、games.json に無いゲームも結果に出す。PS4版には「PS4」バッジを付ける。検索結果の発売日には年を付ける。評価や☆を付けると、名前・画像などが記録の側に残る（ジャンル・メーカーは無し）。
- 確認: 公開サイトで「BLEACH」を検索すると Rebirth of Souls（PS5/PS4、2025）と Brave Souls が出た。ゼノバース2はPS5版（ID 55916、2024-05-23）だけ出る。ファミ通のPS4スケジュールに2016年版が載っていないため。
- 攻略手帖の dragon-ball-xenoverse-2.json は id=33683（PS4版の仮ID）。PSNで遊び始めたら、PS5版の 55916 に差し替える可能性が高い。

## 2026-11-28 追記: 攻略手帖のゼノバース2/BLEACHをPS5版のIDに差し替え
- ゼノバース2: 33683 → 55916（PS5版、2024-05-23）。33683 は実は「【海外】DRAGON BALL XENOVERSE 2」（PS4・2016）だった。
- BLEACH Rebirth of Souls: 仮ID bleach-rebirth-of-souls → 56693（PS5版、2025-03-21。PS4版は 56694）。
- index.json と各JSONの id・caveats を更新した。どちらもまだ遊んでいないので、手動チェックの引き継ぎは不要。
- 遊び始めたら Actions ログの「攻略手帖: <slug> 定義N件 …」で紐付きを確認する。PS4版で遊んだ場合や、PSN側で別IDに照合された場合は id を合わせ直す。

## 2026-12-02 追記: ドラゴンクエストモンスターズ4 を攻略手帖に追加
- `kouryaku/games/dqm4.json`（id=71424＝ファミ通のPS5版ID、トロフィー46個＝白1/金3/銀6/銅36）。index.json に追記。公開URL: https://ykdtmnhnddsbba-jj.github.io/game-techo/kouryaku/#dqm4
- 進行状況: 未プレイ（2026-12-03発売、PS5版）。本人の関心は「有料DLCなしでプラチナが取れるか」→ DLCトロフィー無し・オンライン不要・取り逃し無しで、DLCなしで取れる結論。チャートもDLCなし前提（7段階: 方針→カレキ→マルタ〜タイジュ→クリア→闘技場→図鑑500種→仕上げ）。
- トロフィー名・グレードは Exophase（Claude in Chrome で閲覧、PSNの日本語名。「はじめての　スカウト」等は全角スペース入り。psn-lib の norm が NFKC で吸収）。並び順もPSNと同じなので、名前一致が外れても順序で対応づく。
- ビューア(kouryaku/index.html)にネタバレ隠しを追加: トロフィーに `spoiler:true` を付けると、取得するまで名前を「？？？（ストーリー）」と表示し、名前と条件は「名前と条件を見る（ネタバレ）」を開いたときだけ出す（チャートのチップも同じ）。DQM4のストーリー系11個（t03〜t13）に設定。ほかのゲームは影響なし（公開サイトでタクティクスオウガの表示を確認済み）。
- 未確認（dqm4.json の caveats にも記載）: トロコン時間、Xランクの作り方、生命樹の根・ちいさなメダル・？？？系の総数、コラボ限定モンスターが図鑑500種や系統数に必要か、？？？系に配合以外でしか取れない種類があるか。遊び始めて分かったら追記する。
- **PSN連携が止まっている（要対応・本人の作業）**: 2026-12-02 に Actions を手動実行したところ、1回目はリフレッシュトークンでのログイン直後に「invalid token」、2回目はリフレッシュトークンもNPSSOも通らず失敗（「Is your NPSSO code valid?」）。前日 2026-12-01 21:08 UTC の定期実行までは正常。ワークフロー自体は continue-on-error で success になり、games.json などは更新される。PSN系のファイル（psn-trophies.json / kouryaku/psn-earned.json など）は 2026-12-01 の内容のまま。直し方は README の「初期設定」: PSNにログインしたブラウザで https://ca.account.sony.com/api/v1/ssocookie を開いて npsso をコピー → https://github.com/ykdtmnhnddsbba-jj/game-techo/settings/secrets/actions の `PSN_NPSSO` を更新 → Actions を手動実行し、ログに「NPSSO でログイン」と「攻略手帖: dqm4 …」が出るか確認。
- **次の作業**: NPSSO更新後、DQM4を遊び始めた翌日以降に Actions ログ「攻略手帖: dqm4 定義46件 対応づけ=…」を確認する。

## 2026-12-03 追記: 幻想水滸伝 STAR LEAP に「⑥ 幻闘DIAMONDを108星だけでオート周回」を追加
- `kouryaku/games/suikoden-star-leap.json` に phase `p6`（s601〜s613）と資料17件を追加。
- 中心の情報源は YouTube「タラバガニ」（配布縛り＝108星だけで幻闘をフルオート）。概要欄にメンバー名が無い動画が多く、編成名は「未確認（動画内）」と書いている。
- 文字で108星編成が確認できたのは、神ゲー攻略の異郷の戦友「無課金DIAMONDクリア編成」（リンシャンSSRを1枠含む）と、愛なき呪縛PLATINUMのタラバガニ氏の6人（雑談上手の記事）。
- 2026-12-05: 攻略手帖（kouryaku/index.html と yotei-bounty-gear.html）のフォントを游ゴシックに変更（本人の要望）。Windowsで細く見えないよう Medium を優先し font-weight:500。iPhone等の游ゴシックがない端末はヒラギノになる。
- 2026-12-05: ゼノバース2のチャートをレベル帯ごとの細かい進め方に作り直し（本人の要望：無料アップデート分も含め、おすすめ技・寄り道のタイミングまで）。11パート・50ステップ程度。おすすめ技の出典は enjoi7 / あそびごころ。ステップIDが変わったので、手動チェックはリセットされる。
- 2026-12-05: ゼノバース2の能力値名を修正（英語Ki＝技力、Stamina＝気力、Strike Supers＝打撃必殺。以前「気力50/スタミナ40/格闘必殺」と誤記していた）。p1にゲージの見方を追加。
- 2026-12-05: ゼノバース2の攻略ページを削除（本人の指示「クソゲーなのでやめます」）。index.json からも外した。戻すなら git の履歴から。次はBLEACHを遊ぶ。
- 2026-12-05: BLEACHのチャートを詳細化（本人の要望）。⓪基本ルールと操作（公式スターターガイド）／①使いやすいキャラ／②条件達成のコツ／③〜⑤章ごとのシークレットミッション等の条件（PSNProfilesの表。バトル名は英語版）／⑥シークレットストーリー／⑦MISSIONS／⑧浦原商店。10パート46ステップ。id=56693（別セッションでPS5版ファミ通IDに差し替え済み）を維持。リアルモーメント系3トロフィーに spoiler:true。

## 2026-12-05 追記: ファミ通に無いゲームを PS Store から補う
- きっかけ: 『大悪逆令嬢 ストラテジーオブリリィ』（PS5、2026-12-03、Alliance Arts）がゲーム手帖に無かった。ファミ通の PS5 スケジュール（/schedule/ps5/202612）に載っていない＝ファミ通の登録漏れ。ダウンロード専売・インディーは同じように抜けやすい。
- `scripts/fetch-psstore.mjs` + `scripts/psstore-lib.mjs`（純粋関数）を追加。ワークフローで fetch-famitsu の直後に実行（`continue-on-error`）。
  - 一覧: ストアの GraphQL `categoryGridRetrieve`（カテゴリ `4cbf39e2-5749-4970-ba81-93a489e4570c`＝すべてのPS5ゲーム、`productReleaseDate` の新しい順、48件ずつ）。persisted query のハッシュは `4ce7d410…`（予備 `25771346…`）。ログイン不要、ヘッダ `x-psn-store-locale-override: ja-JP`。一覧には発売日が無い。
  - 詳細: 商品ページ `https://store.playstation.com/ja-jp/product/<商品ID>` の埋め込みJSONから発売日（UTC→日本時間の日付）・localizedGenres・publisherName・説明（SHORT、無ければLONG）・コンセプトID。`psstore-cache.json` に保存し、未来の発売日は7日ごとに取り直す。初回は約400ページ・約7分。
  - 対象: 製品版（FULL_GAME）・PS5・1000円以上（`PSSTORE_MIN_YEN`）・games.json の window 内。期間より古いものが40件続いたら打ち切り。
  - ファミ通と同じゲームは入れない: `sameGame`（「PS4 & PS5」「PS5®版」・エディション名・英日併記・括弧の別名を外して比較。発売日が1週間以内なら一方が他方を含めば同じ。ただし8文字未満の英字だけの名前は完全一致のみ）。後でファミ通に載ったら ps- の分は自動で外れる。
  - 追加される形: `id: "ps-<タイトルID>"`（例 ps-PPSA35194）、`added_by: 'psstore'`、`url` はストアのコンセプトページ、価格は税込表記、ジャンルはファミ通の呼び方に寄せる（ストラテジー→シミュレーション、ロールプレイングゲーム→RPG など）。
- 画面: カードに青い「Store」バッジ。発売月タブに「Store分も表示」チェック（既定オン、`settings.hide_store` で端末ごとに保存。オフでも評価・気になる・プレイ済みを付けたものと検索結果は出す）。モーダルのリンクは「PS Storeで開く」。フッターの出典に一文追加。
- 結果: games.json の期間（2026-10〜2027-02）でストアから311本を追加（ファミ通276本＋311本＝587本）。12月はファミ通24本＋Store39本。
- 試し取りは `probe` ブランチ（probe.yml / probe-psstore.mjs）で行った。main には影響しない。ブランチ削除はこの環境から push できなかったので、残っている（消してよい）。
- 注意・未確認:
  - ストアの GraphQL は非公式。ハッシュが変わると「PS Store の一覧が読めませんでした」で何もせず終わる（games.json は壊れない）。そのときはストアのページのネットワーク通信から新しいハッシュを調べて HASHES を差し替える。
  - ps- のIDで評価したゲームが後でファミ通に載ると、games.json からは外れる（評価の記録にはタイトル・画像が残るのでマイ評価には出る）。ファミ通IDへの付け替えはしていない。
  - 公開サイトでの実表示（ストアの画像 image.api.playstation.com が出るか）はスマホ・PCとも未確認。ローカルの表示テストでは Store バッジ・切り替え・モーダルを確認済み。
- **次の作業**: 翌朝（04:17 JST）の定期実行のログで「PS Store から補完: …本」が出ているか確認。数が多すぎて邪魔なら PSSTORE_MIN_YEN を上げる（ワークフローの env）か、「Store分も表示」の既定をオフにする。
- 2026-12-09: BLEACHの②に覚醒毀魂技1/2の出し分け（2はSUBLIMATION後）を追加。Water and Ice の説明も修正。以前「2はソウルブレイク後」と答えていたのは誤り。

## 2026-12-16 追記: ボイド・テラリウム・プラス を攻略手帖に追加
- `kouryaku/games/void-terrarium-plus.json`（id=41683＝ファミ通のPS5版ID、トロフィー32個＝白1/金6/銀9/銅16）。index.json に追記。公開URL: https://ykdtmnhnddsbba-jj.github.io/game-techo/kouryaku/#void-terrarium-plus
- PSN反映: Actions 手動実行で「定義32件 対応づけ=name+order（名前一致31/32） 取得済み9」を確認（プラチナ名はPSNが `void tRrLM(); ++ver;`。JSONも合わせた）。
- 現在地（2026-12-16）: 銅9個（敵10/100体、スキル10回/10種、ロボ起動、少女発見、きのこまみれ治療、起き上がる、外装完成）。次は「換気装置をつくる」。
- チャートは7段階: ①方針（『トリコを収容する』後は拠点に戻れず、クリア後要素も無い→TheEnd以外は収容前に全部）②毎回の習慣 ③序盤 ④中盤（換気〜汚染源15Fボス）⑤終盤（溶鉱炉・バイオラボ・ミニカー・海洋プラント）⑥収容前の回収（食べ物12種・病気6種・月・家具30・スキル50・敵全種・Lv50・スキル500・エネルギー切れ）⑦クリア。
- レベルは探索ごとに1に戻る（Lv50は無限廃墟1回の探索で30〜40Fまで）。
- 未確認（caveatsに記載）: 病気の総数（12〜16種）、きのこまみれが病気6種に入るか、無限廃墟の解放タイミング（ミニカー後/コンテナ後で資料が食い違い）。敵の全種リストは英語資料しかないので、ゲーム内アーカイブで確認する方針。
- 素材の階数はPS4版の攻略（rrpg.jp）が元。PS5版で違ったら直す。

## 2026-12-26 追記: モンスターハンターストーリーズ3 のチャートをストーリー順の1本に作り直し
- 本人の要望: 「それだけ見ればプラチナとストーリー攻略がスムーズに進む」「途中でやるといいこと・序盤からやることをチャートに挟み込む」。
- `kouryaku/games/mhs3.json`: 12段階・105ステップ。①習慣 ②③アズラル ④大瀑布 ⑤⑥ガライャド（⑥に侵獣まとめ回り・突然変異17種の条件・双属性）⑦聖域 ⑧最終章 ⑨〜⑫クリア後。ステップIDは c0-01 形式に変わったので、以前の手動チェックは引き継がれない（トロフィーのチェックは無関係）。
- `kouryaku/index.html`: steps に省略可の項目を追加。`k`=種類タグ（story/boss/now/side/prep/habit/check）、`d`=折りたたみの説明（配列）、`dl`=その見出し。`habit` は「次にやること」に出さない。「この章を全部済みにする」ボタンも追加。他のゲームのJSONは変更不要。
- ボス名は折りたたみの中に入れてネタバレを避けている。
- 前回からの訂正: 双色の宝玉＝双属性80体（前回は1体の見込みと誤記）／狗守村の復興＝ガルクの生態ランクS（自動ではない）／白銀のメダル＝全クエスト（約120件）／装飾品コンプに全装備の最大強化は不要（各種【小】1つ、派生はどれか1つ）／勝利の角笛＝シモン含む仲間6人と勝利。
- 回数は Millenium・Game Rant・日本語の体験記（アシュ）で一致。勲章の段階は monsterhunterwiki.org の MHST3/Medals。
- 未確認: 「北限から次のボスまで編成変更不可」（海外資料1つのみ）、侵獣の推奨レベル（Lv42成功例と Lv75以上の両論）。
- **次の作業**: 本人が遊んで食い違いがあれば直す。PSNの取得状況が反映されるか確認。
