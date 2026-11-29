const express = require('express');
const multer = require('multer');
const { saveImage } = require('../services/storage');
const { AppError, ok, asyncHandler } = require('../utils/http');

// POST /api/uploads/image  (multipart, campo "image", opcional "folder": products|traceability|farms)
// Resposta: { url: '/uploads/products/2026/11/<id>.jpg', width, height, bytes }
// A URL é relativa ao servidor: o app monta o endereço completo.
const router = express.Router();
const FOLDERS = ['products', 'traceability', 'farms', 'suppliers', 'misc'];

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => (file.mimetype.startsWith('image/')
        ? cb(null, true)
        : cb(new AppError(400, 'Envie um arquivo de imagem.'))),
});

router.post('/image', upload.single('image'), asyncHandler(async (req, res) => {
    if (!req.file) throw new AppError(400, 'Nenhuma imagem enviada (campo "image").');
    const folder = FOLDERS.includes(req.body.folder) ? req.body.folder : 'misc';
    try {
        const saved = await saveImage(req.file.buffer, { folder });
        return ok(res, saved, 201);
    } catch (error) {
        if (/unsupported image format|Input buffer/i.test(error.message)) {
            throw new AppError(400, 'Formato de imagem não suportado.');
        }
        throw error;
    }
}));

module.exports = router;
