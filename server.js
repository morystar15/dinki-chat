'use strict';

const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const multer = require('multer');
const { Server } = require('socket.io');

const {
  getDB,
  loadDB,
  saveDB,
  saveDBSync,
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  uid,
  sanitizeUser,
  addAuditLog,
} = require('./db');

loadDB();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] },
  maxHttpBufferSize: 15 * 1024 * 1024,
});

const PORT = process.env.PORT || 3000;
const UPLOAD_DIR = path.join(__dirname, 'uploads');
const PUBLIC_DIR = path.join(__dirname, 'public');
const DOWNLOAD_DIR = path.join(__dirname, 'downloads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Static assets
app.use('/uploads', express.static(UPLOAD_DIR));
app.use(express.static(PUBLIC_DIR));

// APK Direct Download Route
app.get('/download/dinki-chat.apk', (req, res) => {
  const apkPath = path.join(DOWNLOAD_DIR, 'DinkiChat.apk');
  if (!fs.existsSync(apkPath)) {
    return res.status(404).json({ error: 'ملف APK غير متوفر حالياً، يرجى إعادة البناء.' });
  }
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', 'attachment; filename="DinkiChat.apk"');
  res.sendFile(apkPath);
});

app.get('/api/apk-info', (req, res) => {
  const apkPath = path.join(DOWNLOAD_DIR, 'DinkiChat.apk');
  if (!fs.existsSync(apkPath)) {
    return res.json({ available: false });
  }
  const st = fs.statSync(apkPath);
  res.json({
    available: true,
    filename: 'DinkiChat.apk',
    sizeBytes: st.size,
    sizeLabel: `${(st.size / (1024 * 1024)).toFixed(2)} MB`,
    url: '/download/dinki-chat.apk',
    version: '1.0.0',
    packageName: 'com.abdelrahmansaad.dinkichat',
    updatedAt: st.mtimeMs,
  });
});

// File upload storage (Multer)
const ALLOWED_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp',
  '.mp4', '.webm', '.mov', '.mkv',
  '.mp3', '.wav', '.ogg', '.m4a', '.aac',
  '.pdf', '.txt', '.doc', '.docx', '.xls', '.xlsx', '.zip', '.rar',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = (path.extname(file.originalname) || '').toLowerCase();
    const safeExt = ALLOWED_EXT.has(ext) ? ext : '.bin';
    cb(null, `${Date.now()}_${Math.random().toString(36).slice(2, 10)}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
});

// Track active sockets per user: userId -> Set<socketId>
const onlineSockets = new Map();
// Track active calls: callId -> { id, callerId, calleeId, type, startedAt, status }
const activeCalls = new Map();
// Track slow mode timestamps: userId -> lastMessageTs
const lastMsgTimestamps = new Map();

function isUserOnline(userId) {
  const s = onlineSockets.get(userId);
  return !!(s && s.size > 0);
}

function getUserSockets(userId) {
  return Array.from(onlineSockets.get(userId) || []);
}

function emitToUser(userId, event, data) {
  for (const sid of getUserSockets(userId)) {
    io.to(sid).emit(event, data);
  }
}

function emitToChat(chat, event, data) {
  if (!chat) return;
  for (const pid of chat.participants) {
    emitToUser(pid, event, data);
  }
}

function checkBanExpiry(user) {
  if (user && user.isBanned && user.banExpiresAt && Date.now() > user.banExpiresAt) {
    user.isBanned = false;
    user.banReason = '';
    user.bannedAt = null;
    user.banExpiresAt = null;
    saveDB();
  }
}

function getAuthUser(req) {
  const hdr = req.headers.authorization || '';
  let token = hdr.startsWith('Bearer ') ? hdr.slice(7).trim() : '';
  if (!token && req.query && req.query.token) token = String(req.query.token);
  const payload = verifyToken(token);
  if (!payload || !payload.uid) return null;
  const user = getDB().users.find(u => u.id === payload.uid);
  if (!user) return null;
  checkBanExpiry(user);
  return user;
}

function requireAuth(req, res, next) {
  const user = getAuthUser(req);
  if (!user) return res.status(401).json({ error: 'غير مصرح، يرجى تسجيل الدخول.' });
  if (user.isBanned) {
    return res.status(403).json({
      error: 'تم حظر حسابك من استخدام Dinki Chat.',
      banned: true,
      banReason: user.banReason || 'مخالفة شروط الاستخدام',
      banExpiresAt: user.banExpiresAt || null,
    });
  }
  const settings = getDB().settings;
  if (settings.maintenanceMode && !user.isAdmin) {
    return res.status(503).json({
      error: settings.maintenanceMessage || 'التطبيق في وضع الصيانة حالياً.',
      maintenance: true,
    });
  }
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'صلاحيات المدير مطلوبة للوصول إلى هذا القسم.' });
    }
    next();
  });
}

function publicSettings() {
  const s = getDB().settings;
  return {
    appName: s.appName,
    appSubtitle: s.appSubtitle,
    copyrightText: s.copyrightText,
    ownerName: s.ownerName,
    theme: s.theme,
    customColors: s.customColors,
    wallpaper: s.wallpaper,
    fontScale: s.fontScale,
    registrationOpen: s.registrationOpen,
    maintenanceMode: s.maintenanceMode,
    maintenanceMessage: s.maintenanceMessage,
    callsEnabled: s.callsEnabled,
    statusesEnabled: s.statusesEnabled,
    uploadsEnabled: s.uploadsEnabled,
    groupsEnabled: s.groupsEnabled,
    maxMessageLength: s.maxMessageLength,
    slowModeSeconds: s.slowModeSeconds,
    requireVerificationForGroups: s.requireVerificationForGroups,
    forceReadReceipts: s.forceReadReceipts,
    announcement: s.announcement,
    apkDownloadPath: s.apkDownloadPath,
  };
}

function buildChatPayload(chat, viewerId) {
  const d = getDB();
  const viewer = d.users.find(u => u.id === viewerId);
  const msgs = d.messages
    .filter(m => m.chatId === chat.id && !(m.deletedFor || []).includes(viewerId))
    .sort((a, b) => a.createdAt - b.createdAt);
  const lastMsg = msgs.length ? msgs[msgs.length - 1] : null;
  const unreadCount = msgs.filter(
    m => m.senderId !== viewerId && !(m.readBy || []).includes(viewerId) && !m.deletedForEveryone
  ).length;

  const isPinned = !!(viewer && (viewer.pinnedChats || []).includes(chat.id));
  const isArchived = !!(viewer && (viewer.archivedChats || []).includes(chat.id));
  const isMuted = !!(viewer && (viewer.mutedChats || []).includes(chat.id));

  if (chat.type === 'group') {
    const members = chat.participants
      .map(pid => d.users.find(u => u.id === pid))
      .filter(Boolean)
      .map(u => ({
        ...sanitizeUser(u),
        online: u.username === 'dinki' ? true : isUserOnline(u.id),
      }));
    return {
      id: chat.id,
      type: 'group',
      name: chat.name,
      description: chat.description || '',
      avatar: chat.avatar || '',
      avatarColor: chat.avatarColor || '#008069',
      participants: chat.participants,
      admins: chat.admins || [],
      onlyAdminsCanSend: !!chat.onlyAdminsCanSend,
      members,
      lastMessage: lastMsg,
      unreadCount,
      isPinned,
      isArchived,
      isMuted,
      updatedAt: lastMsg ? lastMsg.createdAt : chat.updatedAt || chat.createdAt,
      createdAt: chat.createdAt,
    };
  }

  const otherId = chat.participants.find(pid => pid !== viewerId) || viewerId;
  const other = d.users.find(u => u.id === otherId);
  return {
    id: chat.id,
    type: 'direct',
    otherUser: other
      ? {
          ...sanitizeUser(other),
          online: other.username === 'dinki' ? true : isUserOnline(other.id),
        }
      : null,
    participants: chat.participants,
    lastMessage: lastMsg,
    unreadCount,
    isPinned,
    isArchived,
    isMuted,
    isBlocked: !!(viewer && (viewer.blockedUsers || []).includes(otherId)),
    updatedAt: lastMsg ? lastMsg.createdAt : chat.updatedAt || chat.createdAt,
    createdAt: chat.createdAt,
  };
}

function getOrCreateDirectChat(uidA, uidB) {
  const d = getDB();
  let chat = d.chats.find(
    c =>
      c.type === 'direct' &&
      c.participants.length === 2 &&
      c.participants.includes(uidA) &&
      c.participants.includes(uidB)
  );
  if (!chat) {
    chat = {
      id: uid('chat'),
      type: 'direct',
      participants: [uidA, uidB],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      lastMessageId: null,
    };
    d.chats.push(chat);
    saveDB();
  }
  return chat;
}

const AVATAR_COLORS = [
  '#008069', '#1E88E5', '#D81B60', '#8E24AA', '#FB8C00',
  '#00897B', '#3949AB', '#E53935', '#039BE5', '#43A047', '#6D4C41',
];

function applyBadWordsFilter(text) {
  const words = getDB().settings.bannedWords || [];
  let filtered = text;
  for (const rawWord of words) {
    const w = String(rawWord || '').trim();
    if (!w) continue;
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');
    filtered = filtered.replace(regex, '***');
  }
  return filtered;
}

// ============================================================
// PUBLIC ROUTES
// ============================================================
app.get('/api/config', (_req, res) => {
  res.json({ settings: publicSettings() });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, name: 'Dinki Chat', uptime: process.uptime(), time: Date.now() });
});

// ============================================================
// AUTH ROUTES
// ============================================================
app.post('/api/auth/register', (req, res) => {
  const d = getDB();
  if (d.settings.maintenanceMode) {
    return res.status(503).json({ error: d.settings.maintenanceMessage || 'التطبيق في وضع الصيانة حالياً.' });
  }
  if (!d.settings.registrationOpen) {
    return res.status(403).json({ error: 'التسجيل الجديد مغلق مؤقتاً من قبل الإدارة.' });
  }

  const name = String(req.body.name || '').trim();
  const rawUser = String(req.body.username || req.body.phone || '').trim().toLowerCase();
  const phone = String(req.body.phone || '').trim();
  const password = String(req.body.password || '');
  const about = String(req.body.about || 'متاح على Dinki Chat 💬').trim().slice(0, 140);

  if (!name || name.length < 2) {
    return res.status(400).json({ error: 'يرجى إدخال اسم صحيح (حرفين على الأقل).' });
  }
  const username = rawUser.replace(/[^a-z0-9_.-]/g, '') || `u${Date.now().toString(36)}`;
  if (username.length < 3) {
    return res.status(400).json({ error: 'اسم المستخدم يجب أن يكون 3 أحرف إنجليزية أو أرقام على الأقل.' });
  }
  if (!password || password.length < 4) {
    return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 4 أحرف على الأقل.' });
  }
  if (d.users.some(u => u.username.toLowerCase() === username)) {
    return res.status(409).json({ error: 'اسم المستخدم مستخدم بالفعل، جرب اسماً آخر.' });
  }
  if (phone && d.users.some(u => u.phone === phone)) {
    return res.status(409).json({ error: 'رقم الهاتف مسجل بالفعل.' });
  }

  const newUser = {
    id: uid('usr'),
    username,
    phone: phone || `+20 10${Math.floor(10000000 + Math.random() * 89999999)}`,
    name: name.slice(0, 40),
    about,
    passwordHash: hashPassword(password),
    avatar: String(req.body.avatar || ''),
    avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    isAdmin: false,
    isSuperAdmin: false,
    isVerified: false,
    verifiedBadge: 'blue',
    isBanned: false,
    banReason: '',
    bannedAt: null,
    banExpiresAt: null,
    online: true,
    lastSeen: Date.now(),
    privacy: { lastSeen: 'everyone', readReceipts: true, about: 'everyone' },
    createdAt: Date.now(),
    pinnedChats: [],
    archivedChats: [],
    mutedChats: [],
    blockedUsers: [],
    starredMessages: [],
    roleLabel: 'عضو',
  };

  d.users.push(newUser);

  // Welcome message from Official Dinki Chat account
  const official = d.users.find(u => u.username === 'dinki');
  if (official) {
    const wChat = getOrCreateDirectChat(newUser.id, official.id);
    const wMsg = {
      id: uid('msg'),
      chatId: wChat.id,
      senderId: official.id,
      type: 'text',
      text: d.settings.welcomeMessage || 'أهلاً بك في Dinki Chat!',
      mediaUrl: null,
      mediaName: null,
      replyTo: null,
      reactions: {},
      readBy: [official.id],
      deliveredTo: [official.id, newUser.id],
      deletedFor: [],
      deletedForEveryone: false,
      edited: false,
      createdAt: Date.now(),
    };
    d.messages.push(wMsg);
    wChat.lastMessageId = wMsg.id;
    wChat.updatedAt = wMsg.createdAt;
  }

  // Also add to official group
  const officialGroup = d.chats.find(c => c.id === 'chat_group_dinki_family');
  if (officialGroup && !officialGroup.participants.includes(newUser.id)) {
    officialGroup.participants.push(newUser.id);
  }

  saveDB();

  const token = signToken({ uid: newUser.id });
  io.emit('user:joined', sanitizeUser(newUser));

  res.status(201).json({
    token,
    user: sanitizeUser(newUser, true),
    settings: publicSettings(),
  });
});

app.post('/api/auth/login', (req, res) => {
  const d = getDB();
  const identifier = String(req.body.identifier || req.body.username || req.body.phone || '').trim();
  const password = String(req.body.password || '');

  if (!identifier || !password) {
    return res.status(400).json({ error: 'يرجى إدخال اسم المستخدم/الهاتف وكلمة المرور.' });
  }

  const normalized = identifier.toLowerCase();
  const compactPhone = identifier.replace(/\s+/g, '');
  const user = d.users.find(
    u =>
      u.username.toLowerCase() === normalized ||
      (u.phone && u.phone.replace(/\s+/g, '') === compactPhone)
  );

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: 'بيانات الدخول غير صحيحة، تأكد من الاسم وكلمة المرور.' });
  }

  checkBanExpiry(user);
  if (user.isBanned) {
    return res.status(403).json({
      error: `تم حظر حسابك نهائياً من قبل الإدارة. السبب: ${user.banReason || 'مخالفة السياسات'}`,
      banned: true,
      banReason: user.banReason || 'مخالفة شروط الاستخدام',
      banExpiresAt: user.banExpiresAt || null,
    });
  }

  if (d.settings.maintenanceMode && !user.isAdmin) {
    return res.status(503).json({
      error: d.settings.maintenanceMessage || 'التطبيق في وضع الصيانة حالياً.',
      maintenance: true,
    });
  }

  user.lastSeen = Date.now();
  saveDB();

  const token = signToken({ uid: user.id });
  res.json({
    token,
    user: sanitizeUser(user, true),
    settings: publicSettings(),
  });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({
    user: sanitizeUser(req.user, true),
    settings: publicSettings(),
  });
});

// ============================================================
// USER & PROFILE ROUTES
// ============================================================
app.get('/api/users', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const d = getDB();
  let list = d.users.filter(u => u.id !== req.user.id);
  if (q) {
    list = list.filter(
      u =>
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q)
    );
  }
  res.json({
    users: list.map(u => ({
      ...sanitizeUser(u),
      online: u.username === 'dinki' ? true : isUserOnline(u.id),
    })),
  });
});

app.patch('/api/users/me', requireAuth, (req, res) => {
  const { name, about, avatar, avatarColor, privacy } = req.body;
  if (typeof name === 'string' && name.trim().length >= 2) req.user.name = name.trim().slice(0, 40);
  if (typeof about === 'string') req.user.about = about.trim().slice(0, 140);
  if (typeof avatar === 'string') req.user.avatar = avatar;
  if (typeof avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(avatarColor)) {
    req.user.avatarColor = avatarColor;
  }
  if (privacy && typeof privacy === 'object') {
    req.user.privacy = {
      ...(req.user.privacy || {}),
      lastSeen: ['everyone', 'nobody'].includes(privacy.lastSeen) ? privacy.lastSeen : 'everyone',
      readReceipts: typeof privacy.readReceipts === 'boolean' ? privacy.readReceipts : true,
      about: ['everyone', 'nobody'].includes(privacy.about) ? privacy.about : 'everyone',
    };
  }
  saveDB();
  const safe = sanitizeUser(req.user, true);
  io.emit('user:updated', sanitizeUser(req.user));
  res.json({ user: safe });
});

app.post('/api/users/me/password', requireAuth, (req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (!verifyPassword(oldPassword || '', req.user.passwordHash)) {
    return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
  }
  if (!newPassword || String(newPassword).length < 4) {
    return res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن تكون 4 أحرف على الأقل.' });
  }
  req.user.passwordHash = hashPassword(newPassword);
  saveDB();
  res.json({ ok: true });
});

app.post('/api/users/:id/block', requireAuth, (req, res) => {
  const targetId = req.params.id;
  req.user.blockedUsers = req.user.blockedUsers || [];
  const idx = req.user.blockedUsers.indexOf(targetId);
  let blocked;
  if (idx === -1) {
    req.user.blockedUsers.push(targetId);
    blocked = true;
  } else {
    req.user.blockedUsers.splice(idx, 1);
    blocked = false;
  }
  saveDB();
  res.json({ blocked, blockedUsers: req.user.blockedUsers });
});

app.post('/api/reports', requireAuth, (req, res) => {
  const { reportedUserId, reason, details } = req.body;
  if (!reportedUserId || !reason) {
    return res.status(400).json({ error: 'يرجى تحديد سبب البلاغ.' });
  }
  const rep = {
    id: uid('rep'),
    reporterId: req.user.id,
    reportedUserId,
    reason: String(reason).slice(0, 150),
    details: String(details || '').slice(0, 500),
    status: 'pending',
    createdAt: Date.now(),
  };
  getDB().reports.unshift(rep);
  saveDB();
  // Notify online admins
  getDB().users.filter(u => u.isAdmin).forEach(a => emitToUser(a.id, 'admin:report', rep));
  res.status(201).json({ report: rep });
});

// ============================================================
// UPLOAD ROUTE
// ============================================================
app.post('/api/upload', requireAuth, upload.single('file'), (req, res) => {
  if (!getDB().settings.uploadsEnabled && !req.user.isAdmin) {
    return res.status(403).json({ error: 'رفع الملفات والصور معطل مؤقتاً من قبل الإدارة.' });
  }
  if (!req.file) return res.status(400).json({ error: 'لم يتم إرسال أي ملف.' });
  const url = `/uploads/${req.file.filename}`;
  res.json({
    url,
    name: req.file.originalname,
    mime: req.file.mimetype,
    size: req.file.size,
  });
});

// ============================================================
// CHATS & GROUPS ROUTES
// ============================================================
app.get('/api/chats', requireAuth, (req, res) => {
  const d = getDB();
  const list = d.chats
    .filter(c => c.participants.includes(req.user.id))
    .map(c => buildChatPayload(c, req.user.id))
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
  res.json({ chats: list });
});

app.post('/api/chats/direct', requireAuth, (req, res) => {
  const { userId } = req.body;
  const target = getDB().users.find(u => u.id === userId);
  if (!target) return res.status(404).json({ error: 'المستخدم غير موجود.' });
  const chat = getOrCreateDirectChat(req.user.id, target.id);
  const payload = buildChatPayload(chat, req.user.id);
  emitToUser(target.id, 'chat:updated', buildChatPayload(chat, target.id));
  res.json({ chat: payload });
});

app.post('/api/chats/group', requireAuth, (req, res) => {
  const d = getDB();
  if (!d.settings.groupsEnabled && !req.user.isAdmin) {
    return res.status(403).json({ error: 'إنشاء المجموعات معطل حالياً من قبل الإدارة.' });
  }
  if (d.settings.requireVerificationForGroups && !req.user.isVerified && !req.user.isAdmin) {
    return res.status(403).json({ error: 'يتطلب إنشاء المجموعات حساباً موثقاً من قبل الإدارة.' });
  }
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim().slice(0, 200);
  const participantIds = Array.isArray(req.body.participantIds) ? req.body.participantIds : [];
  if (!name || name.length < 2) {
    return res.status(400).json({ error: 'يرجى إدخال اسم المجموعة.' });
  }
  const uniqueMembers = Array.from(new Set([req.user.id, ...participantIds])).filter(id =>
    d.users.some(u => u.id === id)
  );
  const chat = {
    id: uid('grp'),
    type: 'group',
    name: name.slice(0, 50),
    description,
    avatar: String(req.body.avatar || ''),
    avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    participants: uniqueMembers,
    admins: [req.user.id],
    createdBy: req.user.id,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    lastMessageId: null,
    onlyAdminsCanSend: false,
  };
  d.chats.push(chat);

  const sysMsg = {
    id: uid('msg'),
    chatId: chat.id,
    senderId: req.user.id,
    type: 'system',
    text: `أنشأ ${req.user.name} المجموعة "${chat.name}"`,
    reactions: {},
    readBy: [req.user.id],
    deliveredTo: uniqueMembers,
    deletedFor: [],
    deletedForEveryone: false,
    createdAt: Date.now(),
  };
  d.messages.push(sysMsg);
  chat.lastMessageId = sysMsg.id;
  saveDB();

  uniqueMembers.forEach(pid => emitToUser(pid, 'chat:updated', buildChatPayload(chat, pid)));
  res.status(201).json({ chat: buildChatPayload(chat, req.user.id) });
});

app.patch('/api/chats/:chatId/group', requireAuth, (req, res) => {
  const d = getDB();
  const chat = d.chats.find(c => c.id === req.params.chatId && c.type === 'group');
  if (!chat) return res.status(404).json({ error: 'المجموعة غير موجودة.' });
  const isGroupAdmin = (chat.admins || []).includes(req.user.id) || req.user.isAdmin;
  if (!isGroupAdmin) return res.status(403).json({ error: 'صلاحيات مشرف المجموعة مطلوبة.' });

  if (typeof req.body.name === 'string' && req.body.name.trim()) chat.name = req.body.name.trim().slice(0, 50);
  if (typeof req.body.description === 'string') chat.description = req.body.description.trim().slice(0, 200);
  if (typeof req.body.onlyAdminsCanSend === 'boolean') chat.onlyAdminsCanSend = req.body.onlyAdminsCanSend;
  if (req.body.addMemberId && d.users.some(u => u.id === req.body.addMemberId)) {
    if (!chat.participants.includes(req.body.addMemberId)) {
      chat.participants.push(req.body.addMemberId);
    }
  }
  if (req.body.removeMemberId) {
    chat.participants = chat.participants.filter(id => id !== req.body.removeMemberId);
    chat.admins = (chat.admins || []).filter(id => id !== req.body.removeMemberId);
    emitToUser(req.body.removeMemberId, 'chat:removed', { chatId: chat.id });
  }
  chat.updatedAt = Date.now();
  saveDB();
  chat.participants.forEach(pid => emitToUser(pid, 'chat:updated', buildChatPayload(chat, pid)));
  res.json({ chat: buildChatPayload(chat, req.user.id) });
});

app.post('/api/chats/:chatId/toggle', requireAuth, (req, res) => {
  const { action } = req.body; // pin | archive | mute
  const chatId = req.params.chatId;
  const map = { pin: 'pinnedChats', archive: 'archivedChats', mute: 'mutedChats' };
  const field = map[action];
  if (!field) return res.status(400).json({ error: 'إجراء غير صحيح.' });
  req.user[field] = req.user[field] || [];
  const idx = req.user[field].indexOf(chatId);
  if (idx === -1) req.user[field].push(chatId);
  else req.user[field].splice(idx, 1);
  saveDB();
  res.json({ active: idx === -1, [field]: req.user[field] });
});

// ============================================================
// MESSAGES ROUTES
// ============================================================
app.get('/api/chats/:chatId/messages', requireAuth, (req, res) => {
  const d = getDB();
  const chat = d.chats.find(c => c.id === req.params.chatId);
  if (!chat || (!chat.participants.includes(req.user.id) && !req.user.isAdmin)) {
    return res.status(403).json({ error: 'غير مسموح بعرض هذه المحادثة.' });
  }
  const msgs = d.messages
    .filter(m => m.chatId === chat.id && !(m.deletedFor || []).includes(req.user.id))
    .sort((a, b) => a.createdAt - b.createdAt);

  // Mark as read automatically if viewer is participant
  if (chat.participants.includes(req.user.id)) {
    let changed = false;
    const readIds = [];
    msgs.forEach(m => {
      if (m.senderId !== req.user.id) {
        m.deliveredTo = m.deliveredTo || [];
        if (!m.deliveredTo.includes(req.user.id)) {
          m.deliveredTo.push(req.user.id);
          changed = true;
        }
        const canSendReceipt =
          d.settings.forceReadReceipts || (req.user.privacy?.readReceipts !== false);
        m.readBy = m.readBy || [];
        if (canSendReceipt && !m.readBy.includes(req.user.id)) {
          m.readBy.push(req.user.id);
          readIds.push(m.id);
          changed = true;
        }
      }
    });
    if (changed) {
      saveDB();
      emitToChat(chat, 'messages:read', { chatId: chat.id, readerId: req.user.id, messageIds: readIds });
    }
  }

  res.json({ messages: msgs });
});

app.post('/api/chats/:chatId/messages', requireAuth, (req, res) => {
  const d = getDB();
  const chat = d.chats.find(c => c.id === req.params.chatId);
  if (!chat || !chat.participants.includes(req.user.id)) {
    return res.status(403).json({ error: 'غير مسموح بالإرسال في هذه المحادثة.' });
  }

  if (chat.type === 'group' && chat.onlyAdminsCanSend && !(chat.admins || []).includes(req.user.id) && !req.user.isAdmin) {
    return res.status(403).json({ error: 'فقط مشرفو المجموعة يمكنهم إرسال الرسائل حالياً.' });
  }

  if (chat.type === 'direct') {
    const otherId = chat.participants.find(p => p !== req.user.id);
    const other = d.users.find(u => u.id === otherId);
    if (other && (other.blockedUsers || []).includes(req.user.id)) {
      return res.status(403).json({ error: 'لا يمكنك إرسال رسالة إلى هذا المستخدم.' });
    }
    if ((req.user.blockedUsers || []).includes(otherId)) {
      return res.status(403).json({ error: 'لقد قمت بحظر هذا المستخدم. قم بإلغاء الحظر أولاً.' });
    }
  }

  // Slow mode check
  const slowSec = Number(d.settings.slowModeSeconds || 0);
  if (slowSec > 0 && !req.user.isAdmin) {
    const lastTs = lastMsgTimestamps.get(req.user.id) || 0;
    const elapsed = (Date.now() - lastTs) / 1000;
    if (elapsed < slowSec) {
      return res.status(429).json({ error: `الوضع البطيء مفعّل: انتظر ${Math.ceil(slowSec - elapsed)} ثانية.` });
    }
  }

  const type = req.body.type || 'text';
  let text = String(req.body.text || '').trim();
  const maxLen = Number(d.settings.maxMessageLength || 2000);
  if (text.length > maxLen) {
    return res.status(400).json({ error: `الحد الأقصى للرسالة هو ${maxLen} حرف.` });
  }
  text = applyBadWordsFilter(text);

  if (type === 'text' && !text) {
    return res.status(400).json({ error: 'الرسالة لا يمكن أن تكون فارغة.' });
  }

  const msg = {
    id: uid('msg'),
    chatId: chat.id,
    senderId: req.user.id,
    type, // text, image, video, audio, file, location, poll, contact
    text,
    mediaUrl: req.body.mediaUrl || null,
    mediaName: req.body.mediaName || null,
    audioDuration: req.body.audioDuration || null,
    location: req.body.location || null,
    poll: req.body.poll || null,
    contact: req.body.contact || null,
    replyTo: req.body.replyTo || null,
    forwarded: !!req.body.forwarded,
    reactions: {},
    readBy: [req.user.id],
    deliveredTo: chat.participants.filter(pid => pid === req.user.id || isUserOnline(pid)),
    deletedFor: [],
    deletedForEveryone: false,
    edited: false,
    createdAt: Date.now(),
  };

  d.messages.push(msg);
  chat.lastMessageId = msg.id;
  chat.updatedAt = msg.createdAt;
  lastMsgTimestamps.set(req.user.id, Date.now());
  saveDB();

  emitToChat(chat, 'message:new', msg);
  chat.participants.forEach(pid => {
    emitToUser(pid, 'chat:updated', buildChatPayload(chat, pid));
  });

  // Smart realistic auto-reply for the Official Dinki account so chats feel alive
  if (chat.type === 'direct') {
    const otherId = chat.participants.find(p => p !== req.user.id);
    const other = d.users.find(u => u.id === otherId);
    if (other && other.username === 'dinki') {
      setTimeout(() => {
        const reply = {
          id: uid('msg'),
          chatId: chat.id,
          senderId: other.id,
          type: 'text',
          text: `شكراً لتواصلك مع فريق Dinki Chat الرسمي 💚 تم استلام رسالتك بنجاح. جميع الحقوق محفوظة © ${d.settings.ownerName}.`,
          mediaUrl: null,
          mediaName: null,
          replyTo: msg.id,
          reactions: {},
          readBy: [other.id],
          deliveredTo: [other.id, req.user.id],
          deletedFor: [],
          deletedForEveryone: false,
          edited: false,
          createdAt: Date.now(),
        };
        d.messages.push(reply);
        chat.lastMessageId = reply.id;
        chat.updatedAt = reply.createdAt;
        saveDB();
        emitToChat(chat, 'message:new', reply);
        emitToUser(req.user.id, 'chat:updated', buildChatPayload(chat, req.user.id));
      }, 1100);
    }
  }

  res.status(201).json({ message: msg });
});

app.patch('/api/messages/:id', requireAuth, (req, res) => {
  const d = getDB();
  const msg = d.messages.find(m => m.id === req.params.id);
  if (!msg) return res.status(404).json({ error: 'الرسالة غير موجودة.' });
  if (msg.senderId !== req.user.id && !req.user.isAdmin) {
    return res.status(403).json({ error: 'لا يمكنك تعديل رسالة شخص آخر.' });
  }
  const text = applyBadWordsFilter(String(req.body.text || '').trim());
  if (!text) return res.status(400).json({ error: 'النص فارغ.' });
  msg.text = text;
  msg.edited = true;
  msg.editedAt = Date.now();
  saveDB();
  const chat = d.chats.find(c => c.id === msg.chatId);
  emitToChat(chat, 'message:updated', msg);
  res.json({ message: msg });
});

app.delete('/api/messages/:id', requireAuth, (req, res) => {
  const d = getDB();
  const msg = d.messages.find(m => m.id === req.params.id);
  if (!msg) return res.status(404).json({ error: 'الرسالة غير موجودة.' });
  const scope = req.query.scope === 'everyone' ? 'everyone' : 'me';
  const chat = d.chats.find(c => c.id === msg.chatId);

  if (scope === 'everyone' && (msg.senderId === req.user.id || req.user.isAdmin)) {
    msg.deletedForEveryone = true;
    msg.text = '';
    msg.mediaUrl = null;
    msg.poll = null;
    saveDB();
    emitToChat(chat, 'message:updated', msg);
  } else {
    msg.deletedFor = msg.deletedFor || [];
    if (!msg.deletedFor.includes(req.user.id)) msg.deletedFor.push(req.user.id);
    saveDB();
    emitToUser(req.user.id, 'message:deleted', { id: msg.id, chatId: msg.chatId });
  }
  res.json({ ok: true });
});

app.post('/api/messages/:id/react', requireAuth, (req, res) => {
  const d = getDB();
  const msg = d.messages.find(m => m.id === req.params.id);
  if (!msg) return res.status(404).json({ error: 'الرسالة غير موجودة.' });
  const emoji = String(req.body.emoji || '');
  msg.reactions = msg.reactions || {};
  if (!emoji || msg.reactions[req.user.id] === emoji) {
    delete msg.reactions[req.user.id];
  } else {
    msg.reactions[req.user.id] = emoji;
  }
  saveDB();
  const chat = d.chats.find(c => c.id === msg.chatId);
  emitToChat(chat, 'message:updated', msg);
  res.json({ message: msg });
});

app.post('/api/messages/:id/star', requireAuth, (req, res) => {
  req.user.starredMessages = req.user.starredMessages || [];
  const idx = req.user.starredMessages.indexOf(req.params.id);
  if (idx === -1) req.user.starredMessages.push(req.params.id);
  else req.user.starredMessages.splice(idx, 1);
  saveDB();
  res.json({ starred: idx === -1, starredMessages: req.user.starredMessages });
});

app.post('/api/messages/:id/vote', requireAuth, (req, res) => {
  const d = getDB();
  const msg = d.messages.find(m => m.id === req.params.id && m.type === 'poll');
  if (!msg || !msg.poll) return res.status(404).json({ error: 'الاستطلاع غير موجود.' });
  const optId = req.body.optionId;
  msg.poll.options.forEach(o => {
    o.votes = (o.votes || []).filter(v => v !== req.user.id);
    if (o.id === optId) o.votes.push(req.user.id);
  });
  saveDB();
  const chat = d.chats.find(c => c.id === msg.chatId);
  emitToChat(chat, 'message:updated', msg);
  res.json({ message: msg });
});

app.get('/api/messages/starred', requireAuth, (req, res) => {
  const d = getDB();
  const ids = new Set(req.user.starredMessages || []);
  const msgs = d.messages.filter(m => ids.has(m.id) && !m.deletedForEveryone);
  res.json({ messages: msgs });
});

// ============================================================
// STATUSES / STORIES ROUTES
// ============================================================
app.get('/api/statuses', requireAuth, (_req, res) => {
  const d = getDB();
  const now = Date.now();
  const active = d.statuses
    .filter(s => !s.expiresAt || s.expiresAt > now)
    .map(s => ({
      ...s,
      user: sanitizeUser(d.users.find(u => u.id === s.userId)),
    }))
    .filter(s => s.user)
    .sort((a, b) => b.createdAt - a.createdAt);
  res.json({ statuses: active });
});

app.post('/api/statuses', requireAuth, (req, res) => {
  const d = getDB();
  if (!d.settings.statusesEnabled && !req.user.isAdmin) {
    return res.status(403).json({ error: 'ميزة الحالات معطلة حالياً من قبل الإدارة.' });
  }
  const st = {
    id: uid('st'),
    userId: req.user.id,
    type: req.body.type === 'image' ? 'image' : 'text',
    text: String(req.body.text || '').trim().slice(0, 300),
    bgColor: req.body.bgColor || '#008069',
    mediaUrl: req.body.mediaUrl || null,
    viewers: [],
    createdAt: Date.now(),
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  };
  if (st.type === 'text' && !st.text) {
    return res.status(400).json({ error: 'يرجى كتابة نص الحالة.' });
  }
  d.statuses.unshift(st);
  saveDB();
  const payload = { ...st, user: sanitizeUser(req.user) };
  io.emit('status:new', payload);
  res.status(201).json({ status: payload });
});

app.post('/api/statuses/:id/view', requireAuth, (req, res) => {
  const st = getDB().statuses.find(s => s.id === req.params.id);
  if (!st) return res.status(404).json({ error: 'الحالة غير موجودة.' });
  st.viewers = st.viewers || [];
  if (st.userId !== req.user.id && !st.viewers.includes(req.user.id)) {
    st.viewers.push(req.user.id);
    saveDB();
  }
  res.json({ viewersCount: st.viewers.length });
});

app.delete('/api/statuses/:id', requireAuth, (req, res) => {
  const d = getDB();
  const idx = d.statuses.findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'الحالة غير موجودة.' });
  if (d.statuses[idx].userId !== req.user.id && !req.user.isAdmin) {
    return res.status(403).json({ error: 'غير مسموح بحذف هذه الحالة.' });
  }
  d.statuses.splice(idx, 1);
  saveDB();
  io.emit('status:deleted', { id: req.params.id });
  res.json({ ok: true });
});

// ============================================================
// CALL HISTORY ROUTES
// ============================================================
app.get('/api/calls', requireAuth, (req, res) => {
  const d = getDB();
  const list = d.calls
    .filter(c => c.callerId === req.user.id || c.calleeId === req.user.id)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 60)
    .map(c => ({
      ...c,
      caller: sanitizeUser(d.users.find(u => u.id === c.callerId)),
      callee: sanitizeUser(d.users.find(u => u.id === c.calleeId)),
    }));
  res.json({ calls: list });
});

app.post('/api/calls/log', requireAuth, (req, res) => {
  const d = getDB();
  const { calleeId, type, status, duration } = req.body;
  const entry = {
    id: uid('call'),
    callerId: req.user.id,
    calleeId,
    type: type === 'video' ? 'video' : 'audio',
    status: ['answered', 'missed', 'declined'].includes(status) ? status : 'answered',
    duration: Number(duration || 0),
    createdAt: Date.now(),
  };
  d.calls.unshift(entry);
  saveDB();
  const enriched = {
    ...entry,
    caller: sanitizeUser(d.users.find(u => u.id === entry.callerId)),
    callee: sanitizeUser(d.users.find(u => u.id === entry.calleeId)),
  };
  emitToUser(req.user.id, 'call:logged', enriched);
  if (calleeId) emitToUser(calleeId, 'call:logged', enriched);
  res.status(201).json({ call: enriched });
});

// ============================================================
// ADMIN / MANAGER DASHBOARD ROUTES (لوحة المدير الكاملة)
// ============================================================
app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const d = getDB();
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const todayStart = now - day;

  // 7-day messages series
  const msgSeries = [];
  for (let i = 6; i >= 0; i--) {
    const start = now - (i + 1) * day;
    const end = now - i * day;
    const dt = new Date(end);
    const label = `${dt.getDate()}/${dt.getMonth() + 1}`;
    const count = d.messages.filter(m => m.createdAt >= start && m.createdAt < end).length;
    msgSeries.push({ label, count });
  }

  res.json({
    stats: {
      totalUsers: d.users.length,
      onlineUsers: Math.max(1, onlineSockets.size),
      verifiedUsers: d.users.filter(u => u.isVerified).length,
      bannedUsers: d.users.filter(u => u.isBanned).length,
      adminUsers: d.users.filter(u => u.isAdmin).length,
      totalMessages: d.messages.length,
      messagesToday: d.messages.filter(m => m.createdAt >= todayStart).length,
      totalChats: d.chats.length,
      totalGroups: d.chats.filter(c => c.type === 'group').length,
      totalStatuses: d.statuses.filter(s => !s.expiresAt || s.expiresAt > now).length,
      totalCalls: d.calls.length,
      activeCallsCount: activeCalls.size,
      pendingReports: d.reports.filter(r => r.status === 'pending').length,
    },
    msgSeries,
    settings: d.settings,
    activeCalls: Array.from(activeCalls.values()).map(c => ({
      ...c,
      caller: sanitizeUser(d.users.find(u => u.id === c.callerId)),
      callee: sanitizeUser(d.users.find(u => u.id === c.calleeId)),
    })),
    recentAudit: d.auditLogs.slice(0, 25).map(l => ({
      ...l,
      adminName: d.users.find(u => u.id === l.adminId)?.name || 'مدير',
    })),
  });
});

app.get('/api/admin/users', requireAdmin, (req, res) => {
  const d = getDB();
  const q = String(req.query.q || '').trim().toLowerCase();
  const filter = String(req.query.filter || 'all');

  let list = d.users.slice();
  if (filter === 'verified') list = list.filter(u => u.isVerified);
  if (filter === 'banned') list = list.filter(u => u.isBanned);
  if (filter === 'admins') list = list.filter(u => u.isAdmin);
  if (filter === 'online') list = list.filter(u => isUserOnline(u.id) || u.username === 'dinki');
  if (q) {
    list = list.filter(
      u =>
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q)
    );
  }

  res.json({
    users: list.map(u => ({
      ...sanitizeUser(u, true),
      online: u.username === 'dinki' ? true : isUserOnline(u.id),
      messageCount: d.messages.filter(m => m.senderId === u.id).length,
    })),
  });
});

app.post('/api/admin/users', requireAdmin, (req, res) => {
  const d = getDB();
  const name = String(req.body.name || '').trim();
  const username = String(req.body.username || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
  const password = String(req.body.password || '123456');
  const phone = String(req.body.phone || `+20 10${Math.floor(10000000 + Math.random() * 89999999)}`);
  if (!name || !username) {
    return res.status(400).json({ error: 'الاسم واسم المستخدم مطلوبان.' });
  }
  if (d.users.some(u => u.username.toLowerCase() === username)) {
    return res.status(409).json({ error: 'اسم المستخدم موجود بالفعل.' });
  }
  const user = {
    id: uid('usr'),
    username,
    phone,
    name,
    about: String(req.body.about || 'عضو في Dinki Chat'),
    passwordHash: hashPassword(password),
    avatar: '',
    avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    isAdmin: !!req.body.isAdmin,
    isSuperAdmin: false,
    isVerified: !!req.body.isVerified,
    verifiedBadge: ['blue', 'green', 'gold'].includes(req.body.verifiedBadge) ? req.body.verifiedBadge : 'blue',
    isBanned: false,
    banReason: '',
    bannedAt: null,
    banExpiresAt: null,
    online: false,
    lastSeen: Date.now(),
    privacy: { lastSeen: 'everyone', readReceipts: true, about: 'everyone' },
    createdAt: Date.now(),
    pinnedChats: [],
    archivedChats: [],
    mutedChats: [],
    blockedUsers: [],
    starredMessages: [],
    roleLabel: req.body.isAdmin ? 'مدير' : 'عضو',
  };
  d.users.push(user);
  const officialGroup = d.chats.find(c => c.id === 'chat_group_dinki_family');
  if (officialGroup && !officialGroup.participants.includes(user.id)) officialGroup.participants.push(user.id);
  addAuditLog(req.user.id, 'CREATE_USER', `${user.name} (@${user.username})`, `إنشاء حساب جديد ${user.isVerified ? '(موثق)' : ''}`);
  saveDB();
  io.emit('user:joined', sanitizeUser(user));
  res.status(201).json({ user: sanitizeUser(user, true) });
});

app.post('/api/admin/users/:id/verify', requireAdmin, (req, res) => {
  const user = getDB().users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'المستخدم غير موجود.' });
  const isVerified = typeof req.body.isVerified === 'boolean' ? req.body.isVerified : !user.isVerified;
  const badge = ['blue', 'green', 'gold'].includes(req.body.verifiedBadge)
    ? req.body.verifiedBadge
    : user.verifiedBadge || 'blue';
  user.isVerified = isVerified;
  user.verifiedBadge = badge;
  saveDB();
  addAuditLog(
    req.user.id,
    isVerified ? 'VERIFY_USER' : 'UNVERIFY_USER',
    `${user.name} (@${user.username})`,
    isVerified ? `توثيق الحساب بالشارة (${badge})` : 'إلغاء توثيق الحساب'
  );
  io.emit('user:updated', sanitizeUser(user));
  emitToUser(user.id, 'me:updated', sanitizeUser(user, true));
  res.json({ user: sanitizeUser(user, true) });
});

app.post('/api/admin/users/:id/ban', requireAdmin, (req, res) => {
  const user = getDB().users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'المستخدم غير موجود.' });
  if (user.isSuperAdmin && !req.user.isSuperAdmin) {
    return res.status(403).json({ error: 'لا يمكن حظر المؤسس والمدير العام.' });
  }
  if (user.id === req.user.id) {
    return res.status(400).json({ error: 'لا يمكنك حظر حسابك الخاص.' });
  }

  const isBanned = typeof req.body.isBanned === 'boolean' ? req.body.isBanned : !user.isBanned;
  user.isBanned = isBanned;
  user.banReason = isBanned ? String(req.body.reason || 'مخالفة شروط الاستخدام — حظر نهائي من الإدارة').slice(0, 200) : '';
  user.bannedAt = isBanned ? Date.now() : null;
  const hours = Number(req.body.durationHours || 0);
  user.banExpiresAt = isBanned && hours > 0 ? Date.now() + hours * 3600 * 1000 : null;
  saveDB();

  addAuditLog(
    req.user.id,
    isBanned ? 'BAN_USER' : 'UNBAN_USER',
    `${user.name} (@${user.username})`,
    isBanned ? `حظر ${hours > 0 ? `لمدة ${hours} ساعة` : 'نهائي'} — ${user.banReason}` : 'رفع الحظر عن الحساب'
  );

  io.emit('user:updated', sanitizeUser(user));
  if (isBanned) {
    // Force disconnect banned user immediately
    emitToUser(user.id, 'account:banned', {
      reason: user.banReason,
      expiresAt: user.banExpiresAt,
    });
    for (const sid of getUserSockets(user.id)) {
      const sock = io.sockets.sockets.get(sid);
      if (sock) sock.disconnect(true);
    }
  }
  res.json({ user: sanitizeUser(user, true) });
});

app.post('/api/admin/users/:id/role', requireAdmin, (req, res) => {
  const user = getDB().users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'المستخدم غير موجود.' });
  if (user.isSuperAdmin) return res.status(403).json({ error: 'لا يمكن تغيير صلاحية المؤسس.' });
  user.isAdmin = typeof req.body.isAdmin === 'boolean' ? req.body.isAdmin : !user.isAdmin;
  user.roleLabel = req.body.roleLabel || (user.isAdmin ? 'مدير' : 'عضو');
  saveDB();
  addAuditLog(
    req.user.id,
    user.isAdmin ? 'PROMOTE_ADMIN' : 'DEMOTE_ADMIN',
    `${user.name} (@${user.username})`,
    user.isAdmin ? 'منح صلاحيات المدير' : 'سحب صلاحيات المدير'
  );
  io.emit('user:updated', sanitizeUser(user));
  emitToUser(user.id, 'me:updated', sanitizeUser(user, true));
  res.json({ user: sanitizeUser(user, true) });
});

app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
  const user = getDB().users.find(u => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'المستخدم غير موجود.' });
  if (typeof req.body.name === 'string' && req.body.name.trim()) user.name = req.body.name.trim().slice(0, 40);
  if (typeof req.body.about === 'string') user.about = req.body.about.trim().slice(0, 140);
  if (typeof req.body.phone === 'string' && req.body.phone.trim()) user.phone = req.body.phone.trim();
  if (typeof req.body.roleLabel === 'string') user.roleLabel = req.body.roleLabel.trim().slice(0, 30);
  if (typeof req.body.newPassword === 'string' && req.body.newPassword.length >= 4) {
    user.passwordHash = hashPassword(req.body.newPassword);
  }
  saveDB();
  addAuditLog(req.user.id, 'EDIT_USER', `${user.name} (@${user.username})`, 'تعديل بيانات المستخدم من لوحة المدير');
  io.emit('user:updated', sanitizeUser(user));
  emitToUser(user.id, 'me:updated', sanitizeUser(user, true));
  res.json({ user: sanitizeUser(user, true) });
});

app.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
  const d = getDB();
  const idx = d.users.findIndex(u => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'المستخدم غير موجود.' });
  const target = d.users[idx];
  if (target.isSuperAdmin || target.username === 'dinki') {
    return res.status(403).json({ error: 'لا يمكن حذف الحساب الرسمي أو حساب المؤسس.' });
  }
  emitToUser(target.id, 'account:banned', { reason: 'تم حذف حسابك من قبل الإدارة.' });
  d.users.splice(idx, 1);
  d.chats.forEach(c => {
    c.participants = c.participants.filter(pid => pid !== target.id);
  });
  d.chats = d.chats.filter(c => c.type === 'group' || c.participants.length >= 2);
  addAuditLog(req.user.id, 'DELETE_USER', `${target.name} (@${target.username})`, 'حذف الحساب نهائياً');
  saveDB();
  io.emit('user:deleted', { id: target.id });
  res.json({ ok: true });
});

app.patch('/api/admin/settings', requireAdmin, (req, res) => {
  const d = getDB();
  const allowed = [
    'appName', 'appSubtitle', 'copyrightText', 'ownerName', 'theme', 'wallpaper',
    'fontScale', 'registrationOpen', 'maintenanceMode', 'maintenanceMessage',
    'callsEnabled', 'statusesEnabled', 'uploadsEnabled', 'groupsEnabled',
    'maxMessageLength', 'slowModeSeconds', 'requireVerificationForGroups',
    'forceReadReceipts', 'welcomeMessage',
  ];
  for (const k of allowed) {
    if (req.body[k] !== undefined) d.settings[k] = req.body[k];
  }
  if (req.body.customColors && typeof req.body.customColors === 'object') {
    d.settings.customColors = { ...d.settings.customColors, ...req.body.customColors };
  }
  if (Array.isArray(req.body.bannedWords)) {
    d.settings.bannedWords = req.body.bannedWords.map(w => String(w).trim()).filter(Boolean);
  }
  saveDB();
  addAuditLog(req.user.id, 'UPDATE_SETTINGS', 'إعدادات التطبيق والثيم', `تحديث الإعدادات (الثيم: ${d.settings.theme})`);
  io.emit('settings:updated', publicSettings());
  res.json({ settings: d.settings });
});

app.post('/api/admin/announcement', requireAdmin, (req, res) => {
  const d = getDB();
  const active = !!req.body.active;
  const text = String(req.body.text || '').trim().slice(0, 300);
  const type = ['info', 'success', 'warning'].includes(req.body.type) ? req.body.type : 'info';
  d.settings.announcement = { active, text, type, updatedAt: Date.now() };
  saveDB();
  addAuditLog(req.user.id, 'ANNOUNCEMENT', active ? 'نشر إعلان' : 'إخفاء إعلان', text || '—');
  io.emit('settings:updated', publicSettings());
  res.json({ announcement: d.settings.announcement });
});

app.post('/api/admin/broadcast', requireAdmin, (req, res) => {
  const d = getDB();
  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'نص الرسالة الجماعية مطلوب.' });
  const official = d.users.find(u => u.username === 'dinki') || req.user;

  let count = 0;
  d.users.forEach(u => {
    if (u.id === official.id) return;
    const chat = getOrCreateDirectChat(official.id, u.id);
    const msg = {
      id: uid('msg'),
      chatId: chat.id,
      senderId: official.id,
      type: 'text',
      text: `📢 إعلان رسمي من إدارة Dinki Chat:\n${text}`,
      reactions: {},
      readBy: [official.id],
      deliveredTo: isUserOnline(u.id) ? [official.id, u.id] : [official.id],
      deletedFor: [],
      deletedForEveryone: false,
      edited: false,
      createdAt: Date.now(),
    };
    d.messages.push(msg);
    chat.lastMessageId = msg.id;
    chat.updatedAt = msg.createdAt;
    emitToUser(u.id, 'message:new', msg);
    emitToUser(u.id, 'chat:updated', buildChatPayload(chat, u.id));
    count++;
  });
  saveDB();
  addAuditLog(req.user.id, 'BROADCAST', `${count} مستخدم`, text.slice(0, 120));
  res.json({ ok: true, sentTo: count });
});

app.get('/api/admin/reports', requireAdmin, (_req, res) => {
  const d = getDB();
  res.json({
    reports: d.reports.map(r => ({
      ...r,
      reporter: sanitizeUser(d.users.find(u => u.id === r.reporterId)),
      reported: sanitizeUser(d.users.find(u => u.id === r.reportedUserId)),
    })),
  });
});

app.patch('/api/admin/reports/:id', requireAdmin, (req, res) => {
  const rep = getDB().reports.find(r => r.id === req.params.id);
  if (!rep) return res.status(404).json({ error: 'البلاغ غير موجود.' });
  rep.status = ['resolved', 'dismissed', 'pending'].includes(req.body.status) ? req.body.status : 'resolved';
  saveDB();
  addAuditLog(req.user.id, 'REPORT_ACTION', rep.id, `تحديث حالة البلاغ إلى: ${rep.status}`);
  res.json({ report: rep });
});

app.get('/api/admin/messages', requireAdmin, (req, res) => {
  const d = getDB();
  const q = String(req.query.q || '').trim().toLowerCase();
  let msgs = d.messages.filter(m => !m.deletedForEveryone).slice().sort((a, b) => b.createdAt - a.createdAt);
  if (q) msgs = msgs.filter(m => (m.text || '').toLowerCase().includes(q));
  res.json({
    messages: msgs.slice(0, 80).map(m => ({
      ...m,
      sender: sanitizeUser(d.users.find(u => u.id === m.senderId)),
      chatName: (() => {
        const c = d.chats.find(x => x.id === m.chatId);
        if (!c) return 'محادثة';
        return c.type === 'group' ? c.name : 'محادثة خاصة';
      })(),
    })),
  });
});

app.delete('/api/admin/messages/:id', requireAdmin, (req, res) => {
  const d = getDB();
  const msg = d.messages.find(m => m.id === req.params.id);
  if (!msg) return res.status(404).json({ error: 'الرسالة غير موجودة.' });
  msg.deletedForEveryone = true;
  msg.text = '';
  msg.mediaUrl = null;
  saveDB();
  const chat = d.chats.find(c => c.id === msg.chatId);
  emitToChat(chat, 'message:updated', msg);
  addAuditLog(req.user.id, 'DELETE_MESSAGE', msg.id, 'حذف رسالة مخالفة من الرقابة');
  res.json({ ok: true });
});

app.post('/api/admin/calls/:callId/end', requireAdmin, (req, res) => {
  const call = activeCalls.get(req.params.callId);
  if (!call) return res.status(404).json({ error: 'المكالمة غير نشطة.' });
  activeCalls.delete(call.id);
  emitToUser(call.callerId, 'call:ended', { callId: call.id, byAdmin: true });
  emitToUser(call.calleeId, 'call:ended', { callId: call.id, byAdmin: true });
  addAuditLog(req.user.id, 'END_CALL', call.id, 'إنهاء مكالمة نشطة من لوحة المدير');
  res.json({ ok: true });
});

app.get('/api/admin/backup', requireAdmin, (_req, res) => {
  saveDBSync();
  const d = getDB();
  const exportData = {
    exportedAt: new Date().toISOString(),
    app: 'Dinki Chat',
    owner: 'عبدالرحمن سعد',
    settings: d.settings,
    users: d.users.map(u => sanitizeUser(u, true)),
    chats: d.chats,
    messages: d.messages,
    statuses: d.statuses,
    calls: d.calls,
    reports: d.reports,
    auditLogs: d.auditLogs,
  };
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', 'attachment; filename="dinki-chat-backup.json"');
  res.send(JSON.stringify(exportData, null, 2));
});

app.get('/api/admin/audit', requireAdmin, (_req, res) => {
  const d = getDB();
  res.json({
    logs: d.auditLogs.map(l => ({
      ...l,
      adminName: d.users.find(u => u.id === l.adminId)?.name || 'مدير',
    })),
  });
});

// ============================================================
// SOCKET.IO — REALTIME MESSAGING, PRESENCE & WEBRTC CALLS
// ============================================================
io.use((socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.query?.token;
  const payload = verifyToken(token);
  if (!payload || !payload.uid) return next(new Error('AUTH_REQUIRED'));
  const user = getDB().users.find(u => u.id === payload.uid);
  if (!user) return next(new Error('USER_NOT_FOUND'));
  checkBanExpiry(user);
  if (user.isBanned) return next(new Error('USER_BANNED'));
  socket.userId = user.id;
  next();
});

io.on('connection', (socket) => {
  const userId = socket.userId;
  const d = getDB();
  const user = d.users.find(u => u.id === userId);
  if (!user) return socket.disconnect(true);

  if (!onlineSockets.has(userId)) onlineSockets.set(userId, new Set());
  onlineSockets.get(userId).add(socket.id);
  user.online = true;
  user.lastSeen = Date.now();
  saveDB();

  io.emit('presence:update', { userId, online: true, lastSeen: user.lastSeen });

  socket.on('typing', ({ chatId, mode }) => {
    const chat = d.chats.find(c => c.id === chatId);
    if (!chat || !chat.participants.includes(userId)) return;
    chat.participants.forEach(pid => {
      if (pid !== userId) {
        emitToUser(pid, 'typing', { chatId, userId, name: user.name, mode: mode || 'typing' });
      }
    });
  });

  socket.on('typing:stop', ({ chatId }) => {
    const chat = d.chats.find(c => c.id === chatId);
    if (!chat) return;
    chat.participants.forEach(pid => {
      if (pid !== userId) emitToUser(pid, 'typing:stop', { chatId, userId });
    });
  });

  // WebRTC Call Signaling
  socket.on('call:invite', ({ toUserId, type, offer }) => {
    if (!d.settings.callsEnabled && !user.isAdmin) {
      return socket.emit('call:error', { message: 'المكالمات معطلة مؤقتاً من قبل الإدارة.' });
    }
    const callId = uid('call');
    const callee = d.users.find(u => u.id === toUserId);
    if (!callee) return socket.emit('call:error', { message: 'المستخدم غير موجود.' });

    activeCalls.set(callId, {
      id: callId,
      callerId: userId,
      calleeId: toUserId,
      type: type === 'video' ? 'video' : 'audio',
      startedAt: Date.now(),
      status: 'ringing',
    });

    const calleeOnline = isUserOnline(toUserId);
    socket.emit('call:ringing', {
      callId,
      toUser: sanitizeUser(callee),
      calleeOnline,
      type: type === 'video' ? 'video' : 'audio',
    });

    if (calleeOnline) {
      emitToUser(toUserId, 'call:incoming', {
        callId,
        fromUser: sanitizeUser(user),
        type: type === 'video' ? 'video' : 'audio',
        offer: offer || null,
      });
    }
  });

  socket.on('call:answer', ({ callId, answer }) => {
    const call = activeCalls.get(callId);
    if (!call) return;
    call.status = 'connected';
    call.answeredAt = Date.now();
    emitToUser(call.callerId, 'call:answered', { callId, answer: answer || null });
  });

  socket.on('call:ice', ({ callId, toUserId, candidate }) => {
    emitToUser(toUserId, 'call:ice', { callId, fromUserId: userId, candidate });
  });

  socket.on('call:decline', ({ callId }) => {
    const call = activeCalls.get(callId);
    if (!call) return;
    activeCalls.delete(callId);
    const entry = {
      id: call.id,
      callerId: call.callerId,
      calleeId: call.calleeId,
      type: call.type,
      status: 'declined',
      duration: 0,
      createdAt: Date.now(),
    };
    d.calls.unshift(entry);
    saveDB();
    emitToUser(call.callerId, 'call:declined', { callId });
  });

  socket.on('call:end', ({ callId, duration }) => {
    const call = activeCalls.get(callId);
    if (call) {
      activeCalls.delete(callId);
      const entry = {
        id: call.id,
        callerId: call.callerId,
        calleeId: call.calleeId,
        type: call.type,
        status: call.status === 'connected' || duration > 0 ? 'answered' : 'missed',
        duration: Number(duration || (call.answeredAt ? Math.floor((Date.now() - call.answeredAt) / 1000) : 0)),
        createdAt: Date.now(),
      };
      d.calls.unshift(entry);
      saveDB();
      emitToUser(call.callerId, 'call:ended', { callId });
      emitToUser(call.calleeId, 'call:ended', { callId });
    }
  });

  socket.on('disconnect', () => {
    const set = onlineSockets.get(userId);
    if (set) {
      set.delete(socket.id);
      if (set.size === 0) {
        onlineSockets.delete(userId);
        const u = getDB().users.find(x => x.id === userId);
        if (u) {
          u.online = false;
          u.lastSeen = Date.now();
          saveDB();
        }
        io.emit('presence:update', { userId, online: false, lastSeen: Date.now() });
      }
    }
  });
});

// SPA fallback
app.get('*', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Dinki Chat Server running on http://localhost:${PORT}`);
  console.log(`   Owner: عبدالرحمن سعد | Admin login: admin / admin123`);
});
