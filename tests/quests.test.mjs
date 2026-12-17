import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, quests, locals } from './quest-fixture.mjs';
import { createQuestUI } from '../Web/js/quest-ui.js';

test('quest roster and objective IDs are distinct', () => {
  assert.equal(quests.length, 13);
  assert.equal(new Set(quests.map(q => q.id)).size, 13);
  assert.equal(locals.length, 2);
  assert.deepEqual(quests.find(q => q.id === 'alley-look').choices.map(c => c.id), ['west', 'east']);
  for (const q of quests) {
    assert.ok(q.steps.length);
    assert.equal(new Set(q.steps.map(s => s.id)).size, q.steps.length);
  }
});

function reload(game) {
  const saved = JSON.parse(JSON.stringify(game.snapshot()));
  assert.ok(game.restore({}));
  assert.ok(game.restore(saved));
  assert.deepEqual(game.snapshot(), saved);
}

for (const q of quests) {
  for (const [index, choice] of (q.choices ?? [null]).entries()) {
    const reward = choice?.reward ?? q.reward;
    test(q.title + ' earns ' + reward.name + ' once', t => {
      const { game, state, walk, pass, choose, get } = setup(t);
      const entry = () => game.entries().find(item => item.id === q.id);
      const line = () => get('quest-dialogue-line').textContent;
      walk(q.giver);
      assert.equal(entry().phase, 'available');
      assert.ok(game.interact());
      assert.equal(line(), q.offer);
      choose(1);
      assert.deepEqual(game.snapshot(), {});
      game.interact();
      choose();
      game.interact();
      choose();
      assert.ok(q.steps[0].hint);
      assert.equal(line(), q.steps[0].hint);
      choose();
      const done = [];
      for (const step of q.steps) {
        reload(game);
        assert.equal(entry().phase, 'objective');
        assert.equal(entry().destination, step);
        if (step.mode) {
          const invalid = [
            { mode: step.mode === 'car' ? 'cyclist' : 'car' }, { speed: 0.64 },
            { dx: step.radius + 1 }, { y: 4 }, { busy: true }, { pursuit: true },
          ];
          for (const attempt of invalid) {
            pass(step, attempt);
            assert.equal(entry().destination, step, JSON.stringify(attempt));
          }
          pass(step);
        } else {
          walk(step);
          state.pursuit = true;
          game.interact();
          assert.equal(entry().destination, step);
          state.pursuit = false;
          assert.ok(game.interact());
        }
        done.push(step.done);
        assert.deepEqual(entry().completedSteps, done);
      }
      reload(game);
      assert.equal(entry().phase, 'turn-in');
      assert.equal(entry().destination, q.giver);
      assert.equal(entry().reward, null);
      walk(q.giver);
      game.interact();
      assert.equal(line(), q.turnIn);
      choose(index);
      reload(game);
      assert.equal(entry().phase, 'completed');
      assert.equal(entry().destination, null);
      assert.equal(entry().reward, reward.name);
      assert.equal(game.snapshot()[q.id].rewardId, reward.id);
      assert.equal(game.snapshot()[q.id].choiceId, choice?.id);
      game.interact();
      assert.equal(line(), q.thanks);
      choose();
      assert.equal(state.changes, q.steps.length + 2);
    });
  }
}

test('local conversations and controller navigation never start quests', t => {
  const { game, walk, get } = setup(t);
  for (const local of locals) {
    walk(local);
    game.interact();
    const line = get('quest-dialogue-line');
    assert.equal(line.textContent, local.greeting);
    game.dialoguePad({ next: true });
    game.dialoguePad({ previous: true });
    game.dialoguePad({ go: true });
    assert.equal(line.textContent, local.reply);
    game.dialoguePad({ back: true });
    assert.equal(get('quest-dialogue').open, false);
  }
  assert.deepEqual(game.snapshot(), {});
});

test('interaction requires proximity, line of sight, facing and intentional input', t => {
  const { game, person, walk, state, get } = setup(t);
  const { giver } = quests[0];
  walk(giver);
  person.position.z -= 3;
  assert.equal(game.interact(), false);
  walk(giver);
  person.heading = Math.PI;
  assert.equal(game.interact(), false);
  person.heading = 0;
  state.blocked = true;
  assert.equal(game.interact(), false);
  state.blocked = false;
  for (const repeat of [false, true]) {
    window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyU', repeat }));
    assert.equal(game.snapshot()[quests[0].id], undefined);
    assert.ok(!get('quest-dialogue').open);
  }
  state.input = 'touch';
  game.update(0);
  assert.equal(state.touch, 'Talk to ' + giver.name);
  for (const flag of ['busy', 'pursuit']) {
    assert.ok(game.interact());
    const stale = get('quest-dialogue-actions').firstElementChild;
    state[flag] = true;
    game.update(0);
    assert.equal(state.open, false);
    assert.equal(state.touch, '');
    state[flag] = false;
    stale.click();
    assert.deepEqual(game.snapshot(), {});
  }
  game.interact();
  game.dialoguePad({ go: true });
  assert.equal(state.changes, 1);
});

test('tracking follows one of two active quests through turn-in and journal completion', t => {
  const { game, walk, choose, controller, get } = setup(t);
  const map = {
    controllerManager: controller,
    setQuestMarkers(markers, route) { this.questMarkers = markers; this.route = route; },
  };
  const ui = createQuestUI({ entries: game.entries, map });
  const [first, second] = quests;
  ui.update();
  for (const q of [first, second]) {
    walk(q.giver);
    game.interact();
    choose();
    ui.update();
  }
  assert.equal(map.route, first.id);
  assert.equal(get('quest-tracker-list').children.length, 2);
  ui.selectMap(second.id);
  get('map-quest-details').querySelector('button').click();
  assert.equal(map.route, second.id);
  ui.clearRoute();
  assert.equal(map.route, null);
  ui.restoreTracking({ id: first.id, guidance: true });
  walk(first.steps[0]);
  game.interact();
  ui.update();
  const pin = map.questMarkers.find(m => m.tracked);
  assert.deepEqual([pin.id, pin.kind, pin.x, pin.z], [first.id, 'turn-in', first.giver.x, first.giver.z]);
  walk(first.giver);
  game.interact();
  choose();
  ui.update();
  assert.equal(map.route, second.id);
  assert.ok(!map.questMarkers.some(m => m.id === first.id));
  assert.equal(get('quest-journal-completed').firstElementChild.firstElementChild.textContent, first.title);
});

test('invalid records cannot overwrite good progress or grant rewards', t => {
  const { game, walk, choose } = setup(t);
  const [first, second] = quests;
  walk(first.giver);
  game.interact();
  choose();
  const good = game.snapshot();
  for (const bad of [
    { completed: false, completedStepIds: [second.steps[1].id], currentStepId: null },
    { completed: true, completedStepIds: second.steps.map(s => s.id), currentStepId: null, choiceId: 'east', rewardId: 'west-wall-sticker' },
  ]) {
    assert.equal(game.restore({ [second.id]: bad }), false);
    assert.deepEqual(game.snapshot(), good);
    assert.ok(game.restore({ ...good, [second.id]: bad }));
    assert.deepEqual(game.snapshot(), good);
  }
});
