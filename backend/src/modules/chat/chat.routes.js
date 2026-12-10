const fs = require('fs');
const express = require('express');
const { z } = require('zod');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const asyncHandler = require('../../utils/asyncHandler');
const { optionalId } = require('../../utils/validators');
const {
  isTeacherOnly,
  getTeacherBatchIds,
  assertTeacherBatchAccess,
  INSTITUTE_ADMIN_ROLES,
} = require('../../utils/accessScope');
const {
  uploadChatAttachment,
  verifyPdfMagicBytesIfPdf,
  toRelativeUploadPath,
  streamProtectedUploadedFile,
  sanitizeDisplayFilename,
} = require('../../utils/fileUpload');
const { emitToUser, emitToBatch, isUserOnline } = require('../../realtime/socketServer');
const { authenticate } = require('../../middleware/authenticate');
const { requireTenantContext } = require('../../middleware/tenantContext');

const router = express.Router();
router.use(authenticate, requireTenantContext);

const CHAT_ROLES = ['student', 'teacher', 'institute_owner', 'branch_admin'];

function assertChatRole(req) {
  if (!req.user?.roles?.some((r) => CHAT_ROLES.includes(r))) {
    throw new AppError('Forbidden: real-time chat is available for faculty and students', 403, 'FORBIDDEN_ROLE');
  }
}

function isAdminUser(req) {
  return req.user?.roles?.some((r) => INSTITUTE_ADMIN_ROLES.includes(r));
}

function serializeMessage(row) {
  if (!row) return null;
  const hasAttachment = Boolean(row.attachment_path || row.attachment_name);
  return {
    id: row.id,
    tenant_id: row.tenant_id,
    channel_type: row.channel_type,
    batch_id: row.batch_id,
    batch_name: row.batch_name || null,
    sender_user_id: row.sender_user_id,
    sender_name: row.sender_name || null,
    sender_role: row.sender_role || null,
    recipient_user_id: row.recipient_user_id,
    recipient_name: row.recipient_name || null,
    message_text: row.message_text || '',
    has_attachment: hasAttachment,
    attachment_name: row.attachment_name || null,
    attachment_mime: row.attachment_mime || null,
    attachment_size: row.attachment_size ? Number(row.attachment_size) : null,
    attachment_url: hasAttachment ? `/chat/messages/${row.id}/attachment` : null,
    is_read: Number(row.is_read || 0),
    created_at: row.created_at,
  };
}

async function getStudentOwnBatchId(tenantId, userId) {
  const s = await db.queryOne(
    'SELECT id, batch_id FROM students WHERE user_id = ? AND tenant_id = ? LIMIT 1',
    [userId, tenantId]
  );
  return s?.batch_id ? Number(s.batch_id) : null;
}

async function assertCanAccessBatchChat(req, batchId) {
  const targetBatchId = Number(batchId);
  const batch = await db.queryOne('SELECT id, name FROM batches WHERE id = ? AND tenant_id = ?', [
    targetBatchId,
    req.tenantId,
  ]);
  if (!batch) {
    throw new AppError('Batch chat room not found', 404, 'NOT_FOUND');
  }
  if (isAdminUser(req)) return batch;
  if (req.user.roles.includes('teacher')) {
    await assertTeacherBatchAccess(req, targetBatchId);
    return batch;
  }
  if (req.user.roles.includes('student')) {
    const myBatchId = await getStudentOwnBatchId(req.tenantId, req.user.id);
    if (!myBatchId || myBatchId !== targetBatchId) {
      throw new AppError('Forbidden: you can only access your own batch doubt room', 403, 'FORBIDDEN_BATCH_SCOPE');
    }
    return batch;
  }
  throw new AppError('Forbidden: unauthorized batch access', 403, 'FORBIDDEN');
}

