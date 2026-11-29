const express = require('express');
const telemetryController = require('../../controllers/IoTControllers/Telemetry.controller');

const router = express.Router();
const auth = telemetryController.deviceOrUserAuth;

router.post('/devices/:deviceId/telemetry', auth, telemetryController.postTelemetry);
router.get('/devices/:deviceId/telemetry/latest', auth, telemetryController.getLatestTelemetry);
router.get('/devices/:deviceId/telemetry', auth, telemetryController.getTelemetryHistory);

module.exports = router;
