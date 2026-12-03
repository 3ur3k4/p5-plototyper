---
name: Plototyper
description: p5.js のスケッチを、ペンプロッタ用の G-code にするブラウザの作業台
colors:
  bg: "#f2f2ef"
  surface: "#ffffff"
  surface2: "#f7f7f4"
  border: "#dededa"
  tp: "#191919"
  ts: "#6e6e6e"
  accent: "#ed225d"
  danger: "#d92d20"
  warning: "#c77a1f"
  paper: "#ffffff"
typography:
  wordmark:
    fontFamily: "IBM Plex Mono, IBM Plex Sans JP, ui-monospace, monospace"
    fontSize: "16px"
    fontWeight: 400
    letterSpacing: "0.01em"
  body:
    fontFamily: "IBM Plex Sans, IBM Plex Sans JP, -apple-system, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "IBM Plex Sans, IBM Plex Sans JP, -apple-system, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "0.08em"
  caption:
    fontFamily: "IBM Plex Sans, IBM Plex Sans JP, -apple-system, sans-serif"
    fontSize: "11px"
    fontWeight: 400
  data:
    fontFamily: "IBM Plex Mono, IBM Plex Sans JP, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 400
  data-small:
    fontFamily: "IBM Plex Mono, IBM Plex Sans JP, ui-monospace, monospace"
    fontSize: "11px"
    fontWeight: 400
rounded:
  sm: "4px"
  md: "8px"
  lg: "12px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
components:
  icon-button:
    backgroundColor: "transparent"
    textColor: "{colors.tp}"
    rounded: "5px"
    size: "36px"
  icon-button-hover:
    backgroundColor: "{colors.surface2}"
  icon-button-accent:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.surface}"
    rounded: "5px"
    size: "36px"
  icon-button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ts}"
    rounded: "5px"
    size: "36px"
  form-button:
    backgroundColor: "{colors.surface2}"
    textColor: "{colors.ts}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 0"
  form-button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.surface}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 0"
  form-button-danger:
    backgroundColor: "{colors.surface2}"
    textColor: "{colors.danger}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "6px 0"
  input:
    backgroundColor: "{colors.surface2}"
    textColor: "{colors.tp}"
    typography: "{typography.data}"
    rounded: "{rounded.sm}"
    padding: "7px 8px"
  segmented-selected:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.accent}"
    height: "30px"
  toggle-on:
    backgroundColor: "{colors.accent}"
    rounded: "10px"
    width: "36px"
    height: "20px"
  tooltip:
    backgroundColor: "{colors.tp}"
    textColor: "{colors.surface}"
    typography: "{typography.caption}"
    rounded: "5px"
    padding: "5px 8px"
  list-item-selected:
    backgroundColor: "{colors.surface2}"
    textColor: "{colors.accent}"
    typography: "{typography.data}"
    padding: "4px 10px"
---

# Design System: Plototyper

この文書は、Plototyper の画面を作ったり直したりする人と AI のエージェントに向けて、見た目の決まりをまとめたものです。上の YAML のトークンが正式な値で、本文はその使い方を説明します。値の出どころは `src/styles/tokens.css` です。製品の事実は PRODUCT.md に、コードの書き方は CLAUDE.md にあります。

## Overview

**Creative North Star: "作業台"（The Workbench）**

Plototyper の画面は、台の上に用紙を 1 枚置き、その周りに道具を並べた作業台です。中央の無地の面（`bg`）がスケッチを置く台です。台には方眼を引きません。用紙の外に目盛りを引いても、作品の寸法を読む助けにならないからです。左のパネル、上のツールバー、右のプレビュー、下のリボンが、台の縁に並べた道具にあたります。作っては試し、プロッタに送ることを繰り返す場所なので、道具は手の届くところに密に並べます。主役はあくまで台の上の作品で、道具が目立ちすぎないようにします。