async function assertCanChatWithPeer(req, peerUserId) {
  const targetId = Number(peerUserId);
  if (targetId === Number(req.user.id)) {
    throw new AppError('Cannot open direct chat with yourself', 400, 'INVALID_RECIPIENT');
  }

  const peer = await db.queryOne(
    `SELECT u.id, u.tenant_id, u.name, u.designation, u.status,
            GROUP_CONCAT(r.slug) AS role_slugs
     FROM users u
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN roles r ON r.id = ur.role_id
     WHERE u.id = ? AND u.tenant_id = ? AND u.status = 'active'
     GROUP BY u.id`,
    [targetId, req.tenantId]
  );
  if (!peer) {
    throw new AppError('Chat recipient not found in your institute', 404, 'NOT_FOUND');
  }

  const peerRoles = (peer.role_slugs || '').split(',').filter(Boolean);
  if (isAdminUser(req)) {
    if (!peerRoles.some((r) => CHAT_ROLES.includes(r))) {
      throw new AppError('Selected user does not participate in academic chat', 403, 'FORBIDDEN_ROLE');
    }
    return { ...peer, roles: peerRoles };
  }

  if (req.user.roles.includes('student')) {
    const isFacultyPeer = peerRoles.some((r) => ['teacher', 'institute_owner', 'branch_admin'].includes(r));
    if (!isFacultyPeer) {
      throw new AppError('Students can chat directly with faculty or institute admins', 403, 'FORBIDDEN_ROLE');
    }
    return { ...peer, roles: peerRoles };
  }

  if (req.user.roles.includes('teacher')) {
    const isFacultyOrAdmin = peerRoles.some((r) => ['teacher', 'institute_owner', 'branch_admin'].includes(r));
    if (isFacultyOrAdmin) {
      return { ...peer, roles: peerRoles };
    }
    if (peerRoles.includes('student')) {
      const teacherBatches = await getTeacherBatchIds(req);
      if (teacherBatches.length === 0) {
        throw new AppError('Forbidden: student is outside your assigned batches', 403, 'FORBIDDEN_BATCH_SCOPE');
      }
      const stu = await db.queryOne(
        `SELECT id FROM students WHERE user_id = ? AND tenant_id = ? AND batch_id IN (${teacherBatches.map(() => '?').join(',')}) LIMIT 1`,
        [targetId, req.tenantId, ...teacherBatches]
      );
      if (!stu) {
        throw new AppError('Forbidden: student is outside your assigned batches', 403, 'FORBIDDEN_BATCH_SCOPE');
      }
      return { ...peer, roles: peerRoles };
    }
  }

  throw new AppError('Forbidden: unauthorized chat recipient', 403, 'FORBIDDEN');
}

