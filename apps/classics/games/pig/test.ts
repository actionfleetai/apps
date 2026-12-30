import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rngOver, seededBy, type Rng } from '../../kit/rules/index.ts';
import { staysHidden } from '../../kit/test/hidden.ts';
import { start, testGame } from '../../kit/test/harness.ts';
import { fate, game, type Move, type State } from './rules.ts';
import { tell } from './words.ts';

testGame(game, import.meta.url, { longest: 9000 });

const O = { mode: 'turns', dice: 1, target: 100, big: false, chase: false } as const;
const bank: Move = { bank: true };

/** A game whose dice are known. */
function rigged(options: object, dice: number[], seats = 2) {
  const one = start<State, Move>(game, options as never, { seats });
  const luck = one.ctx.bind(one);
  one.ctx = () => ({ ...luck(), rng: { roll: () => dice.shift()! } as unknown as Rng });
  return one;
}

test('what a roll does', () => {
  assert.equal(fate(O, [4]), 4);
  assert.equal(fate(O, [1]), 'turn');
  assert.equal(fate({ ...O, dice: 2 }, [3, 3]), 6);
  assert.equal(fate({ ...O, dice: 2 }, [1, 3]), 'turn');
  assert.equal(fate({ ...O, dice: 2 }, [1, 1]), 'all');
  assert.equal(fate({ ...O, dice: 2, big: true }, [3, 3]), 12);
  assert.equal(fate({ ...O, dice: 2, big: true }, [1, 1]), 25);
  assert.equal(fate({ ...O, dice: 2, big: true }, [1, 2]), 'turn');
  assert.equal(fate({ ...O, mode: 'hog' }, [1, 1]), 'turn', 'many dice: ones only lose the roll');
  assert.equal(fate({ ...O, mode: 'hog' }, [3, 3, 4]), 10);
});

test('points add up until they are banked, or a one takes them', () => {
  const one = rigged({}, [4, 5, 6, 1, 3]);
  one.refused(bank);
  one.refused({ roll: 2 });
  one.play({ roll: 1 }).play({ roll: 1 });
  assert.deepEqual([one.state.turns.pot, one.state.won], [9, [4, 5]]);
  one.play(bank);
  assert.deepEqual([one.state.turns.scores, one.turn, one.state.turns.pot], [[9, 0], [1], 0]);
  one.play({ roll: 1 }).play({ roll: 1 });
  assert.deepEqual(one.state.fell, { seats: [1], lost: [6], all: false });
  assert.deepEqual([one.state.turns.scores, one.turn], [[9, 0], [0]]);
});

test('a move that is two moves at once is neither', () => {
  for (const mode of ['turns', 'hog', 'together']) {
    const one = rigged({ mode }, [4, 4]);
    for (const move of [{ roll: 1, bank: true }, { roll: 1, bank: false }, { bank: true, roll: 1 }, { roll: '1' }, { roll: [1] }, { bank: 1 }]) one.refused(move as never);
    one.play({ roll: 1 });
    one.refused({ bank: false } as never);
  }
});

test('two ones lose everything', () => {
  const one = rigged({ dice: 2 }, [5, 5, 1, 2, 4, 4, 1, 1]);
  one.play({ roll: 2 }).play(bank).play({ roll: 2 });
  assert.deepEqual(one.state.turns.scores, [10, 0]);
  one.play({ roll: 2 }).play({ roll: 2 });
  assert.deepEqual(one.state.fell, { seats: [0], lost: [18], all: true });
  assert.deepEqual(one.state.turns.scores, [0, 0]);
});

test('big doubles count twice, and two ones are 25', () => {
  const one = rigged({ dice: 2, big: true }, [4, 4, 1, 1, 1, 6]);
  one.play({ roll: 2 }).play({ roll: 2 });
  assert.deepEqual([one.state.turns.pot, one.state.won, one.turn], [41, [16, 25], [0]]);
  one.play({ roll: 2 });
  assert.deepEqual([one.state.fell, one.turn], [{ seats: [0], lost: [41], all: false }, [1]]);
});

