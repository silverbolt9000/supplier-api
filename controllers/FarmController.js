const Joi = require('joi');
const Farm = require('../models/IFarm');
const { AppError, ok, asyncHandler, isOwnerOrAdmin } = require('../utils/http');

const digits = (v) => (typeof v === 'string' ? v.replace(/\D/g, '') : v);

const farmSchema = Joi.object({
    farmName: Joi.string().trim().min(2).max(120).required(),
    cnpj: Joi.string().allow('', null),
    cpf: Joi.string().allow('', null),
    ownerName: Joi.string().allow('', null),
    phone: Joi.string().allow('', null),
    email: Joi.string().email().allow('', null),
    address: Joi.object({
        cep: Joi.string().allow(''),
        street: Joi.string().allow(''),
        number: Joi.string().allow(''),
        city: Joi.string().allow(''),
        state: Joi.string().allow(''),
    }),
    location: Joi.object({ lat: Joi.number(), lon: Joi.number() }),
    totalArea: Joi.number().min(0),
    mainCrops: Joi.array().items(Joi.string()),
});

const updateSchema = farmSchema.fork(['farmName'], (s) => s.optional());

const clean = (body) => ({
    ...body,
    ...(body.cnpj !== undefined && { cnpj: digits(body.cnpj) }),
    ...(body.cpf !== undefined && { cpf: digits(body.cpf) }),
});

const loadOwnFarm = async (req) => {
    const farm = await Farm.findOne({ _id: req.params.id, deletedAt: null });
    if (!farm || !isOwnerOrAdmin(req, farm.ownerId)) {
        throw new AppError(404, 'Fazenda não encontrada.');
    }
    return farm;
};

// Valida o corpo e lança 400 com mensagens legíveis
const check = (schema, body) => {
    const { error, value } = schema.validate(body, { abortEarly: false, stripUnknown: true });
    if (error) throw new AppError(400, error.details.map((d) => d.message).join('; '));
    return value;
};

exports.listFarms = asyncHandler(async (req, res) => {
    const farms = await Farm.find({ ownerId: req.userId, deletedAt: null }).sort({ createdAt: 1 });
    return ok(res, farms);
});

exports.createFarm = asyncHandler(async (req, res) => {
    const data = clean(check(farmSchema, req.body));
    const farm = await Farm.create({ ...data, ownerId: req.userId });
    return ok(res, farm, 201);
});

exports.getFarmById = asyncHandler(async (req, res) => ok(res, await loadOwnFarm(req)));

exports.updateFarmById = asyncHandler(async (req, res) => {
    const farm = await loadOwnFarm(req);
    farm.set(clean(check(updateSchema, req.body)));
    await farm.save();
    return ok(res, farm);
});

exports.deleteFarm = asyncHandler(async (req, res) => {
    const farm = await loadOwnFarm(req);
    farm.deletedAt = new Date();
    await farm.save();
    return ok(res, { id: farm._id, deleted: true });
});

// ---- Compatibilidade com o app atual: GET/PUT /farm = primeira fazenda do usuário ----
exports.getMyFirstFarm = asyncHandler(async (req, res) => {
    const farm = await Farm.findOne({ ownerId: req.userId, deletedAt: null }).sort({ createdAt: 1 });
    if (!farm) throw new AppError(404, 'Nenhuma fazenda cadastrada.');
    return ok(res, farm);
});

exports.updateMyFirstFarm = asyncHandler(async (req, res) => {
    const farm = await Farm.findOne({ ownerId: req.userId, deletedAt: null }).sort({ createdAt: 1 });
    if (!farm) throw new AppError(404, 'Nenhuma fazenda cadastrada.');
    farm.set(clean(check(updateSchema, req.body)));
    await farm.save();
    return ok(res, farm);
});