// GET /api/v1/chat/contacts
router.get(
  '/contacts',
  asyncHandler(async (req, res) => {
    assertChatRole(req);

    let batchRooms = [];
    if (isAdminUser(req)) {
      batchRooms = await db.query(
        `SELECT b.id, b.name, b.code, b.timing_label, u.name AS teacher_name,
                (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id AND s.tenant_id = b.tenant_id AND s.status = 'active') AS student_count,
                (SELECT cm.message_text FROM chat_messages cm WHERE cm.tenant_id = b.tenant_id AND cm.channel_type = 'batch' AND cm.batch_id = b.id ORDER BY cm.id DESC LIMIT 1) AS last_message,
                (SELECT cm.created_at FROM chat_messages cm WHERE cm.tenant_id = b.tenant_id AND cm.channel_type = 'batch' AND cm.batch_id = b.id ORDER BY cm.id DESC LIMIT 1) AS last_message_at
         FROM batches b
         LEFT JOIN users u ON u.id = b.teacher_user_id
         WHERE b.tenant_id = ?
         ORDER BY b.name ASC`,
        [req.tenantId]
      );
    } else if (req.user.roles.includes('teacher')) {
      const teacherBatches = await getTeacherBatchIds(req);
      if (teacherBatches.length > 0) {
        batchRooms = await db.query(
          `SELECT b.id, b.name, b.code, b.timing_label, u.name AS teacher_name,
                  (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id AND s.tenant_id = b.tenant_id AND s.status = 'active') AS student_count,
                  (SELECT cm.message_text FROM chat_messages cm WHERE cm.tenant_id = b.tenant_id AND cm.channel_type = 'batch' AND cm.batch_id = b.id ORDER BY cm.id DESC LIMIT 1) AS last_message,
                  (SELECT cm.created_at FROM chat_messages cm WHERE cm.tenant_id = b.tenant_id AND cm.channel_type = 'batch' AND cm.batch_id = b.id ORDER BY cm.id DESC LIMIT 1) AS last_message_at
           FROM batches b
           LEFT JOIN users u ON u.id = b.teacher_user_id
           WHERE b.tenant_id = ? AND b.id IN (${teacherBatches.map(() => '?').join(',')})
           ORDER BY b.name ASC`,
          [req.tenantId, ...teacherBatches]
        );
      }
    } else if (req.user.roles.includes('student')) {
      const myBatchId = await getStudentOwnBatchId(req.tenantId, req.user.id);
      if (myBatchId) {
        batchRooms = await db.query(
          `SELECT b.id, b.name, b.code, b.timing_label, u.name AS teacher_name,
                  (SELECT COUNT(*) FROM students s WHERE s.batch_id = b.id AND s.tenant_id = b.tenant_id AND s.status = 'active') AS student_count,
                  (SELECT cm.message_text FROM chat_messages cm WHERE cm.tenant_id = b.tenant_id AND cm.channel_type = 'batch' AND cm.batch_id = b.id ORDER BY cm.id DESC LIMIT 1) AS last_message,
                  (SELECT cm.created_at FROM chat_messages cm WHERE cm.tenant_id = b.tenant_id AND cm.channel_type = 'batch' AND cm.batch_id = b.id ORDER BY cm.id DESC LIMIT 1) AS last_message_at
           FROM batches b
           LEFT JOIN users u ON u.id = b.teacher_user_id
           WHERE b.tenant_id = ? AND b.id = ?`,
          [req.tenantId, myBatchId]
        );
      }
    }

    let peers = [];
    if (req.user.roles.includes('student') && !isAdminUser(req) && !req.user.roles.includes('teacher')) {
      const myBatchId = await getStudentOwnBatchId(req.tenantId, req.user.id);
      peers = await db.query(
        `SELECT DISTINCT u.id, u.name, u.designation,
                MAX(r.slug) AS role_slug,
                MAX(CASE WHEN (b.id = ? OR ts.batch_id = ?) THEN 1 ELSE 0 END) AS is_my_batch_faculty
         FROM users u
         JOIN user_roles ur ON ur.user_id = u.id
         JOIN roles r ON r.id = ur.role_id
         LEFT JOIN batches b ON b.teacher_user_id = u.id AND b.tenant_id = u.tenant_id
         LEFT JOIN timetable_slots ts ON ts.teacher_user_id = u.id AND ts.tenant_id = u.tenant_id
         WHERE u.tenant_id = ? AND u.status = 'active' AND u.id != ?
           AND r.slug IN ('teacher', 'institute_owner', 'branch_admin')
         GROUP BY u.id
         ORDER BY is_my_batch_faculty DESC, u.name ASC`,
        [myBatchId || 0, myBatchId || 0, req.tenantId, req.user.id]
      );
    } else if (isAdminUser(req)) {
      peers = await db.query(
        `SELECT DISTINCT u.id, u.name, u.designation,
                MAX(r.slug) AS role_slug,
                MAX(b.name) AS batch_name
         FROM users u
         JOIN user_roles ur ON ur.user_id = u.id
         JOIN roles r ON r.id = ur.role_id
         LEFT JOIN students s ON s.user_id = u.id AND s.tenant_id = u.tenant_id
         LEFT JOIN batches b ON b.id = s.batch_id
         WHERE u.tenant_id = ? AND u.status = 'active' AND u.id != ?
           AND r.slug IN ('teacher', 'student', 'branch_admin')
         GROUP BY u.id
         ORDER BY role_slug ASC, u.name ASC`,
        [req.tenantId, req.user.id]
      );
    } else if (req.user.roles.includes('teacher')) {
      const teacherBatches = await getTeacherBatchIds(req);
      const batchPlaceholders = teacherBatches.length ? teacherBatches.map(() => '?').join(',') : 'NULL';
      const batchStudents = teacherBatches.length
        ? await db.query(
            `SELECT DISTINCT u.id, u.name, COALESCE(s.enrollment_id, 'Student') AS designation,
                    'student' AS role_slug, b.name AS batch_name
             FROM students s
             JOIN users u ON u.id = s.user_id
             LEFT JOIN batches b ON b.id = s.batch_id
             WHERE s.tenant_id = ? AND u.status = 'active' AND s.batch_id IN (${batchPlaceholders})
             ORDER BY b.name ASC, u.name ASC`,
            [req.tenantId, ...teacherBatches]
          )
        : [];
      const coStaff = await db.query(
        `SELECT DISTINCT u.id, u.name, u.designation, MAX(r.slug) AS role_slug, NULL AS batch_name
         FROM users u
         JOIN user_roles ur ON ur.user_id = u.id
         JOIN roles r ON r.id = ur.role_id
         WHERE u.tenant_id = ? AND u.status = 'active' AND u.id != ?
           AND r.slug IN ('teacher', 'institute_owner', 'branch_admin')
         GROUP BY u.id
         ORDER BY u.name ASC`,
        [req.tenantId, req.user.id]
      );
      peers = [...batchStudents, ...coStaff];
    }

    // Attach unread count, last message & online status cleanly
    const peerIds = peers.map((p) => Number(p.id));
    const unreadMap = new Map();
    const lastMap = new Map();

    if (peerIds.length > 0) {
      const unreadRows = await db.query(
        `SELECT sender_user_id, COUNT(*) AS cnt
         FROM chat_messages
         WHERE tenant_id = ? AND channel_type = 'direct' AND recipient_user_id = ? AND is_read = 0
         GROUP BY sender_user_id`,
        [req.tenantId, req.user.id]
      );
      for (const r of unreadRows) unreadMap.set(Number(r.sender_user_id), Number(r.cnt));

      const recentDirect = await db.query(
        `SELECT sender_user_id, recipient_user_id, message_text, attachment_name, created_at
         FROM chat_messages
         WHERE tenant_id = ? AND channel_type = 'direct'
           AND (sender_user_id = ? OR recipient_user_id = ?)
         ORDER BY id DESC LIMIT 200`,
        [req.tenantId, req.user.id, req.user.id]
      );
      for (const m of recentDirect) {
        const otherId = Number(m.sender_user_id) === Number(req.user.id)
          ? Number(m.recipient_user_id)
          : Number(m.sender_user_id);
        if (!lastMap.has(otherId)) {
          lastMap.set(otherId, {
            message: m.message_text || (m.attachment_name ? `📎 ${m.attachment_name}` : ''),
            created_at: m.created_at,
          });
        }
      }
    }

    const enrichedPeers = peers.map((p) => {
      const last = lastMap.get(Number(p.id));
      return {
        ...p,
        unread_count: unreadMap.get(Number(p.id)) || 0,
        last_message: last?.message || null,
        last_message_at: last?.created_at || null,
        is_online: isUserOnline(req.tenantId, p.id),
      };
    });

    res.json({
      success: true,
      data: {
        batches: batchRooms,
        peers: enrichedPeers,
      },
    });
  })
);

