'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'dinki_db.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const SECRET_FILE = path.join(DATA_DIR, '.jwt_secret');
let TOKEN_SECRET;
if (process.env.DINKI_SECRET) {
  TOKEN_SECRET = process.env.DINKI_SECRET;
} else if (fs.existsSync(SECRET_FILE)) {
  TOKEN_SECRET = fs.readFileSync(SECRET_FILE, 'utf8').trim();
} else {
  TOKEN_SECRET = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(SECRET_FILE, TOKEN_SECRET, { mode: 0o600 });
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, keyHex] = stored.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify({ ...payload, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

const DEFAULT_SETTINGS = {
  appName: 'Dinki',
  appSubtitle: 'Dinki Chat',
  copyrightText: 'جميع الحقوق محفوظة © 2026 عبدالرحمن سعد',
  ownerName: 'عبدالرحمن سعد',
  theme: 'whatsapp-light', // whatsapp-light, whatsapp-dark, ocean-blue, royal-emerald, sunset-coral, midnight-gold, violet-dusk, custom
  customColors: {
    primary: '#008069',
    primaryDark: '#016B57',
    accent: '#25D366',
    bubbleOut: '#D9FDD3',
    bubbleIn: '#FFFFFF',
    chatBg: '#EFEAE2',
    isDark: false,
  },
  wallpaper: 'doodles-classic', // doodles-classic, doodles-dark, solid, sand, ocean, emerald, midnight, sunset
  fontScale: 1,
  registrationOpen: true,
  maintenanceMode: false,
  maintenanceMessage: 'التطبيق في صيانة قصيرة لتحسين الأداء، سنعود خلال دقائق.',
  callsEnabled: true,
  statusesEnabled: true,
  uploadsEnabled: true,
  groupsEnabled: true,
  maxMessageLength: 2000,
  slowModeSeconds: 0,
  requireVerificationForGroups: false,
  forceReadReceipts: false,
  announcement: {
    active: false,
    text: '',
    type: 'info', // info, success, warning
    updatedAt: null,
  },
  bannedWords: ['سبام_تجريبي'],
  welcomeMessage: 'أهلاً بك في Dinki Chat! 🎉 يسعدنا انضمامك إلينا. التطبيق بالكامل من تطوير وإشراف عبدالرحمن سعد.',
  apkDownloadPath: '/download/dinki-chat.apk',
};

function createSeedDatabase() {
  const now = Date.now();
  const min = 60 * 1000;
  const hr = 60 * min;

  const adminId = 'usr_admin_abdelrahman';
  const botId = 'usr_dinki_official';
  const u1 = 'usr_omar_hassan';
  const u2 = 'usr_sara_ahmed';
  const u3 = 'usr_youssef_ali';
  const u4 = 'usr_mariam_khaled';
  const u5 = 'usr_karim_nabil';

  const users = [
    {
      id: adminId,
      username: 'admin',
      phone: '+20 100 000 0001',
      name: 'عبدالرحمن سعد',
      about: 'مؤسس ومطور Dinki Chat • جميع الحقوق محفوظة © 2026',
      passwordHash: hashPassword('admin123'),
      avatar: '',
      avatarColor: '#008069',
      isAdmin: true,
      isSuperAdmin: true,
      isVerified: true,
      verifiedBadge: 'gold', // blue | green | gold
      isBanned: false,
      banReason: '',
      bannedAt: null,
      banExpiresAt: null,
      online: false,
      lastSeen: now - 2 * min,
      privacy: { lastSeen: 'everyone', readReceipts: true, about: 'everyone' },
      createdAt: now - 60 * 24 * hr,
      pinnedChats: [],
      archivedChats: [],
      mutedChats: [],
      blockedUsers: [],
      starredMessages: [],
      roleLabel: 'المؤسس والمدير العام',
    },
    {
      id: botId,
      username: 'dinki',
      phone: '+20 100 000 0000',
      name: 'Dinki Chat الرسمي',
      about: 'الحساب الرسمي لإشعارات وتحديثات تطبيق Dinki Chat',
      passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
      avatar: '/assets/logo-192.png',
      avatarColor: '#075E54',
      isAdmin: false,
      isSuperAdmin: false,
      isVerified: true,
      verifiedBadge: 'green',
      isBanned: false,
      banReason: '',
      bannedAt: null,
      banExpiresAt: null,
      online: true,
      lastSeen: now,
      privacy: { lastSeen: 'everyone', readReceipts: true, about: 'everyone' },
      createdAt: now - 60 * 24 * hr,
      pinnedChats: [],
      archivedChats: [],
      mutedChats: [],
      blockedUsers: [],
      starredMessages: [],
      roleLabel: 'الحساب الرسمي',
    },
    {
      id: u1,
      username: 'omar',
      phone: '+20 101 234 5678',
      name: 'عمر حسن',
      about: 'متاح للدردشة 💬',
      passwordHash: hashPassword('123456'),
      avatar: '',
      avatarColor: '#1E88E5',
      isAdmin: false,
      isSuperAdmin: false,
      isVerified: true,
      verifiedBadge: 'blue',
      isBanned: false,
      banReason: '',
      bannedAt: null,
      banExpiresAt: null,
      online: true,
      lastSeen: now,
      privacy: { lastSeen: 'everyone', readReceipts: true, about: 'everyone' },
      createdAt: now - 20 * 24 * hr,
      pinnedChats: [],
      archivedChats: [],
      mutedChats: [],
      blockedUsers: [],
      starredMessages: [],
      roleLabel: 'عضو',
    },
    {
      id: u2,
      username: 'sara',
      phone: '+20 102 345 6789',
      name: 'سارة أحمد',
      about: 'الحمد لله دائماً ✨',
      passwordHash: hashPassword('123456'),
      avatar: '',
      avatarColor: '#D81B60',
      isAdmin: false,
      isSuperAdmin: false,
      isVerified: false,
      verifiedBadge: 'blue',
      isBanned: false,
      banReason: '',
      bannedAt: null,
      banExpiresAt: null,
      online: false,
      lastSeen: now - 14 * min,
      privacy: { lastSeen: 'everyone', readReceipts: true, about: 'everyone' },
      createdAt: now - 15 * 24 * hr,
      pinnedChats: [],
      archivedChats: [],
      mutedChats: [],
      blockedUsers: [],
      starredMessages: [],
      roleLabel: 'عضو',
    },
    {
      id: u3,
      username: 'youssef',
      phone: '+20 111 456 7890',
      name: 'يوسف علي',
      about: 'مطور ومصمم 📱',
      passwordHash: hashPassword('123456'),
      avatar: '',
      avatarColor: '#8E24AA',
      isAdmin: false,
      isSuperAdmin: false,
      isVerified: false,
      verifiedBadge: 'blue',
      isBanned: false,
      banReason: '',
      bannedAt: null,
      banExpiresAt: null,
      online: false,
      lastSeen: now - 2 * hr,
      privacy: { lastSeen: 'everyone', readReceipts: true, about: 'everyone' },
      createdAt: now - 10 * 24 * hr,
      pinnedChats: [],
      archivedChats: [],
      mutedChats: [],
      blockedUsers: [],
      starredMessages: [],
      roleLabel: 'عضو',
    },
    {
      id: u4,
      username: 'mariam',
      phone: '+20 122 567 8901',
      name: 'مريم خالد',
      about: 'القهوة والموسيقى ☕',
      passwordHash: hashPassword('123456'),
      avatar: '',
      avatarColor: '#FB8C00',
      isAdmin: false,
      isSuperAdmin: false,
      isVerified: true,
      verifiedBadge: 'blue',
      isBanned: false,
      banReason: '',
      bannedAt: null,
      banExpiresAt: null,
      online: false,
      lastSeen: now - 45 * min,
      privacy: { lastSeen: 'everyone', readReceipts: true, about: 'everyone' },
      createdAt: now - 8 * 24 * hr,
      pinnedChats: [],
      archivedChats: [],
      mutedChats: [],
      blockedUsers: [],
      starredMessages: [],
      roleLabel: 'عضو',
    },
    {
      id: u5,
      username: 'karim',
      phone: '+20 155 678 9012',
      name: 'كريم نبيل',
      about: 'مشغول حالياً',
      passwordHash: hashPassword('123456'),
      avatar: '',
      avatarColor: '#00897B',
      isAdmin: false,
      isSuperAdmin: false,
      isVerified: false,
      verifiedBadge: 'blue',
      isBanned: false,
      banReason: '',
      bannedAt: null,
      banExpiresAt: null,
      online: false,
      lastSeen: now - 5 * hr,
      privacy: { lastSeen: 'everyone', readReceipts: true, about: 'everyone' },
      createdAt: now - 4 * 24 * hr,
      pinnedChats: [],
      archivedChats: [],
      mutedChats: [],
      blockedUsers: [],
      starredMessages: [],
      roleLabel: 'عضو',
    },
  ];

  const cOfficial = 'chat_official_admin';
  const cOmar = 'chat_admin_omar';
  const cSara = 'chat_admin_sara';
  const cGroup = 'chat_group_dinki_family';

  const chats = [
    {
      id: cOfficial,
      type: 'direct',
      participants: [adminId, botId],
      createdAt: now - 20 * 24 * hr,
      updatedAt: now - 5 * min,
      lastMessageId: 'msg_seed_2',
    },
    {
      id: cGroup,
      type: 'group',
      name: 'مجتمع Dinki Chat الرسمي',
      description: 'أهلاً بكم في المجموعة الرسمية لتطبيق Dinki Chat بإشراف عبدالرحمن سعد. جميع الحقوق محفوظة © 2026.',
      avatar: '/assets/logo-192.png',
      avatarColor: '#008069',
      participants: [adminId, botId, u1, u2, u3, u4, u5],
      admins: [adminId],
      createdBy: adminId,
      createdAt: now - 12 * 24 * hr,
      updatedAt: now - 12 * min,
      lastMessageId: 'msg_seed_8',
      onlyAdminsCanSend: false,
    },
    {
      id: cOmar,
      type: 'direct',
      participants: [adminId, u1],
      createdAt: now - 5 * 24 * hr,
      updatedAt: now - 20 * min,
      lastMessageId: 'msg_seed_5',
    },
    {
      id: cSara,
      type: 'direct',
      participants: [adminId, u2],
      createdAt: now - 2 * 24 * hr,
      updatedAt: now - 90 * min,
      lastMessageId: 'msg_seed_10',
    },
  ];

  const messages = [
    {
      id: 'msg_seed_1',
      chatId: cOfficial,
      senderId: botId,
      type: 'text',
      text: 'مرحباً بك يا عبدالرحمن في لوحة Dinki Chat! 🎉 تطبيقك جاهز بالكامل مع المحادثات الفورية، المكالمات، الحالات، ولوحة المدير الكاملة لتوثيق الحسابات وحظر المخالفين وتغيير الثيمات.',
      mediaUrl: null,
      mediaName: null,
      replyTo: null,
      reactions: { [adminId]: '❤️' },
      readBy: [botId, adminId],
      deliveredTo: [botId, adminId],
      deletedFor: [],
      deletedForEveryone: false,
      edited: false,
      createdAt: now - 2 * hr,
    },
    {
      id: 'msg_seed_2',
      chatId: cOfficial,
      senderId: botId,
      type: 'text',
      text: 'يمكنك فتح لوحة المدير في أي وقت من أيقونة الدرع (🛡️) بالأعلى للتحكم الكامل في المستخدمين، التوثيق، الباند، الثيمات، الإعلانات، والرقابة.',
      mediaUrl: null,
      mediaName: null,
      replyTo: null,
      reactions: {},
      readBy: [botId, adminId],
      deliveredTo: [botId, adminId],
      deletedFor: [],
      deletedForEveryone: false,
      edited: false,
      createdAt: now - 5 * min,
    },
    {
      id: 'msg_seed_3',
      chatId: cOmar,
      senderId: u1,
      type: 'text',
      text: 'السلام عليكم يا عبدالرحمن! التطبيق الجديد Dinki شكله تحفة بصراحة 🔥',
      mediaUrl: null,
      mediaName: null,
      replyTo: null,
      reactions: {},
      readBy: [u1, adminId],
      deliveredTo: [u1, adminId],
      deletedFor: [],
      deletedForEveryone: false,
      edited: false,
      createdAt: now - 55 * min,
    },
    {
      id: 'msg_seed_4',
      chatId: cOmar,
      senderId: adminId,
      type: 'text',
      text: 'وعليكم السلام يا عمر! نورت يا غالي، ولسه ضفنا علامات التوثيق والمكالمات كمان 🚀',
      mediaUrl: null,
      mediaName: null,
      replyTo: 'msg_seed_3',
      reactions: { [u1]: '🔥' },
      readBy: [adminId, u1],
      deliveredTo: [adminId, u1],
      deletedFor: [],
      deletedForEveryone: false,
      edited: false,
      createdAt: now - 40 * min,
    },
    {
      id: 'msg_seed_5',
      chatId: cOmar,
      senderId: u1,
      type: 'text',
      text: 'تسلم ايدك بجد، علامة التوثيق ظاهرة جنب اسمي وشكلها رهيب 👏',
      mediaUrl: null,
      mediaName: null,
      replyTo: null,
      reactions: {},
      readBy: [u1],
      deliveredTo: [u1, adminId],
      deletedFor: [],
      deletedForEveryone: false,
      edited: false,
      createdAt: now - 20 * min,
    },
    {
      id: 'msg_seed_6',
      chatId: cGroup,
      senderId: adminId,
      type: 'text',
      text: 'أهلاً بالجميع في مجتمع Dinki Chat الرسمي! 🌟 جميع الحقوق محفوظة © عبدالرحمن سعد.',
      mediaUrl: null,
      mediaName: null,
      replyTo: null,
      reactions: { [u1]: '❤️', [u2]: '👍', [u4]: '🔥' },
      readBy: [adminId, u1, u2, u3, u4],
      deliveredTo: [adminId, u1, u2, u3, u4, u5],
      deletedFor: [],
      deletedForEveryone: false,
      edited: false,
      createdAt: now - 3 * hr,
    },
    {
      id: 'msg_seed_7',
      chatId: cGroup,
      senderId: u4,
      type: 'text',
      text: 'التصميم سلس وسريع جداً وشبه الواتساب بالظبط! بالتوفيق يا عبدالرحمن ✨',
      mediaUrl: null,
      mediaName: null,
      replyTo: null,
      reactions: { [adminId]: '🙏' },
      readBy: [u4, adminId, u1, u2],
      deliveredTo: [u4, adminId, u1, u2, u3, u5],
      deletedFor: [],
      deletedForEveryone: false,
      edited: false,
      createdAt: now - 35 * min,
    },
    {
      id: 'msg_seed_8',
      chatId: cGroup,
      senderId: u2,
      type: 'poll',
      text: 'إيه أكتر ميزة عجبتكم في Dinki Chat؟',
      poll: {
        question: 'إيه أكتر ميزة عجبتكم في Dinki Chat؟',
        options: [
          { id: 'opt_1', text: 'سرعة المحادثات وشكلها الواقعي', votes: [u1, u4] },
          { id: 'opt_2', text: 'علامات التوثيق ولوحة المدير', votes: [adminId, u2] },
          { id: 'opt_3', text: 'المكالمات الصوتية والمرئية', votes: [u3] },
        ],
      },
      mediaUrl: null,
      mediaName: null,
      replyTo: null,
      reactions: {},
      readBy: [u2, u1],
      deliveredTo: [u2, adminId, u1, u3, u4, u5],
      deletedFor: [],
      deletedForEveryone: false,
      edited: false,
      createdAt: now - 12 * min,
    },
    {
      id: 'msg_seed_9',
      chatId: cSara,
      senderId: u2,
      type: 'text',
      text: 'يا عبدالرحمن ممكن توثق حسابي في Dinki؟ 😊',
      mediaUrl: null,
      mediaName: null,
      replyTo: null,
      reactions: {},
      readBy: [u2, adminId],
      deliveredTo: [u2, adminId],
      deletedFor: [],
      deletedForEveryone: false,
      edited: false,
      createdAt: now - 110 * min,
    },
    {
      id: 'msg_seed_10',
      chatId: cSara,
      senderId: adminId,
      type: 'text',
      text: 'أكيد من عيوني، هدخل دلوقتي على لوحة المدير وأوثقهولك فوراً ✅',
      mediaUrl: null,
      mediaName: null,
      replyTo: 'msg_seed_9',
      reactions: { [u2]: '❤️' },
      readBy: [adminId, u2],
      deliveredTo: [adminId, u2],
      deletedFor: [],
      deletedForEveryone: false,
      edited: false,
      createdAt: now - 90 * min,
    },
  ];

  const statuses = [
    {
      id: 'st_seed_1',
      userId: adminId,
      type: 'text',
      text: 'أهلاً بكم في Dinki Chat 🚀\nجميع الحقوق محفوظة © عبدالرحمن سعد',
      bgColor: '#008069',
      mediaUrl: null,
      viewers: [u1, u2, u4],
      createdAt: now - 3 * hr,
      expiresAt: now + 21 * hr,
    },
    {
      id: 'st_seed_2',
      userId: u1,
      type: 'text',
      text: 'أجمل تطبيق محادثة جربته السنة دي 🔥💚',
      bgColor: '#1E3A8A',
      mediaUrl: null,
      viewers: [adminId],
      createdAt: now - 2 * hr,
      expiresAt: now + 22 * hr,
    },
    {
      id: 'st_seed_3',
      userId: u4,
      type: 'text',
      text: 'مساء الخير يا جماعة ☕✨',
      bgColor: '#9D174D',
      mediaUrl: null,
      viewers: [],
      createdAt: now - 45 * min,
      expiresAt: now + 23 * hr,
    },
  ];

  const calls = [
    {
      id: 'call_seed_1',
      callerId: u1,
      calleeId: adminId,
      type: 'video', // audio | video
      status: 'answered', // answered | missed | declined
      duration: 185,
      createdAt: now - 4 * hr,
    },
    {
      id: 'call_seed_2',
      callerId: u2,
      calleeId: adminId,
      type: 'audio',
      status: 'missed',
      duration: 0,
      createdAt: now - 8 * hr,
    },
    {
      id: 'call_seed_3',
      callerId: adminId,
      calleeId: u4,
      type: 'audio',
      status: 'answered',
      duration: 412,
      createdAt: now - 24 * hr,
    },
  ];

  const reports = [
    {
      id: 'rep_seed_1',
      reporterId: u1,
      reportedUserId: u5,
      reason: 'بلاغ تجريبي للمراجعة في لوحة المدير',
      details: 'يمكنك حل هذا البلاغ أو إغلاقه من هنا.',
      status: 'pending', // pending | resolved | dismissed
      createdAt: now - 6 * hr,
    },
  ];

  const auditLogs = [
    {
      id: 'log_seed_1',
      adminId,
      action: 'SYSTEM_INIT',
      target: 'Dinki Chat v1.0.0',
      details: 'تهيئة النظام وقاعدة البيانات الرسمية بواسطة عبدالرحمن سعد',
      createdAt: now - 60 * 24 * hr,
    },
    {
      id: 'log_seed_2',
      adminId,
      action: 'VERIFY_USER',
      target: 'عمر حسن (@omar)',
      details: 'تم توثيق الحساب بالشارة الزرقاء',
      createdAt: now - 5 * 24 * hr,
    },
  ];

  return {
    settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
    users,
    chats,
    messages,
    statuses,
    calls,
    reports,
    auditLogs,
  };
}

let db = null;
let saveTimer = null;

function loadDB() {
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      db = JSON.parse(raw);
      db.settings = { ...DEFAULT_SETTINGS, ...(db.settings || {}) };
      db.settings.customColors = { ...DEFAULT_SETTINGS.customColors, ...(db.settings.customColors || {}) };
      db.settings.announcement = { ...DEFAULT_SETTINGS.announcement, ...(db.settings.announcement || {}) };
      db.users = db.users || [];
      db.chats = db.chats || [];
      db.messages = db.messages || [];
      db.statuses = db.statuses || [];
      db.calls = db.calls || [];
      db.reports = db.reports || [];
      db.auditLogs = db.auditLogs || [];
      return db;
    } catch (err) {
      console.error('Failed to load DB, backing up corrupt file and recreating:', err);
      fs.copyFileSync(DB_PATH, `${DB_PATH}.bak_${Date.now()}`);
    }
  }
  db = createSeedDatabase();
  saveDBSync();
  return db;
}