雰囲気は、静かで控えめで、正確で技術的です。紙と製図の手ざわりもあります。色はほとんど使わず、少し温かみのあるグレーの濃淡と 1px の線で面を分けます。数値、ファイル名、スケッチの名前は等幅の IBM Plex Mono で書き、寸法を読む道具であることを示します。文字は小さく（11〜12px が中心）、1 画面に多くの設定を収める密度の高い作りです。

見た目は、同じ作者のプロッタ用のアプリ GcodeTracer のデザイン言語にそろえています。トークンの値は GcodeTracer と同じです。ただし、アクセント色だけは GcodeTracer の緑ではなく、p5.js の色のピンクにしています（「Colors」をご覧ください）。

**Key Characteristics:**
- 無地の台、白い用紙、温かみのあるグレーの道具、という 3 つの層で画面を作ります。
- 面の境目は、影ではなく 1px の線（`border`）で示します。
- アクセント色は 1 色だけで、「選んでいる」「オン」「動いている」「主な操作」を示すときにだけ使います。
- 数値と名前は等幅の書体で書き、ラベルは小さな大文字の英語で書きます。
- 明るいテーマと暗いテーマを、OS の設定（`prefers-color-scheme`）に合わせて切り替えます。

## Colors

色は、温かみのあるグレーの濃淡と白い用紙の上に、1 色のアクセントと 2 色の信号色を置くだけです。

### Primary
- **p5.js のピンク**（`accent`、暗いテーマでは #fe3969）：主な操作のボタン（SVG を取り出す）、選んでいるスケッチや選択肢、オンのスイッチ、動いていることを示す点、スライダーに使います。p5.js と同じ色にして、p5.js のスケッチのための道具であることを示します。GcodeTracer の緑とは、この色だけを分けています。暗いテーマの値は、#ED225D と同じ鮮やかさのまま、少しだけ明るくしたものです。暗い面（`surface`）の上でコントラストが 4.5 : 1 になります。くぼんだ面（`surface2`）の上では 4.1 : 1 です。それ以上明るくすると、淡いサーモンピンクになってしまいます。

### Secondary
- **危険**（`danger`、暗いテーマでは #e73427）：削除のボタン、入力の誤り、Console のエラーに使います。アクセント色のピンクと色相が近く、色だけでは見分けにくいので、必ず文字かアイコンを添えます（The Not-By-Color-Alone Rule）。
- **注意**（`warning`、暗いテーマでは #f5a623）：結果がずれるおそれがあるときの注意と、ドロップダウンの印（バッジ）に使います。

### Neutral
- **台**（`bg`、暗いテーマでは #191919）：スケッチの表示とプレビューの下地です。いちばん奥の面です。
- **道具の面**（`surface`、暗いテーマでは #222222）：ツールバー、パネル、リボン、ドロワーの面です。
- **くぼんだ面**（`surface2`、暗いテーマでは #2a2a2a）：入力欄、ボタン、選んでいる行の下地です。道具の面より一段くぼんだ所です。
- **線**（`border`、暗いテーマでは #3a3a3a）：面を分ける 1px の線と、部品の枠です。
- **墨**（`tp`、暗いテーマでは #fafaf7）：本文と値の文字です。ツールチップの下地にも使います。
- **鉛筆**（`ts`、暗いテーマでは #9a9a9a）：ラベル、説明、選んでいない選択肢、閉じるボタンの文字です。
- **用紙**（`paper`）：スケッチと SVG を置く紙です。暗いテーマでも白のままにします。作品は紙の上で見るものだからです。

### Named Rules
**The One Signal Rule.** アクセント色は、状態か主な操作を示すときにだけ使います。飾りや見出しの色には使いません。1 つの画面で、アクセント色の部分は小さな点と数個の部品だけに収めます。

**The Not-By-Color-Alone Rule.** 危険の色は、アクセント色のピンクと見分けにくい色です。そのため、誤り、削除、エラーは、色だけで伝えません。入力の誤りには欄の下の理由の文を、削除には「削除」「もう一度」の文字を、Console のエラーには丸の中の感嘆符のアイコン（CircleAlert）を添えます。