// GET /api/v1/chat/messages?batchId=... OR ?peerUserId=...
router.get(
  '/messages',
  asyncHandler(async (req, res) => {
    assertChatRole(req);
    const batchId = req.query.batchId ? Number(req.query.batchId) : null;
    const peerUserId = req.query.peerUserId ? Number(req.query.peerUserId) : null;

    if (!batchId && !peerUserId) {
      throw new AppError('Either batchId or peerUserId query parameter is required', 400, 'MISSING_CHANNEL');
    }

    let rows = [];
    if (batchId) {
      await assertCanAccessBatchChat(req, batchId);
      rows = await db.query(
        `SELECT cm.*, b.name AS batch_name, su.name AS sender_name,
                (SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = su.id LIMIT 1) AS sender_role
         FROM chat_messages cm
         JOIN users su ON su.id = cm.sender_user_id
         LEFT JOIN batches b ON b.id = cm.batch_id
         WHERE cm.tenant_id = ? AND cm.channel_type = 'batch' AND cm.batch_id = ?
         ORDER BY cm.id ASC LIMIT 120`,
        [req.tenantId, batchId]
      );
    } else {
      await assertCanChatWithPeer(req, peerUserId);
      rows = await db.query(
        `SELECT cm.*, su.name AS sender_name, ru.name AS recipient_name,
                (SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = su.id LIMIT 1) AS sender_role
         FROM chat_messages cm
         JOIN users su ON su.id = cm.sender_user_id
         LEFT JOIN users ru ON ru.id = cm.recipient_user_id
         WHERE cm.tenant_id = ? AND cm.channel_type = 'direct'
           AND ((cm.sender_user_id = ? AND cm.recipient_user_id = ?)
                OR (cm.sender_user_id = ? AND cm.recipient_user_id = ?))
         ORDER BY cm.id ASC LIMIT 120`,
        [req.tenantId, req.user.id, peerUserId, peerUserId, req.user.id]
      );

      await db.query(
        `UPDATE chat_messages SET is_read = 1, read_at = NOW()
         WHERE tenant_id = ? AND channel_type = 'direct'
           AND sender_user_id = ? AND recipient_user_id = ? AND is_read = 0`,
        [req.tenantId, peerUserId, req.user.id]
      );
    }

    res.json({ success: true, data: rows.map(serializeMessage) });
  })
);

