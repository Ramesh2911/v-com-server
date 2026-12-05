const path = require('path');
const fs = require('fs');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const env = require('../config');
const ApiError = require('../utils/ApiError');

const UPLOAD_ROOT = path.join(__dirname, '..', '..', 'uploads');

const ensureDir = (dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
};

const createStorage = (subfolder) => {
  const dest = ensureDir(path.join(UPLOAD_ROOT, subfolder));
  return multer.diskStorage({
    destination: (req, file, cb) => cb(null, dest),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().slice(0, 10);
      const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      cb(null, `${unique}${ext}`);
    },
  });
};

const fileFilter = (req, file, cb) => {
  const ok =
    /^image\//.test(file.mimetype) ||
    /^video\//.test(file.mimetype) ||
    /^(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.|text\/)/.test(file.mimetype) ||
    /^(application\/(x-)?dwg|image\/vnd\.dwg|image\/x-dwg)/i.test(file.mimetype);
  if (ok) return cb(null, true);
  cb(ApiError.badRequest(`Unsupported file type: ${file.mimetype}`));
};

const makeUploader = (subfolder, maxFiles) =>
  multer({
    storage: createStorage(subfolder),
    fileFilter,
    limits: {
      files: maxFiles,
      fileSize: env.upload.maxVideoSizeMb * 1024 * 1024,
    },
  });

const requestUpload = makeUploader('requests', 8);
const jobUpload = makeUploader('jobs', 10);
const propertyUpload = makeUploader('properties', 16);
const generalUpload = makeUploader('general', 5);

// ---- Cloudinary (service category / service images) ----
const cloudinaryConfigured = Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret);

if (cloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

const imageFileFilter = (req, file, cb) => {
  if (/^image\//.test(file.mimetype)) return cb(null, true);
  cb(ApiError.badRequest(`Only images are allowed: ${file.mimetype}`));
};

// Memory storage: buffer theke Cloudinary e upload, req.file.path = secure_url
const cloudinaryMemory = multer({
  storage: multer.memoryStorage(),
  fileFilter: imageFileFilter,
  limits: { fileSize: env.upload.maxImageSizeMb * 1024 * 1024, files: 1 },
});

const uploadBufferToCloudinary = (file) =>
  new Promise((resolve, reject) => {
    const folder = env.cloudinary.folder || 'v-com';
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: 'image' },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    stream.end(file.buffer);
  });

// base64 data-URI upload (profile avatar etc.) — returns secure_url or null when Cloudinary not configured
const uploadDataUri = async (dataUri) => {
  if (!cloudinaryConfigured) return null;
  const result = await cloudinary.uploader.upload(dataUri, {
    folder: env.cloudinary.folder || 'v-com',
    resource_type: 'image',
  });
  return result.secure_url;
};

// Usage: await cloudinaryImage(req, res) after cloudinaryMemory.single('image')
// Falls back to local disk path when Cloudinary keys are not configured.
const cloudinaryImage = async (req, res) => {
  if (!req.file) return null;
  if (!cloudinaryConfigured) return `general/${req.file.filename || `${Date.now()}`}`;
  try {
    const result = await uploadBufferToCloudinary(req.file);
    req.file.path = result.secure_url;
    return result.secure_url;
  } catch (err) {
    throw ApiError.internal(`Cloudinary upload failed: ${err.message}`);
  }
};

const cloudinaryUpload = cloudinaryConfigured ? cloudinaryMemory : generalUpload;

// ---- Vendor KYC registration uploads (photo + aadhar/pan, images only) ----
// 6 = 5 KYC docs + optional logo (profile PUT re-upload flow)
const kycLimits = { fileSize: env.upload.maxImageSizeMb * 1024 * 1024, files: 6 };
const kycMemory = multer({
  storage: multer.memoryStorage(),
  fileFilter: imageFileFilter,
  limits: kycLimits,
});
const kycDisk = multer({
  storage: createStorage('general'),
  fileFilter: imageFileFilter,
  limits: kycLimits,
});
const kycUpload = cloudinaryConfigured ? kycMemory : kycDisk;

// Upload registered KYC files → { fieldname: url }. Memory→Cloudinary, disk→general/ path.
const uploadKycFiles = async (files) => {
  const out = {};
  for (const f of files || []) {
    if (!/^image\//.test(f.mimetype)) throw ApiError.badRequest(`Only images are allowed for ${f.fieldname}`);
    if (f.buffer && cloudinaryConfigured) {
      const result = await uploadBufferToCloudinary(f);
      out[f.fieldname] = result.secure_url;
    } else if (f.filename) {
      out[f.fieldname] = `general/${f.filename}`;
    } else if (f.buffer) {
      // Cloudinary not configured — persist buffer to disk fallback
      const dest = ensureDir(path.join(UPLOAD_ROOT, 'general'));
      const ext = path.extname(f.originalname || '').toLowerCase().slice(0, 10) || '.jpg';
      const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
      fs.writeFileSync(path.join(dest, filename), f.buffer);
      out[f.fieldname] = `general/${filename}`;
    }
  }
  return out;
};

const classifyFileType = (mimetype) => {
  if (/^image\//.test(mimetype)) return 'image';
  if (/^video\//.test(mimetype)) return 'video';
  return 'document';
};

// ---- SOS dispatch photo (single image, memory → Cloudinary, disk fallback) ----
const sosPhotoUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: imageFileFilter,
  limits: { fileSize: env.upload.maxImageSizeMb * 1024 * 1024, files: 1 },
});

// Returns full URL (Cloudinary secure_url or local /uploads/sos/... path)
const uploadSosPhoto = async (file) => {
  if (!file) return null;
  if (cloudinaryConfigured) {
    try {
      const result = await uploadBufferToCloudinary(file);
      return result.secure_url;
    } catch (err) {
      throw ApiError.internal(`Cloudinary upload failed: ${err.message}`);
    }
  }
  const dest = ensureDir(path.join(UPLOAD_ROOT, 'sos'));
  const ext = path.extname(file.originalname || '').toLowerCase().slice(0, 10) || '.jpg';
  const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
  fs.writeFileSync(path.join(dest, filename), file.buffer);
  return toPublicUrl(`sos/${filename}`);
};

const toPublicUrl = (value) => {
  if (!value) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return value; // http(s):, data:, blob:, file: — pass through
  if (value.startsWith('/')) return value; // absolute site path as-is
  if (!value.includes('.') && value.length > 64 && /^[A-Za-z0-9+/=\r\n]+$/.test(value)) return value; // raw base64 as-is (no file extension)
  return `${env.publicFileBaseUrl}/${value.replace(/\\/g, '/')}`;
};

// ---- Scrap pickup photo (single image, memory -> Cloudinary, disk fallback) ----
const scrapPhotoUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: imageFileFilter,
  limits: { fileSize: env.upload.maxImageSizeMb * 1024 * 1024, files: 1 },
});