test('hog: one roll with as many dice as you like, and the turn is over', () => {
  const one = rigged({ mode: 'hog' }, [2, 3, 4, 6, 1]);
  assert.equal(one.moves().length, 10);
  one.refused({ roll: 0 });
  one.refused({ roll: 11 });
  one.play({ roll: 3 });
  assert.deepEqual([one.state.turns.scores, one.turn], [[9, 0], [1]]);
  one.play({ roll: 2 });
  assert.deepEqual([one.state.turns.scores, one.turn], [[9, 0], [0]]);
});

test('the target wins at once, or after a last chance for the others', () => {
  const one = rigged({ target: 50 }, [6]);
  one.state.turns.scores = [44, 49];
  one.play({ roll: 1 });
  assert.equal(one.over, null, 'not before it is banked');
  one.play(bank);
  assert.deepEqual(one.over, { winners: [0], reason: '50 points reached', scores: [50, 49] });

  const last = rigged({ target: 50, chase: true }, [6, 5, 4]);
  last.state.turns.scores = [44, 46];
  last.play({ roll: 1 }).play(bank);
  assert.equal(last.over, null);
  last.play({ roll: 1 }).play(bank);
  assert.deepEqual(last.game.over(last.state)?.winners, [1]);
});

test('alone it counts the turns', () => {
  const one = rigged({ target: 50 }, [1, 6], 1);
  one.state.turns.scores = [45];
  one.play({ roll: 1 }).play({ roll: 1 }).play(bank);
  assert.deepEqual(one.over, { winners: [0], reason: 'Done in 2 turns', scores: [51] });
});

test('all at once: the same dice for everyone who stands', () => {
  const one = rigged({ mode: 'together' }, [5, 6, 1, 4], 3);
  assert.deepEqual(one.turn, [0, 1, 2]);
  assert.deepEqual(one.moves(1), [{ roll: 1 }], 'nothing to sit down with yet');
  for (const seat of [2, 0, 1]) one.play({ roll: 1 }, seat);
  assert.deepEqual([one.state.turns.pot, one.turn], [5, [0, 1, 2]]);
  one.play(bank, 1);
  assert.deepEqual([one.view(0).chose, one.view(1).chose, one.view(null).chose], [[0, 4, 0], [0, 2, 0], [0, 4, 0]], 'nobody sees what another chose');
  assert.equal(one.state.turns.scores[1], 0);
  one.play({ roll: 1 }, 0).play({ roll: 1 }, 2);
  assert.deepEqual([one.state.turns.scores, one.state.turns.pot, one.turn], [[0, 5, 0], 11, [0, 2]]);
  one.play(bank, 0).play({ roll: 1 }, 2);
  assert.deepEqual([one.state.turns.scores, one.state.fell], [[11, 5, 0], { seats: [2], lost: [11], all: false }]);
  assert.deepEqual([one.turn, one.state.turns.round, one.state.turns.pot], [[0, 1, 2], 2, 0]);
});

test('all at once: nothing tells what others chose before everyone has', () => {
  // On one die too, and with nobody left to wait for.
  for (const options of [{ mode: 'together' }, { mode: 'together', dice: 2, target: 50 }]) {
    for (const seats of [2, 4, 8]) {
      staysHidden({
        ...game,
        redeal: (state: State, seat, rng) => ({ ...state, chose: state.chose.map((one, n) => (n !== seat && state.turns.pot && (one === 1 || one === 2) ? 1 + rng.below(2) : one)) }),
      }, start(game, options as never).options, { seats, seed: seats });
    }
  }
});

test('all at once: it ends with the round, and the most points win', () => {
  const one = rigged({ mode: 'together', target: 50 }, [6, 6], 2);
  one.state.turns.scores = [45, 48];
  one.play({ roll: 1 }, 0).play({ roll: 1 }, 1).play(bank, 0).play({ roll: 1 }, 1);
  assert.equal(one.over, null, 'one is still standing');
  assert.equal(one.state.turns.scores[0], 51);
  one.play(bank, 1);
  assert.deepEqual(one.over, { winners: [1], reason: '50 points reached', scores: [51, 60] });
});

