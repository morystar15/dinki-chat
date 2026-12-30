/* =====================================================================
   Dinki Chat — Dual-Mode API & Realtime Transport Layer
   - Online Mode: Connects to Express + Socket.IO backend (server.js)
   - Standalone APK / Offline Mode: Full localStorage simulation engine
     so the Android APK works 100% smoothly out of the box even before
     connecting to a hosted server URL!
   All rights reserved © 2026 عبدالرحمن سعد
   ===================================================================== */

(function () {
  'use strict';

  const LS_SERVER_URL = 'dinki_server_url';
  const LS_TOKEN = 'dinki_token';
  const LS_OFFLINE_DB = 'dinki_offline_db_v1';

  const isLocalFile =
    location.protocol === 'file:' ||
    location.hostname === 'appassets.androidplatform.net' ||
    window.__DINKI_FORCE_OFFLINE === true;

  function getServerBase() {
    const custom = (localStorage.getItem(LS_SERVER_URL) || '').trim().replace(/\/+$/, '');
    if (custom) return custom;
    if (isLocalFile) return '';
    return '';
  }

  function isOfflineMode() {
    const custom = (localStorage.getItem(LS_SERVER_URL) || '').trim();
    if (custom) return false;
    return isLocalFile || window.__DINKI_NO_SOCKET === true;
  }

  // Offline seed DB mirroring server db.js
  function seedOfflineDB() {
    const now = Date.now();
    const min = 60000;
    const hr = 3600000;
    return {
      settings: {
        appName: 'Dinki',
        appSubtitle: 'Dinki Chat',
        copyrightText: 'جميع الحقوق محفوظة © 2026 عبدالرحمن سعد',
        ownerName: 'عبدالرحمن سعد',
        theme: 'whatsapp-light',
        customColors: {
          primary: '#008069', primaryDark: '#016b57', accent: '#25d366',
          bubbleOut: '#d9fdd3', bubbleIn: '#ffffff', chatBg: '#efeae2', isDark: false,
        },
        wallpaper: 'doodles-classic',
        fontScale: 1,
        registrationOpen: true,
        maintenanceMode: false,
        maintenanceMessage: 'التطبيق في صيانة قصيرة، سنعود قريباً.',
        callsEnabled: true,
        statusesEnabled: true,
        uploadsEnabled: true,
        groupsEnabled: true,
        maxMessageLength: 2000,
        slowModeSeconds: 0,
        requireVerificationForGroups: false,
        forceReadReceipts: false,
        announcement: { active: false, text: '', type: 'info' },
        bannedWords: ['سبام_تجريبي'],
        welcomeMessage: 'أهلاً بك في Dinki Chat! 🎉 جميع الحقوق محفوظة © عبدالرحمن سعد.',
        apkDownloadPath: '/download/dinki-chat.apk',
      },
      users: [
        {
          id: 'usr_admin_abdelrahman', username: 'admin', phone: '+20 100 000 0001',
          name: 'عبدالرحمن سعد', about: 'مؤسس ومطور Dinki Chat • جميع الحقوق محفوظة © 2026',
          password: 'admin123', avatar: '', avatarColor: '#008069',
          isAdmin: true, isSuperAdmin: true, isVerified: true, verifiedBadge: 'gold',
          isBanned: false, banReason: '', online: true, lastSeen: now,
          roleLabel: 'المؤسس والمدير العام', createdAt: now - 60 * 24 * hr,
          privacy: { lastSeen: 'everyone', readReceipts: true, about: 'everyone' },
          pinnedChats: [], archivedChats: [], mutedChats: [], blockedUsers: [], starredMessages: [],
        },
        {
          id: 'usr_dinki_official', username: 'dinki', phone: '+20 100 000 0000',
          name: 'Dinki Chat الرسمي', about: 'الحساب الرسمي لإشعارات وتحديثات Dinki Chat',
          password: 'locked', avatar: './assets/logo-192.png', avatarColor: '#075E54',
          isAdmin: false, isSuperAdmin: false, isVerified: true, verifiedBadge: 'green',
          isBanned: false, banReason: '', online: true, lastSeen: now,
          roleLabel: 'الحساب الرسمي', createdAt: now - 60 * 24 * hr,
          pinnedChats: [], archivedChats: [], mutedChats: [], blockedUsers: [], starredMessages: [],
        },
        {
          id: 'usr_omar_hassan', username: 'omar', phone: '+20 101 234 5678',
          name: 'عمر حسن', about: 'متاح للدردشة 💬', password: '123456',
          avatar: '', avatarColor: '#1E88E5', isAdmin: false, isVerified: true, verifiedBadge: 'blue',
          isBanned: false, banReason: '', online: true, lastSeen: now, roleLabel: 'عضو',
          createdAt: now - 20 * 24 * hr, pinnedChats: [], archivedChats: [], mutedChats: [], blockedUsers: [], starredMessages: [],
        },
        {
          id: 'usr_sara_ahmed', username: 'sara', phone: '+20 102 345 6789',
          name: 'سارة أحمد', about: 'الحمد لله دائماً ✨', password: '123456',
          avatar: '', avatarColor: '#D81B60', isAdmin: false, isVerified: false, verifiedBadge: 'blue',
          isBanned: false, banReason: '', online: false, lastSeen: now - 15 * min, roleLabel: 'عضو',
          createdAt: now - 15 * 24 * hr, pinnedChats: [], archivedChats: [], mutedChats: [], blockedUsers: [], starredMessages: [],
        },
        {
          id: 'usr_mariam_khaled', username: 'mariam', phone: '+20 122 567 8901',
          name: 'مريم خالد', about: 'القهوة والموسيقى ☕', password: '123456',
          avatar: '', avatarColor: '#FB8C00', isAdmin: false, isVerified: true, verifiedBadge: 'blue',
          isBanned: false, banReason: '', online: false, lastSeen: now - 40 * min, roleLabel: 'عضو',
          createdAt: now - 8 * 24 * hr, pinnedChats: [], archivedChats: [], mutedChats: [], blockedUsers: [], starredMessages: [],
        },
      ],
      chats: [
        { id: 'chat_official_admin', type: 'direct', participants: ['usr_admin_abdelrahman', 'usr_dinki_official'], createdAt: now - 10 * 24 * hr, updatedAt: now - 4 * min },
        {
          id: 'chat_group_dinki_family', type: 'group', name: 'مجتمع Dinki Chat الرسمي',
          description: 'المجموعة الرسمية لتطبيق Dinki Chat بإشراف عبدالرحمن سعد.',
          avatar: './assets/logo-192.png', avatarColor: '#008069',
          participants: ['usr_admin_abdelrahman', 'usr_dinki_official', 'usr_omar_hassan', 'usr_sara_ahmed', 'usr_mariam_khaled'],
          admins: ['usr_admin_abdelrahman'], onlyAdminsCanSend: false, createdAt: now - 10 * 24 * hr, updatedAt: now - 10 * min,
        },
        { id: 'chat_admin_omar', type: 'direct', participants: ['usr_admin_abdelrahman', 'usr_omar_hassan'], createdAt: now - 5 * 24 * hr, updatedAt: now - 20 * min },
        { id: 'chat_admin_sara', type: 'direct', participants: ['usr_admin_abdelrahman', 'usr_sara_ahmed'], createdAt: now - 2 * 24 * hr, updatedAt: now - 60 * min },
      ],
      messages: [
        {
          id: 'm1', chatId: 'chat_official_admin', senderId: 'usr_dinki_official', type: 'text',
          text: 'مرحباً بك في تطبيق Dinki Chat للأندرويد! 🎉 جميع الحقوق محفوظة © عبدالرحمن سعد. يمكنك فتح لوحة المدير لتوثيق الحسابات وحظر المخالفين وتغيير الثيمات.',
          reactions: { usr_admin_abdelrahman: '❤️' }, readBy: ['usr_dinki_official', 'usr_admin_abdelrahman'],
          deliveredTo: ['usr_dinki_official', 'usr_admin_abdelrahman'], deletedFor: [], createdAt: now - 4 * min,
        },
        {
          id: 'm2', chatId: 'chat_admin_omar', senderId: 'usr_omar_hassan', type: 'text',
          text: 'السلام عليكم يا عبدالرحمن! التطبيق على الموبايل جامد وشبه الواتساب بالظبط 🔥',
          reactions: {}, readBy: ['usr_omar_hassan', 'usr_admin_abdelrahman'],
          deliveredTo: ['usr_omar_hassan', 'usr_admin_abdelrahman'], deletedFor: [], createdAt: now - 20 * min,
        },
        {
          id: 'm3', chatId: 'chat_admin_sara', senderId: 'usr_sara_ahmed', type: 'text',
          text: 'يا عبدالرحمن ممكن توثق حسابي من لوحة المدير؟ 😊',
          reactions: {}, readBy: ['usr_sara_ahmed'], deliveredTo: ['usr_sara_ahmed', 'usr_admin_abdelrahman'], deletedFor: [], createdAt: now - 60 * min,
        },
        {
          id: 'm4', chatId: 'chat_group_dinki_family', senderId: 'usr_admin_abdelrahman', type: 'text',
          text: 'أهلاً بالجميع في Dinki Chat الرسمي! 🌟 جميع الحقوق محفوظة © عبدالرحمن سعد.',
          reactions: { usr_omar_hassan: '🔥', usr_mariam_khaled: '❤️' },
          readBy: ['usr_admin_abdelrahman', 'usr_omar_hassan'], deliveredTo: ['usr_admin_abdelrahman'], deletedFor: [], createdAt: now - 10 * min,
        },
      ],
      statuses: [
        { id: 'st1', userId: 'usr_admin_abdelrahman', type: 'text', text: 'أهلاً بكم في Dinki Chat 🚀\nجميع الحقوق محفوظة © عبدالرحمن سعد', bgColor: '#008069', viewers: ['usr_omar_hassan'], createdAt: now - 2 * hr, expiresAt: now + 22 * hr },
        { id: 'st2', userId: 'usr_omar_hassan', type: 'text', text: 'أجمل تطبيق محادثة 🔥💚', bgColor: '#1E3A8A', viewers: [], createdAt: now - 50 * min, expiresAt: now + 23 * hr },
      ],
      calls: [
        { id: 'cl1', callerId: 'usr_omar_hassan', calleeId: 'usr_admin_abdelrahman', type: 'video', status: 'answered', duration: 145, createdAt: now - 3 * hr },
        { id: 'cl2', callerId: 'usr_sara_ahmed', calleeId: 'usr_admin_abdelrahman', type: 'audio', status: 'missed', duration: 0, createdAt: now - 7 * hr },
      ],
      reports: [
        { id: 'rep1', reporterId: 'usr_omar_hassan', reportedUserId: 'usr_sara_ahmed', reason: 'بلاغ تجريبي للمراجعة', status: 'pending', createdAt: now - 4 * hr },
      ],
      auditLogs: [
        { id: 'l1', adminId: 'usr_admin_abdelrahman', action: 'SYSTEM_INIT', target: 'Dinki Chat APK', details: 'تهيئة النسخة الرسمية بواسطة عبدالرحمن سعد', createdAt: now - 24 * hr },
      ],
    };
  }

  function loadOff() {
    try {
      const raw = localStorage.getItem(LS_OFFLINE_DB);
      if (raw) return JSON.parse(raw);
    } catch {}
    const db = seedOfflineDB();
    localStorage.setItem(LS_OFFLINE_DB, JSON.stringify(db));
    return db;
  }

  function saveOff(db) {
    localStorage.setItem(LS_OFFLINE_DB, JSON.stringify(db));
  }

  function offUid(p = 'id') {
    return `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function cleanUser(u, priv = false) {
    if (!u) return null;
    const { password, ...rest } = u;
    if (!priv) {
      delete rest.privacy;
      delete rest.pinnedChats;
      delete rest.archivedChats;
      delete rest.mutedChats;
      delete rest.blockedUsers;
      delete rest.starredMessages;
    }
    return rest;
  }

  const eventBus = new Map();
  function emitLocal(evt, data) {
    (eventBus.get(evt) || []).forEach((fn) => {
      try { fn(data); } catch (e) { console.error(e); }
    });
  }

  function buildOffChat(db, c, vid) {
    const viewer = db.users.find((u) => u.id === vid);
    const msgs = db.messages.filter((m) => m.chatId === c.id && !(m.deletedFor || []).includes(vid)).sort((a, b) => a.createdAt - b.createdAt);
    const lastMessage = msgs[msgs.length - 1] || null;
    const unreadCount = msgs.filter((m) => m.senderId !== vid && !(m.readBy || []).includes(vid) && !m.deletedForEveryone).length;
    const isPinned = !!(viewer?.pinnedChats || []).includes(c.id);
    const isArchived = !!(viewer?.archivedChats || []).includes(c.id);
    const isMuted = !!(viewer?.mutedChats || []).includes(c.id);
    if (c.type === 'group') {
      return { ...c, members: c.participants.map((id) => cleanUser(db.users.find((u) => u.id === id))).filter(Boolean), lastMessage, unreadCount, isPinned, isArchived, isMuted, updatedAt: lastMessage?.createdAt || c.updatedAt };
    }
    const oid = c.participants.find((id) => id !== vid) || vid;
    return { ...c, otherUser: cleanUser(db.users.find((u) => u.id === oid)), lastMessage, unreadCount, isPinned, isArchived, isMuted, isBlocked: !!(viewer?.blockedUsers || []).includes(oid), updatedAt: lastMessage?.createdAt || c.updatedAt };
  }

  async function offlineRequest(method, url, body) {
    const db = loadOff();
    const token = localStorage.getItem(LS_TOKEN) || '';
    const me = db.users.find((u) => u.id === token);
    const [pathOnly, queryStr] = url.split('?');
    const q = new URLSearchParams(queryStr || '');

    if (pathOnly === '/api/config') return { settings: db.settings };
    if (pathOnly === '/api/apk-info') return { available: false };

    if (pathOnly === '/api/auth/login') {
      const id = String(body.identifier || '').trim().toLowerCase();
      const u = db.users.find((x) => x.username.toLowerCase() === id || (x.phone || '').replace(/\s+/g, '') === id.replace(/\s+/g, ''));
      if (!u || u.password !== body.password) throw new Error('بيانات الدخول غير صحيحة.');
      if (u.isBanned) throw Object.assign(new Error(`تم حظر حسابك. السبب: ${u.banReason}`), { banned: true, banReason: u.banReason });
      return { token: u.id, user: cleanUser(u, true), settings: db.settings };
    }

    if (pathOnly === '/api/auth/register') {
      if (!db.settings.registrationOpen) throw new Error('التسجيل مغلق مؤقتاً.');
      const uname = String(body.username || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '') || offUid('u');
      if (db.users.some((x) => x.username.toLowerCase() === uname)) throw new Error('اسم المستخدم مستخدم بالفعل.');
      const u = {
        id: offUid('usr'), username: uname, phone: body.phone || `+20 10${Math.floor(10000000 + Math.random() * 89999999)}`,
        name: body.name || uname, about: 'متاح على Dinki Chat 💬', password: body.password || '123456',
        avatar: '', avatarColor: '#008069', isAdmin: false, isVerified: false, verifiedBadge: 'blue',
        isBanned: false, banReason: '', online: true, lastSeen: Date.now(), roleLabel: 'عضو', createdAt: Date.now(),
        privacy: { lastSeen: 'everyone', readReceipts: true }, pinnedChats: [], archivedChats: [], mutedChats: [], blockedUsers: [], starredMessages: [],
      };
      db.users.push(u);
      const grp = db.chats.find((c) => c.id === 'chat_group_dinki_family');
      if (grp) grp.participants.push(u.id);
      saveOff(db);
      return { token: u.id, user: cleanUser(u, true), settings: db.settings };
    }

    if (!me) throw Object.assign(new Error('غير مصرح'), { status: 401 });
    if (me.isBanned) throw Object.assign(new Error('تم حظر حسابك.'), { banned: true, banReason: me.banReason });

    if (pathOnly === '/api/auth/me') return { user: cleanUser(me, true), settings: db.settings };
    if (pathOnly === '/api/users' && method === 'GET') {
      const s = (q.get('q') || '').toLowerCase();
      return { users: db.users.filter((u) => u.id !== me.id && (!s || u.name.toLowerCase().includes(s) || u.username.toLowerCase().includes(s))).map((u) => cleanUser(u)) };
    }
    if (pathOnly === '/api/users/me' && method === 'PATCH') {
      if (body.name) me.name = body.name;
      if (typeof body.about === 'string') me.about = body.about;
      if (typeof body.avatar === 'string') me.avatar = body.avatar;
      if (body.privacy) me.privacy = { ...me.privacy, ...body.privacy };
      saveOff(db);
      return { user: cleanUser(me, true) };
    }
    if (pathOnly === '/api/chats' && method === 'GET') {
      return { chats: db.chats.filter((c) => c.participants.includes(me.id)).map((c) => buildOffChat(db, c, me.id)).sort((a, b) => (b.isPinned - a.isPinned) || (b.updatedAt - a.updatedAt)) };
    }
    if (pathOnly === '/api/chats/direct' && method === 'POST') {
      let c = db.chats.find((x) => x.type === 'direct' && x.participants.includes(me.id) && x.participants.includes(body.userId));
      if (!c) { c = { id: offUid('chat'), type: 'direct', participants: [me.id, body.userId], createdAt: Date.now(), updatedAt: Date.now() }; db.chats.push(c); saveOff(db); }
      return { chat: buildOffChat(db, c, me.id) };
    }
    if (pathOnly === '/api/chats/group' && method === 'POST') {
      const c = { id: offUid('grp'), type: 'group', name: body.name, description: body.description || '', avatar: '', avatarColor: '#008069', participants: Array.from(new Set([me.id, ...(body.participantIds || [])])), admins: [me.id], createdAt: Date.now(), updatedAt: Date.now() };
      db.chats.push(c); saveOff(db);
      return { chat: buildOffChat(db, c, me.id) };
    }
    const msgListMatch = pathOnly.match(/^\/api\/chats\/([^/]+)\/messages$/);
    if (msgListMatch && method === 'GET') {
      const cid = msgListMatch[1];
      const msgs = db.messages.filter((m) => m.chatId === cid && !(m.deletedFor || []).includes(me.id)).sort((a, b) => a.createdAt - b.createdAt);
      msgs.forEach((m) => { if (m.senderId !== me.id && !(m.readBy || []).includes(me.id)) (m.readBy = m.readBy || []).push(me.id); });
      saveOff(db);
      return { messages: msgs };
    }
    if (msgListMatch && method === 'POST') {
      const cid = msgListMatch[1];
      const c = db.chats.find((x) => x.id === cid);
      const m = { id: offUid('msg'), chatId: cid, senderId: me.id, type: body.type || 'text', text: body.text || '', mediaUrl: body.mediaUrl || null, mediaName: body.mediaName || null, location: body.location || null, poll: body.poll || null, replyTo: body.replyTo || null, reactions: {}, readBy: [me.id], deliveredTo: [me.id], deletedFor: [], createdAt: Date.now() };
      db.messages.push(m);
      if (c) c.updatedAt = m.createdAt;
      saveOff(db);
      emitLocal('message:new', m);
      return { message: m };
    }
    const reactMatch = pathOnly.match(/^\/api\/messages\/([^/]+)\/react$/);
    if (reactMatch) {
      const m = db.messages.find((x) => x.id === reactMatch[1]);
      if (m) { m.reactions = m.reactions || {}; m.reactions[me.id] === body.emoji ? delete m.reactions[me.id] : (m.reactions[me.id] = body.emoji); saveOff(db); emitLocal('message:updated', m); }
      return { message: m };
    }
    const msgIdMatch = pathOnly.match(/^\/api\/messages\/([^/]+)$/);
    if (msgIdMatch && method === 'DELETE') {
      const m = db.messages.find((x) => x.id === msgIdMatch[1]);
      if (m) { q.get('scope') === 'everyone' ? (m.deletedForEveryone = true, m.text = '') : (m.deletedFor = [...(m.deletedFor || []), me.id]); saveOff(db); emitLocal('message:updated', m); }
      return { ok: true };
    }
    if (pathOnly === '/api/statuses' && method === 'GET') {
      return { statuses: db.statuses.map((s) => ({ ...s, user: cleanUser(db.users.find((u) => u.id === s.userId)) })).filter((s) => s.user) };
    }
    if (pathOnly === '/api/statuses' && method === 'POST') {
      const st = { id: offUid('st'), userId: me.id, type: body.type || 'text', text: body.text || '', bgColor: body.bgColor || '#008069', mediaUrl: body.mediaUrl || null, viewers: [], createdAt: Date.now(), expiresAt: Date.now() + 86400000 };
      db.statuses.unshift(st); saveOff(db);
      return { status: { ...st, user: cleanUser(me) } };
    }
    if (pathOnly === '/api/calls' && method === 'GET') {
      return { calls: db.calls.map((c) => ({ ...c, caller: cleanUser(db.users.find((u) => u.id === c.callerId)), callee: cleanUser(db.users.find((u) => u.id === c.calleeId)) })) };
    }
    if (pathOnly === '/api/calls/log' && method === 'POST') {
      const entry = { id: offUid('call'), callerId: me.id, ...body, createdAt: Date.now() };
      db.calls.unshift(entry); saveOff(db);
      return { call: entry };
    }
    if (pathOnly === '/api/admin/overview') {
      return {
        stats: {
          totalUsers: db.users.length, onlineUsers: 2, verifiedUsers: db.users.filter((u) => u.isVerified).length,
          bannedUsers: db.users.filter((u) => u.isBanned).length, adminUsers: db.users.filter((u) => u.isAdmin).length,
          totalMessages: db.messages.length, messagesToday: db.messages.length, totalChats: db.chats.length,
          totalGroups: db.chats.filter((c) => c.type === 'group').length, totalStatuses: db.statuses.length,
          totalCalls: db.calls.length, activeCallsCount: 0, pendingReports: db.reports.filter((r) => r.status === 'pending').length,
        },
        msgSeries: [{ label: 'السبت', count: 4 }, { label: 'الأحد', count: 7 }, { label: 'الاثنين', count: 5 }, { label: 'الثلاثاء', count: 9 }, { label: 'الأربعاء', count: 12 }, { label: 'الخميس', count: 8 }, { label: 'اليوم', count: db.messages.length }],
        settings: db.settings, activeCalls: [], recentAudit: db.auditLogs,
      };
    }
    if (pathOnly === '/api/admin/users' && method === 'GET') {
      const f = q.get('filter') || 'all';
      const s = (q.get('q') || '').toLowerCase();
      let list = db.users.slice();
      if (f === 'verified') list = list.filter((u) => u.isVerified);
      if (f === 'banned') list = list.filter((u) => u.isBanned);
      if (f === 'admins') list = list.filter((u) => u.isAdmin);
      if (s) list = list.filter((u) => u.name.toLowerCase().includes(s) || u.username.toLowerCase().includes(s));
      return { users: list.map((u) => ({ ...cleanUser(u, true), messageCount: db.messages.filter((m) => m.senderId === u.id).length })) };
    }
    const verMatch = pathOnly.match(/^\/api\/admin\/users\/([^/]+)\/verify$/);
    if (verMatch) {
      const u = db.users.find((x) => x.id === verMatch[1]);
      if (u) { u.isVerified = body.isVerified; u.verifiedBadge = body.verifiedBadge || 'blue'; db.auditLogs.unshift({ id: offUid('l'), adminName: me.name, action: 'VERIFY_USER', target: u.name, details: u.isVerified ? 'توثيق' : 'إلغاء توثيق', createdAt: Date.now() }); saveOff(db); emitLocal('user:updated', cleanUser(u)); }
      return { user: cleanUser(u, true) };
    }
    const banMatch = pathOnly.match(/^\/api\/admin\/users\/([^/]+)\/ban$/);
    if (banMatch) {
      const u = db.users.find((x) => x.id === banMatch[1]);
      if (u && !u.isSuperAdmin) { u.isBanned = body.isBanned; u.banReason = body.reason || ''; db.auditLogs.unshift({ id: offUid('l'), adminName: me.name, action: u.isBanned ? 'BAN_USER' : 'UNBAN_USER', target: u.name, details: u.banReason || 'رفع حظر', createdAt: Date.now() }); saveOff(db); emitLocal('user:updated', cleanUser(u)); }
      return { user: cleanUser(u, true) };
    }
    if (pathOnly === '/api/admin/settings' && method === 'PATCH') {
      db.settings = { ...db.settings, ...body, customColors: { ...db.settings.customColors, ...(body.customColors || {}) } };
      saveOff(db); emitLocal('settings:updated', db.settings);
      return { settings: db.settings };
    }
    if (pathOnly === '/api/admin/announcement' && method === 'POST') {
      db.settings.announcement = { ...body, updatedAt: Date.now() };
      saveOff(db); emitLocal('settings:updated', db.settings);
      return { announcement: db.settings.announcement };
    }
    if (pathOnly === '/api/admin/broadcast' && method === 'POST') {
      db.users.forEach((u) => {
        if (u.id === 'usr_dinki_official') return;
        let c = db.chats.find((x) => x.type === 'direct' && x.participants.includes(u.id) && x.participants.includes('usr_dinki_official'));
        if (!c) { c = { id: offUid('chat'), type: 'direct', participants: [u.id, 'usr_dinki_official'], createdAt: Date.now(), updatedAt: Date.now() }; db.chats.push(c); }
        db.messages.push({ id: offUid('m'), chatId: c.id, senderId: 'usr_dinki_official', type: 'text', text: `📢 إعلان رسمي:\n${body.text}`, reactions: {}, readBy: ['usr_dinki_official'], deliveredTo: [u.id], deletedFor: [], createdAt: Date.now() });
      });
      saveOff(db);
      return { ok: true, sentTo: db.users.length - 1 };
    }
    if (pathOnly === '/api/admin/reports') {
      return { reports: db.reports.map((r) => ({ ...r, reporter: cleanUser(db.users.find((u) => u.id === r.reporterId)), reported: cleanUser(db.users.find((u) => u.id === r.reportedUserId)) })) };
    }
    if (pathOnly === '/api/admin/messages') {
      return { messages: db.messages.slice(-50).reverse().map((m) => ({ ...m, sender: cleanUser(db.users.find((u) => u.id === m.senderId)), chatName: 'محادثة' })) };
    }
    if (pathOnly === '/api/admin/audit') {
      return { logs: db.auditLogs };
    }
    return { ok: true };
  }

  let socket = null;

  const API = {
    isOfflineMode,
    getServerBase,
    setServerBase(url) {
      if (url) localStorage.setItem(LS_SERVER_URL, url.trim().replace(/\/+$/, ''));
      else localStorage.removeItem(LS_SERVER_URL);
    },
    getToken() {
      return localStorage.getItem(LS_TOKEN) || '';
    },
    setToken(tok) {
      if (tok) localStorage.setItem(LS_TOKEN, tok);
      else localStorage.removeItem(LS_TOKEN);
    },
    async req(method, url, body = null) {
      if (isOfflineMode()) return offlineRequest(method, url, body || {});
      const headers = { 'Content-Type': 'application/json' };
      const tok = API.getToken();
      if (tok) headers.Authorization = `Bearer ${tok}`;
      const res = await fetch(getServerBase() + url, {
        method,
        headers,
        body: body !== null ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data.error || `خطأ (${res.status})`);
        err.status = res.status;
        err.banned = data.banned;
        err.banReason = data.banReason;
        err.maintenance = data.maintenance;
        throw err;
      }
      return data;
    },
    async upload(file) {
      if (isOfflineMode()) {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve({ url: reader.result, name: file.name, mime: file.type, size: file.size });
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${getServerBase()}/api/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${API.getToken()}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'فشل رفع الملف');
      return data;
    },
    connectSocket(token) {
      if (isOfflineMode() || typeof window.io !== 'function') return null;
      if (socket) socket.disconnect();
      socket = window.io(getServerBase() || undefined, {
        auth: { token },
        transports: ['websocket', 'polling'],
      });
      return socket;
    },
    on(event, handler) {
      if (!eventBus.has(event)) eventBus.set(event, []);
      eventBus.get(event).push(handler);
      if (socket) socket.on(event, handler);
    },
    bindAllHandlers(sock) {
      if (!sock) return;
      for (const [evt, handlers] of eventBus.entries()) {
        handlers.forEach((h) => sock.on(evt, h));
      }
    },
    emit(event, data) {
      if (socket && socket.connected) socket.emit(event, data);
    },
    disconnect() {
      if (socket) {
        socket.disconnect();
        socket = null;
      }
    },
    getSocket() {
      return socket;
    },
  };

  window.DinkiAPI = API;
})();
