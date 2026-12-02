# Plototyper

Plototyper は、p5.js で描いたスケッチを、ペンプロッタで描ける G-code に変換するためのブラウザアプリ（PWA）です。手元のスケッチのフォルダを選ぶと、スケッチをブラウザの中で動かし、その絵を SVG として取り出して G-code に変換します。変換もブラウザの中で行うので、変換ツールのインストールは要りません。

> **開発中です。** 仕組みの土台ができ、前身のアプリの画面の機能を移し始めた段階です。まだ一般の方がそのまま使える状態ではありません。

この README は、次の 2 種類の方に向けて書いています。

- 自分の p5.js スケッチをプロッタで描きたい方：「[Plototyper でできること](#plototyper-でできること)」から「[スケッチについての前提](#スケッチについての前提)」までをお読みください。
- 開発に加わる方：「[開発者向けの情報](#開発者向けの情報)」もあわせてお読みください。

## Plototyper でできること

- 手元のフォルダにある p5.js のスケッチを、**ファイルを書き換えずに**そのまま読み込んで動かせます。
- 用紙のサイズと DPI から、キャンバスの大きさ（px）を決められます。表示の拡大・縮小もできます。
- 画面に描かれている絵を、[p5.plotSvg](https://github.com/golanlevin/p5.plotSvg) を使って SVG として取り出せます。PNG でも書き出せます。
- 取り出した SVG を、[svg2gcode](https://github.com/sameer/svg2gcode) を WebAssembly にしたもので G-code に変換できます。変換結果は svg2gcode のコマンドライン版（CLI）と一致することを確かめています。
- ペンの上げ下げの G-code や速度などのプロッタの設定を、名前を付けて複数保存し、切り替えて使えます。設定は svg2gcode の CLI と同じ形式の JSON で書き出したり読み込んだりできます。

今後、次の機能を加える予定です。

- SVG の後処理（作品の枠で線を切る、点を描ける形に直す、用紙の上に配置する）
- GitHub Pages（`https://3ur3k4.github.io/p5-plototyper/`）での公開

## 動作環境

Google Chrome や Microsoft Edge などの、Chromium 系のブラウザが必要です。フォルダを開く機能（File System Access API）を使っているため、Safari と Firefox では動きません。

動作は Chrome 157（macOS）で確かめています。

## 試してみる（開発版）

いまは GitHub Pages で公開していないため、手元で開発サーバを動かして開きます。Node.js（`npm` コマンド）が必要です。

1. このリポジトリを clone し、そのフォルダで `npm install` と `npm run dev` を実行します。
2. Chrome で `http://127.0.0.1:8765/` を開きます。
3. ツールバーの左端のフォルダのボタンを押し、スケッチが入っているフォルダ（各スケッチのフォルダが並んでいるフォルダ）を選びます。
4. 左のパネルの一覧からスケッチを選ぶと、中央にスケッチが表示されます。乱数を使うスケッチの絵は、「Seed」の欄の値（シード）で決まります。さいころのボタンを押すと、別のシードで描き直します。
5. ツールバーの緑のボタン（SVG を取り出す）を押すと、右のパネルに SVG が表示されます。
6. その右に並ぶ 3 つのボタンで、SVG、G-code、PNG を保存できます。G-code は、設定のドロワーの「Plotter」で選んでいるプロファイルで変換します。SVG をまだ取り出していないときは、保存の前に取り出します。

ボタンの名前は、ボタンにマウスを重ねると表示されます。

### 画面の構成

画面の作りと見た目は、同じ作者のプロッタ用のアプリ [GcodeTracer](https://github.com/3ur3k4/GcodeTracer) とそろえています。

| 場所 | 中身 |
| --- | --- |
| 上のツールバー | 左から、フォルダを選ぶ、読み取りを許可する、スケッチを読み込み直す、SVG を取り出す、SVG / G-code / PNG を保存する、のボタンです。右端に、SVG のプレビューと設定のドロワーを開閉するボタンがあります |
| 左のパネル | フォルダの状態、スケッチの一覧、シード、用紙の設定です |
| 中央 | スケッチの表示です。左上にキャンバスの大きさ、右上に表示の拡大・縮小の操作があります |
| 右のパネル | 取り出した SVG のプレビューです |
| 設定のドロワー | 「Plotter」はプロッタの設定（プロファイル）、「Developer」は開発者向けの設定です |
| 下の Console | 動作の記録です。開発者向けなので、最初は閉じています |
| 下端のリボン | フォルダ、Service Worker の読み方、選んでいるプロファイル、保存するファイルの名前を表示します |

保存するファイルの名前は `<スケッチ名>_seed<シード>.svg`（G-code は `.gcode`、PNG は `.png`）です。同じシードを入れれば、あとから同じ絵を描き直せます。


### 用紙と表示の設定

左のパネルの「Paper」の欄で、スケッチのキャンバスの大きさを決めます。決め方は前身のアプリと同じです。

- **サイズ**と **DPI** から、キャンバスの幅と高さ（px）を計算します。たとえば、A4（210 × 297 mm）を 200 dpi にすると 1654 × 2339 px になります。選べるサイズは A0〜A6、B0〜B6、postcard（100 × 148 mm）です。
- **レイアウトの向き**は、キャンバスを縦長にするか横長にするかを決めます。この値は、`layoutOrientation` としてスケッチにも渡します。
- **用紙の向き**は、表示だけに使います。用紙の向きとキャンバスの縦横が食い違うときは、キャンバスを 90 度回して表示します。スケッチと書き出す SVG は回りません。
- **用紙の幅 (mm)** と **用紙の高さ (mm)** に、用紙の大きさを mm で入れることもできます。入れるとサイズは「カスタム」になり、その mm と DPI からキャンバスの px を計算します。幅を高さより大きくすると、用紙の向きは「横」になります。小数も入れられます（表示は小数 2 桁までです）。
- **W** と **H**（px）を手で書き換えたときも、サイズは「カスタム」になります。用紙の mm は、その px を DPI で直した大きさになります。そのあと DPI を変えると、用紙の mm を保ったまま px を計算し直します。
- サイズや向きを変えると、欄の下のボタンが「読み込み直して反映する」に変わります。押すと、スケッチを読み込み直して反映します。

前身のアプリでは、サイズや DPI を変えただけでは幅と高さが計算し直されず、レイアウトの向きを変えたときにだけ計算されていました。Plototyper では、サイズ、用紙の mm、DPI、レイアウトの向きのどれを変えても計算し直します。用紙サイズを選んだときの計算の結果は、前身と同じです。

最初は前身と同じく、A4、200 dpi、用紙もレイアウトも縦です。最後に選んだ値は記憶され、次に開いたときに戻ります。

スケッチの表示の右上にある **FIT** のボタン（四隅のかぎ括弧）を押すと、スケッチを表示の枠いっぱいに収めます。スライダーと − / + のボタンで拡大・縮小することもできます。ウィンドウやパネルの大きさが変わると、自動で枠に収め直します。

用紙の情報は、いまは画面の表示とキャンバスの大きさにだけ使っています。SVG や G-code の中で用紙の上に配置する処理は、まだありません。

### PNG の書き出し

PNG は、キャンバスの幅と高さ（用紙と DPI から決めた px）のまま書き出します。表示の拡大・縮小や回転は含みません。

- PNG には、用紙の欄の DPI を解像度として書き込みます（PNG の `pHYs` チャンク）。画像を扱うアプリで開くと、用紙と同じ大きさ（A4・200 dpi なら 210 × 297 mm）として扱われます。
- 書き出すのは、ボタンを押したときに画面に表示されている絵です。乱数のシードが同じであれば、読み込み直しても、SVG を取り出したあとでも、同じ PNG になります。
- Retina などの高解像度の画面では、p5.js はキャンバスを画面の倍率に合わせて細かく描きます（`pixelDensity`）。そのときは、幅と高さの px に縮小して書き出します。縮小するので、線のふちのぼかし方が、倍率 1 の画面で書き出したものとわずかに変わります。
- アニメーションのスケッチでは、ボタンを押した瞬間のフレームになります。

### プロッタの設定

ツールバーの右端の歯車のボタンで開く設定のドロワーの「Plotter」では、G-code に変換するときの設定を、プロファイルとして名前を付けて持てます。G-code は、選んでいるプロファイルの保存されている値で作ります。

| 欄 | 意味 |
| --- | --- |
| Tool On | ペンを下ろす（描き始める）ときの G-code です。複数行を書けます |
| Tool Off | ペンを上げる（描き終える）ときの G-code です |
| feedrate | 線を描くときの速さ（mm/分）です |
| tolerance | 曲線を短い直線に分けるときの許容誤差（mm）です |
| dpi | SVG の px を mm に直すときの解像度です |
| origin X / Y | 絵を原点に合わせて動かすときの位置（mm）です。空にした軸は動かしません |

- 最初から入っているのは「p5js-sketch-browser と同じ」だけです。前身のアプリの設定ファイル（`fixtures/svg2gcode_settings.json`）と同じ値で、変更も削除もできません。特定のプロッタに合わせた設定は用意していません。
- 自分のプロッタに合わせるときは、「複製」で写しを作り、名前と値を変えて「保存」します。保存したプロファイルは、ブラウザの中（IndexedDB）に残ります。
- 「削除」は、1 回押すと「もう一度」に変わります。続けてもう一度押すと削除します。
- 保存の前に、値が読めるかを確かめます。Tool On と Tool Off は、変換器が G-code として読めない書き方（たとえば、閉じていない `(`）だと変換に失敗するので、どの欄の何文字目が読めないかを欄の下に表示します。

**JSON の書き出しと読み込み**

「JSON に書き出す」で、選んでいるプロファイルを svg2gcode の CLI の設定ファイル（`version` が `"V5"` の形式）として保存します。このファイルは、CLI の `--settings` にそのまま渡せます。

```sh
svg2gcode --settings "p5js-sketch-browser と同じ.json" drawing.svg -o drawing.gcode
```

「JSON を読み込む」では、CLI の `--export` で書き出した設定ファイルも読み込めます。ただし、円弧補間（`circular_interpolation`）を有効にした設定と、プログラムの最初と最後に付ける G-code（`begin_sequence`、`end_sequence`）を指定した設定には、まだ対応していないので読み込めません。

### ブラウザを開き直したとき

選んだフォルダは記憶されますが、Chrome を開き直すと、フォルダを読む許可は取り消されます。そのときは、ツールバーの鍵のボタンが押せるようになります（橙色の枠で表示します）。押してください。

Chrome が「今回のみ許可」「アクセスのたびに許可」「許可しない」の 3 つの選択肢を表示します。「アクセスのたびに許可」を選ぶと、次からはボタンを押さなくても使えます。

## スケッチについての前提

Plototyper は、前身のアプリ（p5js-sketch-browser）で使っていたスケッチを、そのまま読み込めるように作っています。

- 選んだフォルダの中に、スケッチごとのフォルダがあり、それぞれに `main.html` があることを前提にしています。`main.html` の無いフォルダは一覧に出ません。
- スケッチは `main.html?width=…&height=…&layoutOrientation=…` の形で読み込みます。スケッチの側で、この値を使ってキャンバスの大きさを決めることができます。
- `main.html` から `../../libraries/p5.js` と `../../libraries/p5.plotSvg.js` を読み込んでいるスケッチは、Plototyper に同梱している p5.js 1.11.5 と p5.plotSvg 0.1.6 を使います。前身と同じ版です。
- global mode と instance mode のどちらにも、静止画とアニメーションのどちらにも対応しています。
- スケッチの中で `beginRecordSVG()` を呼んでいても、呼んでいなくても SVG を取り出せます。Plototyper の中では、スケッチ自身の `beginRecordSVG()` と `endRecordSVG()` は何もしません。勝手にダウンロードが始まることもありません。

### 乱数のシード

Plototyper は、p5.js の `random()` と `noise()` の結果を、シードで固定します。そのため、同じシードであれば、読み込み直しても、SVG を何度取り出しても、同じ絵になります。画面に表示された絵と、取り出した SVG も一致します。

- スケッチの中で `randomSeed()` や `noiseSeed()` を呼んでいる場合は、スケッチが決めたシードを優先します。
- `Math.random()` を直接使っている部分は固定できません。

### 気をつけていただきたいこと

- SVG を取り出すとき、Plototyper はスケッチの `draw()` をもう 1 回実行します。`draw()` の中でグローバル変数を書き換えて元に戻さないスケッチ（たとえば、描くたびに位置をずらしていくもの）は、取り出すたびに絵が変わります。
- `draw()` の中で `background()` を呼ばないスケッチは、取り出したあと、画面の線が重なって濃く見えることがあります。SVG には影響しません。
- アニメーションのスケッチでは、SVG を取り出した瞬間のフレームの絵になります。
- 何フレームもかけて線を描き足していくスケッチでは、最後の 1 フレームに描いた分しか取り出せません。
- スケッチのコードは、Plototyper と同じ権限でブラウザの中で動きます。信頼できるスケッチだけを読み込んでください。

## 開発者向けの情報

### よく使うコマンド

```sh
npm install         # 依存パッケージを入れる
npm run dev         # 開発サーバ（Vite）を起動し、http://127.0.0.1:8765/ で開けるようにする
npm run build       # dist/ に書き出す（GitHub Pages に置く形）
npm run preview     # dist/ を http://127.0.0.1:8766/ で開いて確かめる
npm run typecheck   # TypeScript の型を確かめる（npm run build でも最初に実行する）
npm test            # Vitest でテストを実行する
npm run build:wasm  # 変換器（WebAssembly）をビルドし直す
```

画面は Vite、Vue 3、Pinia で作り、コードは TypeScript で書いています。`vite.config.ts` の `base` を `./` にしてあり、パスと Service Worker の scope はすべて相対パスです。そのため、GitHub Pages のサブパス（`/p5-plototyper/`）に置いても、リポジトリの名前を変えても動きます。サブパスで動くことは、`dist/` をサブフォルダに写して配信し、確かめています。

開発の規則（コミットの書き方、設計の原則など）は [CLAUDE.md](CLAUDE.md) にまとめています。

### フォルダの構成

| パス | 中身 |
| --- | --- |
| `index.html`, `src/` | 画面（Vue 3）です。`src/components/` が画面の部品、`src/stores/` が画面の状態と操作（Pinia のストア）、`src/lib/` が iframe や Service Worker とのやりとりと保存、`src/styles/` がデザイントークンです |
| `sw.ts` | Service Worker です。`./sketches/<スケッチ名>/…` への要求に、選んだフォルダの中のファイルを返します。開発サーバでは `./sw.ts` を、ビルドしたものでは、ページと同じ階層に書き出した `./sw.js` を登録します |
| `tsconfig*.json` | TypeScript の設定です。画面（DOM）、Service Worker（WebWorker）、テストと Vite の設定（Node）で、使える API の型が違うので、ファイルを分けています |
| `public/` | ビルドで手を加えずにそのまま配信するファイルです（ブリッジ、p5.js、マニフェスト） |
| `shared/` | ページと Service Worker の両方で使うコードと、DOM に依存しない計算です（IndexedDB、フォルダの読み取り、Content-Type、メッセージの名前、用紙の計算、PNG に解像度を書き込む処理） |
| `public/bridge/sketch-bridge.js` | スケッチの HTML に差し込むスクリプトです。ページからの合図で SVG を記録して返します |
| `public/libraries/` | スケッチが読み込む p5.js と p5.plotSvg です。前身のアプリからそのまま持ってきました。配信するときのパスは `./libraries/` です |
| `converter/` | SVG を G-code に変換する関数と、プロッタの設定（プロファイル）を CLI の設定ファイルと読み替える関数です。`converter/wasm/` はビルドで生成したファイルです |
| `wasm/svg2gcode/` | svg2gcode を WebAssembly にするための Rust のコードです |
| `fixtures/` | テストに使う SVG と、それを svg2gcode の CLI で変換した G-code、その設定ファイルです。`paper-sizes.json` は、前身のアプリの計算で求めたキャンバスの大きさの表です |
| `test/` | Vitest のテストです。DOM を使わない部分（`shared/`、`converter/`、`src/lib/` の一部）を Node の上で確かめます |
| `verify/` | 動作確認用のスケッチ（instance mode、アニメーション）と、自動テストでスケッチをブラウザ内に写すためのスクリプトです。このスクリプトは `python3 -m http.server` のフォルダの一覧を読むので、Vite の開発サーバとは別に使います |

### 画面の作り方

- 画面は Vue 3 の単一ファイルコンポーネント（`.vue`、`<script setup lang="ts">`）で作り、画面の状態は Pinia のストアに置きます。見た目は CSS Modules（`<style module>` と `*.module.css`）で書きます。Tailwind は使いません。
- 色、書体、余白、角丸は、`src/styles/tokens.css` のトークン（CSS 変数）を使います。値は GcodeTracer の `tokens.css` と同じで、ライトモードとダークモードの両方があります。Plototyper で足したトークンは、ファイルの後半にまとめています。
- 書体は、欧文が IBM Plex Sans と IBM Plex Mono、和文が IBM Plex Sans JP です（どれも `@fontsource` から読み込みます）。数値、ファイル名、スケッチの名前には Mono を使います。IBM Plex Sans JP は文字の範囲ごとに分かれたファイルで配信され、画面に出る文字の分だけを読み込みます。
- アイコンは Lucide（`@lucide/vue`）を使い、線の太さは GcodeTracer と同じ 1.75 にします。
- ボタン、ドロップダウン、ツールチップ、スイッチなどの部品は `src/components/ui/` にあります。GcodeTracer の同じ役割の部品と、大きさや振る舞いをそろえています。
- ツールバーのボタンは、状態によって出したり消したりせず、使えないときは薄く表示します。ボタンの位置が変わると押し間違えるためです（GcodeTracer と同じ考え方です）。

### スケッチを読み込む仕組み

1. 選んだフォルダのハンドル（`FileSystemDirectoryHandle`）を IndexedDB に保存します。
2. ページはスケッチを `./sketches/<スケッチ名>/main.html?…` の URL で iframe に読み込みます。URL には前身と同じ `width`、`height`、`layoutOrientation` に加えて、乱数のシード `plototyperSeed` を付けます。
3. Service Worker がこの要求を受け、保存したハンドルからファイルを読んで返します。Service Worker が自分で読めなかったときは、開いているページに読んでもらいます。どちらで読んだかは、応答の `X-Plototyper-Source` ヘッダ（`sw-direct` または `page-relay`）でわかります。
4. HTML を返すときは、`<head>` の先頭にブリッジ（`./bridge/sketch-bridge.js`）の `<script>` を差し込みます。スケッチのファイル自体は書き換えません。

### SVG を取り出す仕組み

ページから合図を受けると、ブリッジは次の処理を途中で止めずに行い、SVG の文字列をページに返します。

1. p5.plotSvg の `beginRecordSVG()` で記録を始める
2. `redraw()` で `draw()` を 1 回実行する
3. `endRecordSVG()` で記録を終える

p5.plotSvg 0.1.x の `endRecordSVG()` は、SVG をファイルとしてダウンロードさせるだけで、文字列を返しません。そこで、この関数を呼んでいる間だけ `Blob` とリンクの `click()` を差し替え、ダウンロードを止めて文字列を受け取ります。0.3.x の `endRecordSvg()` は文字列を返すので、そのまま使います。

乱数を固定するために、ブリッジは p5.js の `randomSeed()` と `noiseSeed()` を次のときに呼びます。

- `setup()` の前：`randomSeed()` と `noiseSeed()` の両方を呼びます。読み込み直しても同じ絵にするためです。
- 最初の `draw()` の前と、SVG を記録するための `draw()` の前：`randomSeed()` を呼び直します。画面の絵と SVG を一致させるためです。

`draw()` の前の呼び直しには、p5.js の `pre` フックを使っています。p5.js は global mode のとき、このフックを `window` を `this` にして呼びます。そのため、ブリッジはフックの中で p5 のインスタンスを取り直してから `randomSeed()` を呼んでいます。`window` に対して呼ぶと、`randomGaussian()` の内部の状態が正しくリセットされず、最初の 1 回だけ前回の値が返ります。

また、p5.plotSvg 0.1.x は、global mode でしか定義されない名前（`OPEN` などの定数と `p5.instance`）を参照しています。instance mode のスケッチでは、記録している間だけ、これらの名前を一時的に用意しています。

### 変換器（WebAssembly）のビルド

ビルドで生成したファイル（`converter/wasm/` の `.js` と `.wasm`）もコミットしています。GitHub Pages に配備するときに、Rust の環境を用意しなくて済むようにするためです。Rust のコードを変えたときは、ビルドし直して生成したファイルもコミットしてください。

最初に一度だけ、次の準備をします。

```sh
rustup target add wasm32-unknown-unknown
# Cargo.lock に書かれている wasm-bindgen の版を確かめる
grep -A1 'name = "wasm-bindgen"' wasm/svg2gcode/Cargo.lock
# 同じ版の wasm-bindgen-cli を入れる（版が違うと生成に失敗します）
cargo install wasm-bindgen-cli --version <確かめた版> --locked
```

ビルドは次のコマンドで行います。

```sh
npm run build:wasm
```

中では次の 2 つを実行しています。

```sh
cargo build --release --target wasm32-unknown-unknown --manifest-path wasm/svg2gcode/Cargo.toml
wasm-bindgen --target web --out-dir converter/wasm wasm/svg2gcode/target/wasm32-unknown-unknown/release/svg2gcode_wasm.wasm
```

いまの Cargo.lock では、wasm-bindgen を 0.2.129 に固定しています。版を上げるときは、`cargo update -p wasm-bindgen` と wasm-bindgen-cli の入れ直しを、あわせて行ってください。

svg2gcode は、crates.io で公開されている 0.3.4 に固定しています（`svg2gcode = "=0.3.4"`）。

### 変換器の使い方

TypeScript からは `converter/index.ts` を使います。

```ts
import { loadConverter, optionsFromCliSettings } from './converter/index';

const converter = await loadConverter();         // Node では loadConverter(readFileSync('…/svg2gcode_wasm_bg.wasm'))
const gcode = converter.convert(svg, options);   // X / Y / Z / F の値を小数 4 桁に丸めた G-code
const raw = converter.convertRaw(svg, options);  // 丸める前の G-code
```

`options` は次の形のオブジェクトです。svg2gcode の CLI の設定ファイルを読み込んだものは、`optionsFromCliSettings()` でこの形に変えられます。プロファイルと CLI の設定ファイルとの読み替えは、`converter/profile.ts` にまとめています。型は `converter/types.ts`（`ConvertOptions`）と `converter/settings.ts`（`CliSettings`）にあります。

```ts
{ tool_on: 'G0 Z10', tool_off: 'G0 Z0', feedrate: 6000, tolerance: 0.002, dpi: 200, origin: { x: 0, y: 0 } }
```

- `origin.x` と `origin.y` には、数値を入れるか、何も入れないでおくことができます。何も入れなかった軸は、原点に合わせて動かしません。
- 変換に失敗すると、例外を投げます。メッセージの先頭（`options:`、`tool_on:`、`tool_off:`、`svg:`、`format:`）を見ると、どの入力に問題があったかがわかります。
- 円弧補間（G2 / G3）は使いません。プログラムの最初と最後に付ける G-code はありません。どちらも前身のアプリの設定と同じです。
- `converter.findOptionErrors(options)` は、`options` で小さな SVG を変換してみて、問題があれば `{ field, message }` の配列を返します。`field` は `tool_on`、`tool_off`、または `null`（どの欄か特定できないとき）です。
- 丸めるのは G-code の命令の数値だけで、コメント（`;` 以降と `( … )`）の中は変えません。

### CLI と同じ結果になることの確認

`fixtures/cli/` には、前身のアプリの設定ファイルを使って、svg2gcode の CLI（`svg2gcode 0.0.17`）で 3 枚の SVG を変換した結果を置いています。`npm test` では、同じ SVG を WebAssembly 版で変換し、この結果と比べます。

- 小数 4 桁に丸めると、3 枚ともすべての行が一致します。
- 丸める前の値では、円（`<circle>`）と円弧（`A` コマンド）を含む行だけ、最後の桁がわずかに違います（最大 2.8 × 10⁻¹⁴ mm）。三角関数の計算方法が違うためです。WebAssembly 版は Rust の数学ライブラリ（libm）で計算し、macOS 向けの CLI は macOS の数学ライブラリで計算します。同じ Rust のコードを macOS 向けにビルドすると、CLI とすべての行が一致しました。そのため、svg2gcode の版の違い（CLI の中身は 0.3.3、こちらは 0.3.4）による差ではありません。

「p5js-sketch-browser と同じ」プロファイルで変換した結果も、このテストで同じように比べています。また、画面から書き出した JSON を CLI の `--settings` に渡して変換した G-code が、画面で変換した G-code と一致することも確かめました（小数 4 桁に丸めた値で比較）。

なお、この 3 枚では、origin を `[0, 0]` にしたときと、何も指定しないときとで、まったく同じ G-code になりました。余白は詰められずに残ります。

### フォルダの読み取り許可について（Chrome 157 で確認）

- フォルダ選択ダイアログで選んだフォルダのハンドルは、Service Worker からも直接読めました。ページに読んでもらう方法は、予備として残しています。
- ハンドルは、Chrome を開き直しても IndexedDB に残ります。ただし、読み取りの許可は「未許可」（`prompt`）に戻ります。この状態では、Service Worker もページもフォルダを読めません。
- 許可は、ユーザーがボタンを押したときなどの操作の中で `requestPermission()` を呼ばないと求められません。そのため、起動時に自動で許可を取り直すことはできません。
- ユーザーが「アクセスのたびに許可」を選ぶと、次に開いたときには最初から許可された状態（`granted`）になります。
