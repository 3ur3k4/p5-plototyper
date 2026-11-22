// G-code の整形。純関数で、DOM にも WASM にも依存しない。

const WORD = /([XYZF])(-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g;

/** 数値を小数 digits 桁に丸めて、末尾の 0 を落とした文字列にする（-0 は 0） */
export function roundNumber(value: string | number, digits = 4): string {
  const n = Number(Number(value).toFixed(digits));
  return String(Object.is(n, -0) ? 0 : n);
}

/** コメント以外の部分の X / Y / Z / F の数値を丸める */
function roundCode(code: string, digits: number): string {
  return code.replace(WORD, (_, letter: string, num: string) => letter + roundNumber(num, digits));
}

/**
 * G-code の X / Y / Z / F を小数 digits 桁に丸める。
 * コメント（`;` から行末、`( … )`）の中は触らない。改行も保つ。
 */
export function roundGcode(gcode: string, digits = 4): string {
  return gcode
    .split('\n')
    .map((line) => {
      let out = '';
      let i = 0;
      while (i < line.length) {
        const semi = line.indexOf(';', i);
        const paren = line.indexOf('(', i);
        const next = [semi, paren].filter((k) => k >= 0).sort((a, b) => a - b)[0];
        if (next === undefined) {
          out += roundCode(line.slice(i), digits);
          break;
        }
        out += roundCode(line.slice(i, next), digits);
        if (next === semi) {
          out += line.slice(semi);
          break;
        }
        const close = line.indexOf(')', paren);
        const end = close < 0 ? line.length : close + 1;
        out += line.slice(paren, end);
        i = end;
      }
      return out;
    })
    .join('\n');
}
