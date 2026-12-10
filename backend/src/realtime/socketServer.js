const { Server } = require('socket.io');
const env = require('../config/env');
const db = require('../config/database');
const { verifyAccessToken } = require('../utils/jwt');
const { loadUserAuthContext } = require('../middleware/authenticate');
const { INSTITUTE_ADMIN_ROLES } = require('../utils/accessScope');

let ioInstance = null;

// tenantId -> Map<userId, Set<socketId>>
const onlineRegistry = new Map();

function parseCookieHeader(cookieHeader = '') {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function addOnlineConnection(tenantId, userId, socketId) {
  if (!tenantId || !userId) return;
  let tenantMap = onlineRegistry.get(Number(tenantId));
  if (!tenantMap) {
    tenantMap = new Map();
    onlineRegistry.set(Number(tenantId), tenantMap);
  }
  let sockets = tenantMap.get(Number(userId));
  if (!sockets) {
    sockets = new Set();
    tenantMap.set(Number(userId), sockets);
  }
  sockets.add(socketId);
}

function removeOnlineConnection(tenantId, userId, socketId) {
  const tenantMap = onlineRegistry.get(Number(tenantId));
  if (!tenantMap) return;
  const sockets = tenantMap.get(Number(userId));
  if (!sockets) return;
  sockets.delete(socketId);
  if (sockets.size === 0) {
    tenantMap.delete(Number(userId));
  }
}

function getOnlineUserIds(tenantId) {
  const tenantMap = onlineRegistry.get(Number(tenantId));
  return tenantMap ? [...tenantMap.keys()] : [];
}

function isUserOnline(tenantId, userId) {
  const tenantMap = onlineRegistry.get(Number(tenantId));
  return Boolean(tenantMap && tenantMap.has(Number(userId)));
}

async function resolveUserBatchRooms(user) {
  if (!user?.tenantId) return [];
  if (user.roles.some((r) => INSTITUTE_ADMIN_ROLES.includes(r))) {
    const rows = await db.query('SELECT id FROM batches WHERE tenant_id = ?', [user.tenantId]);
    return rows.map((r) => Number(r.id));
  }
  if (user.roles.includes('teacher')) {
    const rows = await db.query(
      `SELECT DISTINCT batch_id FROM (
         SELECT id AS batch_id FROM batches WHERE tenant_id = ? AND teacher_user_id = ?
         UNION
         SELECT batch_id FROM timetable_slots WHERE tenant_id = ? AND teacher_user_id = ?
       ) assigned`,
      [user.tenantId, user.id, user.tenantId, user.id]
    );
    return rows.map((r) => Number(r.batch_id));
  }
  if (user.roles.includes('student')) {
    const row = await db.queryOne(
      'SELECT batch_id FROM students WHERE user_id = ? AND tenant_id = ? AND batch_id IS NOT NULL',
      [user.id, user.tenantId]
    );
    return row ? [Number(row.batch_id)] : [];
  }
  return [];
}

function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.getCorsOrigins().includes(origin)) return callback(null, true);
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    },
  });

  ioInstance.use(async (socket, next) => {
    try {
      const cookies = parseCookieHeader(socket.handshake.headers?.cookie);
      const authHeader = socket.handshake.headers?.authorization || '';
      const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      const token = socket.handshake.auth?.token || bearerToken || cookies.coachingos_access;

      if (!token) return next(new Error('Authentication required'));

      const decoded = verifyAccessToken(token);
      const user = await loadUserAuthContext(decoded.sub);
      if (!user || user.status !== 'active' || !user.tenantId) {
        return next(new Error('Invalid or inactive session'));
      }
      if (user.tenant && user.tenant.status === 'suspended') {
        return next(new Error('Institute subscription suspended'));
      }

      socket.user = user;
      socket.tenantId = Number(user.tenantId);
      next();
    } catch {
      next(new Error('Authentication failed'));
    }
  });

  ioInstance.on('connection', async (socket) => {
    const user = socket.user;
    const tenantId = socket.tenantId;

    socket.join(`tenant:${tenantId}`);
    socket.join(`tenant:${tenantId}:user:${user.id}`);

    const batchIds = await resolveUserBatchRooms(user).catch(() => []);
    socket.allowedBatchIds = new Set(batchIds);
    for (const bId of batchIds) {
      socket.join(`tenant:${tenantId}:batch:${bId}`);
    }

    addOnlineConnection(tenantId, user.id, socket.id);
    ioInstance.to(`tenant:${tenantId}`).emit('chat:online-users', getOnlineUserIds(tenantId));

    socket.on('chat:typing', (payload = {}) => {
      const { channelType, batchId, recipientUserId, isTyping } = payload;
      const typingPayload = {
        senderId: user.id,
        senderName: user.name,
        channelType,
        batchId: batchId ? Number(batchId) : null,
        recipientUserId: recipientUserId ? Number(recipientUserId) : null,
        isTyping: Boolean(isTyping),
      };

      if (channelType === 'batch' && batchId && socket.allowedBatchIds.has(Number(batchId))) {
        socket.to(`tenant:${tenantId}:batch:${Number(batchId)}`).emit('chat:typing', typingPayload);
      } else if (channelType === 'direct' && recipientUserId) {
        ioInstance.to(`tenant:${tenantId}:user:${Number(recipientUserId)}`).emit('chat:typing', typingPayload);
      }
    });

    socket.on('disconnect', () => {
      removeOnlineConnection(tenantId, user.id, socket.id);
      ioInstance.to(`tenant:${tenantId}`).emit('chat:online-users', getOnlineUserIds(tenantId));
    });
  });

  return ioInstance;
}

function getIO() {
  return ioInstance;
}

function emitToUser(tenantId, userId, event, payload) {
  if (!ioInstance || !tenantId || !userId) return;
  ioInstance.to(`tenant:${Number(tenantId)}:user:${Number(userId)}`).emit(event, payload);
}

function emitToBatch(tenantId, batchId, event, payload) {
  if (!ioInstance || !tenantId || !batchId) return;
  ioInstance.to(`tenant:${Number(tenantId)}:batch:${Number(batchId)}`).emit(event, payload);
}

module.exports = {
  initSocketServer,
  getIO,
  emitToUser,
  emitToBatch,
  getOnlineUserIds,
  isUserOnline,
};
