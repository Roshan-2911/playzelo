import { asyncWrap, AppError } from '../../common/utils/errors.js';
import { shuffle, deal3, compareHands, createDeck } from '../utils/cards.js';
import Table from '../models/Table.js';
import User from '../../common/models/User.js';
import Teenpatti from '../models/Teenpatti.js';

// Start game & deal (server-authoritative)
export const startGame = asyncWrap(async (req, res) => {
  const table = await Table.findById(req.params.tableId);
  if (!table) throw new AppError('Table not found', 404);
  if (table.players.length < table.minPlayers) throw new AppError('Not enough players', 400);
  if (table.status === 'running') throw new AppError('Game already running', 400);

  // collect boot
  const boot = table.bootAmount;
  const users = await User.find({ _id: { $in: table.players.map(p => p.user) } });
  for (const p of table.players) {
    const u = users.find(x => x._id.toString() === p.user.toString());
    if (!u || u.chips < boot) throw new AppError('Insufficient chips', 400);
    u.chips -= boot;
    await u.save();
    table.potValue += boot;
  }

  const deck = shuffle(createDeck());
  const { hands } = deal3(deck, table.players.length);

  const activeSeats = table.players.map(p => p.seat);
  const handsDoc = table.players.map((p, idx) => ({ seat: p.seat, cards: hands[idx] }));

  const game = await Teenpatti.create({
    table: table._id,
    deck,
    hands: handsDoc,
    activeSeats,
    round: 1,
    isShow: false
  });

  table.status = 'running';
  table.currentTurnSeat = 0;
  table.lastBetAmount = boot;
  await table.save();

  res.json({ table, game });
});

// Get status snapshot
export const getStatus = asyncWrap(async (req, res) => {
  const table = await Table.findById(req.params.tableId).populate('players.user', 'username chips');
  const game = await Teenpatti.findOne({ table: table._id }).sort('-createdAt');
  res.json({ table, game });
});

// Player action: blind/see/chaal/pack/show
export const playerAction = asyncWrap(async (req, res) => {
  const { type, amount } = req.body; // type: 'blind'|'see'|'chaal'|'pack'|'show'
  const table = await Table.findById(req.params.tableId);
  if (!table) throw new AppError('Table not found', 404);
  const game = await Teenpatti.findOne({ table: table._id }).sort('-createdAt');
  if (!game) throw new AppError('Game not started', 400);
  if (table.status !== 'running') throw new AppError('No running game', 400);

  const player = table.players.find(p => p.user.toString() === req.user._id.toString());
  if (!player) throw new AppError('Not at this table', 403);
  if (!game.activeSeats.includes(player.seat)) throw new AppError('You are packed', 400);

  // turn check
  if (table.currentTurnSeat !== player.seat) throw new AppError('Not your turn', 400);

  if (type === 'pack') {
    // pack player
    player.isPacked = true;
    game.activeSeats = game.activeSeats.filter(s => s !== player.seat);
  } else if (type === 'see') {
    player.isSeen = true;
  } else if (type === 'blind' || type === 'chaal') {
    const minBet = Math.max(table.lastBetAmount, table.bootAmount);
    const bet = Math.max(Number(amount || 0), minBet);
    const user = await (await import('../models/User.js')).default.findById(player.user);
    if (user.chips < bet) throw new AppError('Insufficient chips', 400);
    user.chips -= bet; await user.save();
    table.potValue += bet;
    table.lastBetAmount = bet;
    player.lastBet = bet;
  } else if (type === 'show') {
    if (game.activeSeats.length !== 2) throw new AppError('Show only with 2 players left', 400);
    game.isShow = true;
    // evaluate two hands
    const [s1, s2] = game.activeSeats;
    const h1 = game.hands.find(h => h.seat === s1).cards;
    const h2 = game.hands.find(h => h.seat === s2).cards;
    const cmp = compareHands(h1, h2);
    game.winnerSeat = cmp >= 0 ? s1 : s2; // higher wins; if tie, first
  } else {
    throw new AppError('Invalid action');
  }

  // advance turn or payout
  if (game.activeSeats.length === 1 || (game.isShow && game.winnerSeat !== null)) {
    const winnerSeat = game.winnerSeat ?? game.activeSeats[0];
    const winnerPlayer = table.players.find(p => p.seat === winnerSeat);
    const winnerUser = await (await import('../models/User.js')).default.findById(winnerPlayer.user);
    winnerUser.chips += table.potValue; await winnerUser.save();

    table.status = 'finished';
    await table.save();
    await game.save();
    return res.json({ done: true, winnerSeat, pot: table.potValue });
  } else {
    // next player's turn
    const seats = table.players.map(p => p.seat);
    let idx = seats.indexOf(table.currentTurnSeat);
    do { idx = (idx + 1) % seats.length; } while (!game.activeSeats.includes(seats[idx]));
    table.currentTurnSeat = seats[idx];
    await game.save(); await table.save();
    return res.json({ ok: true, nextSeat: table.currentTurnSeat, pot: table.potValue });
  }
});

