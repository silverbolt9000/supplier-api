const express = require('express');
const LotController = require('../controllers/LotController');
const { rateLimit } = require('../middleware/security');

// Rotas autenticadas (montadas em /api)
const router = express.Router();
router.get('/lots', LotController.listLots);
router.post('/lots', LotController.createLot);
router.get('/lots/by-product/:productId', LotController.getLotByProduct);
router.get('/lots/:id', LotController.getLot);
router.put('/lots/:id', LotController.updateLot);
router.post('/lots/:id/steps', LotController.addStep);

// Rotas públicas (QR code)
const publicRouter = express.Router();
const publicLimit = rateLimit({ windowMs: 60 * 1000, max: 120 });
publicRouter.get('/api/public/lots/:code', publicLimit, LotController.getPublicLot);
publicRouter.get('/api/public/lots/:code/qr.png', publicLimit, LotController.getPublicQr);
publicRouter.get('/rastreio/:code', publicLimit, LotController.renderPublicPage);

module.exports = router;
module.exports.publicRouter = publicRouter;
