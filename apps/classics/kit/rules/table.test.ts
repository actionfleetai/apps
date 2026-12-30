// The table itself, with the smallest game that has everything a table does:
// each player adds one to three to a pile, and whoever makes it 21 wins.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TestTable } from '../test/harness.ts';
import { choice, defineGame, puzzleGame, refuse } from './index.ts';
import { me, type Me } from './records.ts';
import { IDLE_MS, LIST_MS, tableType } from './table.ts';

interface State {
  all: boolean;
  seats: number;
  turn: number;
  piles: number[];
}
interface Add {
  add: number;
}
const options = { who: choice('Who plays', [['turns', 'In turn'], ['all', 'All at once']], 'turns') };
const game = defineGame<typeof options, State, Add>({
  options,
  seats: [1, 4],
  setup: (o, seats) => ({ all: o.who === 'all', seats, turn: 0, piles: Array(o.who === 'all' ? seats : 1).fill(0) }),
  turn: (state) => (state.all ? state.piles.flatMap((pile, n) => (pile < 21 ? [n] : [])) : [state.turn]),
  moves: () => [{ add: 1 }, { add: 2 }, { add: 3 }],
  play(state, seat, { add }) {
    if (![1, 2, 3].includes(add)) return refuse('add', 'Add one, two or three.');
    state.piles[state.all ? seat : 0]! += add;
    if (!state.all) state.turn = (state.turn + 1) % state.seats;
  },
  over(state) {
    if (state.piles.some((pile) => pile < 21)) return null;
    return { winners: [state.all ? 0 : (state.turn + state.seats - 1) % state.seats], reason: 'Twenty-one' };
  },
  bot: () => ({ add: 1 }),
  say: (_state, _seat, { add }) => `+${add}`,
  undo: 'ask',
  draws: true,
  clock: true,
  timeUp: (state) => (state.piles[0] === 20 ? { winners: [], reason: 'Nobody could win any more' } : null),
});

const add = { move: { add: 1 } };
/** A table with these people at it, who sat down in order. */
function tableOf(people: number, args: Record<string, unknown> = {}): TestTable {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: people, ...args });
  for (let who = 2; who <= people; who++) table.must(who, 'sit');
  return table;
}
const refusal = (said: ReturnType<TestTable['send']>) => (said.ok ? 'taken' : said.refusal);

test('a listed table drops out of the list when whoever opened it goes away', () => {
  const table = new TestTable(game);
  const listed = () => table.summary().listed;
  table.must(1, 'open', { seats: 2, listed: true });
  assert.equal(listed(), true);
  table.now += LIST_MS - 1000;
  table.must(1, 'list');
  assert.equal(refusal(table.send(2, 'list')), 'host');
  assert.ok(table.tick());
  assert.equal(table.now, 1_800_000_000_000 + 2 * LIST_MS - 1000, 'ten minutes after they last said so');
  assert.equal(listed(), false);
  assert.equal(table.view(2).may.sit, true, 'the link still works');
  table.must(1, 'list');
  assert.equal(listed(), true);
  table.must(2, 'sit');
  assert.equal(listed(), false);
  assert.equal(table.desk.next(), null, 'no timer is left behind');
});

test('two moves at once: the first counts, whoever sent them', () => {
  const table = tableOf(2);
  table.must(1, 'move', { ...add, n: 0 });
  assert.equal(refusal(table.send(1, 'move', { ...add, n: 0 })), 'stale');
  table.must(2, 'move', { ...add, n: 1 });
  assert.equal(table.view(1).n, 2);
});

test('where all choose at once, the slower one is not too late', () => {
  const table = tableOf(2, { options: { who: 'all' } });
  for (let n = 0; n < 7; n++) table.must(1, 'move', { move: { add: 3 }, n });
  // Only the second is left to choose now, and it was their turn all along.
  table.must(2, 'move', { ...add, n: 0 });
  assert.equal(refusal(table.send(2, 'move', { ...add, n: 0 })), 'stale', 'but not twice');
});

test('a move that was sent before the table changed, and no longer fits it, is only late', () => {
  const table = tableOf(2, { options: { who: 'all' } });
  const wrong = { move: { add: 99 } };
  const now = refusal(table.send(1, 'move', { ...wrong, n: 0 }));
  assert.ok(now && now !== 'stale', 'on the table as it is, it is refused for what it is');
  table.must(1, 'move', { ...add, n: 0 });
  assert.equal(refusal(table.send(2, 'move', { ...wrong, n: 0 })), 'stale');
  assert.equal(refusal(table.send(2, 'move', wrong)), now, 'nothing says which table it answers');
});