**The Paper Stays White Rule.** 用紙（`paper`）は、テーマにかかわらず白です。暗いテーマで変わるのは、台と道具の色だけです。

**The Token-Only Rule.** コンポーネントの CSS に、生の色の値を書きません。色はすべて `tokens.css` のトークンから取ります。

## Typography

**Body Font:** IBM Plex Sans（和文は IBM Plex Sans JP、なければ -apple-system）
**Label/Mono Font:** IBM Plex Mono（和文は IBM Plex Sans JP、なければ ui-monospace）

**Character:** どちらも IBM Plex の書体なので、和文と欧文、比例幅と等幅を混ぜても 1 つの声に聞こえます。等幅の書体は、製図の寸法や計器の表示のように、値を読むための文字として使います。

### Hierarchy
- **Wordmark**（Plex Mono の斜体、400、16px、字間 0.01em）：ツールバーの左端のアプリの名前だけに使います。
- **Body**（400、14px、行の高さ 1.4）：画面の基本の大きさです。実際に 14px で出る文字は少なく、ほとんどの部品は下の小さな大きさを使います。
- **Label**（600、11px、字間 0.08em、大文字）：セクションの名前（SKETCHES、SEED、PAPER、POST-PROCESS、CONSOLE、SVG）と、フォームのボタンの文字です。
- **Caption**（400、11px）：欄の名前、説明、注意、誤りの文です。日本語の説明はここに入ります。
- **Data**（Plex Mono、400、12px）：入力欄の値、ドロップダウン、スケッチの一覧、Console の記録です。
- **Data small**（Plex Mono、400、10〜11px）：キャンバスの大きさの表示、拡大率、件数、ツールチップの補足、リボンの値です。

### Named Rules
**The Mono-for-Values Rule.** 数値、ファイル名、スケッチの名前、プロファイルの名前は、必ず `--font-mono` で書きます。読み手が「これは値だ」と一目でわかるようにするためです。

**The English Label, Japanese Explanation Rule.** セクションの名前と短いラベルは英語にし、説明の文は日本語（ですます調）にします。英語のラベルは大文字にして字間を空け、日本語の説明は小さな鉛筆の色で書きます。

## Layout

画面は、デスクトップのブラウザで使う 1 枚の作業台です。スマートフォンの幅に合わせた並べ替えはしていません。

- **上**：ツールバー（高さ 46px）です。左端のアプリの名前の幅を、左のパネルの幅にそろえ、区切りの線がパネルの右端に重なるようにしています。ボタンは 36px の正方形で、8px の間隔で並べます。
- **左**：パネル（幅 230px）です。セクションを上から積み、それぞれの下に 1px の線を引きます。セクションの内側の余白は 8〜10px です。
- **中央**：スケッチの表示です。無地の台の上に用紙を置き、左上にキャンバスの大きさ、右上に拡大・縮小の操作を、小さな浮いた札（10px 内側）として置きます。
- **右**：SVG のプレビュー（幅 40%、最小 240px）です。開閉できます。
- **右上に重なる**：設定のドロワー（幅 300px）です。画面の上に重ねて開きます。
- **下**：Console（開くと高さ 200px、閉じると見出しの 30px だけ）と、リボン（高さ 30px）です。

余白は 4px 刻みの段階（`--space-1` 4px から `--space-6` 32px）を使います。部品の中は 4〜8px、部品と部品のあいだは 8px が中心です。いくつかの部品は 10px や 14px を直接書いていますが、これは GcodeTracer に合わせた寸法です。新しく書くときは段階のトークンを使ってください。

### Named Rules
**The Fixed Bench Rule.** ツールバーのボタンの位置は動かしません。使えないときは `v-if` で消さず、`disabled` で薄くします（GcodeTracer の「ボタン配置の不動原則」）。手が覚えた位置が、使うたびに変わらないようにするためです。

## Elevation & Depth

画面は平らです。奥行きは、影ではなく、面の色の段（台の `bg`、道具の `surface`、くぼんだ `surface2`）と 1px の線で示します。

