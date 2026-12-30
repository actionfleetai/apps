import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seeded } from '../../kit/rules/index.ts';
import { start, testGame, TestTable, type Trial } from '../../kit/test/harness.ts';
import { staysHidden } from '../../kit/test/hidden.ts';
import { beats, game, type Throw } from './rules.ts';

// Chance decides most of a short game, however well one side plays.
testGame(game, import.meta.url, { beats: null });

const ALL: Throw[] = ['rock', 'paper', 'scissors', 'well', 'leaf'];
const SHORT: Record<string, Throw> = { r: 'rock', p: 'paper', s: 'scissors', w: 'well', l: 'leaf' };
/** Every seat still in throws, 'rps' by seat, and the hands are looked at. */
function round(at: Trial<any, Throw>, hands: string) {
  for (const seat of at.turn) at.play(SHORT[hands[seat]!]!, seat);
  if (!at.over) at.wait(5000);
  return at.state;
}

test('the chart is fair: each throw beats as many as beat it', () => {
  for (const count of [3, 5]) {
    const some = ALL.slice(0, count);
    for (const one of some) {
      assert.equal(some.filter((other) => beats(one, other)).length, (count - 1) / 2);
      assert.equal(some.filter((other) => beats(other, one)).length, (count - 1) / 2);
      assert.ok(!beats(one, one));
    }
  }
  for (const [a, b] of ['rock scissors', 'scissors paper', 'paper rock', 'well rock', 'well scissors', 'paper well', 'leaf well', 'leaf paper', 'rock leaf', 'scissors leaf'].map((pair) => pair.split(' ') as [Throw, Throw])) assert.ok(beats(a, b), `${a} beats ${b}`);
});

test('all choose at once, and nobody learns more than that someone has', () => {
  const at = start<any, Throw>(game, {}, { seats: 3 });
  assert.deepEqual(at.turn, [0, 1, 2]);
  at.play('paper', 1);
  assert.deepEqual(at.turn, [0, 2]);
  assert.equal(at.view(1).mine, 'paper');
  for (const seat of [0, 2, null]) {
    const view = at.view(seat);
    assert.deepEqual(view.chosen, [false, true, false]);
    assert.equal(view.mine, null);
    assert.ok(!('picks' in view) && !JSON.stringify({ ...view, chart: [] }).includes('paper'));
  }
  assert.ok(!JSON.stringify(at.notes).includes('paper'));
  assert.equal(game.say(at.state, 0, 'rock'), '');
  at.refused('well', 0);
});

test('best of three: two wins, equal throws count for nobody', () => {
  const at = start<any, Throw>(game);
  assert.deepEqual(round(at, 'rr').points, [0, 0]);
  assert.deepEqual(round(at, 'pr').points, [1, 0]);
  assert.deepEqual(round(at, 'ps').points, [1, 1]);
  round(at, 'rp');
  assert.deepEqual(at.over, { winners: [1], reason: 'First to 2', scores: [1, 2] });
});

test('nobody throws while the hands are shown', () => {
  const at = start<any, Throw>(game);
  at.play('rock', 0).play('rock', 1);
  assert.deepEqual(at.turn, []);
  at.wait(5000);
  assert.deepEqual(at.turn, [0, 1]);
});

test('one throw decides, and says how', () => {
  const at = start<any, Throw>(game, { goal: 1, throws: 5 });
  round(at, 'rw');
  assert.deepEqual(at.over, { winners: [1], reason: 'Rock falls into well', scores: [0, 1] });
});

test('points: one for each hand beaten, and a level lead plays on', () => {
  const at = start<any, Throw>(game, { goal: 3 }, { seats: 4 });
  assert.deepEqual(round(at, 'rrss').points, [2, 2, 0, 0]);
  assert.deepEqual(round(at, 'rrss').points, [4, 4, 0, 0]);
  assert.equal(at.over, null);
  assert.deepEqual(round(at, 'rpss').points, [6, 5, 1, 1]);
  assert.deepEqual(at.over, { winners: [0], reason: 'Ahead after a tie at 4', scores: [6, 5, 1, 1] });

  const straight = start<any, Throw>(game, { goal: 3 }, { seats: 4 });
  round(straight, 'rsss');
  assert.deepEqual(straight.over, { winners: [0], reason: 'First to 3', scores: [3, 0, 0, 0] });
});