test('a draw: an offer stands while the other side thinks, and playing on or "no" ends it', () => {
  const table = tableOf(2);
  const offers = () => table.view(1).offers.draw;
  table.must(1, 'draw');
  table.must(1, 'move', add);
  assert.deepEqual(offers(), [0], 'their own move leaves it');
  table.must(2, 'move', add);
  assert.deepEqual(offers(), [], 'the other side played on');
  table.must(1, 'draw');
  table.must(2, 'decline');
  assert.deepEqual(offers(), []);
  assert.deepEqual(table.view(1).last!.notes, [{ kind: 'decline' }]);
  assert.equal(table.view(1).last!.seat, 1);
  assert.equal(refusal(table.send(1, 'decline')), 'offer');
  table.must(1, 'draw');
  table.must(2, 'draw');
  assert.deepEqual(table.view(1).result, { winners: [], reason: 'Draw agreed' });
});

test('taking back needs everyone, and one "no" is enough', () => {
  const table = tableOf(3);
  for (const who of [1, 2]) table.must(who, 'move', add);
  table.must(1, 'undo');
  table.must(2, 'undo');
  assert.equal(table.view(1).n, 2, 'the third has not agreed yet');
  table.must(3, 'decline');
  assert.deepEqual(table.view(1).offers.undo, []);
  table.must(1, 'undo');
  table.must(2, 'undo');
  table.must(3, 'undo');
  assert.equal(table.view(1).n, 0, 'back to before their own last move');
  assert.equal(table.view(1).yourTurn, true);
});

// Throw a die as often as you like, then hold: to thirty in all.
interface Throws {
  turn: number;
  sums: number[];
  last: number;
}
const throws = defineGame<Record<never, never>, Throws, 'throw' | 'hold'>({
  options: {},
  seats: [1, 2],
  setup: (_o, seats) => ({ turn: 0, sums: Array(seats).fill(0), last: 0 }),
  turn: (state) => [state.turn],
  moves: () => ['throw', 'hold'],
  play(state, seat, move, ctx) {
    state.last = move === 'throw' ? ctx.rng.roll() : 0;
    state.sums[seat]! += state.last;
    if (move === 'hold') state.turn = (seat + 1) % state.sums.length;
  },
  over: (state) => (state.sums.some((sum) => sum >= 30) ? { winners: [state.turn], reason: 'Thirty' } : null),
  bot: (state, { rng }) => (state.last && rng.chance(1, 2) ? 'hold' : 'throw'),
  say: (_state, _seat, move) => move,
  undo: 'solo',
});

test('whoever takes a throw back and throws again gets the same', () => {
  const table = new TestTable(throws);
  table.must(1, 'open', { seats: 1 });
  const seen: number[] = [];
  const next = () => {
    table.must(1, 'move', { move: 'throw' });
    seen.push(table.view(1).game.last);
  };
  for (let n = 0; n < 3; n++) next();
  for (let n = 0; n < 3; n++) table.must(1, 'undo');
  assert.equal(table.view(1).n, 0);
  assert.equal(refusal(table.send(1, 'undo')), 'undo');
  for (let n = 0; n < 3; n++) next();
  assert.deepEqual(seen.slice(3), seen.slice(0, 3));
});

test('with others at the table a throw stands, computer players or not', () => {
  const table = new TestTable(throws);
  table.must(1, 'open', { seats: 2, bots: 1 });
  table.must(1, 'move', { move: 'throw' });
  assert.equal(table.view(1).may.undo, false);
  assert.equal(refusal(table.send(1, 'undo')), 'undo');
  table.must(1, 'move', { move: 'hold' });
  assert.equal(table.view(1).may.undo, true, 'to hold is no throw');
  table.must(1, 'undo');
  assert.equal(table.view(1).yourTurn, true);
  table.must(1, 'move', { move: 'hold' });
  table.tick();
  assert.equal(table.view(1).may.undo, false, 'the computer player has thrown');
});