影（`--shadow-float`）を付けるのは、ほかの面の上に浮いて重なるものだけです。設定のドロワーとドロップダウンがこれにあたります。

### Shadow Vocabulary
- **浮いた道具**（`box-shadow: 0 4px 16px rgba(0, 0, 0, 0.18)`、暗いテーマでは不透明度 0.45）：画面の上に重なって開くもの（設定のドロワー、ドロップダウン）だけに使います。

### Named Rules
**The Float-Only Shadow Rule.** 影は、ほかの面の上に重なって浮いているものだけに付けます。用紙にも付けません。用紙は、台の色との差と 1px の線で示します（スケッチの表示では `rgba(0, 0, 0, 0.14)` の線、SVG のプレビューでは `border` の色の線）。

## Shapes

形は、小さな角丸と細い線でできています。製図の器具のように、角は少しだけ丸め、線は 1px にそろえます。

- **4px**（`--radius-sm`）：入力欄、ドロップダウン、セグメントのまとまり、フォームのボタン、浮いた札です。いちばんよく使う角丸です。
- **5px**：アイコンのボタン、ツールチップ、閉じるボタンです。GcodeTracer に合わせた値で、トークンにはなっていません。
- **8px**（`--radius-md`）：スケッチの表示の右上の、拡大・縮小の操作のまとまりです。
- **丸**：スイッチ（角丸 10px）、スイッチのつまみ、状態の点（6px）です。
- `--radius-lg`（12px）はトークンにありますが、いまの画面では使っていません。

## Components

部品は、製図器具のように精密に作ります。線は細く、角丸は小さく、状態の変化は控えめにして、狙ったとおりに正確に動くことを大事にします。

### Buttons
- **アイコンのボタン（IconButton）**：36px の正方形（小さいものは 28px）で、角丸は 5px、枠は 1px の `border`、下地は透明です。アイコンは Lucide の 17px（小さいものは 15px）で、線の太さは 1.75 です。名前は、マウスを重ねたときのツールチップで見せます。
- **種類**：`accent`（アクセント色で塗った、主な操作。SVG を取り出す）、`danger`（危険の色で塗る）、`warning`（注意の色の枠と文字）、`ghost`（枠がなく、鉛筆の色の文字）があります。
- **状態**：マウスを重ねると、下地が `surface2` になります。塗ったボタンは、明るさを 1.12 倍にします。押しているあいだは 0.94 倍に縮みます。使えないときは不透明度を 0.3 にし、押せなくします。開閉のボタンが開いている（`active`）ときは、アイコンをアクセント色にします。
- **フォームのボタン（`form.button`）**：パネルとドロワーの中の、文字のボタンです。並べると幅を分け合います。11px の太字で、上下の余白は 6px、角丸は 4px です。下地は `surface2` で、文字は鉛筆の色です。マウスを重ねると、文字が墨の色になります。`primary` はアクセント色で塗り、`danger` は危険の色の枠と文字にします。削除のように取り消せない操作は、1 回目の押下でボタンの文字を「もう一度」に変え、2 回目で実行します。

### Inputs / Fields
- **Style**：下地は `surface2`、枠は 1px の `border`、角丸は 4px、内側の余白は 7px × 8px です。値は Plex Mono の 12px で書きます。欄の名前は、欄の上に 11px の鉛筆の色で書きます。
- **Focus**：枠の色を鉛筆の色（`ts`）に変えるだけにします。光らせたり、太くしたりしません。
- **Error / Disabled**：誤りがあると、枠を危険の色にし、欄の下に 11px の危険の色の文で理由を書きます。使えない欄と読むだけの欄は、不透明度を 0.6 にします。

### Select（AppSelect）
- 入力欄と同じ形の引き金のボタンに、13px の下向きの山形のアイコンを付けます。開くと、山形が 0.15 秒で 180 度回ります。
- 開いた一覧は、`surface` の面に 1px の枠と浮いた道具の影を付けて重ねます。選んでいる行は、文字をアクセント色にします。