test('one point is enough with three: whoever beat the most hands', () => {
  const at = start<any, Throw>(game, { goal: 1 }, { seats: 3 });
  assert.deepEqual(round(at, 'rrs').points, [1, 1, 0]);
  assert.equal(at.over, null);
  round(at, 'rss');
  assert.deepEqual(at.over, { winners: [0], reason: 'Most hands beaten', scores: [3, 1, 0] });
});

test('last one standing: beaten hands go out, three kinds change nothing', () => {
  const at = start<any, Throw>(game, { many: 'stand', goal: 2 }, { seats: 4 });
  assert.deepEqual(round(at, 'rpsr').in, [true, true, true, true]);
  assert.deepEqual(round(at, 'rrss').in, [true, true, false, false]);
  assert.deepEqual(at.turn, [0, 1]);
  // One is left: a point, and everyone is back.
  const { in: still, points } = round(at, 'rp--');
  assert.deepEqual([still, points], [[true, true, true, true], [0, 1, 0, 0]]);
  round(at, 'rprr');
  assert.deepEqual(at.over, { winners: [1], reason: 'Last one standing 2 times', scores: [0, 2, 0, 0] });
});

test('last one standing with five throws: only a hand that beats nobody goes out', () => {
  const at = start<any, Throw>(game, { many: 'stand', goal: 1, throws: 5 }, { seats: 3 });
  // Rock beats scissors and leaf, scissors beat leaf.
  assert.deepEqual(round(at, 'rsl').in, [true, true, false]);
  round(at, 'rs-');
  assert.deepEqual(at.over, { winners: [0], reason: 'Last one standing', scores: [1, 0, 0] });
});

test('the shot clock starts with the first choice; whoever is late loses to any throw', () => {
  const at = start<any, Throw>(game, { shot: 5 }, { seats: 3 });
  assert.equal(at.wakes, 0);
  at.play('rock', 0).wait(3000).play('scissors', 2);
  assert.equal(at.wakes, at.now + 5000, 'each choice starts it again');
  at.wait(5000);
  assert.deepEqual(at.state.rounds[0].shown, ['rock', 'late', 'scissors']);
  assert.deepEqual(at.over, { winners: [0], reason: 'First to 2', scores: [2, 0, 1] });

  const last = start<any, Throw>(game, { shot: 5, goal: 1 });
  last.play('paper', 1).wait(5000);
  assert.deepEqual(last.over, { winners: [1], reason: 'No throw in time', scores: [0, 1] });
});

test('equal throws do not go on for ever', () => {
  const draw = start<any, Throw>(game);
  while (!draw.over) round(draw, 'rr');
  assert.deepEqual(draw.over, { winners: [], reason: '400 throws played', scores: [0, 0] });
  assert.equal(draw.state.rounds.length, 400);

  const ahead = start<any, Throw>(game);
  round(ahead, 'rs');
  while (!ahead.over) round(ahead, 'rr');
  assert.deepEqual(ahead.over.winners, [0]);

  // Won in the very last throw: that is how it ended, not the limit.
  const late = start<any, Throw>(game, { goal: 1 });
  for (let n = 1; n < 400; n++) round(late, 'rr');
  round(late, 'rs');
  assert.deepEqual(late.over, { winners: [0], reason: 'Rock blunts scissors', scores: [1, 0] });
});

test('the limit leaves room for the longest game there is to choose', () => {
  const luck = rngOver(seeded(4, 3, 2, 1));
  for (const throws of [3, 5]) {
    let full = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const at = start<any, Throw>(game, { many: 'stand', goal: 10, throws }, { seats: 6, seed });
      while (!at.over) {
        for (const seat of at.turn) at.play(luck.pick(at.moves(seat)), seat);
        if (!at.over) at.wait(5000);
      }
      full += Number(at.over.reason === 'Last one standing 10 times');
    }
    assert.ok(full >= 16, `${throws} throws: ${full} of 20 games were played out`);
  }
});

