import { v4 as uuid } from 'uuid';

const SUITS = ['S', 'H', 'D', 'C']; // Spade, Heart, Diamond, Club
const RANKS = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const RANK_VAL = Object.fromEntries(RANKS.map((r,i)=>[r, i+2])); // 2..14(A)

export const createDeck = () => {
  const deck = [];
  for (const s of SUITS) for (const r of RANKS) deck.push({ id: uuid(), r, s });
  return deck;
};
export const shuffle = (arr) => {
  const a = [...arr];
  for (let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
};
export const deal3 = (deck, count) => {
  const hands = [];
  for (let i=0;i<count;i++) hands.push([deck[i*3], deck[i*3+1], deck[i*3+2]]);
  return { hands, rest: deck.slice(count*3) };
};

// ---------- Ranking ----------
const sortHand = (h) => [...h].sort((a,b)=>RANK_VAL[b.r]-RANK_VAL[a.r]);

const isSequence = (vals) => {
  // handle A,2,3 low straight? Teen Patti generally treats A-2-3 as valid low sequence
  const uniq = [...new Set(vals)].sort((a,b)=>a-b);
  if (uniq.length !== 3) return false;
  // straight normal
  if (uniq[0]+1===uniq[1] && uniq[1]+1===uniq[2]) return true;
  // A-2-3 : 14,2,3 -> normalize to 1,2,3
  if (uniq.includes(14) && uniq.includes(2) && uniq.includes(3)) return true;
  return false;
};

export const rankHand = (hand) => {
  const h = sortHand(hand);
  const vals = h.map(c=>RANK_VAL[c.r]);
  const suits = h.map(c=>c.s);
  const isFlush = suits.every(s=>s===suits[0]);
  const counts = vals.reduce((m,v)=> (m[v]=(m[v]||0)+1, m), {});
  const groups = Object.entries(counts).sort((a,b)=>b[1]-a[1] || b[0]-a[0]);

  // Trail (3 of a kind)
  if (groups[0][1]===3) return { rank: 6, hi: +groups[0][0], info:'Trail' };
  // Pure Sequence (Straight Flush)
  if (isFlush && isSequence(vals)) return { rank: 5, hi: Math.max(...vals.map(v=>v===14&&vals.includes(2)&&vals.includes(3)?3:v)), info:'Pure Sequence' };
  // Sequence
  if (isSequence(vals)) return { rank: 4, hi: Math.max(...vals.map(v=>v===14&&vals.includes(2)&&vals.includes(3)?3:v)), info:'Sequence' };
  // Color (Flush)
  if (isFlush) return { rank: 3, hi: vals[0]*100 + vals[1]*10 + vals[2], info:'Color' };
  // Pair
  if (groups[0][1]===2) {
    const pair = +groups[0][0];
    const kicker = +groups[1][0];
    return { rank: 2, hi: pair*100 + kicker, info:'Pair' };
  }
  // High Card
  return { rank: 1, hi: vals[0]*100 + vals[1]*10 + vals[2], info:'High Card' };
};

export const compareHands = (a, b) => {
  const ra = rankHand(a), rb = rankHand(b);
  if (ra.rank !== rb.rank) return ra.rank - rb.rank;
  if (ra.hi !== rb.hi) return ra.hi - rb.hi;
  // final tie-breaker: compare sorted list
  const av = sortHand(a).map(c=>RANK_VAL[c.r]);
  const bv = sortHand(b).map(c=>RANK_VAL[c.r]);
  for (let i=0;i<3;i++) if (av[i]!==bv[i]) return av[i]-bv[i];
  return 0; // exact tie (split pot)
};
