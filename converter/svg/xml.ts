// SVG（XML）の小さな読み書き。DOMParser を使わないので Node でも Service Worker でも動く。
// p5.plotSvg の出力を読める程度の XML だけを扱う（DTD や名前空間の解決はしない）。
// 属性の値と文字は、読んだときの書き方（実体参照を含む）のまま持ち、そのまま書き戻す。

export interface XmlElement {
  type: 'element';
  name: string;
  attrs: [name: string, value: string][];
  children: XmlNode[];
}

/** 文字、コメント、処理命令など、要素でないもの（raw は元の書き方そのまま） */
export interface XmlRaw {
  type: 'raw';
  raw: string;
  /** 空白だけの文字なら true（書き出すときに捨てて、字下げを付け直す） */
  blank: boolean;
}

export type XmlNode = XmlElement | XmlRaw;

const NAME = /[A-Za-z_:][-A-Za-z0-9_:.]*/y;
const ATTR = /\s*([A-Za-z_:][-A-Za-z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;

/** XML を読み、トップレベルのノードの並びを返す。閉じていないタグなどは例外を投げる */
export function parseXml(text: string): XmlNode[] {
  const root: XmlElement = { type: 'element', name: '#root', attrs: [], children: [] };
  const stack: XmlElement[] = [root];
  const top = () => stack[stack.length - 1]!;
  const raw = (s: string) => top().children.push({ type: 'raw', raw: s, blank: s.trim() === '' });
  let i = 0;
  const fail = (message: string): never => {
    throw new Error(`svg: ${message} (at ${i})`);
  };

  while (i < text.length) {
    const lt = text.indexOf('<', i);
    if (lt < 0) {
      raw(text.slice(i));
      break;
    }
    if (lt > i) raw(text.slice(i, lt));
    i = lt;
    const special = [
      ['<!--', '-->'],
      ['<![CDATA[', ']]>'],
      ['<?', '?>'],
      ['<!', '>'],
    ].find(([open]) => text.startsWith(open!, i));
    if (special) {
      const end = text.indexOf(special[1]!, i + special[0]!.length);
      if (end < 0) fail(`unclosed ${special[0]}`);
      raw(text.slice(i, end + special[1]!.length));
      i = end + special[1]!.length;
      continue;
    }
    if (text.startsWith('</', i)) {
      NAME.lastIndex = i + 2;
      const m = NAME.exec(text) ?? fail('bad end tag');
      const close = text.indexOf('>', NAME.lastIndex);
      if (close < 0) fail('unclosed end tag');
      if (stack.length === 1 || top().name !== m[0]) fail(`unexpected </${m[0]}>`);
      stack.pop();
      i = close + 1;
      continue;
    }
    NAME.lastIndex = i + 1;
    const m = NAME.exec(text) ?? fail('bad start tag');
    const el: XmlElement = { type: 'element', name: m[0], attrs: [], children: [] };
    i = NAME.lastIndex;
    for (;;) {
      ATTR.lastIndex = i;
      const a = ATTR.exec(text);
      if (!a) break;
      el.attrs.push([a[1]!, a[2] ?? a[3] ?? '']);
      i = ATTR.lastIndex;
    }
    const rest = /\s*(\/?)>/y;
    rest.lastIndex = i;
    const r = rest.exec(text) ?? fail(`bad attribute in <${el.name}>`);
    i = rest.lastIndex;
    top().children.push(el);
    if (!r[1]) stack.push(el);
  }
  if (stack.length > 1) throw new Error(`svg: unclosed <${top().name}>`);
  return root.children;
}

export const attr = (el: XmlElement, name: string): string | undefined => el.attrs.find(([k]) => k === name)?.[1];

/** 属性の値を数値として読む（単位の付いた値や読めない値は NaN） */
export function numAttr(el: XmlElement, name: string, fallback = 0): number {
  const v = attr(el, name);
  if (v === undefined || v.trim() === '') return fallback;
  return /^\s*[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?(?:px)?\s*$/.test(v) ? parseFloat(v) : NaN;
}

export function element(name: string, attrs: [string, string][] = [], children: XmlNode[] = []): XmlElement {
  return { type: 'element', name, attrs, children };
}

function serializeAttrs(attrs: [string, string][]): string {
  return attrs.map(([k, v]) => (v.includes('"') ? ` ${k}='${v}'` : ` ${k}="${v}"`)).join('');
}

/**
 * ノードを書き出す。空白だけの文字は捨てて 2 文字ずつ字下げし直す。
 * 要素でない子（文字）を持つ要素（<style> や <text>）の中身は、元のまま書く。
 */
export function serializeXml(nodes: XmlNode[], depth = 0): string {
  const pad = '  '.repeat(depth);
  let out = '';
  for (const n of nodes) {
    if (n.type === 'raw') {
      if (!n.blank) out += `${pad}${n.raw.trim()}\n`;
      continue;
    }
    const open = `${pad}<${n.name}${serializeAttrs(n.attrs)}`;
    if (n.children.length === 0) out += `${open}/>\n`;
    else if (n.children.some((c) => c.type === 'raw' && !c.blank && !c.raw.startsWith('<!--')))
      out += `${open}>${n.children.map((c) => (c.type === 'raw' ? c.raw : serializeXml([c]).trim())).join('')}</${n.name}>\n`;
    else out += `${open}>\n${serializeXml(n.children, depth + 1)}${pad}</${n.name}>\n`;
  }
  return out;
}