/** How many of the throws that somebody won a computer player wins against `other`, in hundredths. */
function wins(level: 1 | 2 | 3, other: (n: number, at: Trial<any, Throw>) => Throw, throws = 3): number {
  const count = [0, 0];
  for (let seed = 1; seed <= 60; seed++) {
    const at = start<any, Throw>(game, { goal: 10, throws }, { seed });
    const rng = rngOver(seeded(seed, 1, 2, 3));
    for (let n = 0; !at.over; n++) {
      const throws: Throw[] = [game.bot(at.view(0), { seat: 0, level, options: at.options as never, moves: null, rng })!, other(n, at)];
      throws.forEach((one, seat) => at.play(one, seat));
      if (!at.over) at.wait(5000);
    }
    at.state.points.forEach((points: number, seat: number) => (count[seat]! += points));
  }
  return Math.round((100 * count[0]!) / (count[0]! + count[1]!));
}

test('hard sees patterns, and none where there are none', () => {
  const round3 = (n: number) => ALL[n % 3]!;
  assert.ok(wins(3, round3) >= 70, `one after the other: ${wins(3, round3)}`);
  assert.ok(wins(3, () => 'rock') >= 75);
  // Stays with what won, and changes what did not.
  const stays = (_: number, at: Trial<any, Throw>) => {
    const last = at.state.rounds.at(-1);
    return !last ? 'rock' : last.beat[1] ? last.shown[1] : ALL[(ALL.indexOf(last.shown[1]) + 1) % 3]!;
  };
  assert.ok(wins(3, stays) >= 65, `stays and changes: ${wins(3, stays)}`);
  assert.ok(wins(2, () => 'rock') < wins(3, () => 'rock'));
  const luck = rngOver(seeded(9, 9, 9, 9));
  const even = wins(3, () => luck.pick(ALL.slice(0, 3)));
  assert.ok(even > 40 && even < 60, `against chance: ${even}`);
  // Easy has a habit of its own: what won comes again.
  const reads = (_: number, at: Trial<any, Throw>) => {
    const last = at.state.rounds.at(-1);
    return last?.beat[0] ? ALL[(ALL.indexOf(last.shown[0]) + 1) % 3]! : 'paper';
  };
  assert.ok(wins(1, reads) <= 40, `easy, seen through: ${wins(1, reads)}`);
});

test('each level reads the one below it', () => {
  const bot = (level: 1 | 2 | 3, seed: number) => {
    const rng = rngOver(seeded(seed, 6, 5, 4));
    return (_: number, at: Trial<any, Throw>) => game.bot(at.view(1), { seat: 1, level, options: at.options as never, moves: null, rng })!;
  };
  for (const throws of [3, 5]) {
    const [hard, medium] = [wins(3, bot(2, 1), throws), wins(2, bot(1, 2), throws)];
    assert.ok(hard >= 55, `${throws} throws, hard against medium: ${hard}`);
    assert.ok(medium >= 53, `${throws} throws, medium against easy: ${medium}`);
  }
});

test('a table: the hands are shown, then the next throw', () => {
  const table = new TestTable(game);
  table.must(1, 'open', { seats: 2 }).must(2, 'sit').must(1, 'move', { move: 'rock' });
  assert.deepEqual(table.view(2).game.chosen, [true, false]);
  assert.equal(table.view(2).log.length, 0);
  assert.equal(table.send(1, 'move', { move: 'paper' }).ok, false, 'a choice stands');
  table.must(2, 'move', { move: 'scissors' });
  assert.deepEqual(table.view(1).game.rounds[0].shown, ['rock', 'scissors']);
  assert.equal(table.view(1).yourTurn, false);
  assert.ok(table.tick());
  assert.ok(table.view(1).yourTurn && table.view(2).yourTurn);
});

test('nothing tells what another seat has chosen', () => {
  for (const seats of [2, 4, 6])
    for (const many of ['points', 'stand'])
      for (const shot of [0, 5]) staysHidden(game, { throws: 5, goal: 5, many, shot }, { seats, longest: 400 });
});
