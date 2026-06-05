import { Router, Request } from 'express';
import multer from 'multer';
import path from 'path';
import { getUserImagesPath, ensureUserStorageStructure } from '../services/fileService';
import { requireAuth } from '../middleware/requireAuth';

export const imagesRouter = Router();

imagesRouter.use(requireAuth);

const storage = multer.diskStorage({
  destination: (req: Request, _file, cb) => {
    const userId = req.userId!;
    ensureUserStorageStructure(userId);
    cb(null, getUserImagesPath(userId));
  },
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

imagesRouter.post('/upload', upload.single('image'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No file uploaded' });
    return;
  }
  res.json({ url: `/api/images/${req.file.filename}` });
});

imagesRouter.get('/:filename', (req, res) => {
  const filename = path.basename(req.params.filename);
  const filePath = path.join(getUserImagesPath(req.userId!), filename);
  res.sendFile(filePath, (err) => {
    if (err) res.status(404).json({ error: 'Image not found' });
  });
});
