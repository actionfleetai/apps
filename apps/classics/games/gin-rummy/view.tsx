import type { ComponentChildren } from 'preact';
import { Held, MeldTable, meldStatus, nameOf, type Act, type MeldProps } from '../../kit/engines/melds/view.tsx';
import { arrange, type Meld } from '../../kit/engines/melds/sets.ts';
import { cardName, rank, type Card } from '../../kit/rules/cards.ts';
import { defineView, Part } from '../../kit/web/index.ts';
import { LAW } from './law.ts';
import type { Move, Own, View as Seen } from './rules.ts';

type Props = MeldProps<Own, Move>;
const left = (cards: readonly Card[]) => arrange(cards, LAW).left;
/** What is left once one card is gone; or, with none chosen, once the best one is. The card just taken has to stay. */
const leftAfter = ({ hand, took }: Seen, card?: Card): number =>
  hand.length < 11 ? left(hand) : card === undefined ? Math.min(...hand.filter((one) => one !== took).map((one) => left(hand.filter((other) => other !== one)))) : left(hand.filter((one) => one !== card));

/** The other player, across the table: the backs of their cards, and what they did last. */
function Far(props: Props) {
  const { game: { counts, phase, turn, turns, dealer, own }, side, table } = props;
  const other = 1 - side;
  // Nothing yet in this hand: what the list says of them is of the last one.
  const still = other === dealer ? !own.passed && (phase === 'offer' || (turn === other ? phase === 'draw' && turns === 1 : turns === 0)) : phase === 'offer' && turn === other;
  let did: string[] = [];
  for (const { seat, text } of table.log) if (seat === other) did = /^(draw|take|pass)/.test(text) ? [text] : [...did, text];
  const past = did.map((text) => (text === 'draw' ? 'drew a card' : text === 'pass' ? 'left the first card' : text.replace('take', 'took the').replace('discard', 'discarded the')));
  const deals = nameOf(props, dealer);
  return (
    <div class="far">
      <span class="backs" aria-hidden="true">{Array.from({ length: counts[other]! }, (_, n) => <i key={n}><Part name="back" /></i>)}</span>
      <p>{still ? `${deals} ${deals === 'You' ? 'deal' : 'deals'}` : `${nameOf(props, other)} ${past.join(' and ')}`}</p>
    </div>
  );
}

/** How the hand ended, in a line, and the sum of its points in another. */
function title(props: Props): ComponentChildren {
  const { end, own } = props.game;
  if (!end || end.by < 0) return <>Nobody {own.limit ? 'knocked' : 'has gin'}<small>{end?.how === 'long' ? 'The hand went on too long' : 'The stock is down to two cards'}: no points, and the same player deals again</small></>;
  const who = nameOf(props, end.by), have = who === 'You' ? 'You have' : `${who} has`;
  const other = nameOf(props, 1 - end.by);
  const gin = end.how !== 'knock';
  const line = end.how === 'big' ? `${have} big gin` : gin ? `${have} gin` : own.bonus ? `${who} knocked, and ${other === 'You' ? 'you undercut' : `${other} undercuts`} it` : `${who} knocked`;
  const [low, high] = own.shown!.map((one) => one.left).sort((a, b) => a - b) as [number, number];
  const sum = `${high}${low ? ` − ${low}` : ''}${own.bonus ? ` + ${own.bonus} for ${gin ? 'gin' : 'the undercut'}` : ''}`;
  return <>{line}<small>{own.double ? `(${sum}) × 2` : sum} = {Math.max(...props.game.sheet.at(-1)!)} points</small></>;
}

/** A meld with what was laid off on it, in its place. */
const longer = (meld: Meld, more: Card[]): Card[] => (meld.kind === 'run' ? [...meld.cards, ...more].sort((a, b) => rank(a) - rank(b)) : [...meld.cards, ...more]);

function View(props: Props) {
  const { game, moves } = props;
  const { own, hand } = game;
  const knocks = moves?.flatMap((move) => (move.knock === undefined ? [] : [move.knock])) ?? [];
  const melded = arrange(hand, LAW).melds.flatMap((meld) => meld.cards);
  const loose = own.shown?.flatMap((one) => one.dead) ?? [];
  const off = own.shown?.flatMap((one) => one.adds.map(({ card }) => card)) ?? [];
  const acts = (picked: Card[]): Act[] => {
    if (game.phase === 'offer' && moves) return [{ label: `Leave the ${cardName(game.pile[0]!)}`, move: { pass: true } }];
    if (moves?.some((move) => move.big)) return [{ label: 'Big gin', move: { big: true }, main: true }];
    const card = picked[0];
    if (card === undefined || !knocks.includes(card)) return [];
    const rest = leftAfter(game, card);
    return [{ label: rest ? `Knock with ${rest}` : 'Gin', move: { knock: card }, main: true }];
  };
  const pad = (picked: Card[]) => {
    const dead = hand.length ? leftAfter(game, picked[0]) : null;
    return (
      <div class="pad">
        <Part name="pad" />
        <span>{dead === null ? 'Knock with' : 'Deadwood'}</span>
        <b class={dead !== null && dead <= own.limit ? 'low' : ''}>{dead ?? own.limit}</b>
        <span>{dead === null ? 'or less' : own.limit ? `Knock at ${own.limit}` : 'Gin only'}</span>
        {own.double && <em>×2<span class="heard"> This hand counts double</span></em>}
      </div>
    );
  };
  return (
    <>
      {game.phase !== 'count' && <Far {...props} />}
      <MeldTable
        {...props} law={LAW} lays={false} acts={acts} beside={pad} title={title(props)}
        says={([card]) => (card !== undefined && card === game.took && moves?.some((move) => move.throw !== undefined) ? `You just took the ${cardName(card)}: discard another` : null)}
        face={(card) => ({ class: own.shown ? (off.includes(card) ? 'added' : loose.includes(card) ? 'loose' : '') : `${melded.includes(card) ? 'melded' : ''}${knocks.includes(card) ? ' knocks' : ''}` })}
        outcome={(seat) => {
          const mine = own.shown![seat]!, theirs = own.shown![1 - seat]!;
          return {
            groups: mine.melds.map((meld, to) => longer(meld, theirs.adds.filter((one) => one.to === to).map(({ card }) => card))),
            dead: [...mine.dead].sort((a, b) => rank(a) - rank(b)),
            note: `${mine.left} deadwood${mine.adds.length ? `, laid off ${mine.adds.map(({ card }) => cardName(card)).join(' ')}` : ''}`,
          };
        }}
      />
    </>
  );
}

function status(props: Props): string | null {
  const { game, moves, yourTurn } = props;
  if (yourTurn && game.phase === 'offer') return `Take the ${cardName(game.pile[0]!)}, or leave it`;
  if (yourTurn && moves?.some((move) => move.big)) return 'All your cards are in melds';
  if (yourTurn && moves?.some((move) => move.knock !== undefined)) return `${game.own.limit ? 'You can knock' : 'You have gin'}: pick a marked card`;
  return meldStatus(props);
}

export default defineView<Seen, Move>({ View, Extra: (props) => <Held {...props} points={props.game.o.to > 0} />, status, hint: true, ends: 2600 });
