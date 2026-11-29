// Armazenamento de imagens enviadas pelo app.
// Driver atual: disco local (pasta uploads/, servida em /uploads).
// Para produção, implementar outro driver (S3, Firebase Storage, Cloudinary) com a mesma
// função saveImage e escolher por STORAGE_DRIVER — o app não muda, pois recebe só a URL.
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');

/**
 * Normaliza a imagem (gira pela orientação EXIF, limita a 1600 px, JPEG 80%, remove metadados
 * como GPS da câmera) e salva. Devolve o caminho público relativo, ex.: /uploads/2026/11/abc.jpg
 */
async function saveImage(buffer, { folder = 'misc' } = {}) {
    const output = await sharp(buffer)
        .rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });

    const now = new Date();
    const rel = path.posix.join(
        folder.replace(/[^a-z0-9_-]/gi, ''),
        String(now.getFullYear()),
        String(now.getMonth() + 1).padStart(2, '0'),
        `${crypto.randomUUID()}.jpg`
    );
    const abs = path.join(UPLOAD_ROOT, rel);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, output.data);

    return {
        url: `/uploads/${rel}`,
        width: output.info.width,
        height: output.info.height,
        bytes: output.info.size,
    };
}

module.exports = { saveImage, UPLOAD_ROOT };
