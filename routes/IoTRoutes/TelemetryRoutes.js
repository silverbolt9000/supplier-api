const express = require('express');
const router = express.Router();
const telemetryController = require('../../controllers/IoTControllers/Telemetry.controller');

router.post('/devices/:deviceId/telemetry', telemetryController.postTelemetry);
router.get('/devices/:deviceId/telemetry/latest', telemetryController.getLatestTelemetry);

module.exports = router;
