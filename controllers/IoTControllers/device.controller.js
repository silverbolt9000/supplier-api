const Joi = require('joi');
const Device = require('../../models/IoTModels/device.model');
const Farm = require('../../models/IFarm');
const { AppError, ok, asyncHandler, isOwnerOrAdmin } = require('../../utils/http');

const TYPES = ['solo', 'clima', 'irrigação', 'colheita'];

const deviceSchema = Joi.object({
    deviceId: Joi.string().trim().min(2).max(64).required(),
    name: Joi.string().trim().min(2).max(100).required(),
    type: Joi.string().valid(...TYPES).required(),
    farmId: Joi.string().hex().length(24),
    location: Joi.object({ lat: Joi.number(), lon: Joi.number(), description: Joi.string().allow('') }),
});
const updateSchema = deviceSchema.fork(['deviceId', 'name', 'type'], (s) => s.optional())
    .keys({ deviceId: Joi.forbidden() });

const check = (schema, body) => {
    const { error, value } = schema.validate(body, { abortEarly: false, stripUnknown: true });
    if (error) throw new AppError(400, error.details.map((d) => d.message).join('; '));
    return value;
};

const assertOwnFarm = async (req, farmId) => {
    if (!farmId) return;
    const farm = await Farm.findOne({ _id: farmId, deletedAt: null });
    if (!farm || !isOwnerOrAdmin(req, farm.ownerId)) throw new AppError(400, 'Fazenda não encontrada.');
};

const loadOwnDevice = async (req, withKey = false) => {
    const query = Device.findOne({ deviceId: req.params.deviceId });
    const device = await (withKey ? query.select('+apiKey') : query);
    if (!device || !isOwnerOrAdmin(req, device.ownerId)) throw new AppError(404, 'Dispositivo não encontrado.');
    return device;
};

// GET /api/devices[?farmId=]
exports.getAllDevices = asyncHandler(async (req, res) => {
    const filter = req.user.role === 'admin' && req.query.all === 'true' ? {} : { ownerId: req.userId };
    if (req.query.farmId) filter.farmId = req.query.farmId;
    const devices = await Device.find(filter).sort({ createdAt: -1 });
    return ok(res, devices);
});

// POST /api/devices — devolve a apiKey uma única vez
exports.createDevice = asyncHandler(async (req, res) => {
    const data = check(deviceSchema, req.body);
    await assertOwnFarm(req, data.farmId);

    if (await Device.findOne({ deviceId: data.deviceId })) {
        throw new AppError(409, 'Já existe um dispositivo com este deviceId.');
    }

    const apiKey = Device.generateApiKey();
    const device = await Device.create({ ...data, ownerId: req.userId, apiKey, status: 'offline' });
    const out = device.toObject();
    out.apiKey = apiKey;
    return ok(res, out, 201);
});

exports.getDevice = asyncHandler(async (req, res) => ok(res, await loadOwnDevice(req)));

exports.updateDevice = asyncHandler(async (req, res) => {
    const device = await loadOwnDevice(req);
    const data = check(updateSchema, req.body);
    await assertOwnFarm(req, data.farmId);
    device.set(data);
    await device.save();
    return ok(res, device);
});

// POST /api/devices/:deviceId/api-key — gera nova chave (a antiga para de funcionar)
exports.regenerateApiKey = asyncHandler(async (req, res) => {
    const device = await loadOwnDevice(req, true);
    device.apiKey = Device.generateApiKey();
    await device.save();
    return ok(res, { deviceId: device.deviceId, apiKey: device.apiKey });
});
