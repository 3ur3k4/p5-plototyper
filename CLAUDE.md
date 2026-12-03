# CLAUDE.md

このファイルは、このリポジトリで作業する AI のコーディングエージェント（Claude Code）と開発者に向けて、作業するときに守る規則と判断の基準をまとめたものです。

Plototyper は、p5.js のスケッチをペンプロッタ用の G-code に変換するブラウザアプリ（PWA）です。GitHub Pages のサブパス（`https://3ur3k4.github.io/p5-plototyper/`）で公開しています（`main` への push で GitHub Actions が配備します）。全体の構成、ビルドの手順、これまでの検証でわかったことは README.md に、p5.plotSvg と svg2gcode の使い方のノウハウは `docs/` にあります。作業を始める前に読んでください。

## よく使うコマンド

```sh
npm test            # Vitest でテストを実行する（fixtures の SVG を WebAssembly 版で変換し、CLI の出力と比べるなど）
npm run typecheck   # 型を確かめる（画面・Service Worker・Node の 3 つの tsconfig）
npm run dev         # 開発サーバ（Vite）→ http://127.0.0.1:8765/
npm run build       # 型を確かめてから dist/ に書き出す（sw.ts はページと同じ階層に sw.js として出る）
npm run preview     # dist/ を確かめる → http://127.0.0.1:8766/
npm run build:wasm  # wasm/svg2gcode をビルドし、converter/wasm/ に出力する
```

## 設計の原則（SOLID・DRY）

コードは SOLID と DRY を意識して書いてください。このリポジトリでは、それぞれ次のように当てはめます。

- **単一責任の原則（S）**：1 つのモジュールや関数が変わる理由は、1 つだけにします。たとえば、フォルダを読む処理（`shared/folder.ts`）、保存する処理（`shared/handle-store.ts`）、配信する処理（`sw.ts`）、記録する処理（`public/bridge/`）、変換する処理（`converter/`）を混ぜないようにします。
- **開放閉鎖の原則（O）**：種類が増えそうなところは、分岐を書き足すのではなく、表や戦略を追加することで広げられるようにします。たとえば、Service Worker の読み方（direct / relay）は reader の並びで、Content-Type は表で、p5.plotSvg の版の違いは関数名の表で表しています。
- **リスコフの置換原則（L）**：同じ役割の実装は、同じ形で差し替えられるようにします。たとえば、どの reader も `(segments) → { body, lastModified }` を返し、ファイルが無いときは同じ `NotFoundError` を投げます。
- **インターフェース分離の原則（I）**：使う側には、必要な分だけを渡します。たとえば、`converter/convert.ts` は WebAssembly のモジュール全体ではなく、`convert` を持つオブジェクトだけを受け取ります。
- **依存性逆転の原則（D）**：処理の中身は外から受け取ります。たとえば、変換の関数は WebAssembly のモジュールを引数で受け取るので、Node でもブラウザでも同じ関数をテストできます。
- **DRY**：同じ知識（DB の名前と形、パスの解き方、設定の読み替えなど）は 1 か所に置き、Service Worker とページの両方から import します。コピーして済ませないでください。ただし、たまたま似ているだけのコードは、無理にまとめなくてかまいません。

原則は、読みやすく変更しやすいコードにするための道具です。小さな検証用のコードに抽象を重ねすぎないようにしてください。迷ったときは、読みやすい方を選んでください。

## 守ること

- **ユーザーのスケッチを変更しないでください。** スケッチの側の事情は、Service Worker とブリッジ（`public/bridge/sketch-bridge.js`）で吸収します。
- **出力が変わる設定（origin、tolerance、dpi、feedrate、Tool On / Off）を、自分の判断で変えないでください。** いまは、前身のアプリの設定ファイル（`fixtures/svg2gcode_settings.json`）の値をそのまま使っています。CLI の出力との差をなくすために設定を変えることもしないでください。差が出たら、理由を調べて報告してください。
- **パスと Service Worker の scope は、すべて相対パスで書いてください**（`./sw.js`（開発サーバでは `./sw.ts`）、scope は `./`）。`/` から始まるパスは使いません。リポジトリの名前を変えても動くようにするためです。
- **プロッタの設定を、特定の機械に合わせた値に固定しないでください。**
- コードは TypeScript で書きます（`strict`）。例外は、スケッチにそのまま差し込むブリッジ（`public/bridge/sketch-bridge.js`）と、wasm-bindgen が生成した `converter/wasm/` です。`any` は使わず、外から来た値は `unknown` として受けてから確かめてください。
- `shared/` と `converter/` の関数は純関数として書き、DOM に依存させないでください。Vitest で Node の上でそのままテストできるようにするためです。`shared/` は Service Worker からも使うので、DOM にしか無い API を使わないでください（`tsconfig.sw.json` の型チェックで分かります）。
- WebAssembly の生成物（`converter/wasm/`）はコミットします。Rust のコードを変えたら `npm run build:wasm` でビルドし直し、生成物も同じコミットに入れてください。wasm-bindgen-cli は、Cargo.lock に書かれた wasm-bindgen と同じ版を使います（いまは 0.2.129 に固定しています）。
- svg2gcode は、crates.io で公開されている `=0.3.4` に固定しています。npm の svg2gcode-wasm は使いません。
- `public/libraries/` には、前身のアプリと同じ p5.js 1.11.5 と p5.plotSvg 0.1.6 を置いています。スケッチが `../../libraries/` から読み込むためです（配信するときのパスは `./libraries/`）。版を上げるときは、既存のスケッチで動くことを確かめてからにしてください。
- 前身のアプリのリポジトリ（3ur3k4/p5js-sketch-browser）は、読むだけにしてください。変更も push もしません。

