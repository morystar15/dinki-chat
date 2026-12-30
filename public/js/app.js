/* =====================================================================
   Dinki Chat — Full WhatsApp-Style Client & Admin Dashboard
   All rights reserved © 2026 عبدالرحمن سعد
   ===================================================================== */

(function () {
  'use strict';

  const API = window.DinkiAPI;

  const state = {
    user: null,
    settings: {},
    chats: [],
    allUsers: [],
    statuses: [],
    calls: [],
    activeTab: 'chats', // chats | status | calls | groups | settings
    chatFilter: 'all',
    searchQuery: '',
    inChatQuery: '',
    activeChatId: null,
    messages: [],
    replyTo: null,
    editingMsg: null,
    typingMap: {}, // chatId -> { name, mode, timer }
    activeAdminTab: 'overview',
    adminUserFilter: 'all',
    adminUserQuery: '',
    soundEnabled: localStorage.getItem('dinki_sound') !== '0',
    bannerDismissed: false,
    mediaRecorder: null,
    audioChunks: [],
    recordingTimer: null,
    recordingSec: 0,
    pendingAttachType: 'image',
    apkInfo: null,
    // Call state
    call: {
      active: false,
      id: null,
      peer: null,
      type: 'audio',
      direction: 'outgoing',
      pc: null,
      localStream: null,
      timerInt: null,
      seconds: 0,
      muted: false,
      videoOff: false,
      ringCtx: null,
      ringInt: null,
    },
    storyTimer: null,
  };

  const EMOJIS = [
    '😀','😁','😂','🤣','😊','😇','😍','🥰','😘','😎','🤩','🥳','😏','😢','😭','😡','🤯','😱','🙏','👍',
    '👎','👏','🔥','💯','❤️','💚','💙','💛','💜','🖤','🤍','💔','✨','⭐','🎉','🎊','🎁','🌹','☕','🍕',
    '🚀','📱','💻','💬','📞','🎥','📸','🎵','✅','❌','⚠️','🔒','🛡️','👑','🇪🇬','🤝','💪','🙌','👌','✌️',
  ];

  const THEMES = [
    { id: 'whatsapp-light', name: 'واتساب الكلاسيكي', swatches: ['#008069', '#25D366', '#D9FDD3', '#EFEAE2'] },
    { id: 'whatsapp-dark', name: 'واتساب الليلي', swatches: ['#202C33', '#00A884', '#005C4B', '#0B141A'] },
    { id: 'ocean-blue', name: 'الأزرق المحيطي', swatches: ['#0A66C2', '#0EA5E9', '#D4EFFF', '#E6F0FA'] },
    { id: 'royal-emerald', name: 'الزمردي الملكي', swatches: ['#065F46', '#10B981', '#D1FAE5', '#E7F3EE'] },
    { id: 'sunset-coral', name: 'المرجاني الغروبي', swatches: ['#BE123C', '#F43F5E', '#FFE4E6', '#F9EBEE'] },
    { id: 'midnight-gold', name: 'الذهبي الفاخر', swatches: ['#111827', '#F59E0B', '#3F2F16', '#0F172A'] },
    { id: 'violet-dusk', name: 'البنفسجي الأنيق', swatches: ['#5B21B6', '#8B5CF6', '#EDE9FE', '#F0ECF8'] },
    { id: 'custom', name: 'ألوان مخصصة 🎨', swatches: ['#008069', '#25D366', '#F59E0B', '#111827'] },
  ];

  const WALLPAPERS = [
    { id: 'doodles-classic', name: 'نقوش واتساب الكلاسيكية' },
    { id: 'doodles-dark', name: 'نقوش واتساب الليلية' },
    { id: 'solid', name: 'لون سادة هادئ' },
    { id: 'sand', name: 'رملي دافئ' },
    { id: 'ocean', name: 'أزرق سماوي' },
    { id: 'emerald', name: 'نسيم أخضر' },
    { id: 'midnight', name: 'سماء الليل' },
    { id: 'sunset', name: 'غروب ناعم' },
  ];

  const $ = (id) => document.getElementById(id);

  // =====================================================================
  // HELPERS
  // =====================================================================
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    $('toastContainer').appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.25s'; setTimeout(() => el.remove(), 260); }, 3000);
  }

  function verifiedBadgeHtml(user, lg = false) {
    if (!user || !user.isVerified) return '';
    const color = ['blue', 'green', 'gold'].includes(user.verifiedBadge) ? user.verifiedBadge : 'blue';
    const title = color === 'gold' ? 'حساب موثق ذهبي (VIP / المؤسس)' : color === 'green' ? 'حساب رسمي موثق Dinki' : 'حساب موثق';
    return `<span class="verified-badge ${color} ${lg ? 'lg' : ''}" title="${title}">
      <svg viewBox="0 0 24 24" fill="currentColor" width="100%" height="100%">
        <path d="M12 2l2.39 1.9 3.06-.21.95 2.91 2.75 1.38-.62 3 1.54 2.66-2.06 2.27-.02 3.07-2.99.71-1.61 2.62L12 21.3l-2.39 1.01-1.61-2.62-2.99-.71-.02-3.07-2.06-2.27 1.54-2.66-.62-3 2.75-1.38.95-2.91 3.06.21L12 2zm-1.1 14.2l5.8-5.8-1.4-1.4-4.4 4.4-2.1-2.1-1.4 1.4 3.5 3.5z"/>
      </svg>
    </span>`;
  }

  function initials(name) {
    const parts = String(name || '?').trim().split(/\s+/);
    return (parts[0]?.[0] || '') + (parts[1]?.[0] || '') || '?';
  }

  function avatarHtml(entity, size = '') {
    const name = entity?.name || '?';
    const src = entity?.avatar || '';
    const bg = entity?.avatarColor || '#008069';
    if (src) {
      return `<div class="avatar ${size}" style="background:${bg}"><img src="${esc(src)}" alt="${esc(name)}" /></div>`;
    }
    return `<div class="avatar ${size}" style="background:${bg}">${esc(initials(name))}</div>`;
  }

  function formatTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }

  function formatDateLabel(ts) {
    const d = new Date(ts);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const target = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diff = (today - target) / 86400000;
    if (diff === 0) return 'اليوم';
    if (diff === 1) return 'أمس';
    return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function formatLastSeen(ts, online) {
    if (online) return 'متصل الآن';
    if (!ts) return 'غير متصل';
    const diffMin = Math.floor((Date.now() - ts) / 60000);
    if (diffMin < 1) return 'آخر ظهور منذ لحظات';
    if (diffMin < 60) return `آخر ظهور منذ ${diffMin} دقيقة`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `آخر ظهور منذ ${diffHr} ساعة`;
    return `آخر ظهور ${new Date(ts).toLocaleDateString('ar-EG')}`;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function tickHtml(msg, chat) {
    if (!msg || msg.senderId !== state.user?.id || msg.deletedForEveryone || msg.type === 'system') return '';
    const others = (chat?.participants || []).filter((p) => p !== state.user?.id);
    const isRead = others.some((id) => (msg.readBy || []).includes(id));
    const isDeliv = others.some((id) => (msg.deliveredTo || []).includes(id));
    if (isRead) {
      return `<span class="tick read" title="تمت القراءة">✓✓</span>`;
    }
    if (isDeliv) {
      return `<span class="tick" title="تم التسليم">✓✓</span>`;
    }
    return `<span class="tick" title="تم الإرسال">✓</span>`;
  }

  function msgPreviewText(m) {
    if (!m) return 'ابدأ المحادثة الآن...';
    if (m.deletedForEveryone) return '🚫 تم حذف هذه الرسالة';
    if (m.type === 'image') return '🖼️ صورة';
    if (m.type === 'video') return '🎬 فيديو';
    if (m.type === 'audio') return '🎤 مقطع صوتي';
    if (m.type === 'file') return `📄 ${m.mediaName || 'ملف'}`;
    if (m.type === 'location') return '📍 موقع جغرافي';
    if (m.type === 'poll') return `📊 استطلاع: ${m.poll?.question || ''}`;
    if (m.type === 'contact') return `👤 جهة اتصال: ${m.contact?.name || ''}`;
    return m.text || '';
  }

  function playTone(freq = 880, dur = 0.09) {
    if (!state.soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {}
  }

  // =====================================================================
  // THEME & SETTINGS APPLICATION
  // =====================================================================
  function applySettings(s) {
    if (!s) return;
    state.settings = { ...state.settings, ...s };
    const root = document.documentElement;
    const localDark = localStorage.getItem('dinki_local_theme');
    const activeTheme = localDark || s.theme || 'whatsapp-light';
    root.setAttribute('data-theme', activeTheme === 'custom' ? 'whatsapp-light' : activeTheme);

    // Apply custom colors if admin chose custom
    if (activeTheme === 'custom' && s.customColors) {
      const c = s.customColors;
      root.style.setProperty('--primary', c.primary || '#008069');
      root.style.setProperty('--primary-dark', c.primaryDark || '#016b57');
      root.style.setProperty('--header-bg', c.primary || '#008069');
      root.style.setProperty('--accent', c.accent || '#25d366');
      root.style.setProperty('--bubble-out', c.bubbleOut || '#d9fdd3');
      root.style.setProperty('--bubble-in', c.bubbleIn || '#ffffff');
      root.style.setProperty('--chat-bg', c.chatBg || '#efeae2');
    } else {
      ['--primary', '--primary-dark', '--header-bg', '--accent', '--bubble-out', '--bubble-in', '--chat-bg'].forEach((v) =>
        root.style.removeProperty(v)
      );
    }

    root.style.setProperty('--font-scale', String(s.fontScale || 1));

    // Wallpaper
    const panel = $('chatPanel');
    if (panel) {
      panel.className = `chat-panel wallpaper-${localStorage.getItem('dinki_local_wallpaper') || s.wallpaper || 'doodles-classic'}`;
    }

    // Branding & Copyright
    const appName = s.appName || 'Dinki';
    const sub = s.appSubtitle || 'Dinki Chat';
    const cr = s.copyrightText || 'جميع الحقوق محفوظة © 2026 عبدالرحمن سعد';
    document.title = `${sub} — محادثة ومكالمات فورية`;
    $('sidebarTitle').textContent = appName;
    $('authTopName').textContent = sub;
    $('authBrandTitle').textContent = `مرحباً بك في ${appName}`;
    $('emptyBrandHeading').textContent = sub;
    $('sidebarFooter').textContent = cr;
    $('emptyCopyright').textContent = cr;
    $('authCopyright').innerHTML = esc(cr);

    // Announcement banner
    const banner = $('globalBanner');
    if (s.announcement?.active && s.announcement.text && !state.bannerDismissed) {
      banner.classList.remove('hidden', 'type-info', 'type-warning', 'type-success');
      banner.classList.add(`type-${s.announcement.type || 'info'}`);
      $('globalBannerText').textContent = `📢 ${s.announcement.text}`;
    } else {
      banner.classList.add('hidden');
    }
  }

  function showBlocker(title, text) {
    $('blockerTitle').textContent = title;
    $('blockerText').textContent = text;
    $('blockerScreen').classList.remove('hidden');
  }

  // =====================================================================
  // MODAL HELPERS
  // =====================================================================
  function openModal(html) {
    const mc = $('modalContainer');
    mc.innerHTML = `<div class="modal-box">${html}</div>`;
    mc.classList.remove('hidden');
    mc.onclick = (e) => { if (e.target === mc) closeModal(); };
  }
  function closeModal() {
    $('modalContainer').classList.add('hidden');
    $('modalContainer').innerHTML = '';
  }

  // =====================================================================
  // AUTH & BOOTSTRAP
  // =====================================================================
  async function boot() {
    registerServiceWorker();
    bindUIEvents();
    bindSocketHandlers();

    try {
      const cfg = await API.req('GET', '/api/config');
      applySettings(cfg.settings);
    } catch {}

    try {
      const apk = await API.req('GET', '/api/apk-info');
      state.apkInfo = apk;
      if (apk?.available) {
        $('authApkBar').classList.remove('hidden');
        $('authApkLink').href = apk.url;
        $('authApkLink').textContent = `تحميل APK (${apk.sizeLabel})`;
      }
    } catch {}

    const tok = API.getToken();
    if (!tok) {
      showAuthScreen();
      return;
    }

    try {
      const me = await API.req('GET', '/api/auth/me');
      onAuthenticated(me.user, me.settings, tok);
    } catch (err) {
      if (err.banned) {
        showBlocker('تم حظر حسابك', err.message || 'تم حظرك من قبل إدارة Dinki Chat.');
      } else if (err.maintenance) {
        showBlocker('وضع الصيانة', err.message || 'التطبيق في صيانة قصيرة.');
      } else {
        API.setToken('');
        showAuthScreen();
      }
    }
  }

  function showAuthScreen() {
    $('appWrapper').classList.add('hidden');
    $('blockerScreen').classList.add('hidden');
    $('authScreen').classList.remove('hidden');
  }

  async function onAuthenticated(user, settings, token) {
    state.user = user;
    if (settings) applySettings(settings);
    $('authScreen').classList.add('hidden');
    $('blockerScreen').classList.add('hidden');
    $('appWrapper').classList.remove('hidden');

    // Admin shield button visibility
    if (user.isAdmin) {
      $('railAdminBtn').classList.remove('hidden');
      $('hdrAdminBtn').classList.remove('hidden');
    } else {
      $('railAdminBtn').classList.add('hidden');
      $('hdrAdminBtn').classList.add('hidden');
    }

    $('railUserAvatar').innerHTML = avatarHtml(user, 'sm');

    const sock = API.connectSocket(token);
    API.bindAllHandlers(sock);

    await Promise.all([loadChats(), loadUsers(), loadStatuses(), loadCalls()]);
    renderSidebar();
    updateGlobalUnreadBadge();

    // Auto open first chat on desktop for immediate realism
    if (window.innerWidth > 820 && state.chats.length && !state.activeChatId) {
      openChat(state.chats[0].id);
    }
  }

  function logout() {
    API.disconnect();
    API.setToken('');
    state.user = null;
    state.chats = [];
    state.activeChatId = null;
    state.messages = [];
    $('adminModal').classList.add('hidden');
    showAuthScreen();
  }

  // =====================================================================
  // DATA LOADERS
  // =====================================================================
  async function loadChats() {
    const res = await API.req('GET', '/api/chats');
    state.chats = res.chats || [];
  }
  async function loadUsers() {
    const res = await API.req('GET', '/api/users');
    state.allUsers = res.users || [];
  }
  async function loadStatuses() {
    const res = await API.req('GET', '/api/statuses');
    state.statuses = res.statuses || [];
  }
  async function loadCalls() {
    const res = await API.req('GET', '/api/calls');
    state.calls = res.calls || [];
  }

  function getActiveChat() {
    return state.chats.find((c) => c.id === state.activeChatId) || null;
  }

  function findUserById(id) {
    if (id === state.user?.id) return state.user;
    return state.allUsers.find((u) => u.id === id) || null;
  }

  function updateGlobalUnreadBadge() {
    const total = state.chats.reduce((acc, c) => acc + (c.isArchived ? 0 : c.unreadCount || 0), 0);
    const b = $('railUnreadBadge');
    if (total > 0) {
      b.textContent = total > 99 ? '99+' : total;
      b.classList.remove('hidden');
    } else {
      b.classList.add('hidden');
    }
  }

  // =====================================================================
  // SOCKET.IO REALTIME EVENTS
  // =====================================================================
  function bindSocketHandlers() {
    API.on('message:new', (msg) => {
      if (msg.chatId === state.activeChatId) {
        if (!state.messages.some((m) => m.id === msg.id)) {
          state.messages.push(msg);
          renderMessages(true);
        }
        if (msg.senderId !== state.user?.id) {
          playTone(960, 0.08);
          API.req('GET', `/api/chats/${msg.chatId}/messages`).catch(() => {});
        }
      } else if (msg.senderId !== state.user?.id) {
        playTone(720, 0.11);
      }
      loadChats().then(() => { renderSidebar(); updateGlobalUnreadBadge(); });
    });

    API.on('message:updated', (msg) => {
      const idx = state.messages.findIndex((m) => m.id === msg.id);
      if (idx !== -1) {
        state.messages[idx] = msg;
        renderMessages(false);
      }
      loadChats().then(() => renderSidebar());
    });

    API.on('message:deleted', ({ id }) => {
      state.messages = state.messages.filter((m) => m.id !== id);
      renderMessages(false);
    });

    API.on('messages:read', ({ chatId, readerId, messageIds }) => {
      if (chatId === state.activeChatId) {
        state.messages.forEach((m) => {
          if (!messageIds?.length || messageIds.includes(m.id)) {
            m.readBy = m.readBy || [];
            if (!m.readBy.includes(readerId)) m.readBy.push(readerId);
          }
        });
        renderMessages(false);
      }
      loadChats().then(() => { renderSidebar(); updateGlobalUnreadBadge(); });
    });

    API.on('chat:updated', (chat) => {
      const idx = state.chats.findIndex((c) => c.id === chat.id);
      if (idx !== -1) state.chats[idx] = chat;
      else state.chats.unshift(chat);
      state.chats.sort((a, b) => (b.isPinned - a.isPinned) || ((b.updatedAt || 0) - (a.updatedAt || 0)));
      renderSidebar();
      updateGlobalUnreadBadge();
      if (chat.id === state.activeChatId) renderChatHeader();
    });

    API.on('chat:removed', ({ chatId }) => {
      state.chats = state.chats.filter((c) => c.id !== chatId);
      if (state.activeChatId === chatId) {
        state.activeChatId = null;
        $('activeChatView').classList.add('hidden');
        $('chatEmptyState').classList.remove('hidden');
      }
      renderSidebar();
    });

    API.on('presence:update', ({ userId, online, lastSeen }) => {
      const u = state.allUsers.find((x) => x.id === userId);
      if (u) { u.online = online; u.lastSeen = lastSeen; }
      state.chats.forEach((c) => {
        if (c.otherUser?.id === userId) { c.otherUser.online = online; c.otherUser.lastSeen = lastSeen; }
      });
      renderSidebar();
      if (getActiveChat()?.otherUser?.id === userId) renderChatHeader();
    });

    API.on('typing', ({ chatId, name, mode }) => {
      clearTimeout(state.typingMap[chatId]?.timer);
      state.typingMap[chatId] = {
        name,
        mode: mode === 'recording' ? 'يسجل مقطعاً صوتياً...' : 'يكتب الآن...',
        timer: setTimeout(() => {
          delete state.typingMap[chatId];
          renderSidebar();
          if (chatId === state.activeChatId) renderChatHeader();
        }, 3200),
      };
      renderSidebar();
      if (chatId === state.activeChatId) renderChatHeader();
    });

    API.on('typing:stop', ({ chatId }) => {
      delete state.typingMap[chatId];
      renderSidebar();
      if (chatId === state.activeChatId) renderChatHeader();
    });

    API.on('user:updated', (u) => {
      const idx = state.allUsers.findIndex((x) => x.id === u.id);
      if (idx !== -1) state.allUsers[idx] = { ...state.allUsers[idx], ...u };
      state.chats.forEach((c) => {
        if (c.otherUser?.id === u.id) c.otherUser = { ...c.otherUser, ...u };
        if (c.members) c.members = c.members.map((m) => (m.id === u.id ? { ...m, ...u } : m));
      });
      renderSidebar();
      renderChatHeader();
      renderMessages(false);
    });

    API.on('me:updated', (me) => {
      state.user = { ...state.user, ...me };
      $('railAdminBtn').classList.toggle('hidden', !state.user.isAdmin);
      $('hdrAdminBtn').classList.toggle('hidden', !state.user.isAdmin);
      $('railUserAvatar').innerHTML = avatarHtml(state.user, 'sm');
      toast('تم تحديث بيانات وحالة حسابك ✨', 'success');
    });

    API.on('account:banned', ({ reason }) => {
      API.disconnect();
      showBlocker('تم حظر حسابك من قبل الإدارة', reason || 'مخالفة شروط الاستخدام.');
    });

    API.on('settings:updated', (s) => {
      state.bannerDismissed = false;
      applySettings(s);
      toast('تم تحديث إعدادات ومظهر التطبيق مباشرة من الإدارة 🎨');
      if (s.maintenanceMode && !state.user?.isAdmin) {
        showBlocker('وضع الصيانة', s.maintenanceMessage || 'التطبيق في صيانة قصيرة.');
      } else {
        $('blockerScreen').classList.add('hidden');
      }
    });

    API.on('status:new', (st) => {
      state.statuses.unshift(st);
      if (state.activeTab === 'status') renderSidebar();
    });

    API.on('call:logged', (c) => {
      state.calls.unshift(c);
      if (state.activeTab === 'calls') renderSidebar();
    });

    // WebRTC call events
    API.on('call:ringing', ({ callId, toUser, calleeOnline }) => {
      state.call.id = callId;
      $('callStateText').textContent = calleeOnline ? 'يرن الآن...' : 'تم الاتصال (في انتظار الرد)...';
    });

    API.on('call:incoming', (data) => {
      handleIncomingCall(data);
    });

    API.on('call:answered', async ({ answer }) => {
      stopRingtone();
      if (state.call.pc && answer) {
        try { await state.call.pc.setRemoteDescription(new RTCSessionDescription(answer)); } catch {}
      }
      startCallTimer();
    });

    API.on('call:ice', async ({ candidate }) => {
      if (state.call.pc && candidate) {
        try { await state.call.pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch {}
      }
    });

    API.on('call:declined', () => {
      toast('تم رفض المكالمة', 'error');
      endCallUI(false);
    });

    API.on('call:ended', () => {
      toast('انتهت المكالمة');
      endCallUI(false);
    });
  }

  // =====================================================================
  // SIDEBAR RENDERING (Chats / Status / Calls / Groups / Settings)
  // =====================================================================
  function switchTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.rail-btn[data-tab], .mob-nav-btn[data-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    const isChatsOrGroups = tab === 'chats' || tab === 'groups';
    $('chatFilterChips').classList.toggle('hidden', tab !== 'chats');
    $('sidebarSearchWrap').classList.toggle('hidden', tab === 'settings');
    $('sidebarFab').classList.toggle('hidden', tab === 'settings');
    if (tab === 'status') loadStatuses().then(renderSidebar);
    if (tab === 'calls') loadCalls().then(renderSidebar);
    renderSidebar();
    if (!isChatsOrGroups && window.innerWidth <= 820) {
      $('appShell').classList.remove('mobile-chat-open');
    }
  }

  function renderSidebar() {
    const box = $('sidebarContent');
    if (state.activeTab === 'chats') renderChatsList(box, false);
    else if (state.activeTab === 'groups') renderChatsList(box, true);
    else if (state.activeTab === 'status') renderStatusTab(box);
    else if (state.activeTab === 'calls') renderCallsTab(box);
    else if (state.activeTab === 'settings') renderSettingsTab(box);
  }

  function renderChatsList(box, groupsOnly) {
    const q = state.searchQuery.trim().toLowerCase();
    let list = state.chats.slice();

    if (groupsOnly) {
      list = list.filter((c) => c.type === 'group');
    } else {
      if (state.chatFilter === 'archived') list = list.filter((c) => c.isArchived);
      else list = list.filter((c) => !c.isArchived);

      if (state.chatFilter === 'unread') list = list.filter((c) => c.unreadCount > 0);
      if (state.chatFilter === 'groups') list = list.filter((c) => c.type === 'group');
      if (state.chatFilter === 'verified') list = list.filter((c) => c.type === 'direct' && c.otherUser?.isVerified);
    }

    if (q) {
      list = list.filter((c) => {
        const name = (c.type === 'group' ? c.name : c.otherUser?.name || '').toLowerCase();
        const uname = (c.otherUser?.username || '').toLowerCase();
        const preview = msgPreviewText(c.lastMessage).toLowerCase();
        return name.includes(q) || uname.includes(q) || preview.includes(q);
      });
    }

    if (!list.length) {
      box.innerHTML = `<div style="padding:40px 20px;text-align:center;color:var(--text-muted);">
        <div style="font-size:38px;margin-bottom:8px;">💬</div>
        <div style="font-weight:700;">لا توجد محادثات هنا حالياً</div>
        <button class="btn-primary" style="width:auto;margin-top:14px;padding:8px 18px;font-size:13px;" onclick="window.__dinkiNewChat()">ابدأ محادثة جديدة</button>
      </div>`;
      return;
    }

    box.innerHTML = list.map((c) => {
      const isGrp = c.type === 'group';
      const title = isGrp ? c.name : (c.otherUser?.name || 'مستخدم');
      const avatarEntity = isGrp ? { name: c.name, avatar: c.avatar, avatarColor: c.avatarColor } : c.otherUser;
      const online = !isGrp && c.otherUser?.online;
      const typing = state.typingMap[c.id];
      const preview = typing ? typing.mode : msgPreviewText(c.lastMessage);
      const isOut = c.lastMessage?.senderId === state.user?.id;
      const timeStr = c.lastMessage ? formatTime(c.lastMessage.createdAt) : '';

      return `<div class="chat-item ${c.id === state.activeChatId ? 'active' : ''}" data-chat-id="${esc(c.id)}">
        <div class="avatar-wrap">
          ${avatarHtml(avatarEntity)}
          ${online ? '<span class="online-dot"></span>' : ''}
        </div>
        <div class="chat-item-body">
          <div class="chat-item-top">
            <span class="chat-name">
              <span class="name-text">${esc(title)}</span>
              ${!isGrp ? verifiedBadgeHtml(c.otherUser) : ''}
              ${!isGrp && c.otherUser?.isBanned ? '<span class="banned-tag">محظور</span>' : ''}
            </span>
            <span class="chat-time ${c.unreadCount > 0 ? 'unread' : ''}">${esc(timeStr)}</span>
          </div>
          <div class="chat-item-bottom">
            <span class="chat-preview ${typing ? 'typing' : ''}">
              ${!typing && isOut ? tickHtml(c.lastMessage, c) : ''}
              <span>${esc(preview)}</span>
            </span>
            <span class="chat-badges">
              ${c.isMuted ? '<span title="مكتوم">🔇</span>' : ''}
              ${c.isPinned ? '<span class="pin-icon" title="مثبت">📌</span>' : ''}
              ${c.unreadCount > 0 ? `<span class="unread-pill">${c.unreadCount}</span>` : ''}
            </span>
          </div>
        </div>
      </div>`;
    }).join('');

    box.querySelectorAll('.chat-item').forEach((el) => {
      el.onclick = () => openChat(el.dataset.chatId);
    });
  }

  function renderStatusTab(box) {
    const mine = state.statuses.filter((s) => s.userId === state.user?.id);
    const others = state.statuses.filter((s) => s.userId !== state.user?.id);

    box.innerHTML = `
      <div class="chat-item" id="addStatusBtn">
        <div class="status-ring" style="border-style:dashed;border-color:var(--primary);">
          ${avatarHtml(state.user, 'sm')}
        </div>
        <div class="chat-item-body">
          <div class="chat-item-top"><span class="chat-name">حالتي (إضافة حالة جديدة)</span></div>
          <div class="chat-preview">شارك نصاً أو صورة مع أصدقائك لمدة 24 ساعة</div>
        </div>
      </div>
      ${mine.length ? `<div style="padding:10px 14px 4px;font-size:12px;font-weight:800;color:var(--primary);">حالاتي المنشورة (${mine.length})</div>` : ''}
      ${mine.map((s) => statusItemHtml(s, true)).join('')}
      <div style="padding:12px 14px 4px;font-size:12px;font-weight:800;color:var(--text-muted);">التحديثات الأخيرة</div>
      ${others.length ? others.map((s) => statusItemHtml(s, false)).join('') : '<div style="padding:20px;text-align:center;color:var(--text-muted);">لا توجد حالات حديثة حالياً</div>'}
    `;

    $('addStatusBtn').onclick = openNewStatusModal;
    box.querySelectorAll('[data-status-id]').forEach((el) => {
      el.onclick = () => openStoryViewer(el.dataset.statusId);
    });
  }

  function statusItemHtml(s, isMine) {
    const seen = (s.viewers || []).includes(state.user?.id);
    return `<div class="chat-item" data-status-id="${esc(s.id)}">
      <div class="status-ring ${seen || isMine ? 'seen' : ''}">
        ${avatarHtml(s.user, 'sm')}
      </div>
      <div class="chat-item-body">
        <div class="chat-item-top">
          <span class="chat-name">${esc(s.user?.name || '')} ${verifiedBadgeHtml(s.user)}</span>
          <span class="chat-time">${formatTime(s.createdAt)}</span>
        </div>
        <div class="chat-preview">${isMine ? `👁️ ${s.viewers?.length || 0} مشاهدة • ` : ''}${esc(s.type === 'image' ? '🖼️ صورة' : s.text.slice(0, 40))}</div>
      </div>
    </div>`;
  }

  function renderCallsTab(box) {
    box.innerHTML = `
      <div class="chat-item" id="createCallLinkBtn">
        <div class="avatar" style="background:var(--accent);font-size:20px;">🔗</div>
        <div class="chat-item-body">
          <div class="chat-item-top"><span class="chat-name">إنشاء رابط مكالمة</span></div>
          <div class="chat-preview">شارك رابطاً لدعوة الأصدقاء لمكالمة فورية</div>
        </div>
      </div>
      <div style="padding:12px 14px 4px;font-size:12px;font-weight:800;color:var(--text-muted);">سجل المكالمات</div>
      ${state.calls.length ? state.calls.map((c) => {
        const isOut = c.callerId === state.user?.id;
        const peer = isOut ? c.callee : c.caller;
        const missed = c.status === 'missed' || c.status === 'declined';
        return `<div class="chat-item">
          ${avatarHtml(peer)}
          <div class="chat-item-body">
            <div class="chat-item-top">
              <span class="chat-name" style="${missed && !isOut ? 'color:var(--danger);' : ''}">
                ${esc(peer?.name || 'مستخدم')} ${verifiedBadgeHtml(peer)}
              </span>
              <button class="icon-btn" style="color:var(--primary);" data-call-peer="${esc(peer?.id || '')}" data-call-type="${c.type}" title="اتصال">
                ${c.type === 'video' ? '📹' : '📞'}
              </button>
            </div>
            <div class="chat-preview" style="${missed && !isOut ? 'color:var(--danger);' : ''}">
              <span>${isOut ? '↗️ صادرة' : (missed ? '↙️ فائتة' : '↙️ واردة')}</span>
              <span>• ${formatTime(c.createdAt)}</span>
              ${c.duration ? `<span>• ${formatDuration(c.duration)}</span>` : ''}
            </div>
          </div>
        </div>`;
      }).join('') : '<div style="padding:24px;text-align:center;color:var(--text-muted);">لا توجد مكالمات مسجلة بعد</div>'}
    `;

    $('createCallLinkBtn').onclick = () => {
      const link = `${location.origin}/?call=${Date.now().toString(36)}`;
      navigator.clipboard?.writeText(link).catch(() => {});
      toast('تم نسخ رابط المكالمة بنجاح 🔗', 'success');
    };
    box.querySelectorAll('[data-call-peer]').forEach((btn) => {
      btn.onclick = () => {
        const peer = findUserById(btn.dataset.callPeer);
        if (peer) startCall(peer, btn.dataset.callType);
      };
    });
  }

  function renderSettingsTab(box) {
    const u = state.user;
    const isDark = document.documentElement.getAttribute('data-theme') === 'whatsapp-dark';
    box.innerHTML = `
      <div class="settings-profile-card" id="setEditProfileBtn">
        ${avatarHtml(u, 'lg')}
        <div style="flex:1;min-width:0;">
          <div style="font-size:17px;font-weight:800;display:flex;align-items:center;gap:5px;">
            ${esc(u.name)} ${verifiedBadgeHtml(u, true)}
          </div>
          <div style="font-size:12.5px;color:var(--text-muted);margin:2px 0;">${esc(u.about || '')}</div>
          <div style="font-size:12px;color:var(--primary);font-weight:700;" dir="ltr">${esc(u.phone || '@' + u.username)}</div>
        </div>
      </div>

      ${u.isAdmin ? `
      <div class="settings-item" id="setOpenAdminBtn" style="background:rgba(217,119,6,0.08);">
        <div class="si-icon" style="background:rgba(217,119,6,0.2);color:#d97706;">🛡️</div>
        <div class="si-body">
          <strong>لوحة المدير الكاملة</strong>
          <small>توثيق الحسابات، الباند، تغيير الثيم، الإعلانات والرقابة</small>
        </div>
      </div>` : ''}

      <div class="settings-item" id="setDarkToggleBtn">
        <div class="si-icon">${isDark ? '☀️' : '🌙'}</div>
        <div class="si-body">
          <strong>المظهر (فاتح / داكن)</strong>
          <small>${isDark ? 'التبديل إلى الوضع النهاري الكلاسيكي' : 'التبديل إلى الوضع الليلي المريح للعين'}</small>
        </div>
      </div>

      <div class="settings-item" id="setWallpaperBtn">
        <div class="si-icon">🖼️</div>
        <div class="si-body">
          <strong>خلفية الدردشة</strong>
          <small>اختيار نقش أو لون خلفية المحادثات</small>
        </div>
      </div>

      <div class="settings-item" id="setSoundToggleBtn">
        <div class="si-icon">${state.soundEnabled ? '🔔' : '🔕'}</div>
        <div class="si-body">
          <strong>أصوات الإشعارات والرسائل</strong>
          <small>${state.soundEnabled ? 'مفعّلة' : 'مكتومة'}</small>
        </div>
      </div>

      <div class="settings-item" id="setStarredBtn">
        <div class="si-icon">⭐</div>
        <div class="si-body">
          <strong>الرسائل المميزة بنجمة</strong>
          <small>عرض كل الرسائل التي حفظتها</small>
        </div>
      </div>

      <div class="settings-item" id="setServerUrlBtn">
        <div class="si-icon">🌐</div>
        <div class="si-body">
          <strong>اتصال السيرفر</strong>
          <small>${API.isOfflineMode() ? 'الوضع المحلي المدمج (اضغط لربط سيرفر مباشر)' : 'متصل بالسيرفر المباشر ✅'}</small>
        </div>
      </div>

      ${state.apkInfo?.available ? `
      <a class="settings-item" href="${state.apkInfo.url}" download="DinkiChat.apk" style="text-decoration:none;color:inherit;">
        <div class="si-icon" style="background:rgba(37,211,102,0.18);color:#047857;">📲</div>
        <div class="si-body">
          <strong>تحميل تطبيق Android (APK)</strong>
          <small>DinkiChat.apk • ${state.apkInfo.sizeLabel} • تثبيت مباشر</small>
        </div>
      </a>` : ''}

      <div class="settings-item" id="setAboutBtn">
        <div class="si-icon">ℹ️</div>
        <div class="si-body">
          <strong>حول Dinki Chat</strong>
          <small>${esc(state.settings.copyrightText || 'جميع الحقوق محفوظة © 2026 عبدالرحمن سعد')}</small>
        </div>
      </div>

      <div class="settings-item" id="setLogoutBtn">
        <div class="si-icon" style="background:var(--danger-bg);color:var(--danger);">🚪</div>
        <div class="si-body">
          <strong style="color:var(--danger);">تسجيل الخروج</strong>
          <small>الخروج من حساب ${esc(u.username)}</small>
        </div>
      </div>
    `;

    $('setEditProfileBtn').onclick = openEditProfileModal;
    $('setOpenAdminBtn')?.addEventListener('click', openAdminDashboard);
    $('setDarkToggleBtn').onclick = () => {
      const next = isDark ? 'whatsapp-light' : 'whatsapp-dark';
      localStorage.setItem('dinki_local_theme', next);
      applySettings(state.settings);
      renderSettingsTab(box);
    };
    $('setWallpaperBtn').onclick = openWallpaperPickerModal;
    $('setSoundToggleBtn').onclick = () => {
      state.soundEnabled = !state.soundEnabled;
      localStorage.setItem('dinki_sound', state.soundEnabled ? '1' : '0');
      renderSettingsTab(box);
    };
    $('setStarredBtn').onclick = openStarredModal;
    $('setServerUrlBtn').onclick = openServerUrlModal;
    $('setAboutBtn').onclick = () => openModal(`
      <div style="text-align:center;">
        <img src="./assets/logo-192.png" style="width:76px;height:76px;border-radius:18px;margin-bottom:10px;" />
        <h3>Dinki Chat v1.0.0</h3>
        <p style="color:var(--text-secondary);line-height:1.7;">تطبيق محادثات ومكالمات فورية متكامل مع نظام توثيق الحسابات ولوحة تحكم شاملة للمدير.</p>
        <p style="font-weight:800;color:var(--primary);margin:14px 0;">${esc(state.settings.copyrightText || 'جميع الحقوق محفوظة © 2026 عبدالرحمن سعد')}</p>
        <button class="btn-primary" onclick="document.getElementById('modalContainer').classList.add('hidden')">حسناً</button>
      </div>
    `);
    $('setLogoutBtn').onclick = logout;
  }

  // =====================================================================
  // ACTIVE CHAT & MESSAGES
  // =====================================================================
  async function openChat(chatId) {
    state.activeChatId = chatId;
    state.replyTo = null;
    state.editingMsg = null;
    $('replyBar').classList.add('hidden');
    $('chatEmptyState').classList.add('hidden');
    $('activeChatView').classList.remove('hidden');
    $('appShell').classList.add('mobile-chat-open');
    $('infoDrawer').classList.add('hidden');

    renderChatHeader();
    renderSidebar();

    try {
      const res = await API.req('GET', `/api/chats/${chatId}/messages`);
      state.messages = res.messages || [];
      renderMessages(true);
      await loadChats();
      renderSidebar();
      updateGlobalUnreadBadge();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function renderChatHeader() {
    const chat = getActiveChat();
    if (!chat) return;
    const isGrp = chat.type === 'group';
    const title = isGrp ? chat.name : (chat.otherUser?.name || 'مستخدم');
    const entity = isGrp ? { name: chat.name, avatar: chat.avatar, avatarColor: chat.avatarColor } : chat.otherUser;

    $('chatHeaderAvatar').innerHTML = avatarHtml(entity, 'sm');
    $('chatHeaderName').innerHTML = `<span>${esc(title)}</span> ${!isGrp ? verifiedBadgeHtml(chat.otherUser, true) : ''}`;

    const typing = state.typingMap[chat.id];
    if (typing) {
      $('chatHeaderStatus').textContent = isGrp ? `${typing.name}: ${typing.mode}` : typing.mode;
    } else if (isGrp) {
      $('chatHeaderStatus').textContent = `${chat.participants?.length || 0} عضو — اضغط لمعلومات المجموعة`;
    } else {
      $('chatHeaderStatus').textContent = formatLastSeen(chat.otherUser?.lastSeen, chat.otherUser?.online);
    }
  }

  function renderMessages(scrollToBottom = false) {
    const area = $('messagesArea');
    const chat = getActiveChat();
    if (!chat) return;
    const q = state.inChatQuery.trim().toLowerCase();
    const list = q
      ? state.messages.filter((m) => (m.text || '').toLowerCase().includes(q) || (m.mediaName || '').toLowerCase().includes(q))
      : state.messages;

    let lastDate = '';
    let lastSender = '';
    let html = '';

    list.forEach((m) => {
      const dLabel = formatDateLabel(m.createdAt);
      if (dLabel !== lastDate) {
        html += `<div class="date-divider">${esc(dLabel)}</div>`;
        lastDate = dLabel;
        lastSender = '';
      }
      if (m.type === 'system') {
        html += `<div class="system-msg">${esc(m.text)}</div>`;
        lastSender = '';
        return;
      }

      const isOut = m.senderId === state.user?.id;
      const firstInGroup = m.senderId !== lastSender;
      lastSender = m.senderId;
      const sender = findUserById(m.senderId) || chat.members?.find((x) => x.id === m.senderId);
      const reactionsArr = Object.entries(m.reactions || {});
      const hasReactions = reactionsArr.length > 0;

      // Reply quote
      let replyHtml = '';
      if (m.replyTo && !m.deletedForEveryone) {
        const orig = state.messages.find((x) => x.id === m.replyTo);
        if (orig) {
          const origSender = findUserById(orig.senderId);
          replyHtml = `<div class="msg-reply-box" data-jump="${esc(orig.id)}">
            <strong>${esc(origSender?.name || 'رسالة')}</strong>
            <span>${esc(msgPreviewText(orig))}</span>
          </div>`;
        }
      }

      // Body by message type
      let bodyHtml = '';
      if (m.deletedForEveryone) {
        bodyHtml = `<div class="msg-deleted">🚫 تم حذف هذه الرسالة</div>`;
      } else if (m.type === 'image' && m.mediaUrl) {
        bodyHtml = `<img class="msg-media-img" src="${esc(m.mediaUrl)}" alt="صورة" data-zoom="${esc(m.mediaUrl)}" />` +
          (m.text ? `<div class="msg-text">${esc(m.text)}</div>` : '');
      } else if (m.type === 'video' && m.mediaUrl) {
        bodyHtml = `<video class="msg-media-video" src="${esc(m.mediaUrl)}" controls></video>` +
          (m.text ? `<div class="msg-text">${esc(m.text)}</div>` : '');
      } else if (m.type === 'audio' && m.mediaUrl) {
        bodyHtml = `<div class="msg-audio-player">
          <audio src="${esc(m.mediaUrl)}" controls></audio>
        </div>`;
      } else if (m.type === 'file' && m.mediaUrl) {
        bodyHtml = `<a class="msg-file-card" href="${esc(m.mediaUrl)}" download="${esc(m.mediaName || 'file')}">
          <span style="font-size:26px;">📄</span>
          <div><strong>${esc(m.mediaName || 'ملف مرفق')}</strong><div style="font-size:11px;opacity:0.7;">اضغط للتحميل</div></div>
        </a>`;
      } else if (m.type === 'location' && m.location) {
        bodyHtml = `<div class="msg-location-card">
          <strong>📍 موقع مشارك</strong>
          <span>${esc(m.location.label || 'القاهرة، مصر')}</span>
          <a href="https://maps.google.com/?q=${m.location.lat},${m.location.lng}" target="_blank" rel="noopener" style="color:var(--primary);font-weight:700;">فتح على الخريطة ↗</a>
        </div>`;
      } else if (m.type === 'contact' && m.contact) {
        bodyHtml = `<div class="msg-file-card">
          <span style="font-size:24px;">👤</span>
          <div><strong>${esc(m.contact.name)}</strong><div style="font-size:11.5px;opacity:0.75;" dir="ltr">${esc(m.contact.phone || '')}</div></div>
        </div>`;
      } else if (m.type === 'poll' && m.poll) {
        const totalVotes = m.poll.options.reduce((a, o) => a + (o.votes?.length || 0), 0);
        bodyHtml = `<div class="poll-box">
          <div class="poll-q">📊 ${esc(m.poll.question)}</div>
          ${m.poll.options.map((o) => {
            const cnt = o.votes?.length || 0;
            const pct = totalVotes ? Math.round((cnt / totalVotes) * 100) : 0;
            const voted = (o.votes || []).includes(state.user?.id);
            return `<div class="poll-opt" data-vote-msg="${esc(m.id)}" data-vote-opt="${esc(o.id)}">
              <div class="poll-opt-fill" style="width:${pct}%;"></div>
              <div class="poll-opt-content">
                <span>${voted ? '✅ ' : ''}${esc(o.text)}</span>
                <span>${cnt} (${pct}%)</span>
              </div>
            </div>`;
          }).join('')}
        </div>`;
      } else {
        bodyHtml = `<div class="msg-text">${esc(m.text)}</div>`;
      }

      const reactSummary = {};
      reactionsArr.forEach(([, em]) => { reactSummary[em] = (reactSummary[em] || 0) + 1; });

      html += `<div class="msg-row ${isOut ? 'out' : 'in'} ${firstInGroup ? 'first-in-group' : ''} ${hasReactions ? 'has-reactions' : ''}" id="msg_${esc(m.id)}" data-msg-id="${esc(m.id)}">
        <div class="msg-bubble">
          ${!m.deletedForEveryone ? `<button class="msg-hover-trigger" data-ctx-msg="${esc(m.id)}" title="خيارات">▾</button>` : ''}
          ${chat.type === 'group' && !isOut && firstInGroup ? `<div class="msg-sender-name" style="color:${esc(sender?.avatarColor || '#008069')}">${esc(sender?.name || 'عضو')} ${verifiedBadgeHtml(sender)}</div>` : ''}
          ${m.forwarded ? `<div class="msg-forwarded">↪️ مُعاد توجيهها</div>` : ''}
          ${replyHtml}
          ${bodyHtml}
          <div class="msg-meta">
            ${(state.user?.starredMessages || []).includes(m.id) ? '<span>⭐</span>' : ''}
            ${m.edited ? '<span>معدلة</span>' : ''}
            <span>${formatTime(m.createdAt)}</span>
            ${isOut ? tickHtml(m, chat) : ''}
          </div>
          ${hasReactions ? `<div class="msg-reactions">${Object.entries(reactSummary).map(([em, c]) => `${em}${c > 1 ? `<small>${c}</small>` : ''}`).join(' ')}</div>` : ''}
        </div>
      </div>`;
    });

    area.innerHTML = html;

    // Bind message events
    area.querySelectorAll('[data-ctx-msg]').forEach((btn) => {
      btn.onclick = (e) => { e.stopPropagation(); openMessageContextMenu(e, btn.dataset.ctxMsg); };
    });
    area.querySelectorAll('.msg-bubble').forEach((b) => {
      b.oncontextmenu = (e) => {
        e.preventDefault();
        openMessageContextMenu(e, b.closest('.msg-row').dataset.msgId);
      };
    });
    area.querySelectorAll('[data-zoom]').forEach((img) => {
      img.onclick = () => {
        $('lightboxImg').src = img.dataset.zoom;
        $('lightbox').classList.remove('hidden');
      };
    });
    area.querySelectorAll('[data-vote-msg]').forEach((opt) => {
      opt.onclick = async () => {
        await API.req('POST', `/api/messages/${opt.dataset.voteMsg}/vote`, { optionId: opt.dataset.voteOpt });
      };
    });

    if (scrollToBottom) area.scrollTop = area.scrollHeight;
  }

  function openMessageContextMenu(event, msgId) {
    const m = state.messages.find((x) => x.id === msgId);
    if (!m || m.deletedForEveryone) return;
    const isMine = m.senderId === state.user?.id || state.user?.isAdmin;
    const menu = $('contextMenu');
    menu.innerHTML = `
      <div class="ctx-reactions">
        ${['❤️', '😂', '😮', '😢', '🙏', '👍'].map((em) => `<button data-react="${em}">${em}</button>`).join('')}
      </div>
      <button class="ctx-item" data-act="reply">↩️ رد</button>
      ${m.text ? `<button class="ctx-item" data-act="copy">📋 نسخ النص</button>` : ''}
      <button class="ctx-item" data-act="star">⭐ تمييز بنجمة</button>
      ${isMine && m.type === 'text' ? `<button class="ctx-item" data-act="edit">✏️ تعديل</button>` : ''}
      <button class="ctx-item danger" data-act="del-me">🗑️ حذف لدي</button>
      ${isMine ? `<button class="ctx-item danger" data-act="del-all">⚠️ حذف لدى الجميع</button>` : ''}
    `;

    const x = Math.min(window.innerWidth - 210, Math.max(10, event.clientX - 90));
    const y = Math.min(window.innerHeight - 280, Math.max(10, event.clientY));
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
    menu.classList.remove('hidden');

    menu.querySelectorAll('[data-react]').forEach((btn) => {
      btn.onclick = async () => {
        menu.classList.add('hidden');
        await API.req('POST', `/api/messages/${msgId}/react`, { emoji: btn.dataset.react });
      };
    });
    menu.querySelectorAll('[data-act]').forEach((btn) => {
      btn.onclick = async () => {
        menu.classList.add('hidden');
        const act = btn.dataset.act;
        if (act === 'reply') {
          state.replyTo = m;
          state.editingMsg = null;
          $('replyBarTitle').textContent = 'الرد على رسالة';
          $('replyBarPreview').textContent = msgPreviewText(m);
          $('replyBar').classList.remove('hidden');
          $('msgInput').focus();
        } else if (act === 'copy') {
          navigator.clipboard?.writeText(m.text || '').catch(() => {});
          toast('تم نسخ الرسالة 📋', 'success');
        } else if (act === 'star') {
          const r = await API.req('POST', `/api/messages/${msgId}/star`, {});
          state.user.starredMessages = r.starredMessages || [];
          renderMessages(false);
          toast(r.starred ? 'تمت إضافة نجمة للرسالة ⭐' : 'تمت إزالة النجمة');
        } else if (act === 'edit') {
          state.editingMsg = m;
          state.replyTo = null;
          $('replyBarTitle').textContent = 'تعديل الرسالة';
          $('replyBarPreview').textContent = m.text;
          $('replyBar').classList.remove('hidden');
          $('msgInput').value = m.text;
          $('msgInput').focus();
          updateSendBtnIcon();
        } else if (act === 'del-me') {
          await API.req('DELETE', `/api/messages/${msgId}?scope=me`);
          state.messages = state.messages.filter((x) => x.id !== msgId);
          renderMessages(false);
        } else if (act === 'del-all') {
          await API.req('DELETE', `/api/messages/${msgId}?scope=everyone`);
        }
      };
    });
  }

  async function sendTextMessage() {
    const inp = $('msgInput');
    const text = inp.value.trim();
    if (!text || !state.activeChatId) return;

    try {
      if (state.editingMsg) {
        await API.req('PATCH', `/api/messages/${state.editingMsg.id}`, { text });
        state.editingMsg = null;
        $('replyBar').classList.add('hidden');
        inp.value = '';
        updateSendBtnIcon();
        return;
      }

      const payload = {
        type: 'text',
        text,
        replyTo: state.replyTo?.id || null,
      };
      inp.value = '';
      inp.style.height = 'auto';
      state.replyTo = null;
      $('replyBar').classList.add('hidden');
      updateSendBtnIcon();

      const res = await API.req('POST', `/api/chats/${state.activeChatId}/messages`, payload);
      if (res.message && !state.messages.some((m) => m.id === res.message.id)) {
        state.messages.push(res.message);
        renderMessages(true);
      }
      playTone(620, 0.05);
      API.emit('typing:stop', { chatId: state.activeChatId });
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function updateSendBtnIcon() {
    const hasText = $('msgInput').value.trim().length > 0;
    $('sendOrMicIcon').textContent = hasText ? '➤' : (state.mediaRecorder ? '⏹' : '🎤');
  }

  async function toggleVoiceRecording() {
    if (!state.activeChatId) return;
    if (state.mediaRecorder) {
      state.mediaRecorder.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      state.audioChunks = [];
      mr.ondataavailable = (e) => state.audioChunks.push(e.data);
      mr.onstop = async () => {
        clearInterval(state.recordingTimer);
        state.mediaRecorder = null;
        stream.getTracks().forEach((t) => t.stop());
        $('sendOrMicBtn').classList.remove('recording');
        updateSendBtnIcon();
        const blob = new Blob(state.audioChunks, { type: 'audio/webm' });
        const file = new File([blob], `voice_${Date.now()}.webm`, { type: 'audio/webm' });
        try {
          const up = await API.upload(file);
          await API.req('POST', `/api/chats/${state.activeChatId}/messages`, {
            type: 'audio',
            mediaUrl: up.url,
            mediaName: file.name,
            audioDuration: state.recordingSec,
          });
          toast('تم إرسال المقطع الصوتي 🎤', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      };
      mr.start();
      state.mediaRecorder = mr;
      state.recordingSec = 0;
      $('sendOrMicBtn').classList.add('recording');
      $('sendOrMicIcon').textContent = '⏹';
      toast('جاري التسجيل الصوتي... اضغط مرة أخرى للإرسال');
      API.emit('typing', { chatId: state.activeChatId, mode: 'recording' });
      state.recordingTimer = setInterval(() => { state.recordingSec++; }, 1000);
    } catch {
      toast('يرجى السماح بصلاحية الميكروفون لتسجيل الرسائل الصوتية', 'error');
    }
  }

  // =====================================================================
  // INFO DRAWER (Contact / Group Details)
  // =====================================================================
  function toggleInfoDrawer() {
    const d = $('infoDrawer');
    if (!d.classList.contains('hidden')) {
      d.classList.add('hidden');
      return;
    }
    const chat = getActiveChat();
    if (!chat) return;
    const isGrp = chat.type === 'group';
    const other = chat.otherUser;

    if (isGrp) {
      d.innerHTML = `
        <div class="drawer-header">
          <button class="icon-btn" id="closeDrawerBtn">✕</button>
          <span>معلومات المجموعة</span>
        </div>
        <div class="drawer-card">
          <div style="display:flex;justify-content:center;margin-bottom:10px;">${avatarHtml({ name: chat.name, avatar: chat.avatar, avatarColor: chat.avatarColor }, 'xl')}</div>
          <h3 style="margin:0 0 4px;">${esc(chat.name)}</h3>
          <div style="font-size:12.5px;color:var(--text-muted);">${chat.participants?.length || 0} عضو</div>
          <p style="font-size:13px;color:var(--text-secondary);margin:10px 0 0;">${esc(chat.description || '')}</p>
        </div>
        <div class="drawer-section">
          <h4>أعضاء المجموعة</h4>
          ${(chat.members || []).map((m) => `
            <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);">
              ${avatarHtml(m, 'sm')}
              <div style="flex:1;min-width:0;">
                <div style="font-weight:700;display:flex;align-items:center;gap:4px;">${esc(m.name)} ${verifiedBadgeHtml(m)}</div>
                <div style="font-size:11.5px;color:var(--text-muted);">${(chat.admins || []).includes(m.id) ? 'مشرف المجموعة' : esc(m.roleLabel || 'عضو')}</div>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    } else if (other) {
      d.innerHTML = `
        <div class="drawer-header">
          <button class="icon-btn" id="closeDrawerBtn">✕</button>
          <span>معلومات جهة الاتصال</span>
        </div>
        <div class="drawer-card">
          <div style="display:flex;justify-content:center;margin-bottom:10px;">${avatarHtml(other, 'xl')}</div>
          <h3 style="margin:0 0 4px;display:inline-flex;align-items:center;gap:5px;">
            ${esc(other.name)} ${verifiedBadgeHtml(other, true)}
          </h3>
          <div style="font-size:13px;color:var(--text-muted);" dir="ltr">${esc(other.phone || '@' + other.username)}</div>
          <div style="display:flex;justify-content:center;gap:14px;margin-top:16px;">
            <button class="btn-secondary" id="drAudioCallBtn">📞 اتصال</button>
            <button class="btn-secondary" id="drVideoCallBtn">📹 فيديو</button>
          </div>
        </div>
        <div class="drawer-section">
          <h4>النبذة التعريفية</h4>
          <div style="font-size:13.5px;">${esc(other.about || 'متاح على Dinki Chat')}</div>
        </div>
        <div class="drawer-section" style="display:flex;flex-direction:column;gap:8px;">
          <button class="btn-secondary" id="drPinBtn">${chat.isPinned ? 'إلغاء تثبيت المحادثة' : '📌 تثبيت المحادثة'}</button>
          <button class="btn-secondary" id="drMuteBtn">${chat.isMuted ? 'إلغاء الكتم' : '🔇 كتم الإشعارات'}</button>
          <button class="btn-secondary" id="drArchiveBtn">${chat.isArchived ? 'إخراج من الأرشيف' : '🗄️ أرشفة المحادثة'}</button>
          <button class="btn-danger" id="drBlockBtn">${chat.isBlocked ? 'إلغاء حظر المستخدم' : '🚫 حظر المستخدم'}</button>
          <button class="btn-secondary" id="drReportBtn" style="color:var(--danger);">🚩 الإبلاغ عن الحساب</button>
        </div>
      `;
      $('drAudioCallBtn').onclick = () => startCall(other, 'audio');
      $('drVideoCallBtn').onclick = () => startCall(other, 'video');
      $('drPinBtn').onclick = async () => { await API.req('POST', `/api/chats/${chat.id}/toggle`, { action: 'pin' }); await loadChats(); renderSidebar(); toggleInfoDrawer(); };
      $('drMuteBtn').onclick = async () => { await API.req('POST', `/api/chats/${chat.id}/toggle`, { action: 'mute' }); await loadChats(); renderSidebar(); toggleInfoDrawer(); };
      $('drArchiveBtn').onclick = async () => { await API.req('POST', `/api/chats/${chat.id}/toggle`, { action: 'archive' }); await loadChats(); renderSidebar(); toggleInfoDrawer(); };
      $('drBlockBtn').onclick = async () => {
        const r = await API.req('POST', `/api/users/${other.id}/block`, {});
        toast(r.blocked ? 'تم حظر المستخدم' : 'تم إلغاء الحظر');
        await loadChats();
        toggleInfoDrawer();
      };
      $('drReportBtn').onclick = () => openReportModal(other);
    }

    d.classList.remove('hidden');
    $('closeDrawerBtn').onclick = () => d.classList.add('hidden');
  }

  // =====================================================================
  // WEBRTC VOICE & VIDEO CALLING
  // =====================================================================
  function startRingtone() {
    stopRingtone();
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      state.call.ringCtx = ctx;
      const playBurst = () => {
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const g = ctx.createGain();
        o1.frequency.value = 440;
        o2.frequency.value = 480;
        g.gain.value = 0.04;
        o1.connect(g); o2.connect(g); g.connect(ctx.destination);
        o1.start(); o2.start();
        setTimeout(() => { try { o1.stop(); o2.stop(); } catch {} }, 600);
      };
      playBurst();
      state.call.ringInt = setInterval(playBurst, 2200);
    } catch {}
  }

  function stopRingtone() {
    clearInterval(state.call.ringInt);
    state.call.ringInt = null;
    if (state.call.ringCtx) {
      try { state.call.ringCtx.close(); } catch {}
      state.call.ringCtx = null;
    }
  }

  function startCallTimer() {
    clearInterval(state.call.timerInt);
    state.call.seconds = 0;
    $('callStateText').textContent = 'متصل • 00:00';
    state.call.timerInt = setInterval(() => {
      state.call.seconds++;
      $('callStateText').textContent = `متصل • ${formatDuration(state.call.seconds)}`;
    }, 1000);
  }

  async function startCall(peer, type = 'audio') {
    if (!state.settings.callsEnabled && !state.user?.isAdmin) {
      return toast('المكالمات معطلة حالياً من قبل الإدارة', 'error');
    }
    state.call.active = true;
    state.call.peer = peer;
    state.call.type = type;
    state.call.direction = 'outgoing';
    state.call.muted = false;
    state.call.videoOff = type !== 'video';

    renderCallOverlay(false);
    startRingtone();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });
      state.call.localStream = stream;
      if (type === 'video') {
        const lv = $('callLocalVideo');
        lv.srcObject = stream;
        lv.classList.remove('hidden');
      }
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      state.call.pc = pc;
      stream.getTracks().forEach((tr) => pc.addTrack(tr, stream));
      pc.onicecandidate = (e) => {
        if (e.candidate && state.call.id) {
          API.emit('call:ice', { callId: state.call.id, toUserId: peer.id, candidate: e.candidate });
        }
      };
      pc.ontrack = (e) => {
        const target = type === 'video' ? $('callRemoteVideo') : $('callRemoteAudio');
        target.srcObject = e.streams[0];
        if (type === 'video') target.classList.remove('hidden');
      };
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      API.emit('call:invite', { toUserId: peer.id, type, offer });
    } catch {
      // Graceful fallback when device has no mic/cam or permission denied
      API.emit('call:invite', { toUserId: peer.id, type });
      $('callStateText').textContent = 'جاري الرنين...';
    }
  }

  function handleIncomingCall({ callId, fromUser, type, offer }) {
    state.call.active = true;
    state.call.id = callId;
    state.call.peer = fromUser;
    state.call.type = type;
    state.call.direction = 'incoming';
    state.call.pendingOffer = offer;
    renderCallOverlay(true);
    startRingtone();
  }

  async function acceptIncomingCall() {
    stopRingtone();
    const { id, peer, type, pendingOffer } = state.call;
    renderCallOverlay(false);
    startCallTimer();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' });
      state.call.localStream = stream;
      if (type === 'video') {
        const lv = $('callLocalVideo');
        lv.srcObject = stream;
        lv.classList.remove('hidden');
      }
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      state.call.pc = pc;
      stream.getTracks().forEach((tr) => pc.addTrack(tr, stream));
      pc.onicecandidate = (e) => {
        if (e.candidate) API.emit('call:ice', { callId: id, toUserId: peer.id, candidate: e.candidate });
      };
      pc.ontrack = (e) => {
        const target = type === 'video' ? $('callRemoteVideo') : $('callRemoteAudio');
        target.srcObject = e.streams[0];
        if (type === 'video') target.classList.remove('hidden');
      };
      if (pendingOffer) {
        await pc.setRemoteDescription(new RTCSessionDescription(pendingOffer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        API.emit('call:answer', { callId: id, answer });
      } else {
        API.emit('call:answer', { callId: id });
      }
    } catch {
      API.emit('call:answer', { callId: id });
    }
  }

  function renderCallOverlay(isIncoming) {
    const ov = $('callOverlay');
    const peer = state.call.peer;
    $('callPeerName').innerHTML = `${esc(peer?.name || 'مستخدم')} ${verifiedBadgeHtml(peer, true)}`;
    $('callStateText').textContent = isIncoming
      ? (state.call.type === 'video' ? 'مكالمة فيديو واردة...' : 'مكالمة صوتية واردة...')
      : 'جاري الاتصال...';
    $('callCenterAvatar').innerHTML = `<div class="call-avatar-pulse">${avatarHtml(peer, 'xl')}</div>`;

    if (isIncoming) {
      $('callControls').innerHTML = `
        <button class="call-btn hangup" id="btnDeclineCall" title="رفض">✕</button>
        <button class="call-btn accept" id="btnAcceptCall" title="رد">📞</button>
      `;
      $('btnDeclineCall').onclick = () => {
        API.emit('call:decline', { callId: state.call.id });
        endCallUI(false);
      };
      $('btnAcceptCall').onclick = acceptIncomingCall;
    } else {
      $('callControls').innerHTML = `
        <button class="call-btn ${state.call.muted ? 'active' : ''}" id="btnMuteCall" title="كتم">🎙️</button>
        <button class="call-btn ${state.call.videoOff ? '' : 'active'}" id="btnVidCall" title="كاميرا">📹</button>
        <button class="call-btn hangup" id="btnHangupCall" title="إنهاء">📵</button>
      `;
      $('btnMuteCall').onclick = () => {
        state.call.muted = !state.call.muted;
        state.call.localStream?.getAudioTracks().forEach((t) => { t.enabled = !state.call.muted; });
        $('btnMuteCall').classList.toggle('active', state.call.muted);
      };
      $('btnVidCall').onclick = () => {
        state.call.videoOff = !state.call.videoOff;
        state.call.localStream?.getVideoTracks().forEach((t) => { t.enabled = !state.call.videoOff; });
        $('btnVidCall').classList.toggle('active', !state.call.videoOff);
      };
      $('btnHangupCall').onclick = () => endCallUI(true);
    }

    ov.classList.remove('hidden');
  }

  function endCallUI(notifyServer = true) {
    stopRingtone();
    clearInterval(state.call.timerInt);
    if (notifyServer && state.call.id) {
      API.emit('call:end', { callId: state.call.id, duration: state.call.seconds });
    } else if (notifyServer && state.call.peer && API.isOfflineMode()) {
      API.req('POST', '/api/calls/log', {
        calleeId: state.call.peer.id,
        type: state.call.type,
        status: state.call.seconds > 0 ? 'answered' : 'missed',
        duration: state.call.seconds,
      }).catch(() => {});
    }
    state.call.localStream?.getTracks().forEach((t) => t.stop());
    try { state.call.pc?.close(); } catch {}
    state.call.pc = null;
    state.call.localStream = null;
    state.call.active = false;
    state.call.id = null;
    $('callRemoteVideo').classList.add('hidden');
    $('callLocalVideo').classList.add('hidden');
    $('callOverlay').classList.add('hidden');
  }

  // =====================================================================
  // MODALS: New Chat, New Group, Status, Poll, Profile, Wallpaper, Server
  // =====================================================================
  window.__dinkiNewChat = openNewChatModal;

  async function openNewChatModal() {
    await loadUsers();
    openModal(`
      <h3>بدء محادثة جديدة</h3>
      <input id="ncSearch" class="field-input" placeholder="ابحث بالاسم أو اليوزر أو الهاتف..." style="margin-bottom:10px;" />
      <div id="ncList" style="max-height:320px;overflow-y:auto;"></div>
      <button class="btn-secondary" style="width:100%;margin-top:10px;" onclick="document.getElementById('modalContainer').classList.add('hidden')">إغلاق</button>
    `);
    const render = () => {
      const q = $('ncSearch').value.trim().toLowerCase();
      const users = state.allUsers.filter((u) => !q || u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q) || (u.phone || '').includes(q));
      $('ncList').innerHTML = users.map((u) => `
        <div class="chat-item" data-pick-uid="${esc(u.id)}" style="padding:8px;">
          ${avatarHtml(u, 'sm')}
          <div class="chat-item-body">
            <div class="chat-name">${esc(u.name)} ${verifiedBadgeHtml(u)}</div>
            <div class="chat-preview" dir="ltr">@${esc(u.username)} • ${esc(u.phone || '')}</div>
          </div>
        </div>
      `).join('');
      $('ncList').querySelectorAll('[data-pick-uid]').forEach((el) => {
        el.onclick = async () => {
          closeModal();
          const res = await API.req('POST', '/api/chats/direct', { userId: el.dataset.pickUid });
          await loadChats();
          openChat(res.chat.id);
        };
      });
    };
    render();
    $('ncSearch').oninput = render;
  }

  async function openNewGroupModal() {
    await loadUsers();
    openModal(`
      <h3>إنشاء مجموعة جديدة</h3>
      <div class="field-group" style="margin-bottom:10px;">
        <label>اسم المجموعة</label>
        <input id="ngName" class="field-input" placeholder="مثال: أصدقاء الجامعة" />
      </div>
      <div class="field-group" style="margin-bottom:10px;">
        <label>وصف المجموعة (اختياري)</label>
        <input id="ngDesc" class="field-input" placeholder="وصف مختصر..." />
      </div>
      <div style="font-size:12.5px;font-weight:700;margin-bottom:6px;">اختر الأعضاء:</div>
      <div style="max-height:190px;overflow-y:auto;margin-bottom:12px;">
        ${state.allUsers.map((u) => `
          <label style="display:flex;align-items:center;gap:10px;padding:7px;cursor:pointer;border-bottom:1px solid var(--border);">
            <input type="checkbox" class="ng-member-cb" value="${esc(u.id)}" />
            ${avatarHtml(u, 'xs')}
            <span>${esc(u.name)} ${verifiedBadgeHtml(u)}</span>
          </label>
        `).join('')}
      </div>
      <div style="display:flex;gap:8px;">
        <button id="ngCreateBtn" class="btn-primary">إنشاء المجموعة</button>
        <button class="btn-secondary" onclick="document.getElementById('modalContainer').classList.add('hidden')">إلغاء</button>
      </div>
    `);
    $('ngCreateBtn').onclick = async () => {
      const name = $('ngName').value.trim();
      const description = $('ngDesc').value.trim();
      const participantIds = Array.from(document.querySelectorAll('.ng-member-cb:checked')).map((c) => c.value);
      if (!name) return toast('اكتب اسم المجموعة', 'error');
      try {
        const res = await API.req('POST', '/api/chats/group', { name, description, participantIds });
        closeModal();
        await loadChats();
        openChat(res.chat.id);
        toast('تم إنشاء المجموعة بنجاح 🎉', 'success');
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  function openNewStatusModal() {
    openModal(`
      <h3>إضافة حالة جديدة (Story)</h3>
      <div class="field-group" style="margin-bottom:10px;">
        <label>اكتب نص الحالة</label>
        <textarea id="stText" class="field-input" rows="3" placeholder="ماذا يدور في ذهنك؟ ✨"></textarea>
      </div>
      <div class="field-group" style="margin-bottom:14px;">
        <label>لون الخلفية</label>
        <div style="display:flex;gap:8px;">
          ${['#008069', '#1E3A8A', '#9D174D', '#5B21B6', '#B45309', '#111827'].map((col) => `
            <button type="button" class="st-col-btn" data-col="${col}" style="width:34px;height:34px;border-radius:50%;background:${col};border:2px solid #fff;box-shadow:0 0 0 1px #ccc;"></button>
          `).join('')}
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        <button id="stSubmitBtn" class="btn-primary">نشر الحالة</button>
        <button class="btn-secondary" onclick="document.getElementById('modalContainer').classList.add('hidden')">إلغاء</button>
      </div>
    `);
    let bgColor = '#008069';
    document.querySelectorAll('.st-col-btn').forEach((b) => {
      b.onclick = () => { bgColor = b.dataset.col; toast('تم اختيار اللون'); };
    });
    $('stSubmitBtn').onclick = async () => {
      const text = $('stText').value.trim();
      if (!text) return toast('اكتب نصاً للحالة', 'error');
      await API.req('POST', '/api/statuses', { type: 'text', text, bgColor });
      closeModal();
      await loadStatuses();
      renderSidebar();
      toast('تم نشر حالتك بنجاح ✨', 'success');
    };
  }

  function openStoryViewer(statusId) {
    const s = state.statuses.find((x) => x.id === statusId);
    if (!s) return;
    $('storyUserMeta').innerHTML = `${avatarHtml(s.user, 'sm')} <div><strong style="display:flex;align-items:center;gap:4px;">${esc(s.user?.name)} ${verifiedBadgeHtml(s.user)}</strong><div style="font-size:11.5px;opacity:0.8;">${formatTime(s.createdAt)}</div></div>`;
    const content = $('storyContent');
    content.style.background = s.bgColor || '#008069';
    content.innerHTML = s.type === 'image' && s.mediaUrl ? `<img src="${esc(s.mediaUrl)}" />` : esc(s.text);
    $('storyViewer').classList.remove('hidden');
    API.req('POST', `/api/statuses/${s.id}/view`, {}).catch(() => {});

    clearInterval(state.storyTimer);
    let pct = 0;
    $('storyProgressFill').style.width = '0%';
    state.storyTimer = setInterval(() => {
      pct += 2;
      $('storyProgressFill').style.width = `${pct}%`;
      if (pct >= 100) {
        clearInterval(state.storyTimer);
        $('storyViewer').classList.add('hidden');
      }
    }, 100);
  }

  function openPollModal() {
    if (!state.activeChatId) return;
    openModal(`
      <h3>إنشاء استطلاع رأي 📊</h3>
      <div class="field-group" style="margin-bottom:10px;">
        <label>السؤال</label>
        <input id="plQ" class="field-input" placeholder="مثال: نتقابل فين بكرة؟" />
      </div>
      <div class="field-group" style="margin-bottom:8px;">
        <label>الخيار 1</label>
        <input id="plO1" class="field-input" placeholder="الخيار الأول" />
      </div>
      <div class="field-group" style="margin-bottom:8px;">
        <label>الخيار 2</label>
        <input id="plO2" class="field-input" placeholder="الخيار الثاني" />
      </div>
      <div class="field-group" style="margin-bottom:14px;">
        <label>الخيار 3 (اختياري)</label>
        <input id="plO3" class="field-input" placeholder="الخيار الثالث" />
      </div>
      <button id="plSendBtn" class="btn-primary">إرسال الاستطلاع</button>
    `);
    $('plSendBtn').onclick = async () => {
      const q = $('plQ').value.trim();
      const opts = [$('plO1').value, $('plO2').value, $('plO3').value].map((x) => x.trim()).filter(Boolean);
      if (!q || opts.length < 2) return toast('أدخل سؤالاً وخيارين على الأقل', 'error');
      await API.req('POST', `/api/chats/${state.activeChatId}/messages`, {
        type: 'poll',
        text: q,
        poll: { question: q, options: opts.map((t, i) => ({ id: `opt_${Date.now()}_${i}`, text: t, votes: [] })) },
      });
      closeModal();
    };
  }

  function openEditProfileModal() {
    const u = state.user;
    openModal(`
      <h3>تعديل الملف الشخصي</h3>
      <div style="text-align:center;margin-bottom:14px;">
        <div style="display:flex;justify-content:center;margin-bottom:8px;">${avatarHtml(u, 'xl')}</div>
        <label class="btn-secondary" style="cursor:pointer;font-size:12.5px;">
          📷 تغيير الصورة الشخصية
          <input id="epAvatarFile" type="file" accept="image/*" class="hidden" />
        </label>
      </div>
      <div class="field-group" style="margin-bottom:10px;">
        <label>الاسم</label>
        <input id="epName" class="field-input" value="${esc(u.name)}" />
      </div>
      <div class="field-group" style="margin-bottom:14px;">
        <label>النبذة (About)</label>
        <input id="epAbout" class="field-input" value="${esc(u.about || '')}" />
      </div>
      <button id="epSaveBtn" class="btn-primary">حفظ التعديلات</button>
    `);
    let newAvatar = u.avatar || '';
    $('epAvatarFile').onchange = async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try {
        const up = await API.upload(f);
        newAvatar = up.url;
        toast('تم رفع الصورة، اضغط حفظ ✅', 'success');
      } catch (err) { toast(err.message, 'error'); }
    };
    $('epSaveBtn').onclick = async () => {
      const res = await API.req('PATCH', '/api/users/me', {
        name: $('epName').value.trim(),
        about: $('epAbout').value.trim(),
        avatar: newAvatar,
      });
      state.user = res.user;
      $('railUserAvatar').innerHTML = avatarHtml(state.user, 'sm');
      renderSidebar();
      closeModal();
      toast('تم حفظ ملفك الشخصي ✅', 'success');
    };
  }

  function openWallpaperPickerModal() {
    openModal(`
      <h3>اختر خلفية المحادثة</h3>
      <div class="theme-grid" style="margin-bottom:14px;">
        ${WALLPAPERS.map((w) => `
          <div class="theme-card" data-wp="${w.id}">
            <div class="theme-swatch wallpaper-${w.id}" style="height:48px;"></div>
            <strong style="font-size:12px;">${w.name}</strong>
          </div>
        `).join('')}
      </div>
      <button class="btn-secondary" style="width:100%;" onclick="document.getElementById('modalContainer').classList.add('hidden')">إغلاق</button>
    `);
    document.querySelectorAll('[data-wp]').forEach((el) => {
      el.onclick = () => {
        localStorage.setItem('dinki_local_wallpaper', el.dataset.wp);
        applySettings(state.settings);
        toast('تم تغيير خلفية الدردشة 🖼️', 'success');
        closeModal();
      };
    });
  }

  function openReportModal(targetUser) {
    openModal(`
      <h3>الإبلاغ عن ${esc(targetUser.name)}</h3>
      <div class="field-group" style="margin-bottom:10px;">
        <label>سبب البلاغ</label>
        <input id="repReason" class="field-input" placeholder="مثال: إزعاج / سبام / انتحال شخصية" />
      </div>
      <div class="field-group" style="margin-bottom:14px;">
        <label>تفاصيل إضافية</label>
        <textarea id="repDetails" class="field-input" rows="3"></textarea>
      </div>
      <button id="repSendBtn" class="btn-danger" style="width:100%;">إرسال البلاغ للإدارة</button>
    `);
    $('repSendBtn').onclick = async () => {
      const reason = $('repReason').value.trim();
      if (!reason) return toast('حدد سبب البلاغ', 'error');
      await API.req('POST', '/api/reports', {
        reportedUserId: targetUser.id,
        reason,
        details: $('repDetails').value.trim(),
      });
      closeModal();
      toast('تم إرسال البلاغ لفريق الإدارة للمراجعة 🛡️', 'success');
    };
  }

  async function openStarredModal() {
    const res = await API.req('GET', '/api/messages/starred');
    const msgs = res.messages || [];
    openModal(`
      <h3>الرسائل المميزة بنجمة ⭐</h3>
      ${msgs.length ? msgs.map((m) => `<div style="padding:10px;border-bottom:1px solid var(--border);"><strong>${formatTime(m.createdAt)}</strong><div>${esc(msgPreviewText(m))}</div></div>`).join('') : '<p style="color:var(--text-muted);text-align:center;">لا توجد رسائل مميزة بنجمة بعد</p>'}
      <button class="btn-secondary" style="width:100%;margin-top:12px;" onclick="document.getElementById('modalContainer').classList.add('hidden')">إغلاق</button>
    `);
  }

  function openServerUrlModal() {
    openModal(`
      <h3>ربط سيرفر Dinki Chat المباشر</h3>
      <p style="font-size:12.5px;color:var(--text-secondary);line-height:1.6;">يمكنك تشغيل التطبيق محلياً أو ربطه برابط السيرفر الخاص بك (مثال: https://dinki.onrender.com).</p>
      <div class="field-group" style="margin-bottom:14px;">
        <label>رابط السيرفر (اتركه فارغاً للوضع التلقائي)</label>
        <input id="srvUrlInput" class="field-input" dir="ltr" value="${esc(API.getServerBase())}" placeholder="https://your-server.com" />
      </div>
      <div style="display:flex;gap:8px;">
        <button id="srvSaveBtn" class="btn-primary">حفظ وإعادة الاتصال</button>
        <button class="btn-secondary" onclick="document.getElementById('modalContainer').classList.add('hidden')">إلغاء</button>
      </div>
    `);
    $('srvSaveBtn').onclick = () => {
      API.setServerBase($('srvUrlInput').value);
      location.reload();
    };
  }

  // =====================================================================
  // FULL ADMIN / MANAGER DASHBOARD (لوحة المدير المتكاملة)
  // =====================================================================
  function openAdminDashboard() {
    if (!state.user?.isAdmin) return toast('صلاحيات المدير مطلوبة', 'error');
    $('adminModal').classList.remove('hidden');
    loadAdminTab(state.activeAdminTab || 'overview');
  }

  async function loadAdminTab(tab) {
    state.activeAdminTab = tab;
    document.querySelectorAll('.admin-nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.atab === tab));
    const c = $('adminContent');
    c.innerHTML = `<div style="padding:40px;text-align:center;color:var(--text-muted);">جاري تحميل البيانات...</div>`;

    try {
      if (tab === 'overview') await renderAdminOverview(c);
      else if (tab === 'users') await renderAdminUsers(c);
      else if (tab === 'theme') await renderAdminTheme(c);
      else if (tab === 'broadcast') await renderAdminBroadcast(c);
      else if (tab === 'moderation') await renderAdminModeration(c);
      else if (tab === 'reports') await renderAdminReports(c);
      else if (tab === 'messages') await renderAdminMessages(c);
      else if (tab === 'branding') await renderAdminBranding(c);
      else if (tab === 'audit') await renderAdminAudit(c);
    } catch (err) {
      c.innerHTML = `<div class="auth-error">${esc(err.message)}</div>`;
    }
  }

  async function renderAdminOverview(c) {
    const data = await API.req('GET', '/api/admin/overview');
    const st = data.stats;
    const maxVal = Math.max(1, ...data.msgSeries.map((x) => x.count));

    c.innerHTML = `
      <h2 class="admin-section-title">نظرة عامة وإحصائيات النظام المباشرة</h2>
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">إجمالي المستخدمين</div><div class="kpi-val">${st.totalUsers}</div></div>
        <div class="kpi-card"><div class="kpi-label">متصلون الآن</div><div class="kpi-val" style="color:var(--accent);">${st.onlineUsers}</div></div>
        <div class="kpi-card blue"><div class="kpi-label">الحسابات الموثقة ✓</div><div class="kpi-val">${st.verifiedUsers}</div></div>
        <div class="kpi-card danger"><div class="kpi-label">الحسابات المحظورة</div><div class="kpi-val">${st.bannedUsers}</div></div>
        <div class="kpi-card"><div class="kpi-label">إجمالي الرسائل</div><div class="kpi-val">${st.totalMessages}</div></div>
        <div class="kpi-card gold"><div class="kpi-label">المديرون والمشرفون</div><div class="kpi-val">${st.adminUsers}</div></div>
        <div class="kpi-card"><div class="kpi-label">المجموعات النشطة</div><div class="kpi-val">${st.totalGroups}</div></div>
        <div class="kpi-card danger"><div class="kpi-label">بلاغات قيد المراجعة</div><div class="kpi-val">${st.pendingReports}</div></div>
      </div>

      <div class="admin-card">
        <h3>📈 نشاط الرسائل خلال آخر 7 أيام</h3>
        <div style="display:flex;align-items:flex-end;gap:12px;height:150px;padding:10px 6px 0;">
          ${data.msgSeries.map((p) => `
            <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;justify-content:flex-end;">
              <strong style="font-size:11.5px;color:var(--primary);">${p.count}</strong>
              <div style="width:100%;max-width:48px;height:${Math.max(8, Math.round((p.count / maxVal) * 100))}%;background:linear-gradient(180deg,var(--accent),var(--primary));border-radius:8px 8px 3px 3px;"></div>
              <small style="font-size:11px;color:var(--text-muted);">${esc(p.label)}</small>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="admin-card">
        <h3>📞 المكالمات النشطة الآن (${data.activeCalls?.length || 0})</h3>
        ${data.activeCalls?.length ? data.activeCalls.map((ac) => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border);">
            <span>${esc(ac.caller?.name)} ← ${esc(ac.callee?.name)} (${ac.type === 'video' ? 'فيديو' : 'صوت'})</span>
            <button class="pill-btn ban" data-kill-call="${esc(ac.id)}">إنهاء المكالمة</button>
          </div>
        `).join('') : '<p style="color:var(--text-muted);margin:0;">لا توجد مكالمات جارية في هذه اللحظة.</p>'}
      </div>
    `;
    c.querySelectorAll('[data-kill-call]').forEach((b) => {
      b.onclick = async () => {
        await API.req('POST', `/api/admin/calls/${b.dataset.killCall}/end`, {});
        toast('تم إنهاء المكالمة');
        renderAdminOverview(c);
      };
    });
  }

  async function renderAdminUsers(c) {
    const res = await API.req('GET', `/api/admin/users?filter=${state.adminUserFilter}&q=${encodeURIComponent(state.adminUserQuery)}`);
    const users = res.users || [];

    c.innerHTML = `
      <div class="admin-section-title">
        <span>👥 إدارة المستخدمين، التوثيق والحظر (${users.length})</span>
        <button id="admAddUserBtn" class="btn-primary" style="width:auto;padding:8px 16px;font-size:13px;">+ إنشاء حساب موثق / مدير</button>
      </div>

      <div class="admin-card" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
        <input id="admUserSearch" class="field-input" style="max-width:300px;" placeholder="بحث بالاسم أو اليوزر أو الهاتف..." value="${esc(state.adminUserQuery)}" />
        <div class="filter-chips" style="border:none;padding:0;">
          ${[
            ['all', 'الكل'], ['verified', 'الموثقون ✓'], ['banned', 'المحظورون 🚫'],
            ['admins', 'المديرون 🛡️'], ['online', 'متصلون الآن'],
          ].map(([k, lbl]) => `<button class="chip ${state.adminUserFilter === k ? 'active' : ''}" data-ufilter="${k}">${lbl}</button>`).join('')}
        </div>
      </div>

      <div class="admin-card">
        <div class="table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>المستخدم</th>
                <th>الهاتف / المعرف</th>
                <th>الحالة</th>
                <th>الرسائل</th>
                <th>التحكم الكامل (توثيق • باند • صلاحيات)</th>
              </tr>
            </thead>
            <tbody>
              ${users.map((u) => `
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;gap:9px;">
                      ${avatarHtml(u, 'sm')}
                      <div>
                        <div style="font-weight:800;display:flex;align-items:center;gap:4px;">
                          ${esc(u.name)} ${verifiedBadgeHtml(u)}
                          ${u.isAdmin ? '<span class="admin-tag">مدير</span>' : ''}
                          ${u.isBanned ? '<span class="banned-tag">باند</span>' : ''}
                        </div>
                        <small style="color:var(--text-muted);">${esc(u.roleLabel || 'عضو')}</small>
                      </div>
                    </div>
                  </td>
                  <td dir="ltr">
                    <div>@${esc(u.username)}</div>
                    <small style="color:var(--text-muted);">${esc(u.phone || '')}</small>
                  </td>
                  <td>${u.online ? '<span style="color:var(--accent);font-weight:700;">● متصل</span>' : '<span style="color:var(--text-muted);">غير متصل</span>'}</td>
                  <td>${u.messageCount || 0}</td>
                  <td>
                    <div class="action-pills">
                      <button class="pill-btn verify" data-ver="${esc(u.id)}" data-badge="blue" data-cur="${u.isVerified}">✓ توثيق أزرق</button>
                      <button class="pill-btn green" data-ver="${esc(u.id)}" data-badge="green" data-cur="${u.isVerified}">✓ رسمي</button>
                      <button class="pill-btn gold" data-ver="${esc(u.id)}" data-badge="gold" data-cur="${u.isVerified}">★ ذهبي</button>
                      ${u.isVerified ? `<button class="pill-btn" data-unver="${esc(u.id)}">إلغاء توثيق</button>` : ''}
                      ${!u.isSuperAdmin && u.id !== state.user.id ? `
                        <button class="pill-btn ban" data-ban="${esc(u.id)}" data-cur="${u.isBanned}">${u.isBanned ? '🔓 فك الباند' : '🚫 باند خالص'}</button>
                        <button class="pill-btn" data-role="${esc(u.id)}" data-cur="${u.isAdmin}">${u.isAdmin ? 'سحب إدارة' : '🛡️ ترقية مدير'}</button>
                        <button class="pill-btn ban" data-del="${esc(u.id)}">حذف</button>
                      ` : ''}
                      <button class="pill-btn" data-edit="${esc(u.id)}">تعديل</button>
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    $('admUserSearch').oninput = (e) => {
      state.adminUserQuery = e.target.value;
      clearTimeout(window.__admST);
      window.__admST = setTimeout(() => renderAdminUsers(c), 250);
    };
    c.querySelectorAll('[data-ufilter]').forEach((b) => {
      b.onclick = () => { state.adminUserFilter = b.dataset.ufilter; renderAdminUsers(c); };
    });
    $('admAddUserBtn').onclick = () => openAdminCreateUserModal(c);

    c.querySelectorAll('[data-ver]').forEach((b) => {
      b.onclick = async () => {
        await API.req('POST', `/api/admin/users/${b.dataset.ver}/verify`, { isVerified: true, verifiedBadge: b.dataset.badge });
        toast('تم توثيق الحساب بنجاح ✅', 'success');
        renderAdminUsers(c);
      };
    });
    c.querySelectorAll('[data-unver]').forEach((b) => {
      b.onclick = async () => {
        await API.req('POST', `/api/admin/users/${b.dataset.unver}/verify`, { isVerified: false });
        toast('تم إلغاء التوثيق');
        renderAdminUsers(c);
      };
    });
    c.querySelectorAll('[data-ban]').forEach((b) => {
      b.onclick = async () => {
        const currentlyBanned = b.dataset.cur === 'true';
        if (currentlyBanned) {
          await API.req('POST', `/api/admin/users/${b.dataset.ban}/ban`, { isBanned: false });
          toast('تم فك الحظر عن الحساب 🔓', 'success');
          renderAdminUsers(c);
        } else {
          openModal(`
            <h3>🚫 حظر المستخدم (باند خالص)</h3>
            <div class="field-group" style="margin-bottom:10px;">
              <label>سبب الحظر</label>
              <input id="banReasonInp" class="field-input" value="مخالفة سياسات Dinki Chat" />
            </div>
            <div class="field-group" style="margin-bottom:14px;">
              <label>المدة</label>
              <select id="banDurSel" class="field-input">
                <option value="0">باند نهائي دائم (خالص)</option>
                <option value="24">24 ساعة</option>
                <option value="72">3 أيام</option>
                <option value="168">أسبوع</option>
              </select>
            </div>
            <div style="display:flex;gap:8px;">
              <button id="confirmBanBtn" class="btn-danger" style="flex:1;">تأكيد الحظر الفوري</button>
              <button class="btn-secondary" onclick="document.getElementById('modalContainer').classList.add('hidden')">إلغاء</button>
            </div>
          `);
          $('confirmBanBtn').onclick = async () => {
            await API.req('POST', `/api/admin/users/${b.dataset.ban}/ban`, {
              isBanned: true,
              reason: $('banReasonInp').value.trim(),
              durationHours: Number($('banDurSel').value),
            });
            closeModal();
            toast('تم حظر الحساب وطرده فوراً 🚫', 'success');
            renderAdminUsers(c);
          };
        }
      };
    });
    c.querySelectorAll('[data-role]').forEach((b) => {
      b.onclick = async () => {
        const next = b.dataset.cur !== 'true';
        await API.req('POST', `/api/admin/users/${b.dataset.role}/role`, { isAdmin: next });
        toast(next ? 'تم منح صلاحيات المدير 🛡️' : 'تم سحب صلاحيات المدير');
        renderAdminUsers(c);
      };
    });
    c.querySelectorAll('[data-del]').forEach((b) => {
      b.onclick = async () => {
        await API.req('DELETE', `/api/admin/users/${b.dataset.del}`);
        toast('تم حذف الحساب نهائياً');
        renderAdminUsers(c);
      };
    });
    c.querySelectorAll('[data-edit]').forEach((b) => {
      b.onclick = () => {
        const target = users.find((x) => x.id === b.dataset.edit);
        if (!target) return;
        openModal(`
          <h3>تعديل حساب ${esc(target.name)}</h3>
          <div class="field-group" style="margin-bottom:8px;"><label>الاسم</label><input id="euName" class="field-input" value="${esc(target.name)}" /></div>
          <div class="field-group" style="margin-bottom:8px;"><label>النبذة</label><input id="euAbout" class="field-input" value="${esc(target.about || '')}" /></div>
          <div class="field-group" style="margin-bottom:8px;"><label>اللقب / الرتبة</label><input id="euRole" class="field-input" value="${esc(target.roleLabel || '')}" /></div>
          <div class="field-group" style="margin-bottom:14px;"><label>كلمة مرور جديدة (اتركه فارغاً للإبقاء)</label><input id="euPass" class="field-input" type="password" /></div>
          <button id="euSave" class="btn-primary">حفظ التغييرات</button>
        `);
        $('euSave').onclick = async () => {
          const payload = { name: $('euName').value, about: $('euAbout').value, roleLabel: $('euRole').value };
          if ($('euPass').value.length >= 4) payload.newPassword = $('euPass').value;
          await API.req('PATCH', `/api/admin/users/${target.id}`, payload);
          closeModal();
          toast('تم تحديث بيانات الحساب ✅', 'success');
          renderAdminUsers(c);
        };
      };
    });
  }

  function openAdminCreateUserModal(container) {
    openModal(`
      <h3>إنشاء حساب جديد (موثق / مدير)</h3>
      <div class="field-group" style="margin-bottom:8px;"><label>الاسم الكامل</label><input id="cuName" class="field-input" /></div>
      <div class="field-group" style="margin-bottom:8px;"><label>اسم المستخدم (إنجليزي)</label><input id="cuUser" class="field-input" dir="ltr" /></div>
      <div class="field-group" style="margin-bottom:8px;"><label>رقم الهاتف</label><input id="cuPhone" class="field-input" dir="ltr" placeholder="+20 100 123 4567" /></div>
      <div class="field-group" style="margin-bottom:8px;"><label>كلمة المرور</label><input id="cuPass" class="field-input" value="123456" /></div>
      <div class="field-group" style="margin-bottom:8px;"><label>نوع علامة التوثيق</label>
        <select id="cuBadge" class="field-input"><option value="blue">زرقاء (موثق)</option><option value="green">خضراء (رسمي Dinki)</option><option value="gold">ذهبية (VIP)</option></select>
      </div>
      <label style="display:flex;gap:8px;align-items:center;margin-bottom:8px;"><input id="cuVer" type="checkbox" checked /> توثيق الحساب تلقائياً ✓</label>
      <label style="display:flex;gap:8px;align-items:center;margin-bottom:14px;"><input id="cuAdm" type="checkbox" /> منح صلاحيات مدير 🛡️</label>
      <button id="cuSave" class="btn-primary">إنشاء الحساب</button>
    `);
    $('cuSave').onclick = async () => {
      try {
        await API.req('POST', '/api/admin/users', {
          name: $('cuName').value.trim(),
          username: $('cuUser').value.trim(),
          phone: $('cuPhone').value.trim(),
          password: $('cuPass').value,
          isVerified: $('cuVer').checked,
          verifiedBadge: $('cuBadge').value,
          isAdmin: $('cuAdm').checked,
        });
        closeModal();
        toast('تم إنشاء الحساب بنجاح 🎉', 'success');
        renderAdminUsers(container);
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  async function renderAdminTheme(c) {
    const s = state.settings;
    const cc = s.customColors || {};
    c.innerHTML = `
      <h2 class="admin-section-title">🎨 التحكم في ثيم وألوان وخلفيات التطبيق للجميع</h2>
      <div class="admin-card">
        <h3>اختر الثيم العام (يُطبق فوراً على جميع المستخدمين)</h3>
        <div class="theme-grid">
          ${THEMES.map((t) => `
            <div class="theme-card ${s.theme === t.id ? 'active' : ''}" data-pick-theme="${t.id}">
              <div class="theme-swatch">${t.swatches.map((hex) => `<span style="background:${hex};"></span>`).join('')}</div>
              <strong>${t.name}</strong>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="admin-card">
        <h3>تخصيص الألوان يدوياً</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px;margin-bottom:14px;">
          <div class="field-group"><label>اللون الأساسي</label><input id="ccPrimary" type="color" value="${esc(cc.primary || '#008069')}" style="height:40px;width:100%;" /></div>
          <div class="field-group"><label>لون التمييز (Accent)</label><input id="ccAccent" type="color" value="${esc(cc.accent || '#25d366')}" style="height:40px;width:100%;" /></div>
          <div class="field-group"><label>فقاعة الرسالة الصادرة</label><input id="ccOut" type="color" value="${esc(cc.bubbleOut || '#d9fdd3')}" style="height:40px;width:100%;" /></div>
          <div class="field-group"><label>خلفية الدردشة</label><input id="ccBg" type="color" value="${esc(cc.chatBg || '#efeae2')}" style="height:40px;width:100%;" /></div>
        </div>
        <button id="ccApplyBtn" class="btn-primary" style="width:auto;padding:10px 22px;">تطبيق الألوان المخصصة للجميع</button>
      </div>

      <div class="admin-card">
        <h3>الخلفية الافتراضية للمحادثات</h3>
        <div class="theme-grid">
          ${WALLPAPERS.map((w) => `
            <div class="theme-card ${s.wallpaper === w.id ? 'active' : ''}" data-pick-wp="${w.id}">
              <div class="theme-swatch wallpaper-${w.id}"></div>
              <strong>${w.name}</strong>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    c.querySelectorAll('[data-pick-theme]').forEach((el) => {
      el.onclick = async () => {
        localStorage.removeItem('dinki_local_theme');
        await API.req('PATCH', '/api/admin/settings', { theme: el.dataset.pickTheme });
        applySettings({ ...state.settings, theme: el.dataset.pickTheme });
        toast('تم تغيير ثيم التطبيق لجميع المستخدمين فوراً 🎨', 'success');
        renderAdminTheme(c);
      };
    });
    c.querySelectorAll('[data-pick-wp]').forEach((el) => {
      el.onclick = async () => {
        localStorage.removeItem('dinki_local_wallpaper');
        await API.req('PATCH', '/api/admin/settings', { wallpaper: el.dataset.pickWp });
        applySettings({ ...state.settings, wallpaper: el.dataset.pickWp });
        toast('تم تحديث الخلفية الافتراضية للجميع 🖼️', 'success');
        renderAdminTheme(c);
      };
    });
    $('ccApplyBtn').onclick = async () => {
      localStorage.removeItem('dinki_local_theme');
      const customColors = {
        primary: $('ccPrimary').value,
        primaryDark: $('ccPrimary').value,
        accent: $('ccAccent').value,
        bubbleOut: $('ccOut').value,
        bubbleIn: '#ffffff',
        chatBg: $('ccBg').value,
      };
      await API.req('PATCH', '/api/admin/settings', { theme: 'custom', customColors });
      applySettings({ ...state.settings, theme: 'custom', customColors });
      toast('تم تطبيق ألوانك المخصصة بنجاح! ✨', 'success');
    };
  }

  async function renderAdminBroadcast(c) {
    const ann = state.settings.announcement || {};
    c.innerHTML = `
      <h2 class="admin-section-title">📢 الإعلانات والرسائل الجماعية</h2>
      <div class="admin-card">
        <h3>شريط الإعلان العلوي المباشر (يظهر أعلى التطبيق لكل الأعضاء)</h3>
        <div class="field-group" style="margin-bottom:10px;">
          <label>نص الإعلان</label>
          <input id="annText" class="field-input" value="${esc(ann.text || '')}" placeholder="مثال: تحديث جديد في Dinki Chat 🎉" />
        </div>
        <div class="field-group" style="margin-bottom:12px;">
          <label>نوع التنبيه</label>
          <select id="annType" class="field-input">
            <option value="info" ${ann.type === 'info' ? 'selected' : ''}>معلومات (أخضر داكن)</option>
            <option value="success" ${ann.type === 'success' ? 'selected' : ''}>تهنئة / نجاح (أخضر)</option>
            <option value="warning" ${ann.type === 'warning' ? 'selected' : ''}>تحذير مهم (برتقالي)</option>
          </select>
        </div>
        <div style="display:flex;gap:8px;">
          <button id="annPublish" class="btn-primary" style="width:auto;padding:10px 20px;">نشر الإعلان الآن</button>
          <button id="annHide" class="btn-secondary">إخفاء الإعلان</button>
        </div>
      </div>

      <div class="admin-card">
        <h3>✉️ إرسال رسالة جماعية رسمية لصندوق كل مستخدم</h3>
        <div class="field-group" style="margin-bottom:12px;">
          <label>نص الرسالة الرسمية (تُرسل من حساب Dinki Chat الرسمي)</label>
          <textarea id="bcText" class="field-input" rows="4" placeholder="اكتب رسالتك لجميع أعضاء التطبيق..."></textarea>
        </div>
        <button id="bcSendBtn" class="btn-primary" style="width:auto;padding:10px 24px;">إرسال للجميع الآن 🚀</button>
      </div>
    `;
    $('annPublish').onclick = async () => {
      await API.req('POST', '/api/admin/announcement', { active: true, text: $('annText').value.trim(), type: $('annType').value });
      toast('تم نشر الإعلان لكل المستخدمين 📢', 'success');
    };
    $('annHide').onclick = async () => {
      await API.req('POST', '/api/admin/announcement', { active: false, text: '' });
      toast('تم إخفاء الإعلان');
    };
    $('bcSendBtn').onclick = async () => {
      const text = $('bcText').value.trim();
      if (!text) return toast('اكتب نص الرسالة أولاً', 'error');
      const r = await API.req('POST', '/api/admin/broadcast', { text });
      $('bcText').value = '';
      toast(`تم إرسال الرسالة الجماعية إلى ${r.sentTo || 'جميع'} المستخدمين ✅`, 'success');
      await loadChats();
      renderSidebar();
    };
  }

  async function renderAdminModeration(c) {
    const s = state.settings;
    const switches = [
      ['registrationOpen', 'فتح تسجيل الحسابات الجديدة', 'السماح لأي شخص بإنشاء حساب جديد في Dinki Chat'],
      ['maintenanceMode', 'وضع الصيانة الشامل', 'إيقاف الدخول مؤقتاً للأعضاء مع إبقاء الدخول متاحاً للمدير فقط'],
      ['callsEnabled', 'تفعيل المكالمات الصوتية والمرئية', 'تشغيل أو إيقاف نظام المكالمات في التطبيق'],
      ['statusesEnabled', 'تفعيل الحالات والقصص (Stories)', 'السماح بنشر حالات 24 ساعة'],
      ['uploadsEnabled', 'تفعيل رفع الصور والفيديوهات والملفات', 'التحكم في إرسال الوسائط'],
      ['groupsEnabled', 'السماح بإنشاء مجموعات جديدة', 'يمكن للأعضاء إنشاء جروبات'],
      ['requireVerificationForGroups', 'إنشاء المجموعات للموثقين فقط', 'منع غير الموثقين من إنشاء مجموعات'],
      ['forceReadReceipts', 'إجبار علامات القراءة الزرقاء', 'تجاوز إعداد إخفاء الصحين الزرقاء'],
    ];

    c.innerHTML = `
      <h2 class="admin-section-title">🛡️ الرقابة والأمان وضبط خصائص التطبيق</h2>
      <div class="admin-card">
        <h3>مفاتيح التحكم الفورية</h3>
        ${switches.map(([k, title, desc]) => `
          <div class="switch-row">
            <div><strong>${title}</strong><small>${desc}</small></div>
            <div class="toggle-switch ${s[k] ? 'on' : ''}" data-sw="${k}"></div>
          </div>
        `).join('')}
      </div>

      <div class="admin-card">
        <h3>حدود الإرسال وفلتر الكلمات الممنوعة</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
          <div class="field-group"><label>الوضع البطيء (ثانية بين كل رسالة)</label><input id="modSlow" type="number" min="0" max="120" class="field-input" value="${s.slowModeSeconds || 0}" /></div>
          <div class="field-group"><label>الحد الأقصى لطول الرسالة</label><input id="modMaxLen" type="number" min="50" max="10000" class="field-input" value="${s.maxMessageLength || 2000}" /></div>
        </div>
        <div class="field-group" style="margin-bottom:12px;">
          <label>رسالة وضع الصيانة</label>
          <input id="modMaintMsg" class="field-input" value="${esc(s.maintenanceMessage || '')}" />
        </div>
        <div class="field-group" style="margin-bottom:12px;">
          <label>الكلمات الممنوعة (مفصولة بفاصلة ، تُحجب تلقائياً بـ ***)</label>
          <input id="modWords" class="field-input" value="${esc((s.bannedWords || []).join(', '))}" />
        </div>
        <button id="modSaveBtn" class="btn-primary" style="width:auto;padding:10px 24px;">حفظ إعدادات الرقابة</button>
      </div>
    `;
    c.querySelectorAll('[data-sw]').forEach((el) => {
      el.onclick = async () => {
        const key = el.dataset.sw;
        const val = !state.settings[key];
        el.classList.toggle('on', val);
        await API.req('PATCH', '/api/admin/settings', { [key]: val });
        state.settings[key] = val;
        toast('تم تحديث الإعداد فوراً ✅', 'success');
      };
    });
    $('modSaveBtn').onclick = async () => {
      const payload = {
        slowModeSeconds: Number($('modSlow').value || 0),
        maxMessageLength: Number($('modMaxLen').value || 2000),
        maintenanceMessage: $('modMaintMsg').value.trim(),
        bannedWords: $('modWords').value.split(',').map((w) => w.trim()).filter(Boolean),
      };
      await API.req('PATCH', '/api/admin/settings', payload);
      toast('تم حفظ إعدادات الرقابة والفلتر 🛡️', 'success');
    };
  }

  async function renderAdminReports(c) {
    const res = await API.req('GET', '/api/admin/reports');
    const reps = res.reports || [];
    c.innerHTML = `
      <h2 class="admin-section-title">🚩 إدارة البلاغات (${reps.length})</h2>
      <div class="admin-card">
        ${reps.length ? `<div class="table-wrap"><table class="admin-table">
          <thead><tr><th>المُبلِّغ</th><th>المُبلَّغ عنه</th><th>السبب</th><th>الحالة</th><th>إجراء</th></tr></thead>
          <tbody>${reps.map((r) => `
            <tr>
              <td>${esc(r.reporter?.name || '—')}</td>
              <td>${esc(r.reported?.name || '—')}</td>
              <td>${esc(r.reason)}</td>
              <td>${r.status === 'pending' ? '<span class="banned-tag">قيد المراجعة</span>' : '<span style="color:var(--accent);font-weight:700;">مُعالج</span>'}</td>
              <td>
                <div class="action-pills">
                  <button class="pill-btn green" data-rep="${esc(r.id)}" data-st="resolved">تم الحل</button>
                  <button class="pill-btn ban" data-rep-ban="${esc(r.reportedUserId)}">حظر الحساب</button>
                </div>
              </td>
            </tr>
          `).join('')}</tbody>
        </table></div>` : '<p style="color:var(--text-muted);">لا توجد بلاغات حالياً ✅</p>'}
      </div>
    `;
    c.querySelectorAll('[data-rep]').forEach((b) => {
      b.onclick = async () => {
        await API.req('PATCH', `/api/admin/reports/${b.dataset.rep}`, { status: b.dataset.st });
        toast('تم تحديث حالة البلاغ');
        renderAdminReports(c);
      };
    });
    c.querySelectorAll('[data-rep-ban]').forEach((b) => {
      b.onclick = async () => {
        await API.req('POST', `/api/admin/users/${b.dataset.repBan}/ban`, { isBanned: true, reason: 'بلاغ مؤكد من الإدارة' });
        toast('تم حظر الحساب المبلغ عنه 🚫', 'success');
      };
    });
  }

  async function renderAdminMessages(c) {
    const res = await API.req('GET', '/api/admin/messages');
    const msgs = res.messages || [];
    c.innerHTML = `
      <h2 class="admin-section-title">💬 مراقبة الرسائل الحديثة</h2>
      <div class="admin-card">
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>المرسل</th><th>النص</th><th>الوقت</th><th>إجراء</th></tr></thead>
          <tbody>${msgs.map((m) => `
            <tr>
              <td><strong>${esc(m.sender?.name || 'مستخدم')}</strong> ${verifiedBadgeHtml(m.sender)}</td>
              <td style="max-width:340px;">${esc(msgPreviewText(m))}</td>
              <td>${formatTime(m.createdAt)}</td>
              <td><button class="pill-btn ban" data-adm-delmsg="${esc(m.id)}">حذف للجميع</button></td>
            </tr>
          `).join('')}</tbody>
        </table></div>
      </div>
    `;
    c.querySelectorAll('[data-adm-delmsg]').forEach((b) => {
      b.onclick = async () => {
        await API.req('DELETE', `/api/admin/messages/${b.dataset.admDelmsg}`);
        toast('تم حذف الرسالة من النظام 🗑️');
        renderAdminMessages(c);
      };
    });
  }

  async function renderAdminBranding(c) {
    const s = state.settings;
    c.innerHTML = `
      <h2 class="admin-section-title">⚙️ الهوية والحقوق والنسخ الاحتياطي</h2>
      <div class="admin-card">
        <h3>تعديل بيانات التطبيق والحقوق</h3>
        <div class="field-group" style="margin-bottom:10px;"><label>اسم التطبيق المختصر</label><input id="brName" class="field-input" value="${esc(s.appName || 'Dinki')}" /></div>
        <div class="field-group" style="margin-bottom:10px;"><label>الاسم الكامل / الشعار</label><input id="brSub" class="field-input" value="${esc(s.appSubtitle || 'Dinki Chat')}" /></div>
        <div class="field-group" style="margin-bottom:10px;"><label>نص حقوق الملكية</label><input id="brCopy" class="field-input" value="${esc(s.copyrightText || 'جميع الحقوق محفوظة © 2026 عبدالرحمن سعد')}" /></div>
        <div class="field-group" style="margin-bottom:14px;"><label>رسالة الترحيب التلقائية للمستخدمين الجدد</label><textarea id="brWelcome" class="field-input" rows="3">${esc(s.welcomeMessage || '')}</textarea></div>
        <button id="brSaveBtn" class="btn-primary" style="width:auto;padding:10px 24px;">حفظ الهوية والحقوق</button>
      </div>
      <div class="admin-card">
        <h3>💾 النسخ الاحتياطي وتطبيق الأندرويد</h3>
        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          ${!API.isOfflineMode() ? `<a class="btn-primary" style="width:auto;text-decoration:none;" href="/api/admin/backup?token=${encodeURIComponent(API.getToken())}" download="dinki-chat-backup.json">⬇️ تنزيل نسخة احتياطية JSON</a>` : ''}
          ${state.apkInfo?.available ? `<a class="btn-secondary" style="text-decoration:none;" href="${state.apkInfo.url}" download="DinkiChat.apk">📲 تحميل ملف APK (${state.apkInfo.sizeLabel})</a>` : ''}
        </div>
      </div>
    `;
    $('brSaveBtn').onclick = async () => {
      await API.req('PATCH', '/api/admin/settings', {
        appName: $('brName').value.trim() || 'Dinki',
        appSubtitle: $('brSub').value.trim() || 'Dinki Chat',
        copyrightText: $('brCopy').value.trim(),
        welcomeMessage: $('brWelcome').value.trim(),
      });
      toast('تم تحديث الهوية والحقوق بنجاح ✅', 'success');
    };
  }

  async function renderAdminAudit(c) {
    const res = await API.req('GET', '/api/admin/audit');
    const logs = res.logs || [];
    c.innerHTML = `
      <h2 class="admin-section-title">📜 سجل نشاط المديرين</h2>
      <div class="admin-card">
        <div class="table-wrap"><table class="admin-table">
          <thead><tr><th>الإجراء</th><th>الهدف</th><th>التفاصيل</th><th>المنفّذ</th><th>الوقت</th></tr></thead>
          <tbody>${logs.map((l) => `
            <tr>
              <td><strong>${esc(l.action)}</strong></td>
              <td>${esc(l.target)}</td>
              <td>${esc(l.details)}</td>
              <td>${esc(l.adminName || 'مدير')}</td>
              <td>${formatTime(l.createdAt)}</td>
            </tr>
          `).join('')}</tbody>
        </table></div>
      </div>
    `;
  }

  // =====================================================================
  // BIND UI EVENTS
  // =====================================================================
  function bindUIEvents() {
    // Auth Tabs
    $('tabLoginBtn').onclick = () => {
      $('tabLoginBtn').classList.add('active');
      $('tabRegisterBtn').classList.remove('active');
      $('loginForm').classList.remove('hidden');
      $('registerForm').classList.add('hidden');
      $('authError').classList.add('hidden');
    };
    $('tabRegisterBtn').onclick = () => {
      $('tabRegisterBtn').classList.add('active');
      $('tabLoginBtn').classList.remove('active');
      $('registerForm').classList.remove('hidden');
      $('loginForm').classList.add('hidden');
      $('authError').classList.add('hidden');
    };

    $('loginForm').onsubmit = async (e) => {
      e.preventDefault();
      $('authError').classList.add('hidden');
      try {
        const res = await API.req('POST', '/api/auth/login', {
          identifier: $('loginIdentifier').value.trim(),
          password: $('loginPassword').value,
        });
        API.setToken(res.token);
        onAuthenticated(res.user, res.settings, res.token);
      } catch (err) {
        $('authError').textContent = err.message;
        $('authError').classList.remove('hidden');
      }
    };

    $('registerForm').onsubmit = async (e) => {
      e.preventDefault();
      $('authError').classList.add('hidden');
      try {
        const res = await API.req('POST', '/api/auth/register', {
          name: $('regName').value.trim(),
          username: $('regUsername').value.trim(),
          phone: $('regPhone').value.trim(),
          password: $('regPassword').value,
        });
        API.setToken(res.token);
        onAuthenticated(res.user, res.settings, res.token);
        toast('مرحباً بك في Dinki Chat! تم إنشاء حسابك بنجاح 🎉', 'success');
      } catch (err) {
        $('authError').textContent = err.message;
        $('authError').classList.remove('hidden');
      }
    };

    $('blockerLogoutBtn').onclick = logout;
    $('globalBannerClose').onclick = () => { state.bannerDismissed = true; $('globalBanner').classList.add('hidden'); };

    // Navigation rail & mobile bottom nav
    document.querySelectorAll('.rail-btn[data-tab], .mob-nav-btn[data-tab]').forEach((b) => {
      b.onclick = () => switchTab(b.dataset.tab);
    });
    $('railAdminBtn').onclick = openAdminDashboard;
    $('hdrAdminBtn').onclick = openAdminDashboard;
    $('adminCloseBtn').onclick = () => $('adminModal').classList.add('hidden');
    document.querySelectorAll('.admin-nav-btn').forEach((b) => {
      b.onclick = () => loadAdminTab(b.dataset.atab);
    });

    $('railUserAvatar').onclick = () => switchTab('settings');
    $('hdrNewChatBtn').onclick = openNewChatModal;
    $('hdrNewGroupBtn').onclick = openNewGroupModal;
    $('hdrSettingsBtn').onclick = () => switchTab('settings');
    $('sidebarFab').onclick = () => {
      if (state.activeTab === 'status') openNewStatusModal();
      else if (state.activeTab === 'groups') openNewGroupModal();
      else openNewChatModal();
    };
    $('emptyNewChatBtn').onclick = openNewChatModal;

    // Search & filter chips
    $('sidebarSearchInput').oninput = (e) => {
      state.searchQuery = e.target.value;
      renderSidebar();
    };
    document.querySelectorAll('#chatFilterChips .chip').forEach((ch) => {
      ch.onclick = () => {
        document.querySelectorAll('#chatFilterChips .chip').forEach((x) => x.classList.remove('active'));
        ch.classList.add('active');
        state.chatFilter = ch.dataset.filter;
        renderSidebar();
      };
    });

    // Chat header actions
    $('chatBackBtn').onclick = () => $('appShell').classList.remove('mobile-chat-open');
    $('chatHeaderInfo').onclick = toggleInfoDrawer;
    $('chatHeaderAvatar').onclick = toggleInfoDrawer;
    $('chatInfoBtn').onclick = toggleInfoDrawer;
    $('chatAudioCallBtn').onclick = () => {
      const c = getActiveChat();
      const peer = c?.otherUser || c?.members?.find((m) => m.id !== state.user?.id);
      if (peer) startCall(peer, 'audio');
    };
    $('chatVideoCallBtn').onclick = () => {
      const c = getActiveChat();
      const peer = c?.otherUser || c?.members?.find((m) => m.id !== state.user?.id);
      if (peer) startCall(peer, 'video');
    };
    $('chatSearchBtn').onclick = () => {
      $('inChatSearchBar').classList.toggle('hidden');
      $('inChatSearchInput').focus();
    };
    $('inChatSearchClose').onclick = () => {
      state.inChatQuery = '';
      $('inChatSearchInput').value = '';
      $('inChatSearchBar').classList.add('hidden');
      renderMessages(false);
    };
    $('inChatSearchInput').oninput = (e) => {
      state.inChatQuery = e.target.value;
      renderMessages(false);
    };

    // Composer
    const inp = $('msgInput');
    let typingDebounce = null;
    inp.oninput = () => {
      inp.style.height = 'auto';
      inp.style.height = `${Math.min(110, inp.scrollHeight)}px`;
      updateSendBtnIcon();
      if (state.activeChatId) {
        clearTimeout(typingDebounce);
        API.emit('typing', { chatId: state.activeChatId, mode: 'typing' });
        typingDebounce = setTimeout(() => API.emit('typing:stop', { chatId: state.activeChatId }), 2000);
      }
    };
    inp.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendTextMessage();
      }
    };
    $('sendOrMicBtn').onclick = () => {
      if (inp.value.trim().length > 0) sendTextMessage();
      else toggleVoiceRecording();
    };
    $('replyBarCancel').onclick = () => {
      state.replyTo = null;
      state.editingMsg = null;
      $('replyBar').classList.add('hidden');
      inp.value = '';
      updateSendBtnIcon();
    };

    // Emoji picker
    $('emojiGrid').innerHTML = EMOJIS.map((em) => `<button class="emoji-btn" type="button">${em}</button>`).join('');
    $('emojiGrid').querySelectorAll('.emoji-btn').forEach((b) => {
      b.onclick = () => {
        inp.value += b.textContent;
        updateSendBtnIcon();
        inp.focus();
      };
    });
    $('emojiToggleBtn').onclick = (e) => {
      e.stopPropagation();
      $('attachPopover').classList.add('hidden');
      $('emojiPopover').classList.toggle('hidden');
    };
    $('attachToggleBtn').onclick = (e) => {
      e.stopPropagation();
      $('emojiPopover').classList.add('hidden');
      $('attachPopover').classList.toggle('hidden');
    };

    document.querySelectorAll('.attach-item').forEach((item) => {
      item.onclick = () => {
        $('attachPopover').classList.add('hidden');
        const t = item.dataset.attach;
        if (t === 'poll') return openPollModal();
        if (t === 'location') {
          if (!state.activeChatId) return;
          API.req('POST', `/api/chats/${state.activeChatId}/messages`, {
            type: 'location',
            text: 'الموقع الجغرافي',
            location: { lat: 30.0444, lng: 31.2357, label: 'القاهرة، مصر' },
          });
          return;
        }
        if (t === 'contact') {
          if (!state.activeChatId) return;
          API.req('POST', `/api/chats/${state.activeChatId}/messages`, {
            type: 'contact',
            text: state.user.name,
            contact: { name: state.user.name, phone: state.user.phone },
          });
          return;
        }
        state.pendingAttachType = t;
        const fi = $('fileInputHidden');
        fi.accept = t === 'image' ? 'image/*' : (t === 'video' ? 'video/*' : '*/*');
        fi.click();
      };
    });

    $('fileInputHidden').onchange = async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f || !state.activeChatId) return;
      try {
        const up = await API.upload(f);
        await API.req('POST', `/api/chats/${state.activeChatId}/messages`, {
          type: state.pendingAttachType,
          mediaUrl: up.url,
          mediaName: up.name || f.name,
          text: '',
        });
        toast('تم إرسال المرفق بنجاح ✅', 'success');
      } catch (err) { toast(err.message, 'error'); }
    };

    // Overlays dismiss
    $('storyCloseBtn').onclick = () => { clearInterval(state.storyTimer); $('storyViewer').classList.add('hidden'); };
    $('lightbox').onclick = () => $('lightbox').classList.add('hidden');
    document.addEventListener('click', () => {
      $('contextMenu').classList.add('hidden');
      $('emojiPopover').classList.add('hidden');
      $('attachPopover').classList.add('hidden');
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && !API.isOfflineMode()) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