### Segmented control / Toggle
- **セグメント（SegmentedControl）**：高さ 30px の選択肢を、1px の線で区切ってつなげます。全体の下地は `surface2` で、選んでいるものだけ `surface` の下地にアクセント色の文字（またはアイコン）にします。用紙の向きのような 2 択には、アイコンを並べます。
- **スイッチ（ToggleSwitch）**：36 × 20px の丸い溝に 16px のつまみを置きます。オフは `border` の色、オンはアクセント色です。項目の名前は左に、スイッチは右端にそろえます。

### Navigation
- **スケッチの一覧**：1 行に 1 つのスケッチの名前を、Plex Mono の 12px で書きます。行の上下の余白は 4px で、長い名前は省略記号で切ります。マウスを重ねた行と選んでいる行は、下地を `surface2` にします。選んでいる行は、文字もアクセント色にします。
- **Console**：見出しに件数を書き、エラーが無いときはアクセント色の点を置きます。エラーがあると、点を危険の色の CircleAlert のアイコン（12px）に替えます。エラーの行は、時刻の後に同じアイコンを付け、文字を危険の色にします。
- **リボン**：下端の 30px の帯に、6px の状態の点と短い文字を並べます。動いている状態の点はアクセント色、それ以外は鉛筆の色です。値は Plex Mono の墨の色で書きます。

### Tooltip（AppTooltip）
- 墨の色の下地に `surface` の色の文字で、角丸は 5px、余白は 5px × 8px です。名前は 11px の中太で書き、補足（保存するファイルの名前や、使うプロファイルの名前など）を 10px の Plex Mono で添えます。アイコンだけのボタンには、必ず付けます。

### 台（SketchViewport）
- 無地の台の色（`bg`）の上に、用紙とスケッチを置きます。方眼や目盛りは引きません。`tokens.css` の `--grid-line` は GcodeTracer とそろえるために残していますが、Plototyper では使っていません。
- キャンバスの大きさと拡大率は、`surface` の小さな札に Plex Mono の 11px で書き、台の隅に浮かべます。この札には影を付けず、1px の枠で示します。

## Do's and Don'ts

### Do:
- **Do** 色、書体、余白、角丸は、`src/styles/tokens.css` のトークンから取ってください。Plototyper だけのトークンは、ファイルの後半に足します。
- **Do** 数値、ファイル名、スケッチの名前は、`--font-mono` で書いてください。
- **Do** 面の境目は 1px の `border` の線で示し、奥行きは `bg`、`surface`、`surface2` の段で示してください。
- **Do** アイコンは Lucide（`@lucide/vue`）だけを使い、`stroke-width` は 1.75 にしてください。
- **Do** ボタン、選択肢、スイッチ、ツールチップは、`src/components/ui/` の部品と `src/styles/form.module.css` を使い回してください。
- **Do** ツールバーのボタンは、使えないときも `disabled` にして同じ位置に残してください。
- **Do** 確認が必要な操作は、ボタンを 2 回押す形などで、画面の中で確かめてください。

### Don't:
- **Don't** コンポーネントの CSS に、生の色の値を書かないでください。
- **Don't** アクセント色を、飾りや見出しや広い面の塗りに使わないでください。状態と主な操作だけに使います。
- **Don't** 浮いて重なるもの（ドロワー、ドロップダウン）以外に影を付けないでください。用紙にも付けません。
- **Don't** 用紙（`paper`）の色を、暗いテーマで暗くしないでください。
- **Don't** ツールバーのボタンを、`v-if` で出したり消したりしないでください。
- **Don't** ブラウザのダイアログ（`alert`、`confirm`、`prompt`）を使わないでください。
- **Don't** 誤りやエラーを、危険の色だけで伝えないでください。文字かアイコンを必ず添えます。
- **Don't** トークンの値を、GcodeTracer と相談せずに変えないでください。例外は、Plototyper だけ p5.js の色にしているアクセント色です。