test('a computer player gives the same answer after a move is taken back', () => {
  const guesses = defineGame<typeof options, State, Add>({ ...game, bot: (_view, { rng }) => ({ add: 1 + rng.below(3) }) });
  const table = new TestTable(guesses);
  table.must(1, 'open', { seats: 4, bots: 1 });
  const round = () => {
    table.must(1, 'move', add);
    for (let n = 0; n < 3; n++) table.tick();
    return table.view(1).log.map((line) => line.text);
  };
  const first = round();
  for (let n = 0; n < 3; n++) {
    table.must(1, 'undo');
    assert.deepEqual(round(), first);
  }
});

/** Draw ten numbers. */
const draws = (best: 'fastest' | 'highest') => puzzleGame<Record<never, never>, number[], 'draw', number[]>({
  options: {},
  make: () => [],
  act: (board, _action, ctx) => {
    board.push(ctx.rng.roll());
    ctx.note('draw', board.at(-1));
  },
  actions: () => ['draw'],
  state: (board) => (board.length === 10 ? 'solved' : null),
  view: (board) => board,
  progress: (board) => ({ done: board.length, of: 10 }),
  next: () => 'draw',
  daily: { best },
});
const board = (table: TestTable, who: number): number[] => table.view(who).game.board;

test('a puzzle knows who acts, says nothing to the others in a race, and may show its answer once all is over', () => {
  const told = puzzleGame<Record<never, never>, { by: number[] }, 'go' | 'fail', { by: number[]; answer: string | null }>({
    options: {},
    make: () => ({ by: [] }),
    act: (board, _action, _ctx, seat: number) => void board.by.push(seat),
    actions: () => ['go'],
    state: (board) => (board.by.length === 2 ? 'solved' : null),
    view: (board, over) => ({ by: board.by, answer: over ? 'two' : null }),
    progress: (board) => ({ done: board.by.length, of: 2 }),
    next: () => 'go',
    say: () => 'goes',
  });
  const shared = new TestTable(told);
  shared.must(1, 'open', { seats: 2, options: { way: 'together' } });
  shared.must(2, 'sit');
  shared.must(2, 'move', { move: 'go' });
  assert.deepEqual([shared.view(1).game.board, shared.view(1).log], [{ by: [1], answer: null }, [{ seat: 1, text: 'goes' }]]);
  const race = new TestTable(told);
  race.must(1, 'open', { seats: 2 });
  race.must(2, 'sit');
  for (let n = 0; n < 2; n++) race.must(1, 'move', { move: 'go' });
  assert.deepEqual([race.view(2).game.board, race.view(2).log], [{ by: [], answer: 'two' }, []]);
});

test('an option may say whether moves can be taken back', () => {
  const careful = { ...options, strict: choice('Moves', [['free', 'Free'], ['stand', 'Stand']], 'free') };
  const table = (strict: string) => {
    const one = new TestTable(defineGame<typeof careful, State, Add>({ ...game, options: careful, undo: (o) => (o.strict === 'stand' ? 'never' : 'solo') }));
    return one.must(1, 'open', { seats: 1, options: { strict } }).must(1, 'move', add);
  };
  assert.equal(table('free').view(1).may.undo, true);
  assert.equal(table('stand').view(1).may.undo, false);
  assert.equal(refusal(table('stand').send(1, 'undo')), 'undo');
});

test('a game may say when a computer player takes a draw', () => {
  const table = new TestTable(defineGame<typeof options, State, Add>({ ...game, agrees: (state) => state.piles[0]! >= 2 }));
  table.must(1, 'open', { seats: 2, bots: 1 }).must(1, 'move', add);
  assert.equal(refusal(table.send(1, 'draw')), 'declined');
  table.tick();
  table.must(1, 'draw');
  assert.equal(table.view(1).result!.reason, 'Draw agreed');
});

test('in a race everyone has the same luck, and hears only their own board', () => {
  const table = new TestTable(draws('fastest'));
  table.must(1, 'open', { seats: 2 });
  table.must(2, 'sit');
  for (const who of [1, 1, 1, 2, 2]) table.must(who, 'move', { move: 'draw' });
  assert.deepEqual(board(table, 2), board(table, 1).slice(0, 2));
  assert.equal(table.view(2).last!.notes.length, 1);
  assert.equal(table.view(1).last!.notes.length, 0);
  assert.equal(JSON.stringify(table.view(1)).includes('luck'), false);
  assert.equal(refusal(table.send(1, 'undo')), 'undo', 'people do not take back in a race');
});