test('all at once: two ones take everything from those who stand, and nothing from who sat down', () => {
  const one = rigged({ mode: 'together', dice: 2 }, [5, 6, 1, 1], 3);
  one.state.turns.scores = [20, 30, 40];
  for (const seat of [0, 1, 2]) one.play({ roll: 2 }, seat);
  one.play(bank, 0).play({ roll: 2 }, 1).play({ roll: 2 }, 2);
  assert.deepEqual(one.state.turns.scores, [31, 0, 0]);
  assert.deepEqual(one.state.fell, { seats: [1, 2], lost: [41, 51], all: true });
  assert.deepEqual(one.turn, [0, 1, 2], 'and all stand up again');
});

test('several can win together', () => {
  const one = rigged({ mode: 'together', target: 50 }, [6], 2);
  one.state.turns.scores = [45, 45];
  one.play({ roll: 1 }, 0).play({ roll: 1 }, 1).play(bank, 0).play(bank, 1);
  assert.deepEqual(one.over?.winners, [0, 1]);
});

test('it ends in the end, also when nobody gets there', () => {
  const one = rigged({}, [1]);
  Object.assign(one.state.turns, { seat: 1, round: 150, scores: [30, 12] });
  one.play({ roll: 1 });
  assert.deepEqual(one.over, { winners: [0], reason: 'Nobody had 100 points after 150 rounds', scores: [30, 12] });
});

test('hard stops at about 20, and goes on when that would lose', () => {
  const ask = (pot: number, scores: number[], options: object = {}) => {
    const one = start<State, Move>(game, options as never, { seats: 2 });
    Object.assign(one.state.turns, { pot, scores });
    return game.bot(one.state, { seat: 0, level: 3, options: one.options as never, moves: null, rng: one.ctx().rng });
  };
  assert.deepEqual(ask(19, [0, 0]), { roll: 1 });
  assert.deepEqual(ask(21, [0, 0]), bank);
  assert.deepEqual(ask(24, [30, 90]), { roll: 1 });
  assert.deepEqual(ask(24, [76, 90]), bank, 'that is enough');
  assert.deepEqual(ask(5, [96, 101], { chase: true }), { roll: 1 }, 'level is not enough');
  assert.deepEqual(ask(6, [96, 95], { chase: true }), { roll: 1 }, 'just enough is not safe when others have one more turn');
  // Two ones would cost 85 points: too much to risk while the other is far behind.
  assert.deepEqual(ask(14, [71, 20], { dice: 2 }), bank);
  assert.deepEqual(ask(14, [71, 60], { dice: 2 }), { roll: 2 }, 'the other is close');
  assert.deepEqual(ask(8, [91, 20], { dice: 2 }), { roll: 2 }, 'one more roll may do');
  assert.deepEqual(ask(0, [30, 90], { mode: 'hog' }), { roll: 10 }, 'far behind, the most dice');
  assert.ok([5, 6].includes((ask(0, [0, 0], { mode: 'hog' }) as { roll: number }).roll));
});

test('all at once: computer players part ways, and the better ones win more', () => {
  const luck = rngOver(seededBy('pigs part ways'));
  /** Rounds in which some sat down and others stood on; games all ended level; games won by the best level. */
  const plays = (levels: (1 | 2 | 3)[], games: number) => {
    const out = { rounds: 0, parted: 0, level: 0, won: 0 };
    for (let k = 0; k < games; k++) {
      const at = levels.map((_, n) => levels[(n + k) % levels.length]!);
      const one = start<State, Move>(game, { mode: 'together', dice: 2 } as never, { seats: at.length, seed: k + 1 });
      let parted = false;
      while (!one.over) {
        const { round } = one.state.turns;
        const said = one.turn.map((seat) => [seat, game.bot(one.view(seat), { seat, level: at[seat]!, options: one.options as never, moves: one.moves(seat), rng: luck })!] as const);
        parted ||= new Set(said.map(([, move]) => JSON.stringify(move))).size > 1;
        for (const [seat, move] of said) one.play(move, seat);
        if (one.state.turns.round === round && !one.over) continue;
        out.rounds++;
        out.parted += Number(parted);
        parted = false;
      }
      const { winners, scores } = one.over!;
      out.level += Number(new Set(scores).size === 1);
      out.won += winners.filter((seat) => at[seat] === Math.max(...levels)).length / winners.length;
    }
    return out;
  };
  // A one ends about a third of the rounds before anyone has cause to sit down.
  for (const level of [1, 2, 3] as const) {
    const { rounds, parted, level: same } = plays([level, level, level], 60);
    assert.ok(parted * 100 > rounds * 40, `level ${level}: they parted in ${parted} of ${rounds} rounds`);
    assert.ok(same <= 3, `level ${level}: all were level in ${same} of 60 games`);
  }
  // By chance alone it would be 50 of 200.
  const hard = plays([3, 2, 2, 2], 200).won;
  assert.ok(hard > 80, `hard won ${hard} of 200 against three at medium`);
  const medium = plays([2, 1, 1, 1], 200).won;
  assert.ok(medium > 65, `medium won ${medium} of 200 against three at easy`);
});

