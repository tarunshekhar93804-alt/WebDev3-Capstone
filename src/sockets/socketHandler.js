const bookingEvents = require('../events/bookingEvents');

/**
 * Configures Socket.IO real-time communication:
 * 1. Live seat availability & booking updates (bridged from Node EventEmitter)
 * 2. Real-time show lobby chat room
 * 3. Active online user count
 */
function initSocket(io) {
  let onlineUsers = 0;

  // Bridge Node.js EventEmitter events to all Socket.IO clients
  bookingEvents.on('booking:created', (payload) => {
    io.emit('seatUpdate', {
      type: 'booked',
      ...payload,
      timestamp: new Date().toISOString()
    });
    io.emit('liveNotification', {
      message: `${payload.userName} booked ${payload.seats.join(', ')} for "${payload.showTitle}" (${payload.availableSeats} seats left)`,
      timestamp: new Date().toISOString()
    });
  });

  bookingEvents.on('booking:cancelled', (payload) => {
    io.emit('seatUpdate', {
      type: 'cancelled',
      ...payload,
      timestamp: new Date().toISOString()
    });
    io.emit('liveNotification', {
      message: `${payload.releasedSeats.join(', ')} released for "${payload.showTitle}" (${payload.availableSeats} seats left)`,
      timestamp: new Date().toISOString()
    });
  });

  bookingEvents.on('show:created', (payload) => {
    io.emit('liveNotification', {
      message: `New ${payload.category} added: "${payload.title}" in ${payload.city}`,
      timestamp: new Date().toISOString()
    });
  });

  io.on('connection', (socket) => {
    onlineUsers += 1;
    io.emit('onlineCount', onlineUsers);
    console.log(`[Socket.IO] Client connected: ${socket.id} (Online: ${onlineUsers})`);

    // Join a specific show or global lobby room
    socket.on('joinRoom', ({ room = 'lobby', userName = 'Guest' } = {}) => {
      socket.join(room);
      socket.to(room).emit('chatMessage', {
        sender: 'System',
        text: `${userName} joined #${room}`,
        room,
        timestamp: new Date().toISOString()
      });
    });

    // Broadcast chat message to room
    socket.on('chatMessage', ({ room = 'lobby', sender = 'Guest', text = '' } = {}) => {
      const cleanText = String(text).trim();
      if (!cleanText) return;
      io.to(room).emit('chatMessage', {
        sender,
        text: cleanText,
        room,
        timestamp: new Date().toISOString()
      });
    });

    socket.on('disconnect', () => {
      onlineUsers = Math.max(0, onlineUsers - 1);
      io.emit('onlineCount', onlineUsers);
      console.log(`[Socket.IO] Client disconnected: ${socket.id} (Online: ${onlineUsers})`);
    });
  });
}

module.exports = initSocket;