test('taking back in a race leaves the computer player where it is', () => {
  const table = new TestTable(draws('fastest'));
  table.must(1, 'open', { seats: 2, bots: 3 });
  table.must(1, 'move', { move: 'draw' });
  table.must(1, 'move', { move: 'draw' });
  const [, second] = board(table, 1);
  table.tick();
  const due = table.desk.next()!.at;
  table.must(1, 'undo');
  const { progress } = table.view(1).game;
  assert.deepEqual(progress.map((one: { done: number }) => one.done), [1, 1]);
  assert.equal(table.desk.next()!.at, due, 'nor does it wait any longer');
  table.must(1, 'move', { move: 'draw' });
  assert.equal(board(table, 1)[1], second);
});

test('on a day\'s puzzle a move stands where points are compared', () => {
  for (const [best, may] of [['fastest', true], ['highest', false]] as const) {
    const table = new TestTable(draws(best));
    table.must(1, 'open', { day: '2026-01-01' });
    table.must(1, 'move', { move: 'draw' });
    assert.equal(table.view(1).may.undo, may, best);
  }
});

test('a day\'s score counts for whoever came to the end where the most points win, and else for whoever solved it', () => {
  for (const [best, posts] of [['highest', 1], ['lowest', 0]] as const) {
    const run = puzzleGame<Record<never, never>, { sum: number }, 'more' | 'fall', number>({
      options: {}, make: () => ({ sum: 0 }), act: (board, how) => void (board.sum += how === 'more' ? 5 : 100), actions: () => ['more', 'fall'],
      state: ({ sum }) => (sum >= 100 ? 'stuck' : null), view: ({ sum }) => sum, progress: ({ sum }) => ({ done: sum, of: 100 }), score: ({ sum }) => sum % 100, next: () => 'more', daily: { best },
    });
    const finish = (last: () => void, table: TestTable) => (table.must(1, 'open', { day: '2026-01-01' }), table.must(1, 'move', { move: 'more' }), last(), table.desk.sent.length);
    const fell = new TestTable(run);
    fell.desk.id = 'app.table/x';
    assert.equal(finish(() => fell.must(1, 'move', { move: 'fall' }), fell), posts, best);
    const left = new TestTable(run);
    left.desk.id = 'app.table/x';
    assert.equal(finish(() => left.must(1, 'resign'), left), 0, 'given up');
  }
});

test('an option added later leaves the day\'s puzzle as it is', () => {
  const first = (added: object): number[] => {
    const game = draws('fastest');
    const table = new TestTable({ ...game, options: { ...game.options, ...added } });
    table.must(1, 'open', { day: '2026-01-01' });
    for (let n = 0; n < 5; n++) table.must(1, 'move', { move: 'draw' });
    return board(table, 1);
  };
  assert.deepEqual(first({ extra: choice('Extra', [['no', 'No'], ['yes', 'Yes']], 'no') }), first({}));
});

test('when the rules have changed since a game began, its moves stand', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2, bots: 1 });
  table.must(1, 'move', add);
  const { desk } = table;
  const newer = new TestTable(defineGame<typeof options, State, Add>({ ...game, setup: (o, seats, ctx) => ({ ...game.setup(o, seats, ctx), piles: [5] }) }));
  newer.desk = desk;
  assert.match((newer.send(1, 'undo') as { message: string }).message, /rules have changed/);
  assert.equal(newer.view(1).n, 1, 'and nothing else happens');
});

test('giving up says who, and is never a draw', () => {
  const two = tableOf(2);
  two.must(2, 'resign');
  assert.deepEqual(two.view(1).result, { winners: [0], reason: 'Player 2 gave up' });
  const bots = new TestTable(game);
  bots.must(1, 'open', { seats: 3, bots: 1 });
  bots.must(1, 'resign');
  assert.deepEqual(bots.view(1).result, { winners: [1, 2], reason: 'Player 1 gave up' });
});

test('a move is kept as the game lists it, without what was added to it', () => {
  const table = tableOf(2);
  table.must(1, 'move', { move: { junk: 'x'.repeat(100_000), add: 2 } });
  assert.ok(table.desk.state!.length < 2000, 'the table keeps none of it');
  assert.deepEqual(JSON.parse(table.desk.state!).log[0].m, { add: 2 });
  assert.equal(refusal(table.send(2, 'move', { move: { add: 9, junk: 1 } })), 'add', 'the game says what is wrong with others');
  // Where moves are too many to list, a move has a length that a move can have.
  const free = new TestTable(defineGame<typeof options, State, Add>({ ...game, moves: () => null }));
  free.must(1, 'open', { seats: 1 });
  assert.equal(refusal(free.send(1, 'move', { move: { add: 1, junk: 'x'.repeat(5000) } })), 'move');
  free.must(1, 'move', add);
});

