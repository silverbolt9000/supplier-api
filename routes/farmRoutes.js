// routes/farmRoutes.js
const express = require('express');
const FarmController = require('../controllers/FarmController');

const router = express.Router();

router.post('/farms', FarmController.createFarm);
router.get('/farm', FarmController.getFarm);
router.put('/farm', FarmController.updateFarm);

module.exports = router;
