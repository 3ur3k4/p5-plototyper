# Plototyper

p5.js のスケッチを、少ない工程でペンプロッタ用の G-code にする PWA。GitHub Pages（`https://3ur3k4.github.io/p5-plototyper/`）で配信する。変換はブラウザの中の svg2gcode（WASM）で行い、CLI にも Electron にも依存しない。

いまは土台と検証の段階。UI の移植、SVG の後処理、Pages への配備はまだ。

## 構成

| パス | 中身 |
| --- | --- |
| `index.html`, `app/` | 検証用の最小ページ（フォルダを選ぶ → iframe で動かす → SVG → G-code） |
| `sw.js` | Service Worker（module）。`./sketches/<name>/…` を、選んだフォルダの中身で返す。HTML にはブリッジを差し込む |
| `shared/` | ページと Service Worker の両方が使うもの（IndexedDB・フォルダの読み取り・Content-Type・メッセージ名） |
| `bridge/sketch-bridge.js` | スケッチの `<head>` に差し込まれ、親の合図で p5.plotSvg の記録を 1 回行い SVG を返す |
| `libraries/` | 前身と同じ p5.js 1.11.5 と p5.plotSvg 0.1.6（スケッチが `../../libraries/` で読むため） |
| `converter/` | 変換と整形の純関数（DOM 非依存）。`converter/wasm/` は生成物 |
| `wasm/svg2gcode/` | svg2gcode 0.3.4 の Rust ラッパー |
| `fixtures/` | 前身の `svg2gcode_settings.json`、入力 SVG、CLI の出力 |
| `test/` | Node のテスト |
| `verify/` | 検証用のスケッチ（instance mode・アニメーション）と、自動テスト用に OPFS へ写す道具 |

パスと Service Worker の scope はすべて相対（`./sw.js`、scope `./`）。リポジトリを改名しても動く。

## 開発

```sh
npm run serve   # 親ディレクトリを配信する → http://127.0.0.1:8765/p5-plototyper/ （Pages と同じくサブパスで動く）
npm test        # fixtures の SVG を WASM で変換し、CLI の出力と比べる
```

`showDirectoryPicker()` を使うので、Chromium 系のブラウザで開く。

## 変換器（WASM）のビルド

成果物（`converter/wasm/*.js` と `.wasm`）はコミットする。Pages の CI に Rust を入れないため。

一度だけ:

```sh
rustup target add wasm32-unknown-unknown
# Cargo.lock の wasm-bindgen と同じ版を入れる（版がずれると生成できない）
grep -A1 'name = "wasm-bindgen"' wasm/svg2gcode/Cargo.lock
cargo install wasm-bindgen-cli --version <その版> --locked
```

ビルド:

```sh
npm run build:wasm
# = cargo build --release --target wasm32-unknown-unknown --manifest-path wasm/svg2gcode/Cargo.toml
#   wasm-bindgen --target web --out-dir converter/wasm wasm/svg2gcode/target/wasm32-unknown-unknown/release/svg2gcode_wasm.wasm
```

いまの Cargo.lock は wasm-bindgen 0.2.129 に固定してある（手元の wasm-bindgen-cli に合わせた）。上げるときは `cargo update -p wasm-bindgen` と CLI の入れ直しを一緒に行う。

### `convert(svg, options)`

外に出すのはこの 1 関数だけ。options はただのオブジェクト:

```js
{ tool_on: 'G0 Z10', tool_off: 'G0 Z0', feedrate: 6000, tolerance: 0.002, dpi: 200, origin: { x: 0, y: 0 } }
```

- `origin.x` / `origin.y` は数値か未指定。未指定の軸は svg2gcode の `None` になる。
- 失敗すると `Error` を投げる。文言の接頭で欄が分かる: `options:` / `tool_on:` / `tool_off:` / `svg:` / `format:`。
- 円弧補間（G2/G3）は使わない。begin / end の G-code は無し（前身の設定と同じ）。

JS からは `converter/index.js` を使う:

```js
import { loadConverter, optionsFromCliSettings } from './converter/index.js';
const converter = await loadConverter();            // Node では loadConverter(readFileSync('…_bg.wasm'))
const gcode = converter.convert(svg, options);      // X / Y / Z / F を小数 4 桁に丸めたもの（コメントは触らない）
const raw = converter.convertRaw(svg, options);     // 丸める前
```

## CLI との一致（fixtures）

`fixtures/cli/` は、前身の設定ファイルで `svg2gcode` CLI（`svg2gcode 0.0.17`）を実行した出力。

- 4 桁に丸めると、3 枚とも全行一致する。
- 丸める前は、円（`<circle>`）と円弧（`A`）を通る行だけ、最後の 1 桁（最大 2.8e-14 mm）違う。原因は版の差ではなく、浮動小数点の三角関数の実装の差（wasm32 では Rust の libm、macOS のネイティブではシステムの libm）。同じラッパーをネイティブでビルドすると、0.3.4 でも CLI（内部は svg2gcode 0.3.3）と全行一致する。

## スケッチの読み込みとブリッジ

- 選んだフォルダのハンドルを IndexedDB に保存する。Service Worker はまず自分でハンドルを読み（direct）、読めなければ開いているページに postMessage で読んでもらう（relay）。応答の `X-Plototyper-Source` ヘッダにどちらで返したかが入る。
- スケッチは前身と同じ `./sketches/<name>/main.html?width=&height=&layoutOrientation=` で iframe に読み込む。
- ブリッジは `beginRecordSVG(対象)` → `redraw()` を 1 回 → `endRecordSVG()` を同期で行い、SVG 文字列を返す。p5.plotSvg 0.1.x の `endRecordSVG()` はダウンロードしかしないので、その間だけ `Blob` とリンクの `click` を差し替えて文字列を受け取る。
- スケッチ自身が `draw()` で呼ぶ `beginRecordSVG` / `endRecordSVG` は、Plototyper の中では何もしない（対象を覚えるだけ）。毎フレームの多重の差し替えと、勝手なダウンロードを防ぐため。
- `redraw()` を呼ぶので、乱数を使うスケッチは取り出すたびに絵が変わる（画面もその絵に描き変わる）。

### フォルダの許可（Chrome 157 で確認、2026-11-22）

- フォルダ選択ダイアログで選んだハンドルは、Service Worker が自分で読める（`X-Plototyper-Source: sw-direct`）。ページ経由（relay）は予備として残す。
- ハンドルは Chrome を開き直しても IndexedDB に残る。ただし読み取りの許可は `prompt` に戻る。この間は Service Worker もページも読めない。
- 許可を戻すには、ユーザーの操作から `requestPermission()` を呼ぶ（「読み取りを許可する」ボタン）。Chrome は前回のフォルダ名を示して「今回のみ許可」「アクセスのたびに許可」「許可しない」の 3 択を出す。
- 「アクセスのたびに許可」を選ぶと、次に開いたときは最初から `granted` になり、何も押さずに使える。
