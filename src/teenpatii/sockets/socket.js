import Table from '../models/Table.js';
import Game from '../models/Game.js';

export const initTeenPattiSocket = (io) => {
  io.on('connection', (socket) => {
    // client: socket.emit('join_table', { tableId, token })
    socket.on('join_table', async ({ tableId, userId }) => {
      try {
        const table = await Table.findById(tableId);
        if (!table) return socket.emit('error_msg','Table not found');
        // attach socketId to player for single-device rule
        const p = table.players.find(x=>x.user.toString()===userId);
        if (p) { p.socketId = socket.id; await table.save(); }
        socket.join(`table:${tableId}`);
        io.to(`table:${tableId}`).emit('table_update', { tableId });
      } catch (e) {
        socket.emit('error_msg','Join failed');
      }
    });

    socket.on('leave_table', async ({ tableId, userId }) => {
      socket.leave(`table:${tableId}`);
      const t = await Table.findById(tableId);
      if (t) io.to(`table:${tableId}`).emit('table_update',{ tableId });
    });

    // server pushes
    const push = (tableId, event, payload) => io.to(`table:${tableId}`).emit(event, payload);

    // listen for REST-triggered changes via simple channel
    socket.on('watch_table', ({ tableId }) => socket.join(`table:${tableId}`));

    // housekeeping on disconnect
    socket.on('disconnect', async () => {
      // optional: mark players offline by socketId
      // (kept simple for starter)
    });
  });

  // Hook into REST updates via this helper:
  return {
    notifyTable: (tableId, payload={}) => {
      io.to(`table:${tableId}`).emit('table_update', { tableId, ...payload });
    }
  };
};
