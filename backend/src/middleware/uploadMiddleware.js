// import multer from 'multer';
// import path from 'path';
// import fs from 'fs';
// import { fileURLToPath } from 'url';

// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);
// const videosDir = path.join(__dirname, '../../videos');

// if (!fs.existsSync(videosDir)) {
//   fs.mkdirSync(videosDir, { recursive: true });
// }

// const storage = multer.diskStorage({
//   destination: (req, file, cb) => cb(null, videosDir),
//   filename: (req, file, cb) => {
//     const cleanName = file.originalname.replace(/\s+/g, '-');
//     cb(null, `${Date.now()}-${cleanName}`);
//   },
// });

// const fileFilter = (req, file, cb) => {
//   const isVideoMime = file.mimetype.startsWith('video/');
//   const isVideoExt = /\.(mp4|mov|mkv|webm|avi)$/i.test(file.originalname);

//   if (isVideoMime || isVideoExt) {
//     cb(null, true);
//   } else {
//     cb(new Error('Only video files (.mp4) are allowed'), false);
//   }
// };

// export const uploadVideo = multer({
//   storage,
//   fileFilter,
//   limits: { fileSize: 2 * 1024 * 1024 * 1024 },
// });


import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const videosDir = path.join(__dirname, '../../videos');
const postersDir = path.join(__dirname, '../../posters');

if (!fs.existsSync(videosDir)) fs.mkdirSync(videosDir, { recursive: true });
if (!fs.existsSync(postersDir)) fs.mkdirSync(postersDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, file.fieldname === 'poster' ? postersDir : videosDir);
  },
  filename: (req, file, cb) => {
    const cleanName = file.originalname.replace(/\s+/g, '-');
    cb(null, `${Date.now()}-${cleanName}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (file.fieldname === 'poster') {
    const isImg = file.mimetype.startsWith('image/') || /\.(jpg|jpeg|png|webp|avif)$/i.test(file.originalname);
    return isImg ? cb(null, true) : cb(new Error('Only image files are allowed for posters'), false);
  }
  const isVid = file.mimetype.startsWith('video/') || /\.(mp4|mov|mkv|webm|avi)$/i.test(file.originalname);
  return isVid ? cb(null, true) : cb(new Error('Only video files are allowed'), false);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 2 * 1024 * 1024 * 1024 },
});

export const uploadMedia = upload.fields([
  { name: 'video', maxCount: 1 },
  { name: 'poster', maxCount: 1 },
]);