import assert from 'node:assert/strict';
import test from 'node:test';
import {scenario} from '../tools/scenario.mjs';

test('real Chromium renders, masks, reopens and restores a deterministic project', async()=>{
  assert.deepEqual(await scenario(),await scenario());
});
