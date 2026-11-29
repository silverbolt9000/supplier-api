const express = require('express');
const deviceController = require('../../controllers/IoTControllers/device.controller');

const router = express.Router();

router.get('/', deviceController.getAllDevices);
router.post('/', deviceController.createDevice);
router.get('/:deviceId', deviceController.getDevice);
router.put('/:deviceId', deviceController.updateDevice);
router.post('/:deviceId/api-key', deviceController.regenerateApiKey);

module.exports = router;
