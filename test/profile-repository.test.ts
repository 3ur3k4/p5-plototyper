// プロファイルの保存と読み込み（IndexedDB の代わりに Map を使う）。

import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { builtinProfile, loadProfiles, saveProfiles, saveSelectedId, uniqueName, type Profile } from '../src/lib/profile-repository';
import type { ConfigStore } from '../shared/handle-store';

const builtin = builtinProfile(readFileSync(new URL('../fixtures/svg2gcode_settings.json', import.meta.url), 'utf8'));

function memoryConfig(): ConfigStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    getConfig: async <T>(key: string) => data.get(key) as T | undefined,
    setConfig: async (key, value) => void data.set(key, value),
  };
}

test('最初から入っているプロファイルは保存せず、選んでいたものを戻す', async () => {
  const config = memoryConfig();
  const mine: Profile = { id: 'a', name: 'servo', settings: builtin.settings };
  await saveProfiles(config, [builtin, mine]);
  await saveSelectedId(config, 'a');
  assert.deepEqual((config.data.get('profiles') as Profile[]).map((p) => p.id), ['a']);
  const loaded = await loadProfiles(config, builtin);
  assert.deepEqual(loaded.profiles.map((p) => p.id), [builtin.id, 'a']);
  assert.equal(loaded.selectedId, 'a');
});

test('壊れた保存値や、無いプロファイルの選択は捨てる', async () => {
  const config = memoryConfig();
  config.data.set('profiles', [null, { id: 'x' }, { id: builtin.id, name: 'fake', settings: {} }]);
  config.data.set('profileId', 'gone');
  const loaded = await loadProfiles(config, builtin);
  assert.deepEqual(loaded.profiles, [builtin]);
  assert.equal(loaded.selectedId, builtin.id);
});

test('uniqueName: 重なる名前には番号を付ける', () => {
  const ps: Profile[] = [builtin, { id: 'a', name: 'pen', settings: builtin.settings }, { id: 'b', name: 'pen (2)', settings: builtin.settings }];
  assert.equal(uniqueName(ps, 'pen'), 'pen (3)');
  assert.equal(uniqueName(ps, 'pen', 'a'), 'pen');
  assert.equal(uniqueName(ps, 'brush'), 'brush');
});
