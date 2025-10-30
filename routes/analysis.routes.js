// routes/analysis.routes.js
const { Router } = require('express');
const multer = require('multer');
const { AnalysisController } = require('../controllers/AnalysisController');

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });
const analysisController = new AnalysisController();

// Análise automática (tenta todos os modelos)
router.post('/analyze', upload.single('image'), analysisController.analyzePlant);

// Análise específica por tipo de planta
router.post('/analyze/:plantType', upload.single('image'), analysisController.analyzeSpecificPlant);

// Status de todos os modelos
router.get('/status', analysisController.getModelStatus);

// Lista plantas disponíveis
router.get('/plants', (req, res) => {
    res.json({
        available: ['tomato', 'corn', 'apple'],
        description: 'Use /analyze for auto-detection or /analyze/:plantType for specific analysis'
    });
});

module.exports = router;