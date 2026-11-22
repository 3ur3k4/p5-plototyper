# CLAUDE.md

Plototyper: p5.js のスケッチを、少ない工程でペンプロッタ用の G-code にする PWA。GitHub Pages のサブパス（`https://3ur3k4.github.io/p5-plototyper/`）で配信する。構成・ビルド手順・検証で分かったことは README.md、p5.plotSvg と svg2gcode のノウハウは `docs/` を読む。

## コマンド

```sh
npm test            # Node のテスト（fixtures を WASM で変換し、CLI の出力と比べる）
npm run serve       # 親ディレクトリを配信 → http://127.0.0.1:8765/p5-plototyper/
npm run build:wasm  # wasm/svg2gcode をビルドして converter/wasm/ に出す
```

## 設計の原則（SOLID・DRY）

- **単一責任（S）**: 1 つのモジュール・関数は 1 つの理由でだけ変わるようにする。例: フォルダを読む（`shared/folder.js`）、保存する（`shared/handle-store.js`）、配信する（`sw.js`）、記録する（`bridge/`）、変換する（`converter/`）を混ぜない。
- **開放閉鎖（O）**: 種類が増えそうなところは、分岐を書き足すのではなく表や戦略の追加で広げる。例: SW の読み方（direct / relay）は reader の並び、Content-Type は表、plotSvg の版の違いは API を返す関数 1 か所に閉じ込める。
- **リスコフの置換（L）**: 同じ役割の実装は同じ形で差し替えられるようにする。例: どの reader も `(segments) → { body, lastModified }` を返し、見つからないときは同じ `NotFoundError` を投げる。
- **インターフェース分離（I）**: 使う側が要る分だけを渡す。例: `converter/convert.js` は WASM モジュール全体ではなく `convert` を持つものだけを受ける。
- **依存性逆転（D）**: 中身は外から受け取る。例: 変換の純関数は WASM を引数で受け、Node でもブラウザでも同じ関数をテストできるようにする。
- **DRY**: 同じ知識（DB の名前と形、パスの解き方、設定の読み替え）は 1 か所に置き、SW とページの両方から import する。コピーで済ませない。ただし偶然似ているだけのコードは無理にまとめない。
- 原則は道具。小さな検証用コードに抽象を重ねすぎない。迷ったら読みやすい方を選ぶ。

## 守ること

- **ユーザーのスケッチを変更しない。** スケッチ側の都合は Service Worker とブリッジ（`bridge/sketch-bridge.js`）で吸収する。
- **出力が変わる設定（origin・tolerance・dpi・feedrate・Tool On/Off）を勝手に変えない。** いまは前身の `fixtures/svg2gcode_settings.json` の値をそのまま使う。CLI との差を消すために設定を変えない。差は理由を調べて報告する。
- **パスと Service Worker の scope はすべて相対にする**（`./sw.js`、scope `./`）。`/` から始まる絶対パスを書かない。リポジトリを改名しても動くように。
- **機械の設定を特定の機械に依存させない。**
- `converter/` は純関数で書き、DOM に依存させない（Node でそのままテストできるように）。
- WASM の成果物（`converter/wasm/`）はコミットする。Rust のソースを変えたら `npm run build:wasm` で作り直し、成果物も同じコミットに入れる。wasm-bindgen-cli は Cargo.lock の wasm-bindgen と同じ版にする（いまは 0.2.129 に固定）。
- `svg2gcode` は crates.io の `=0.3.4` に固定する。npm の svg2gcode-wasm は使わない。
- `libraries/` は前身と同じ中身の p5.js 1.11.5 と p5.plotSvg 0.1.6。スケッチが `../../libraries/` で読むので、版を上げるときは既存スケッチで確かめてから。
- 前身のリポジトリ（3ur3k4/p5js-sketch-browser）は読むだけ。手を入れず、push もしない。

## まだやらないこと

SVG の後処理（枠で切る・点の置換・用紙への配置）、前身の UI の移植、Pages への配備。始めるときはユーザーに確かめる。

## コミット

[Conventional Commits 1.0.0](https://www.conventionalcommits.org/ja/v1.0.0/) に従う。

```
<type>(<scope>): <summary>

<body>

<footer>
```

- type: `feat` / `fix` / `perf` / `refactor` / `test` / `docs` / `build` / `ci` / `chore` / `style` / `revert`
- scope（任意）: `converter` / `wasm` / `sw` / `bridge` / `app` / `fixtures` / `verify` / `deps`
- summary は英語・命令形・小文字始まり・末尾にピリオドを付けない。72 文字以内。
- body は必要なときだけ書く。「なぜ」を書く（日本語でもよい）。
- 互換性を壊す変更は `!` を付け（例 `feat(bridge)!: …`）、footer に `BREAKING CHANGE: …` を書く。
- 1 コミット 1 つの目的。WASM の生成物は、それを生んだ Rust の変更と同じコミットに入れる。
- コミットや push はユーザーに頼まれたときだけ行う。
