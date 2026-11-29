const express = require('express');
const FarmController = require('../controllers/FarmController');

const router = express.Router();

router.get('/farms', FarmController.listFarms);
router.post('/farms', FarmController.createFarm);
router.get('/farms/:id', FarmController.getFarmById);
router.put('/farms/:id', FarmController.updateFarmById);
router.delete('/farms/:id', FarmController.deleteFarm);

// Compatibilidade: primeira fazenda do usuário logado
router.get('/farm', FarmController.getMyFirstFarm);
router.put('/farm', FarmController.updateMyFirstFarm);

module.exports = router;
