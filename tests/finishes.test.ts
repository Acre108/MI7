import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomLook } from '../shared/avatar';
import { FURNITURE, FURNITURE_LIST, MATERIALS_LIST } from '../shared/catalogue';
import { FINISH_LIST, FINISHES, fitsFurniture, MATERIAL_PALETTE_SIZE, validGarmentFinishes } from '../shared/finishes';
import { PERSONA_BY_ID, PERSONA_FIRST_REWARD, PERSONA_RETAKE_DAYS } from '../shared/personality';
import { stripKeepsakes, submitPersona } from '../server/activities';
import { emptyLayout, testUser } from './helpers';

test('surface recipes have usable palettes and finish rewards point to compatible parts and real outcomes', () => {
  for (const material of MATERIALS_LIST) {
    const count = MATERIAL_PALETTE_SIZE[material.pattern];
    assert.ok(count, `${material.id}: missing recipe for ${material.pattern}`);
    if (material.pattern === 'terrazzo') assert.ok(material.colors.length >= count, material.id);
    else assert.equal(material.colors.length, count, material.id);
    for (const color of material.colors) assert.match(color, /^#[a-f\d]{6}$/i, material.id);
  }
  assert.equal(FINISHES.size, FINISH_LIST.length);
  for (const f of FINISH_LIST) {
    assert.ok(FURNITURE_LIST.some(d => fitsFurniture(f, d)), f.id);
    assert.ok(PERSONA_BY_ID[f.source.quizId]?.outcomes[f.source.outcome], f.id);
    for (const color of f.colors) assert.match(color, /^#[a-f\d]{6}$/i, f.id);
  }
});

test('Dip-Dye is earned once and fits fabric and hard parts on mixed-material pieces', () => {
  const avatar = randomLook();
  const user = testUser(0, { avatar });
  assert.ok(validGarmentFinishes(avatar, []));
  assert.ok(!validGarmentFinishes({ ...avatar, topFinish: 'dip-dye' }, []));
  const quiz = PERSONA_BY_ID.conflict;
  const answers = quiz.questions.map(q => q.options.findIndex(o => (o.s.compromise ?? 0) > 0));
  assert.deepEqual(submitPersona(user, quiz.id, answers, undefined, undefined, 0).reward.finishes, ['dip-dye']);
  const week = PERSONA_RETAKE_DAYS * 24 * 60 * 60 * 1000;
  assert.deepEqual(submitPersona(user, quiz.id, answers, undefined, undefined, week).reward.finishes, []);
  assert.ok(validGarmentFinishes({ ...avatar, bottomFinish: 'dip-dye' }, user.finishes!));
  assert.ok(!validGarmentFinishes({ ...avatar, neckFinish: 'dip-dye' }, user.finishes!));
  const dye = FINISHES.get('dip-dye')!;
  for (const id of ['pill-sofa', 'shell-lamp', 'lifebuoy']) assert.ok(fitsFurniture(dye, FURNITURE[id]), id);
  assert.ok(!fitsFurniture(dye, FURNITURE['log-stool']));
  for (const id of ['shell-lamp', 'pill-sofa']) {
    assert.ok(FURNITURE[id].parts.some(p => p.role && !dye.roles.includes(p.role)));
  }
});

test('foliage is marked natural, and no finish targets natural parts', () => {
  for (const def of FURNITURE_LIST) {
    for (const p of def.parts) if (p.t === 'leaf') assert.equal(p.role, 'natural', def.id);
  }
  for (const f of FINISH_LIST) assert.ok(!f.roles.includes('natural'), f.id);
});

test('each Nine Points result grants one floor lamp and each Work Compass result grants one finish', () => {
  for (const quiz of [PERSONA_BY_ID['nine-points'], PERSONA_BY_ID['work-compass']]) {
    for (const outcome of Object.keys(quiz.outcomes)) {
      const answers = quiz.questions.map(q => Math.max(0, q.options.findIndex(o => o.s[outcome])));
      const { outcome: result, reward } = submitPersona(testUser(0), quiz.id, answers);
      assert.equal(result, outcome);
      if (quiz.id === 'nine-points') {
        assert.equal(reward.items.length, 1, outcome);
        assert.deepEqual(reward.finishes, [], outcome);
        const lamp = FURNITURE[reward.items[0]];
        assert.deepEqual([lamp.kind, lamp.size, lamp.theme, lamp.price, lamp.light], ['floor', [1, 1], 'keepsakes', null, true]);
        assert.ok(lamp.parts.some(p => p.t === 'glow'), lamp.id);
      } else {
        assert.deepEqual(reward.items, [], outcome);
        assert.equal(reward.finishes?.length, 1, outcome);
        const finish = FINISHES.get(reward.finishes![0])!;
        assert.deepEqual(finish.source, { quizId: quiz.id, outcome });
        const look = { ...randomLook(.5), topFinish: finish.id };
        assert.equal(validGarmentFinishes(look, [finish.id]), finish.roles.includes('fabric'), finish.id);
      }
    }
  }
});

test('a changed Work Compass result removes the applied finish from clothes and furniture', () => {
  const quiz = PERSONA_BY_ID['work-compass'];
  const user = testUser(0);
  const week = PERSONA_RETAKE_DAYS * 24 * 60 * 60 * 1000;
  const take = (outcome: string, time: number) => submitPersona(user, quiz.id,
    quiz.questions.map(q => Math.max(0, q.options.findIndex(o => o.s[outcome]))), undefined, undefined, time);
  const [canvas] = take('A', 0).reward.finishes!;
  user.avatar.topFinish = canvas;
  const layout = emptyLayout();
  layout.items.push({ uid: 'sofa', def: 'pill-sofa', x: 3, z: 1, rot: 0, finish: canvas });
  assert.ok(fitsFurniture(FINISHES.get(canvas)!, FURNITURE['pill-sofa']));
  const same = take('A', week);
  assert.deepEqual([same.reward.finishes, same.lost.finishes], [[], []]);
  assert.equal(user.avatar.topFinish, canvas);
  const changed = take('R', week * 2);
  assert.deepEqual(changed.lost.finishes, [canvas]);
  assert.notEqual(changed.reward.finishes?.[0], canvas);
  assert.equal(user.avatar.topFinish, undefined);
  assert.equal(user.tokens, PERSONA_FIRST_REWARD);
  assert.deepEqual(stripKeepsakes(layout, changed.lost), { returned: [], changed: true });
  assert.equal(layout.items[0].finish, undefined);
});