test('all at once, at hard: sitting down beside a winner loses', () => {
  const ask = (scores: number[], chose: number[]) => {
    const one = start<State, Move>(game, { mode: 'together', dice: 2 } as never, { seats: 3 });
    Object.assign(one.state.turns, { pot: 20, scores });
    one.state.chose = chose;
    return game.bot(one.state, { seat: 0, level: 3, options: one.options as never, moves: null, rng: one.ctx().rng });
  };
  assert.deepEqual(ask([82, 90, 30], [0, 0, 0]), { roll: 2 }, 'the other would have more');
  assert.deepEqual(ask([82, 90, 30], [0, 3, 0]), bank, 'the other sat down before and has less');
  assert.deepEqual(ask([90, 82, 30], [0, 0, 0]), bank);
});

/** The number and the words, as seen from a seat; null where several play on one device. */
const told = (state: State, you: number | null) => {
  const { number, words } = tell(state, ['Ann', 'Bo', 'Cy', 'Di'].slice(0, state.turns.scores.length).map((name, seat) => ({ name, you: you === null || seat === you })));
  return [number, words];
};

test('hog: ones tell what they took from the other dice', () => {
  const one = rigged({ mode: 'hog' }, [1, 6, 5, 1, 1, 4, 5]);
  one.play({ roll: 4 });
  assert.deepEqual(one.state.turns.scores, [0, 0]);
  assert.deepEqual(told(one.state, 0), ['11', 'You rolled 2 ones: no points for the other 11']);
  one.play({ roll: 1 });
  assert.deepEqual(told(one.state, 0), ['0', 'Bo rolled a one: no points'], 'no other dice');
  one.play({ roll: 2 });
  assert.deepEqual(told(one.state, 0), ['+9', 'You rolled 9']);
});

test('all at once: the number is your own loss, or there is none', () => {
  const one = rigged({ mode: 'together', dice: 2 }, [5, 6, 1, 1, 1, 1], 4);
  one.state.turns.scores = [5, 60, 20, 0];
  for (const seat of [0, 1, 2, 3]) one.play({ roll: 2 }, seat);
  one.play(bank, 3);
  for (const seat of [0, 1, 2]) one.play({ roll: 2 }, seat);
  assert.deepEqual(told(one.state, 0), ['−16', 'Two ones. You and 2 others lost everything']);
  assert.deepEqual(told(one.state, 1), ['−71', 'Two ones. You and 2 others lost everything']);
  assert.deepEqual(told(one.state, 3), ['', 'Two ones. 3 players lost everything'], 'sat down in time');
  assert.deepEqual(told(one.state, null), ['', 'Two ones. 3 players lost everything'], 'on one device there is no own loss');
  for (const seat of [0, 1, 2, 3]) one.play({ roll: 2 }, seat);
  assert.deepEqual(told(one.state, 0), ['', 'Two ones. Di lost everything'], 'the others had nothing');
  assert.deepEqual(told(one.state, 3), ['−11', 'Two ones. You lost everything']);
});

test('a one with nothing to lose says so', () => {
  const one = rigged({}, [1, 5, 1]);
  one.play({ roll: 1 });
  assert.deepEqual(told(one.state, 0), ['0', 'You rolled a one, but there was nothing to lose']);
  one.play({ roll: 1 }).play({ roll: 1 });
  assert.deepEqual(told(one.state, 0), ['−5', 'Bo rolled a one and lost 5']);
});

test('the list of moves tells of a turn that was lost', () => {
  const one = rigged({}, [1]);
  assert.equal(game.say(one.state, 0, { roll: 1 }), 'Rolls');
});
