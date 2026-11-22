// 変換の options を、実際に WASM に通して確かめる。Tool On / Off が snippet_parser で読めるかは、WASM でしかわからない。

/** 確かめるためだけの、線が 1 本の SVG */
const PROBE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="10mm" height="10mm"><path d="M0 0 L1 1"/></svg>';

/** WASM のエラーの接頭（lib.rs が付ける）→ 画面の欄。options: は欄を特定できない */
const PREFIX_TO_FIELD = { tool_on: 'tool_on', tool_off: 'tool_off', options: null };

/**
 * snippet_parser の ParseError を読みやすくする。形が違えば元の文のまま返す。
 * 例: "ParseError { location: LineCol { line: 1, column: 10, offset: 9 }, expected: ExpectedSet { expected: {\"closing parenthesis\"} } }"
 *   → "1 行目の 10 文字目が読めません（期待していたもの: closing parenthesis）"
 */
export function describeSnippetError(message) {
  const at = message.match(/line:\s*(\d+),\s*column:\s*(\d+)/);
  if (!/^ParseError/.test(message) || !at) return message;
  const expected = [...(message.match(/expected:\s*\{([^}]*)\}/)?.[1] ?? '').matchAll(/"([^"]*)"/g)].map((m) => m[1]);
  const hint = expected.length ? `（期待していたもの: ${expected.join(', ')}）` : '';
  return `${at[1]} 行目の ${at[2]} 文字目が読めません${hint}`;
}

/**
 * @param {{convert: (svg: string, options: object) => string}} wasm 初期化済みの WASM モジュール
 * @param {object} options convert() に渡す options
 * @returns {{field: string | null, message: string}[]} 問題が無ければ空
 */
export function findOptionErrors(wasm, options) {
  try {
    wasm.convert(PROBE_SVG, options);
    return [];
  } catch (e) {
    const text = String(e?.message ?? e);
    const m = text.match(/^(\w+):\s*(.*)$/s);
    if (m && m[1] in PREFIX_TO_FIELD) {
      const field = PREFIX_TO_FIELD[m[1]];
      return [{ field, message: field ? describeSnippetError(m[2]) : m[2] }];
    }
    return [{ field: null, message: text }];
  }
}
