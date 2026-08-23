{
  "name": "elham-messenger",
  "version": "1.0.0",
  "main": "server.js",
  "scripts": {
    "start": "node server.js"
  },
  "dependencies": {
    "express": "^4.19.2",
    "socket.io": "^4.7.5"
  }
}
const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static(path.join(__dirname, 'public')));

// In-memory data store for live sessions
const users = new Map(); // socketId -> { id, username }
const onlineUsers = new Map(); // userId -> socketId
const messageStore = []; // Stores chat history

io.on('connection', (socket) => {
  // 1. User Registration
  socket.on('user_join', (data) => {
    const { userId, username } = data;
    users.set(socket.id, { id: userId, username });
    onlineUsers.set(userId, socket.id);

    // Broadcast updated online list
    io.emit('presence_update', Array.from(onlineUsers.keys()));

    // Send history to reconnected client
    socket.emit('chat_history', messageStore);
  });

  // 2. Real-Time Messaging
  socket.on('send_message', (msgData) => {
    const message = {
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      senderId: msgData.senderId,
      senderName: msgData.senderName,
      receiverId: msgData.receiverId,
      text: msgData.text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'sent'
    };

    const recipientSocket = onlineUsers.get(msgData.receiverId);
    if (recipientSocket) {
      message.status = 'delivered';
      io.to(recipientSocket).emit('receive_message', message);
    }

    messageStore.push(message);
    socket.emit('message_ack', message);
  });

  // 3. Typing Indicators
  socket.on('typing_start', ({ receiverId }) => {
    const recipientSocket = onlineUsers.get(receiverId);
    if (recipientSocket) {
      io.to(recipientSocket).emit('user_typing', { senderId: users.get(socket.id)?.id });
    }
  });

  socket.on('typing_stop', ({ receiverId }) => {
    const recipientSocket = onlineUsers.get(receiverId);
    if (recipientSocket) {
      io.to(recipientSocket).emit('user_stopped_typing', { senderId: users.get(socket.id)?.id });
    }
  });

  // 4. Read Receipts
  socket.on('mark_read', ({ messageId, senderId }) => {
    const msg = messageStore.find(m => m.id === messageId);
    if (msg) msg.status = 'read';

    const senderSocket = onlineUsers.get(senderId);
    if (senderSocket) {
      io.to(senderSocket).emit('message_read', { messageId });
    }
  });

  // 5. Disconnect Handling
  socket.on('disconnect', () => {
    const user = users.get(socket.id);
    if (user) {
      onlineUsers.delete(user.id);
      users.delete(socket.id);
      io.emit('presence_update', Array.from(onlineUsers.keys()));
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Elham Messenger running at http://localhost:${PORT}`);
});
