import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRuntime, defineType, refuse, Role, ROLES, type Line, type Viewer } from './index.ts';

const common = { about: '', help: {}, authority: 'server', read: 'everyone', create: Role.Member, ids: 'any' } as const;
const line = (name: string, args: unknown = {}, more: Partial<Line> = {}): Line => ({
  seq: 1, member: { id: 'm_ana', name: 'Ana', kind: 'person' }, role: Role.Member, at: 1000, seed: '7', id: 'c1', name, args, stream: 'game/a', parent: '', from: '', ...more,
});

let made = 0;
const game = defineType<{ crew?: Record<string, 'editor'>; hands: number[] }>({
  ...common,
  type: 'game',
  init: () => ({ hands: [] }),
  commands: {
    deal(state, _args, ctx) {
      if (ctx.role > Role.Member) return refuse('role', 'Players only.');
      state.hands.push(ctx.random());
      state.crew = { [ctx.member.id]: 'editor' };
    },
  },
  view: (state, viewer) => ({ me: viewer.id, hands: state.hands.length }),
});
const shop = defineType<{ people: Record<string, 'tester'>; open: number[] }>({
  ...common,
  type: 'shop',
  init: () => ({ people: { m_noor: 'tester' }, open: [1, 2, 3] }),
  commands: { stock() {} },
  views: 'role',
  view: (state, viewer) => {
    made++;
    return { role: viewer.role, plays: state.open.filter((n) => viewer.plays?.includes(n)), id: viewer.id };
  },
  people: (state) => state.people,
});
const runtime = createRuntime([game, shop], { sum: (a: number, b: number) => a + b, none: () => undefined });
const call = (input: object) => JSON.parse(runtime.call(JSON.stringify(input)));

test('role numbers are for good, and a tester is a Member to rules', () => {
  assert.deepEqual(Role, { Guest: 0, Member: 1, Editor: 2, Manager: 3, Owner: 4 });
  assert.deepEqual(ROLES, { tester: 1, editor: 2, manager: 3, owner: 4 });
  // What an App asks of a player is met by a tester.
  assert.equal(call({ op: 'apply', type: 'game', state: null, line: line('deal', {}, { role: ROLES.tester }) }).ok, true);
});

test('who was added: from people(state), or what an App\'s own state has as crew', () => {
  assert.deepEqual(call({ op: 'apply', type: 'shop', state: null, line: line('stock') }).crew, { m_noor: 'tester' });
  assert.deepEqual(call({ op: 'apply', type: 'game', state: null, line: line('deal') }).crew, { m_ana: 'editor' });
  assert.equal(runtime.people('game', { hands: [] }), null);
});

test('a view is made for each viewer', () => {
  const viewers: Viewer[] = [{ id: 'm_ana', role: 1 }, { id: 'm_noor', role: 1 }];
  assert.deepEqual(runtime.views('game', { hands: [5] }, viewers), [{ me: 'm_ana', hands: 1 }, { me: 'm_noor', hands: 1 }]);
});

test('viewers alike share one view, which cannot hang on who they are', () => {
  const state = shop.init();
  const viewers: Viewer[] = [
    ...Array.from({ length: 1000 }, (_, n): Viewer => ({ id: `m_${n}`, role: 1, plays: [1] })),
    { id: 'm_noor', role: 1, plays: [1, 2] },
    { id: 'm_mika', role: 4, plays: [1, 2] },
  ];
  made = 0;
  const seen = runtime.views('shop', state, viewers) as { role: number; plays: number[]; id: string }[];
  assert.equal(made, 3);
  assert.equal(seen[0], seen[999]);
  assert.deepEqual(seen.slice(-2), [{ role: 1, plays: [1, 2], id: '' }, { role: 4, plays: [1, 2], id: '' }]);
  const over = call({ op: 'views', type: 'shop', state: JSON.stringify(state), viewers });
  assert.equal(over.views.length, viewers.length);
  assert.deepEqual(runtime.manifest().map((one) => [one.type, one.view, one.views]), [['game', true, ''], ['shop', true, 'role']]);
});

test('the host asks a fact by name', () => {
  assert.deepEqual(call({ op: 'fact', name: 'sum', args: [2, 3] }), { answer: 5 });
  assert.deepEqual(call({ op: 'fact', name: 'none', args: [] }), { answer: null });
  for (const name of ['other', 'toString', '__proto__']) assert.throws(() => call({ op: 'fact', name, args: [] }), /no fact/);
});

test('the same line gives the same numbers', () => {
  const deal = () => call({ op: 'apply', type: 'game', state: null, line: line('deal') }).state;
  assert.equal(deal(), deal());
  assert.ok(JSON.parse(deal()).hands.every(Number.isInteger));
});

test('a record stays as it was, whether its rules accept a line or refuse it halfway', () => {
  const rules = createRuntime([defineType<{ left: string[] }>({
    ...common,
    type: 'game',
    init: () => ({ left: ['a'] }),
    commands: {
      take(state, { all }) {
        state.left.pop();
        if (all) return refuse('last', 'One has to stay.');
      },
    },
    upgrade: (state) => {
      state.left.push('new');
      return state;
    },
  })]);
  const state = { left: ['a', 'b'] };
  assert.equal(rules.apply('game', state, line('take', { all: true })).ok, false);
  assert.deepEqual(state, { left: ['a', 'b'] });
  const taken = rules.apply('game', state, line('take'));
  const moved = rules.apply('game', state, line('_upgrade', { from: 1 }, { member: { id: '', name: '', kind: 'platform' } }));
  assert.deepEqual([taken.ok && taken.state, moved.ok && moved.state, state], [{ left: ['a'] }, { left: ['a', 'b', 'new'] }, { left: ['a', 'b'] }]);
});
