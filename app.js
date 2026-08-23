const socket = io();

// Generate or restore session user details
const myUserId = localStorage.getItem('elham_uid') || 'user_' + Math.floor(Math.random() * 1000);
const myUsername = localStorage.getItem('elham_uname') || prompt('Enter your name for Elham Messenger:') || 'User ' + myUserId.slice(-3);
localStorage.setItem('elham_uid', myUserId);
localStorage.setItem('elham_uname', myUsername);

// State Management
let onlineUserIds = [];
let activeContact = null;
let typingTimeout = null;

// Mock list of global contacts
const contacts = [
  { id: 'user_101', name: 'Dev Lead' },
  { id: 'user_102', name: 'Client Support' },
  { id: 'user_103', name: 'General Room' }
];

// DOM Elements
const contactListEl = document.getElementById('contact-list');
const messagesEl = document.getElementById('messages');
const messageInput = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');
const activeNameEl = document.getElementById('active-name');
const activeAvatarEl = document.getElementById('active-avatar');
const activeStatusEl = document.getElementById('active-status');
const typingEl = document.getElementById('typing-indicator');

// Connect & Authenticate
socket.emit('user_join', { userId: myUserId, username: myUsername });

// Render Contact Sidebar
function renderContacts() {
  contactListEl.innerHTML = '';
  contacts.forEach(c => {
    if (c.id === myUserId) return;
    const isOnline = onlineUserIds.includes(c.id);
    const card = document.createElement('div');
    card.className = `contact-card ${activeContact?.id === c.id ? 'active' : ''}`;
    card.onclick = () => selectContact(c);
    card.innerHTML = `
      <div class="avatar">${c.name[0]}</div>
      <div class="contact-info">
        <div>${c.name} <span class="status-dot ${isOnline ? 'online' : ''}"></span></div>
      </div>
    `;
    contactListEl.appendChild(card);
  });
}

function selectContact(contact) {
  activeContact = contact;
  activeNameEl.innerText = contact.name;
  activeAvatarEl.innerText = contact.name[0];
  messageInput.disabled = false;
  sendBtn.disabled = false;
  renderContacts();
  updateStatusDisplay();
  messagesEl.innerHTML = '';
  
  // Request server sync
  socket.emit('user_join', { userId: myUserId, username: myUsername });
}

function updateStatusDisplay() {
  if (!activeContact) return;
  const isOnline = onlineUserIds.includes(activeContact.id);
  activeStatusEl.innerText = isOnline ? 'online' : 'offline';
  activeStatusEl.style.color = isOnline ? '#00a884' : '#8696a0';
}

// Socket Event Listeners
socket.on('presence_update', (onlineIds) => {
  onlineUserIds = onlineIds;
  renderContacts();
  updateStatusDisplay();
});

socket.on('chat_history', (history) => {
  if (!activeContact) return;
  messagesEl.innerHTML = '';
  history.forEach(appendMessage);
});

socket.on('receive_message', (msg) => {
  if (activeContact && msg.senderId === activeContact.id) {
    appendMessage(msg);
    socket.emit('mark_read', { messageId: msg.id, senderId: msg.senderId });
  }
});

socket.on('message_ack', (msg) => {
  if (activeContact && msg.receiverId === activeContact.id) {
    appendMessage(msg);
  }
});

socket.on('user_typing', ({ senderId }) => {
  if (activeContact && senderId === activeContact.id) {
    typingEl.innerText = `${activeContact.name} is typing...`;
  }
});

socket.on('user_stopped_typing', ({ senderId }) => {
  if (activeContact && senderId === activeContact.id) {
    typingEl.innerText = '';
  }
});

socket.on('message_read', ({ messageId }) => {
  const tickEl = document.getElementById(`tick_${messageId}`);
  if (tickEl) {
    tickEl.innerText = '✓✓';
    tickEl.classList.add('read');
  }
});

// Helper Function to Render Messages
function appendMessage(msg) {
  const isMine = msg.senderId === myUserId;
  if (!isMine && msg.senderId !== activeContact?.id) return;
  if (isMine && msg.receiverId !== activeContact?.id) return;

  const msgDiv = document.createElement('div');
  msgDiv.className = `message ${isMine ? 'sent' : 'received'}`;
  
  let ticks = '✓';
  if (msg.status === 'delivered') ticks = '✓✓';
  if (msg.status === 'read') ticks = '✓✓';

  msgDiv.innerHTML = `
    <div>${msg.text}</div>
    <div class="meta">
      ${msg.time}
      ${isMine ? `<span id="tick_${msg.id}" class="ticks ${msg.status === 'read' ? 'read' : ''}">${ticks}</span>` : ''}
    </div>
  `;
  messagesEl.appendChild(msgDiv);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

// Handle Inputs & Typing Events
function sendMessage() {
  const text = messageInput.value.trim();
  if (!text || !activeContact) return;

  socket.emit('send_message', {
    senderId: myUserId,
    senderName: myUsername,
    receiverId: activeContact.id,
    text
  });

  messageInput.value = '';
  socket.emit('typing_stop', { receiverId: activeContact.id });
}

messageInput.addEventListener('input', () => {
  if (!activeContact) return;
  socket.emit('typing_start', { receiverId: activeContact.id });
  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    socket.emit('typing_stop', { receiverId: activeContact.id });
  }, 1500);
});

sendBtn.onclick = sendMessage;
messageInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') sendMessage();
});

renderContacts();
