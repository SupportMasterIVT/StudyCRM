import multer from 'multer';

// Memory storage: the buffer is streamed straight to Cloudinary, never written to
// Render's (ephemeral) local disk.
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});
