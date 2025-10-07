import User from '../../common/models/User.js';
import Ludo from '../models/Ludo.js';
import { assignColor,SAFE_SQUARES,
  START_SQUARES,
  WIN_POSITION, } from '../utils/ludoUtils.js';

// ✅ Unified auto match for 2P/4P
export const autoMatchGeneral = async (req, res) => {
  try {
    const userId = req.user.id;
    const { entryFee, winPrize, type = '4p' } = req.body;

    if (!entryFee || !winPrize) {
      return res.status(400).json({ error: 'Entry fee and win prize are required' });
    }

    const playerLimit = type === '2p' ? 2 : 4;  // Player limit based on type

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (user.wallet < entryFee) {
      return res.status(400).json({ error: 'Insufficient wallet balance' });
    }

    // Find a room with same criteria, waiting, and not full
    let room = await Ludo.findOne({
      entryFee,
      winPrize,
      status: 'waiting',
      type,
    }).where('players').elemMatch({}).orFail().catch(() => null);

    // If no room found, create new one
    if (!room) {
      const roomId = 'room_' + Math.random().toString(36).substr(2, 9);
      room = new Ludo({
        roomId,
        entryFee,
        winPrize,
        players: [],
        status: 'waiting',
        activeIndex: 0,
        safeSquares: [1, 9, 14, 22, 27, 35, 40, 48],
        type,
      });
    }

    // Check if user already in room
    if (room.players.some(p => p.userId.toString() === userId)) {
      return res.status(400).json({ error: 'User already joined this room' });
    }

    // Check if room is full (based on player limit)
    if (room.players.length >= playerLimit) {
      return res.status(400).json({ error: 'Room is full' });
    }

    // Deduct entry fee from user's wallet
    user.wallet -= entryFee;
    await user.save();

    // Assign a unique color depending on players
    const colors = ['red', 'green', 'blue', 'yellow'];
    const assignedColors = room.players.map(p => p.color);
    const availableColors = colors.filter(c => !assignedColors.includes(c));
    const assignedColor = availableColors[Math.floor(Math.random() * availableColors.length)];

    // Add user to room
    room.players.push({
      userId: user._id,
      color:  assignColor(room.players),
      tokens: [-1, -1, -1, -1], // tokens start at home
    });

    // Start game if room full
    if (room.players.length === playerLimit) {
      room.status = 'started';
      room.activeIndex = 0;
    }

    await room.save();

    // Populate player info
    await room.populate('players.userId', 'username wallet');

    res.json({
      success: true,
      message: `Joined room ${room.roomId}`,
      roomId: room.roomId,
      status: room.status,
      players: room.players.map(p => ({
        userId: p.userId._id,
        username: p.userId.username,
        wallet: p.userId.wallet,
        color: p.color,
        tokens: p.tokens,
      })),
    });
  } catch (error) {
    console.error('Auto-match error:', error);
    res.status(500).json({ error: 'Auto-matching failed' });
  }
};

// ✅ Fetch room info
export const roomInfo = async (req, res) => {
  try {
    const { roomId } = req.params;
    const room = await Ludo.findOne({ roomId }).populate('players.userId', 'username wallet');
    if (!room) return res.status(404).json({ error: 'Room not found' });

    res.json({
      roomId: room.roomId,
      entryFee: room.entryFee,
      winPrize: room.winPrize,
      status: room.status,
      activeIndex: room.activeIndex,
      players: room.players.map(p => ({
        userId: p.userId._id,
        username: p.userId.username,
        wallet: p.userId.wallet,
        color: p.color,
        tokens: p.tokens,
      })),
    });
  } catch (err) {
    console.error('Room info error:', err);
    res.status(500).json({ error: 'Failed to fetch room info' });
  }
};

// ✅ Roll dice (check for turn)
export const rollDice = async (req, res) => {
  try {
    const { roomId } = req.params;
    const userId = req.user.id;

    const room = await Ludo.findOne({ roomId });
   if (!room.players[room.activeIndex]) {
  return res.status(400).json({ error: 'Invalid active player' });
}

const currentPlayer = room.players[room.activeIndex];
if (currentPlayer.userId.toString() !== userId) {
  return res.status(400).json({ error: 'Not your turn' });
}

    const dice = Math.floor(Math.random() * 6) + 1;
    room.diceValue = dice;
    await room.save();

    res.json({
      success: true,
      dice,
      message: dice === 6 ? 'You got an extra turn!' : 'Roll complete',
    });

  } catch (err) {
    console.error('Dice roll error:', err);
    res.status(500).json({ error: 'Failed to roll dice' });
  }
};

// ✅ Move token
export const moveToken = async (req, res) => {
  try {
    const { roomId } = req.params;
    const {tokenIndex } = req.body;
    const userId = req.user.id;

    const room = await Ludo.findOne({ roomId });
    if (!room) return res.status(404).json({ error: 'Room not found' });

    const player = room.players.find(p => p.userId.toString() === userId);
    if (!player) return res.status(404).json({ error: 'Player not found' });

    const currentPlayer = room.players[room.activeIndex];
    if (currentPlayer.userId.toString() !== userId) {
      return res.status(400).json({ error: 'Not your turn' });
    }

    const dice = room.diceValue;
    if (!dice) return res.status(400).json({ error: 'Roll the dice first' });

    const tokenPos = player.tokens[tokenIndex];
    let moved = false;

    if (tokenPos === -1 && dice === 6) {
      player.tokens[tokenIndex] = START_SQUARES[player.color];
      moved = true;
    } else if (tokenPos >= 0 && tokenPos + dice <= WIN_POSITION) {
      const newPos = tokenPos + dice;
      player.tokens[tokenIndex] = newPos;
      moved = true;

      // Capture logic
      if (!SAFE_SQUARES.includes(newPos)) {
        room.players.forEach(p => {
          if (p.userId.toString() !== userId) {
            p.tokens = p.tokens.map(pos => (pos === newPos ? -1 : pos));
          }
        });
      }

      // Win check
      if (player.tokens.every(pos => pos === WIN_POSITION)) {
        room.status = 'finished';
        room.winner = userId;

        const user = await User.findById(userId);
        user.wallet += room.winPrize;
        await user.save();
      }
    }

    // Change turn
    if (!moved || dice !== 6) {
      room.activeIndex = (room.activeIndex + 1) % room.players.length;
    }

    room.diceValue = null;
    await room.save();

    const nextPlayer = room.players[room.activeIndex];

    res.json({
      success: true,
      moved,
      currentPlayer: {
        userId: player.userId,
        color: player.color,
        tokens: player.tokens,
      },
      nextPlayer: {
        userId: nextPlayer.userId,
        color: nextPlayer.color,
      },
      dice,
      gameOver: room.status === 'finished',
      winner: room.winner || null,
    });

  } catch (err) {
    console.error('Move token error:', err);
    res.status(500).json({ error: 'Failed to move token' });
  }
};

export const declareWinner = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { winnerId, winnerName } = req.body;

    // Optional: update DB
   
    await Ludo.findOneAndUpdate(
      { roomId },
      { status: 'completed', winner: winnerId }
    );

    // Emit gameOver via Socket.IO
    const io = req.app.get('io');
    io.to(roomId).emit('gameOver', {
      winnerId,
      winnerName,
      message: `${winnerName} won the match!`
    });

    return res.status(200).json({ message: 'Winner declared' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Failed to declare winner' });
  }
};
