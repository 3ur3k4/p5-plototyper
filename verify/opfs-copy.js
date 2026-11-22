// 開発用（自動テストのため）: python -m http.server のディレクトリ一覧をたどって、
// スケッチのフォルダを OPFS に写す。ファイルピッカーを自動では操作できないので、
// SW・ブリッジの仕組みの確認にだけ使う（ピッカーのハンドルと権限の扱いは別に手で確かめる）。
export async function copyToOpfs(baseUrl, names, { rootName = 'test-sketches', clear = true } = {}) {
  const opfs = await navigator.storage.getDirectory();
  if (clear) try { await opfs.removeEntry(rootName, { recursive: true }); } catch {}
  const root = await opfs.getDirectoryHandle(rootName, { create: true });
  let files = 0;
  async function copyDir(url, dir) {
    const html = await (await fetch(url)).text();
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((h) => !h.startsWith('?') && !h.startsWith('/') && !h.startsWith('..'));
    for (const href of hrefs) {
      const name = decodeURIComponent(href.replace(/\/$/, ''));
      if (href.endsWith('/')) await copyDir(url + href, await dir.getDirectoryHandle(name, { create: true }));
      else {
        const buf = await (await fetch(url + href)).arrayBuffer();
        const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
        await w.write(buf); await w.close(); files++;
      }
    }
  }
  for (const n of names) await copyDir(`${baseUrl}${encodeURIComponent(n)}/`, await root.getDirectoryHandle(n, { create: true }));
  return { root, files };
}
