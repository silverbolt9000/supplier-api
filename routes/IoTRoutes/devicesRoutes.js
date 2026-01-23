const express = require('express');
const router = express.Router();
const deviceController = require('../../controllers/IoTControllers/device.controller');

router.get('/', deviceController.getAllDevices);
router.post('/', deviceController.createDevice);

module.exports = router;
