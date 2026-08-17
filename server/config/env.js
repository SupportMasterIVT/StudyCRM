import dotenv from 'dotenv';

dotenv.config();

function required(name) {
  const value = process.env[name];
  if (!value && process.env.NODE_ENV !== 'test') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

// Comma-separated so dev can allow both localhost and a LAN IP (e.g. for testing from
// a phone/other device) at once; production just sets a single origin.
const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: process.env.PORT || 5000,
  mongoUri: required('MONGO_URI'),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  webhookApiKey: required('WEBHOOK_API_KEY'),
  // Chunk 36b — optional-until-configured, not required(): this integration isn't live
  // yet, and every other optional integration in this codebase (Postmark, MxChat,
  // Cloudinary) boots fine with nothing set rather than crashing the server.
  trackerApiKey: process.env.TRACKER_API_KEY || '',
  // Chunk 36d — the CRM calling OUT to the tracker's own /match endpoint, the reverse
  // direction of 36b/36c (tracker calling IN to the CRM). Same key, both directions.
  trackerBaseUrl: (process.env.TRACKER_BASE_URL || '').replace(/\/+$/, ''),
  corsOrigin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
};