function saveDBSync() {
  if (!db) return;
  const tmp = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
}

function saveDB() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      saveDBSync();
    } catch (e) {
      console.error('DB save error:', e);
    }
  }, 150);
}

function getDB() {
  if (!db) loadDB();
  return db;
}

function sanitizeUser(u, includePrivate = false) {
  if (!u) return null;
  const out = {
    id: u.id,
    username: u.username,
    phone: u.phone,
    name: u.name,
    about: u.about,
    avatar: u.avatar,
    avatarColor: u.avatarColor || '#008069',
    isAdmin: !!u.isAdmin,
    isSuperAdmin: !!u.isSuperAdmin,
    isVerified: !!u.isVerified,
    verifiedBadge: u.verifiedBadge || 'blue',
    isBanned: !!u.isBanned,
    banReason: u.banReason || '',
    online: !!u.online,
    lastSeen: u.lastSeen,
    roleLabel: u.roleLabel || (u.isAdmin ? 'مدير' : 'عضو'),
    createdAt: u.createdAt,
  };
  if (includePrivate) {
    out.privacy = u.privacy || { lastSeen: 'everyone', readReceipts: true, about: 'everyone' };
    out.pinnedChats = u.pinnedChats || [];
    out.archivedChats = u.archivedChats || [];
    out.mutedChats = u.mutedChats || [];
    out.blockedUsers = u.blockedUsers || [];
    out.starredMessages = u.starredMessages || [];
    out.bannedAt = u.bannedAt || null;
    out.banExpiresAt = u.banExpiresAt || null;
  }
  return out;
}

function addAuditLog(adminId, action, target, details) {
  const d = getDB();
  d.auditLogs.unshift({
    id: uid('log'),
    adminId,
    action,
    target,
    details,
    createdAt: Date.now(),
  });
  if (d.auditLogs.length > 500) d.auditLogs.length = 500;
  saveDB();
}

module.exports = {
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
  DEFAULT_SETTINGS,
};
