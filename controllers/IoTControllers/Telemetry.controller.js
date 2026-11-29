const Telemetry = require('../../models/IoTModels/Telemetry.model');
const Device = require('../../models/IoTModels/device.model');
const { evaluateClimateAlerts } = require('../../services/alertService');
const authMiddleware = require('../../middleware/authMiddleware');
const { AppError, ok, asyncHandler, isOwnerOrAdmin } = require('../../utils/http');

// Autenticação da telemetria:
//  - dispositivo físico: header "x-device-key: <apiKey>"
//  - usuário do app: JWT normal (só para os próprios dispositivos)
exports.deviceOrUserAuth = (req, res, next) => {
    const key = req.headers['x-device-key'];
    if (!key) return authMiddleware(req, res, next);

    return Device.findOne({ deviceId: req.params.deviceId }).select('+apiKey')
        .then((device) => {
            if (!device || !device.apiKey || device.apiKey !== key) {
                throw new AppError(401, 'Chave do dispositivo inválida.');
            }
            req.device = device;
            next();
        })
        .catch(next);
};

const loadDeviceForRequest = async (req) => {
    if (req.device) return req.device;
    const device = await Device.findOne({ deviceId: req.params.deviceId });
    if (!device || !isOwnerOrAdmin(req, device.ownerId)) {
        throw new AppError(404, 'Dispositivo não encontrado.');
    }
    return device;
};

// POST /api/devices/:deviceId/telemetry
exports.postTelemetry = asyncHandler(async (req, res) => {
    const device = await loadDeviceForRequest(req);
    const payload = req.body;
    if (!payload || typeof payload !== 'object' || !Object.keys(payload).length) {
        throw new AppError(400, 'Leitura vazia.');
    }

    const telemetry = await Telemetry.create({
        device: device._id,
        deviceId: device.deviceId,
        type: device.type,
        payload,
        timestamp: payload.timestamp ? new Date(payload.timestamp) : new Date(),
    });

    await Device.updateOne({ _id: device._id }, { status: 'online', lastSeenAt: new Date() });
    const alerts = await evaluateClimateAlerts(device, payload);

    return ok(res, { telemetry, alertsCreated: alerts.length }, 201);
});

// GET /api/devices/:deviceId/telemetry/latest
exports.getLatestTelemetry = asyncHandler(async (req, res) => {
    const device = await loadDeviceForRequest(req);
    const telemetry = await Telemetry.findOne({ deviceId: device.deviceId }).sort({ timestamp: -1 });
    if (!telemetry) throw new AppError(404, 'Nenhuma leitura encontrada.');
    return ok(res, telemetry);
});

// GET /api/devices/:deviceId/telemetry?from=ISO&to=ISO&limit=500
exports.getTelemetryHistory = asyncHandler(async (req, res) => {
    const device = await loadDeviceForRequest(req);
    const filter = { deviceId: device.deviceId };
    const from = req.query.from ? new Date(req.query.from) : new Date(Date.now() - 7 * 24 * 3600 * 1000);
    const to = req.query.to ? new Date(req.query.to) : new Date();
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw new AppError(400, 'Datas inválidas.');
    filter.timestamp = { $gte: from, $lte: to };
    const limit = Math.min(2000, Math.max(1, parseInt(req.query.limit, 10) || 500));

    const readings = await Telemetry.find(filter).sort({ timestamp: 1 }).limit(limit);
    return ok(res, readings, 200, { from, to, count: readings.length });
});
