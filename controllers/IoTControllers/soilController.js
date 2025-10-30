// controllers/soilController.js
const Device = require('../../models/IoTModels/Device');
const SoilTelemetry = require('../../models/IoTModels/SoilTelemetry');
const asyncHandler = require('express-async-handler');
const soilMockService = require('../../mock/soilMockService');

// Criar dispositivo
exports.createDevice = asyncHandler(async (req, res) => {
    const { name, deviceType = 'soil', manufacturer, model, location, meta } = req.body;
    if (!name) return res.status(400).json({ message: 'name is required' });

    const newDevice = new Device({ name, deviceType, manufacturer, model, location, meta });
    await newDevice.save();
    res.status(201).json(newDevice);
});

// Listar dispositivos
exports.listDevices = asyncHandler(async (req, res) => {
    const devices = await Device.find().lean();
    res.json(devices);
});

// Inserir telemetria manual (endpoint para receber leitura real do dispositivo)
exports.postTelemetry = asyncHandler(async (req, res) => {
    const { deviceId, temperature, moisture, ph, ec, battery, raw } = req.body;
    if (!deviceId) return res.status(400).json({ message: 'deviceId is required' });

    const telemetry = new SoilTelemetry({
        deviceId, temperature, moisture, ph, ec, battery, raw
    });
    await telemetry.save();
    res.status(201).json(telemetry);
});

// Buscar telemetria por deviceId (últimos N registros)
exports.getTelemetryByDevice = asyncHandler(async (req, res) => {
    const { deviceId } = req.params;
    const limit = parseInt(req.query.limit, 10) || 100;
    const data = await SoilTelemetry.find({ deviceId }).sort({ timestamp: -1 }).limit(limit).lean();
    res.json(data);
});

// Endpoints para controlar mock
exports.startMock = asyncHandler(async (req, res) => {
    const { deviceId, intervalMs } = req.body;
    if (!deviceId) return res.status(400).json({ message: 'deviceId required' });
    soilMockService.startMockForDevice(deviceId, intervalMs || 5000);
    res.json({ message: 'Mock started', deviceId });
});

exports.stopMock = asyncHandler(async (req, res) => {
    const { deviceId } = req.body;
    if (!deviceId) return res.status(400).json({ message: 'deviceId required' });
    soilMockService.stopMockForDevice(deviceId);
    res.json({ message: 'Mock stopped', deviceId });
});