test('a computer player waits less once there is less to wait for, and never longer', () => {
  const table = new TestTable(defineGame<typeof options, State, Add>({ ...game, pace: (state) => (state.piles[0]! > 1 ? 1000 : 9000) }));
  table.must(1, 'open', { seats: 2, bots: 1, options: { who: 'all' } });
  const due = () => table.desk.next()!.at - table.now;
  assert.equal(due(), 9000);
  table.now += 500;
  table.must(1, 'move', add);
  assert.equal(due(), 8500, 'a move of someone else does not start the wait again');
  table.must(1, 'move', add);
  assert.equal(due(), 1000);
});

test('whoever gives up a puzzle, or the race for it, is shown the answer', () => {
  const secret = puzzleGame<Record<never, never>, { n: number }, 'go', { answer: string | null }>({
    options: {}, make: () => ({ n: 0 }), act: (board) => void board.n++, actions: () => ['go'], state: () => null,
    view: (_board, over) => ({ answer: over ? 'two' : null }), progress: () => ({ done: 0, of: 1 }), next: (_view, { hint }) => (hint ? null : 'go'),
  });
  for (const seats of [1, 2]) {
    const table = new TestTable(secret);
    table.must(1, 'open', { seats, ...(seats > 1 && { bots: 1 }) });
    assert.deepEqual([table.view(1).game.board.answer, table.view(1).apart], [null, seats > 1]);
    table.must(1, 'resign');
    assert.equal(table.view(1).game.board.answer, 'two');
  }
});

test('a race for points is over once nobody can do better, and of equals the first has won', () => {
  const climb = puzzleGame<Record<never, never>, { steps: number; left: number }, 'step' | 'waste' | 'fail', number>({
    options: {}, make: () => ({ steps: 0, left: 2 }),
    act: (board, how) => void (how === 'fail' ? (board.left = -1) : (board.steps++, how === 'step' && board.left--)),
    actions: () => ['step', 'waste', 'fail'], state: ({ left }) => (left === 0 ? 'solved' : left < 0 ? 'stuck' : null),
    view: ({ steps }) => steps, progress: ({ steps }) => ({ done: steps, of: 9 }), next: () => 'step',
    score: ({ steps }) => steps, lower: true, best: ({ steps, left }) => steps + left,
  });
  const race = () => {
    const table = new TestTable(climb);
    table.must(1, 'open', { seats: 3 });
    for (const who of [2, 3]) table.must(who, 'sit');
    return { table, go: (who: number, ...moves: string[]) => moves.forEach((move) => table.must(who, 'move', { move })), over: () => table.view(1).result };
  };
  const one = race();
  one.go(2, 'waste', 'step', 'step');
  assert.equal(one.over(), null, 'two steps would beat three');
  one.go(1, 'waste');
  assert.equal(one.over(), null, 'the third may still');
  one.go(3, 'fail');
  assert.deepEqual(one.over(), { winners: [1], reason: 'Nobody else can do better', scores: [1, 3, 0] });
  const none = race();
  for (const who of [1, 2, 3]) none.go(who, 'fail');
  assert.deepEqual(none.over()!.winners, []);
});

test('a lost game is no best score where fewer is better', () => {
  const state = me.init() as Me;
  const count = (game: string, result: string, score: number, lower?: boolean) => me.commands.count!(state, { game, variant: 'v', result, score, ...(lower && { lower }) } as never, null as never);
  count('a', 'won', 20, true);
  count('b', 'lost', 2, true);
  assert.equal(state.tallies.v!.best, 20);
  count('c', 'lost', 30);
  assert.equal(state.tallies.v!.best, 30, 'points made before losing do count');
});

test('the puzzle of the day is the same for everyone', () => {
  const table = new TestTable(draws('fastest'));
  assert.equal(refusal(table.send(1, 'open', { day: '2026-01-01', options: { way: 'together' } })), 'day');
  table.must(1, 'open', { day: '2026-01-01' });
});