const uploadScrapPhoto = async (file) => {
  if (!file) return null;
  if (cloudinaryConfigured) {
    try {
      const result = await uploadBufferToCloudinary(file);
      return result.secure_url;
    } catch (err) {
      throw ApiError.internal(`Cloudinary upload failed: ${err.message}`);
    }
  }
  const dest = ensureDir(path.join(UPLOAD_ROOT, 'scrap'));
  const ext = path.extname(file.originalname || '').toLowerCase().slice(0, 10) || '.jpg';
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`;
  fs.writeFileSync(path.join(dest, filename), file.buffer);
  return toPublicUrl(`scrap/${filename}`);
};

// ---- Vendor submission photos (single image -> Cloudinary, local uploads/<subfolder> fallback) ----
const vendorPhotoUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: imageFileFilter,
  limits: { fileSize: env.upload.maxImageSizeMb * 1024 * 1024, files: 1 },
});

// ---- Vendor multi-image submissions (offers gallery: up to 5 images) ----
const vendorPhotosUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: imageFileFilter,
  limits: { fileSize: env.upload.maxImageSizeMb * 1024 * 1024, files: 5 },
});

const uploadVendorPhoto = async (file, subfolder = 'vendor') => {
  if (!file) return null;
  if (cloudinaryConfigured) {
    try {
      const result = await uploadBufferToCloudinary(file);
      return result.secure_url;
    } catch (err) {
      throw ApiError.internal(`Cloudinary upload failed: ${err.message}`);
    }
  }
  const dest = ensureDir(path.join(UPLOAD_ROOT, subfolder));
  const ext = path.extname(file.originalname || '').toLowerCase().slice(0, 10) || '.jpg';
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`;
  fs.writeFileSync(path.join(dest, filename), file.buffer);
  return toPublicUrl(`${subfolder}/${filename}`);
};

module.exports = {
  UPLOAD_ROOT,
  requestUpload,
  jobUpload,
  propertyUpload,
  generalUpload,
  cloudinaryUpload,
  cloudinaryImage,
  kycUpload,
  uploadKycFiles,
  uploadDataUri,
  uploadBufferToCloudinary,
  sosPhotoUpload,
  uploadSosPhoto,
  scrapPhotoUpload,
  uploadScrapPhoto,
  vendorPhotoUpload,
  vendorPhotosUpload,
  uploadVendorPhoto,
  classifyFileType,
  toPublicUrl,
};
