require('dotenv').config();

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),
  appName: process.env.APP_NAME || 'V_COM',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'vcom_db',
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'dev_secret_change_me',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret_change_me',
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },
  upload: {
    maxImageSizeMb: parseInt(process.env.MAX_UPLOAD_SIZE_MB || '10', 10),
    maxVideoSizeMb: parseInt(process.env.MAX_VIDEO_SIZE_MB || '50', 10),
  },
  publicFileBaseUrl: process.env.PUBLIC_FILE_BASE_URL || 'http://localhost:5000/uploads',
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
    folder: process.env.CLOUDINARY_FOLDER || 'v-com',
  },
  cashfree: {
    appId: process.env.CASHFREE_APP_ID || '',
    secretKey: process.env.CASHFREE_SECRET_KEY || '',
    env: process.env.CASHFREE_ENV || 'sandbox',
    notifyUrl: process.env.CASHFREE_NOTIFY_URL || '',
    webhookPublicKey: process.env.CASHFREE_WEBHOOK_PUBLIC_KEY || '',
  },
  sms: {
    provider: process.env.SMS_PROVIDER || 'mock',
    fixedCode: process.env.OTP_FIXED_CODE || '123456',
    otpTtlMinutes: parseInt(process.env.OTP_TTL_MINUTES || '5', 10),
    // rate limits — 0 = unlimited. Defaults: strict in production, lenient in dev/test.
    limits: {
      daily:
        process.env.OTP_DAILY_LIMIT !== undefined && process.env.OTP_DAILY_LIMIT !== ''
          ? parseInt(process.env.OTP_DAILY_LIMIT, 10)
          : process.env.NODE_ENV === 'production'
            ? 5
            : 0,
      perPhoneMinute:
        process.env.OTP_PHONE_PER_MINUTE !== undefined && process.env.OTP_PHONE_PER_MINUTE !== ''
          ? parseInt(process.env.OTP_PHONE_PER_MINUTE, 10)
          : process.env.NODE_ENV === 'production'
            ? 1
            : 0,
      sendPerMinuteIp:
        process.env.OTP_SEND_PER_MINUTE !== undefined && process.env.OTP_SEND_PER_MINUTE !== ''
          ? parseInt(process.env.OTP_SEND_PER_MINUTE, 10)
          : process.env.NODE_ENV === 'production'
            ? 3
            : 30,
    },
    msg91: {
      authKey: process.env.MSG91_AUTH_KEY || '',
      senderId: process.env.MSG91_SENDER_ID || '',
      templateId: process.env.MSG91_TEMPLATE_ID || '',
    },
    twilio: {
      accountSid: process.env.TWILIO_ACCOUNT_SID || '',
      authToken: process.env.TWILIO_AUTH_TOKEN || '',
      from: process.env.TWILIO_FROM || '',
    },
  },
};

module.exports = env;