// POST /api/v1/chat/messages (supports JSON or multipart/form-data with PDF/file attachment)
router.post(
  '/messages',
  uploadChatAttachment.single('file'),
  asyncHandler(async (req, res) => {
    try {
      assertChatRole(req);
      if (req.file) {
        verifyPdfMagicBytesIfPdf(req.file);
      }

      const schema = z.object({
        channel_type: z.enum(['direct', 'batch']).default('direct'),
        batch_id: optionalId(),
        recipient_user_id: optionalId(),
        message_text: z.string().max(4000).optional().default(''),
      });
      const body = schema.parse(req.body || {});
      const cleanText = (body.message_text || '').trim();

      if (!cleanText && !req.file) {
        throw new AppError('Message text or an attachment is required', 400, 'EMPTY_MESSAGE');
      }

      let batch = null;
      let peer = null;
      if (body.channel_type === 'batch') {
        if (!body.batch_id) throw new AppError('batch_id is required for batch chat', 400, 'VALIDATION_ERROR');
        batch = await assertCanAccessBatchChat(req, body.batch_id);
      } else {
        if (!body.recipient_user_id) {
          throw new AppError('recipient_user_id is required for direct chat', 400, 'VALIDATION_ERROR');
        }
        peer = await assertCanChatWithPeer(req, body.recipient_user_id);
      }

      const relPath = req.file ? toRelativeUploadPath(req.file.path) : null;
      const attachmentName = req.file ? sanitizeDisplayFilename(req.file.originalname) : null;

      const ins = await db.query(
        `INSERT INTO chat_messages
           (tenant_id, channel_type, batch_id, sender_user_id, recipient_user_id, message_text,
            attachment_path, attachment_name, attachment_mime, attachment_size, is_read)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          req.tenantId,
          body.channel_type,
          batch ? batch.id : null,
          req.user.id,
          peer ? peer.id : null,
          cleanText || null,
          relPath,
          attachmentName,
          req.file ? req.file.mimetype : null,
          req.file ? req.file.size : null,
        ]
      );

      if (relPath) {
        await db.query('UPDATE chat_messages SET attachment_url = ? WHERE id = ?', [
          `/chat/messages/${ins.insertId}/attachment`,
          ins.insertId,
        ]);
      }

      const createdRow = await db.queryOne(
        `SELECT cm.*, b.name AS batch_name, su.name AS sender_name, ru.name AS recipient_name,
                (SELECT r.slug FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = su.id LIMIT 1) AS sender_role
         FROM chat_messages cm
         JOIN users su ON su.id = cm.sender_user_id
         LEFT JOIN users ru ON ru.id = cm.recipient_user_id
         LEFT JOIN batches b ON b.id = cm.batch_id
         WHERE cm.id = ?`,
        [ins.insertId]
      );

      const dto = serializeMessage(createdRow);

      // Push real-time Socket.IO event + notification cleanly
      const notifBody = cleanText
        ? cleanText.slice(0, 140)
        : `Shared file: ${attachmentName || 'Attachment'}`;

      if (body.channel_type === 'batch' && batch) {
        emitToBatch(req.tenantId, batch.id, 'chat:message', dto);
        emitToBatch(req.tenantId, batch.id, 'notification:new', {
          title: `${batch.name} • ${req.user.name}`,
          body: notifBody,
        });
      } else if (peer) {
        emitToUser(req.tenantId, peer.id, 'chat:message', dto);
        emitToUser(req.tenantId, req.user.id, 'chat:message', dto);
        await db.query(
          `INSERT INTO notifications (tenant_id, user_id, title, body, category, link)
           VALUES (?, ?, ?, ?, 'communication', '/chat')`,
          [req.tenantId, peer.id, `New message from ${req.user.name}`, notifBody]
        );
        emitToUser(req.tenantId, peer.id, 'notification:new', {
          title: `New message from ${req.user.name}`,
          body: notifBody,
          link: '/chat',
        });
      }

      res.status(201).json({ success: true, data: dto });
    } catch (err) {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        try {
          fs.unlinkSync(req.file.path);
        } catch {
          // ignore cleanup failure
        }
      }
      throw err;
    }
  })
);

// GET /api/v1/chat/messages/:id/attachment (protected download)
router.get(
  '/messages/:id/attachment',
  asyncHandler(async (req, res) => {
    assertChatRole(req);
    const msg = await db.queryOne('SELECT * FROM chat_messages WHERE id = ? AND tenant_id = ?', [
      Number(req.params.id),
      req.tenantId,
    ]);
    if (!msg) throw new AppError('Chat attachment not found', 404, 'NOT_FOUND');

    if (msg.channel_type === 'batch' && msg.batch_id) {
      await assertCanAccessBatchChat(req, msg.batch_id);
    } else if (!isAdminUser(req)) {
      const uid = Number(req.user.id);
      if (Number(msg.sender_user_id) !== uid && Number(msg.recipient_user_id) !== uid) {
        throw new AppError('Forbidden: you cannot download attachments from this thread', 403, 'FORBIDDEN');
      }
    }

    streamProtectedUploadedFile(res, {
      filePath: msg.attachment_path,
      fileName: msg.attachment_name,
      mimeType: msg.attachment_mime,
    });
  })
);

module.exports = router;
