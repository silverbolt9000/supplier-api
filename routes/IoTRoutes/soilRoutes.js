// routes/soilRoutes.js
const express = require('express');
const router = express.Router();
const soilController = require('../../controllers/IoTControllers/soilController');

router.post('/devices', soilController.createDevice);
router.get('/devices', soilController.listDevices);

router.post('/telemetry', soilController.postTelemetry);
router.get('/telemetry/:deviceId', soilController.getTelemetryByDevice);

// Mock control
router.post('/mock/start', soilController.startMock);
router.post('/mock/stop', soilController.stopMock);

module.exports = router;