## 画面の作り方

画面は Vite + Vue 3 + Pinia で作ります。見た目は、同じ作者の [GcodeTracer](https://github.com/3ur3k4/GcodeTracer) のデザイン言語（GcodeTracer の `src/styles/tokens.css` と `docs/GcodeTracer_UI_spec.md`）にそろえてください。

- コンポーネントは `<script setup lang="ts">` の単一ファイルコンポーネントで書き、スタイルは CSS Modules（`<style module>`、共通のものは `src/styles/*.module.css`）で書きます。`<style scoped>` やグローバルなクラスは使いません。
- **Tailwind は使いません。**
- 色、書体、余白、角丸は `src/styles/tokens.css` のトークンを使い、生の色の値を書かないでください。トークンの値は GcodeTracer と同じにしてあるので、変えるときは GcodeTracer と合わせるかどうかをユーザーに確認してください。ただし、アクセント色（`--accent`）だけは、GcodeTracer の緑ではなく p5.js の色（#ED225D）にしています。危険の色（`--danger`）と色相が近いので、エラーや削除は色だけで伝えず、文字かアイコンを必ず添えてください。Plototyper だけのトークンは、ファイルの後半に足します。
- 書体は、欧文が IBM Plex Sans と IBM Plex Mono、和文が IBM Plex Sans JP（どれも `@fontsource`）です。数値、ファイル名、スケッチの名前には `--font-mono` を使います。
- アイコンは Lucide（`@lucide/vue`）だけを使い、`stroke-width` は 1.75 にします。
- ボタンや入力欄は、`src/components/ui/` の部品（IconButton、AppSelect、AppTooltip、SegmentedControl、ToggleSwitch）と `src/styles/form.module.css` を使い回してください。同じ見た目をコンポーネントごとに書き直さないでください。
- ツールバーのボタンは `v-if` で出し入れせず、`disabled` で非活性にします（GcodeTracer の「ボタン配置の不動原則」）。
- 画面の状態と操作は Pinia のストア（`src/stores/`、setup の書き方）に置き、IndexedDB への保存の形などの状態を持たない処理は `src/lib/` に置きます。DOM に依存しない計算は `shared/` や `converter/` に置きます。コンポーネントには、表示と入力の受け渡しだけを書きます。
- ブラウザのダイアログ（`alert`、`confirm`、`prompt`）は使いません。確認が必要な操作は、ボタンを 2 回押す形などで画面の中で確かめます。

## まだ手をつけないこと

次の作業は、まだ始めません。始めるときは、先にユーザーに確認してください。

- Service Worker の事前キャッシュ（オフライン対応）

## 文書の書き方

README、`docs/`、このファイル、画面の説明文など、人が読む文章は次のように書いてください。

- **ですます調で書きます。** 体言止めや「〜する。」で終わるメモ書きの形にしないでください。表のセルや箇条書きの短い項目でも、説明の文はですます調にします。
- **誰に向けて、何のために書く文書なのかを決めてから書きます。** 文書の冒頭で、読者と目的がわかるようにしてください。読者が複数いる場合は、どこを読めばよいかを案内します。
- **自然な日本語で書きます。** 内輪でしか通じない言葉や、作業の経緯を知らないとわからない言い方は避け、何が起きるのか、なぜそうするのかが伝わる文にしてください。英語の直訳のような言い回しや、助詞を省いた詰め込んだ書き方もしないでください。
- コードの中のコメントは、短いメモの形でもかまいません。コミットメッセージは、次の節の規則に従います。

## コミットの書き方

コミットメッセージは [Conventional Commits 1.0.0](https://www.conventionalcommits.org/ja/v1.0.0/) に従って書きます。

```
<type>(<scope>): <summary>

<body>

<footer>
```

- type は `feat`、`fix`、`perf`、`refactor`、`test`、`docs`、`build`、`ci`、`chore`、`style`、`revert` から選びます。
- scope は省略できます。使うときは `converter`、`wasm`、`sw`、`bridge`、`app`、`ui`、`fixtures`、`verify`、`deps` から選びます。`app` は画面の状態と操作、`ui` は見た目と部品の変更に使います。
- summary は英語で書きます。命令形で、小文字から始め、末尾にピリオドを付けず、72 文字以内に収めます。
- body は必要なときだけ書き、変更の理由を説明します。日本語で書いてもかまいません。
- 互換性を壊す変更には、type の後に `!` を付け（例：`feat(bridge)!: …`）、footer に `BREAKING CHANGE: …` を書きます。
- 1 つのコミットには、1 つの目的の変更だけを入れます。WebAssembly の生成物は、それを生んだ Rust の変更と同じコミットに入れます。
- コミットと push は、ユーザーに頼まれたときだけ行います。
