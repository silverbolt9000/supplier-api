// routes/analysis.routes.js
const { Router } = require('express');
const multer = require('multer');
const { AnalysisController } = require('../controllers/AnalysisController');
const { AppError } = require('../utils/http');

const router = Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 }, // 8 MB
    fileFilter: (req, file, cb) => (file.mimetype.startsWith('image/')
        ? cb(null, true)
        : cb(new AppError(400, 'Envie um arquivo de imagem.'))),
});
const analysisController = new AnalysisController();

router.post('/analyze', upload.single('image'), analysisController.analyzePlant);
router.post('/analyze/:plantType', upload.single('image'), analysisController.analyzeSpecificPlant);
router.get('/status', analysisController.getModelStatus);
router.get('/plants', analysisController.getPlants);
router.get('/history', analysisController.getHistory);

module.exports = router;