test('with others left, a computer player goes on under a name of its own', () => {
  const table = tableOf(3, { clock: { base: 60_000, plus: 0 } });
  table.now += 20_000;
  table.must(3, 'leave');
  const view = table.view(1);
  assert.equal(view.phase, 'play');
  assert.equal(view.seats[2]!.bot, 2);
  assert.notEqual(view.seats[2]!.name, 'Player 3');
  assert.deepEqual(view.last!.notes, [{ kind: 'leave', data: { name: 'Player 3' } }]);
  table.must(1, 'move', add);
  assert.equal(table.view(1).left[0], 40_000, 'the clock of whoever was thinking ran on');
});

test('playing again never waits for someone who has left', () => {
  const table = tableOf(2);
  table.must(2, 'leave');
  assert.equal(table.view(1).phase, 'over');
  assert.equal(table.view(2).seat, null);
  assert.equal(table.view(2).may.sit, true);
  // They come back by the link, and that is a yes to another game.
  table.must(2, 'sit');
  assert.equal(table.view(1).phase, 'over');
  table.must(1, 'again');
  assert.equal(table.view(1).phase, 'play');
  assert.deepEqual(table.view(1).seats.map((seat) => [seat.name, seat.wins]), [['Player 2', 0], ['Player 1', 1]]);
  // This time they stay away.
  table.must(2, 'resign');
  table.must(1, 'again');
  assert.equal(table.view(1).phase, 'over');
  table.must(2, 'leave');
  assert.deepEqual(table.view(1).offers.again, [], 'what was agreed was a game with them');
  table.must(1, 'again');
  assert.equal(table.view(1).phase, 'play');
  assert.equal(table.view(1).seats[1]!.bot, 2);
});

test('nobody has to wait for someone who is gone', () => {
  const table = tableOf(3, { options: { who: 'all' } });
  assert.equal(table.view(1).may.claim, false, 'there is still something to play');
  for (let n = 0; n < 21; n++) table.must(1, 'move', add);
  assert.equal(table.view(1).may.claim, true);
  assert.equal(refusal(table.send(1, 'claim')), 'early');
  table.now += IDLE_MS;
  assert.equal(refusal(table.send(2, 'claim')), 'nobody', 'the others are waiting for them');
  table.must(1, 'claim');
  assert.deepEqual(table.view(1).seats.map((seat) => seat.bot), [0, 2, 2], 'computer players finish it');
  const two = tableOf(2);
  two.now += IDLE_MS;
  two.must(2, 'claim');
  assert.deepEqual(two.view(2).result, { winners: [1], reason: 'Player 1 was away too long' });
  const clock = tableOf(2, { clock: { base: 60_000, plus: 0 } });
  assert.equal(clock.view(2).may.claim, false, 'the clock settles it');
});

test('when time is up the game may say that it is not a loss', () => {
  const table = tableOf(2, { clock: { base: 60_000, plus: 0 } });
  table.now += 5000;
  table.must(1, 'move', add);
  while (table.tick() && table.view(1).phase === 'play');
  assert.deepEqual(table.view(1).result, { winners: [0], reason: 'Player 2 ran out of time' });
  assert.deepEqual(table.view(1).left, [55_000, 0]);
  table.must(1, 'again');
  table.must(2, 'again');
  for (let n = 0; n < 20; n++) table.must(2 - (n % 2), 'move', add);
  while (table.tick() && table.view(1).phase === 'play');
  assert.deepEqual(table.view(1).result, { winners: [], reason: 'Nobody could win any more' });
});

test('someone who watches sees the game and can touch nothing', () => {
  const table = tableOf(2);
  const view = table.view(9);
  assert.equal(view.seat, null);
  assert.equal(view.moves, null);
  assert.deepEqual(Object.values(view.may).filter(Boolean), []);
  for (const name of ['move', 'resign', 'draw', 'undo', 'decline', 'claim', 'pause', 'again']) assert.equal(refusal(table.send(9, name, add)), 'seat', name);
  assert.equal(refusal(table.send(9, 'sit')), 'phase');
  for (const name of ['flag', 'think', 'wake', 'unlist']) assert.equal(refusal(table.send(1, name)), 'timer', name);
});

test('a table from before goes on with the rules of a newer kit', () => {
  const type = tableType(game as never);
  const { shown: _, ...old } = { ...type.init(), phase: 'play' as const };
  assert.deepEqual(type.upgrade!(old, 1), { ...old, shown: false });
});
