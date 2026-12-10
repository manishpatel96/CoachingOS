const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const AppError = require('./AppError');

const UPLOAD_ROOT = path.resolve(__dirname, '../../uploads');

const NOTES_ALLOWED_EXT = new Set(['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.png', '.jpg', '.jpeg', '.webp']);
const CHAT_ALLOWED_EXT = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.doc', '.docx', '.txt']);

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function sanitizeDisplayFilename(name) {
  const base = path.basename(String(name || 'document')).replace(/[^\w.\- ()]/g, '_');
  return base.slice(0, 180) || 'document';
}

function createTenantUploader({ category, allowedExtensions, maxSizeMb = 15 }) {
  const storage = multer.diskStorage({
    destination(req, _file, cb) {
      const tenantId = Number(req.tenantId || req.user?.tenantId || 0);
      if (!tenantId) {
        return cb(new AppError('Tenant context required for upload', 400, 'TENANT_REQUIRED'));
      }
      const dir = path.join(UPLOAD_ROOT, 'tenants', String(tenantId), category);
      ensureDir(dir);
      cb(null, dir);
    },
    filename(_req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase();
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  });

  return multer({
    storage,
    limits: {
      fileSize: maxSizeMb * 1024 * 1024,
      files: 1,
    },
    fileFilter(_req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!allowedExtensions.has(ext)) {
        return cb(
          new AppError(
            `Unsupported file type (${ext || 'unknown'}). Allowed: ${[...allowedExtensions].join(', ')}`,
            400,
            'INVALID_FILE_TYPE'
          )
        );
      }
      cb(null, true);
    },
  });
}

function verifyPdfMagicBytesIfPdf(file) {
  if (!file || !file.path) return;
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ext !== '.pdf') return;

  const fd = fs.openSync(file.path, 'r');
  try {
    const header = Buffer.alloc(5);
    const bytesRead = fs.readSync(fd, header, 0, 5, 0);
    if (bytesRead < 4 || header.toString('ascii', 0, 4) !== '%PDF') {
      try {
        fs.unlinkSync(file.path);
      } catch {
        // ignore cleanup error
      }
      throw new AppError('Uploaded PDF file failed integrity signature check', 400, 'INVALID_PDF');
    }
  } finally {
    fs.closeSync(fd);
  }
}

function removeUploadedFileQuietly(relativePath) {
  if (!relativePath) return;
  const resolved = path.resolve(UPLOAD_ROOT, relativePath);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) return;
  if (fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // ignore cleanup error
    }
  }
}

function toRelativeUploadPath(absFilePath) {
  return path.relative(UPLOAD_ROOT, path.resolve(absFilePath));
}

function streamProtectedUploadedFile(res, { filePath, fileName, mimeType }) {
  if (!filePath) {
    throw new AppError('No uploaded file attached to this record', 404, 'FILE_NOT_FOUND');
  }
  const resolved = path.resolve(UPLOAD_ROOT, filePath);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep) || !fs.existsSync(resolved)) {
    throw new AppError('Requested file not found on server storage', 404, 'FILE_NOT_FOUND');
  }

  const safeName = sanitizeDisplayFilename(fileName || path.basename(resolved)).replace(/"/g, '');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (mimeType) {
    res.setHeader('Content-Type', mimeType);
  }
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  fs.createReadStream(resolved).pipe(res);
}

const uploadStudyMaterial = createTenantUploader({
  category: 'notes',
  allowedExtensions: NOTES_ALLOWED_EXT,
  maxSizeMb: 15,
});

const uploadChatAttachment = createTenantUploader({
  category: 'chat',
  allowedExtensions: CHAT_ALLOWED_EXT,
  maxSizeMb: 10,
});

module.exports = {
  UPLOAD_ROOT,
  sanitizeDisplayFilename,
  verifyPdfMagicBytesIfPdf,
  removeUploadedFileQuietly,
  toRelativeUploadPath,
  streamProtectedUploadedFile,
  uploadStudyMaterial,
  uploadChatAttachment,
};
