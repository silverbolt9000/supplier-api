const Joi = require('joi');
const Supplier = require('../models/Supplier');
const Product = require('../models/Product');
const Farm = require('../models/IFarm');
const {
    AppError, ok, asyncHandler, paginate, pageMeta, escapeRegex, isOwnerOrAdmin,
} = require('../utils/http');

const digits = (v) => (typeof v === 'string' ? v.replace(/\D/g, '') : v);

const baseSchema = {
    supplierName: Joi.string().trim().min(3).max(100),
    supplierCNPJ: Joi.string().pattern(/^(\d{11}|\d{14})$/).messages({
        'string.pattern.base': 'Informe um CPF (11 dígitos) ou CNPJ (14 dígitos).',
    }),
    supplierPhone: Joi.string().min(10).max(20),
    supplierEmail: Joi.string().email(),
    supplierWhatsApp: Joi.string().allow(''),
    supplierAddress: Joi.string().allow(''),
    supplierCity: Joi.string().allow(''),
    supplierState: Joi.string().allow(''),
    productType: Joi.string().allow(''),
    supplierDescription: Joi.string().allow(''),
    supplierImage: Joi.string().uri().allow(''),
};

const createSchema = Joi.object({
    ...baseSchema,
    sellerType: Joi.string().valid('supplier', 'producer').default('supplier'),
    farmId: Joi.string().hex().length(24),
}).fork(
    ['supplierName', 'supplierCNPJ', 'supplierPhone', 'supplierEmail'],
    (s) => s.required()
);
const updateSchema = Joi.object({ ...baseSchema, active: Joi.boolean() });

// Aceita CNPJ/telefones formatados vindos do app e guarda só dígitos.
const normalize = (body) => {
    const out = { ...body };
    ['supplierCNPJ', 'supplierPhone', 'supplierWhatsApp'].forEach((k) => {
        if (out[k] !== undefined) out[k] = digits(out[k]);
    });
    return out;
};

const check = (schema, body) => {
    const { error, value } = schema.validate(normalize(body), { abortEarly: false, stripUnknown: true });
    if (error) throw new AppError(400, error.details.map((d) => d.message).join('; '));
    return value;
};

exports.listSuppliers = asyncHandler(async (req, res) => {
    const { page, limit, skip } = paginate(req.query);
    const filter = { active: { $ne: false } };

    if (req.query.q) {
        const rx = new RegExp(escapeRegex(req.query.q), 'i');
        filter.$or = [{ supplierName: rx }, { supplierDescription: rx }, { productType: rx }];
    }
    if (req.query.productType) filter.productType = req.query.productType;
    if (req.query.sellerType) filter.sellerType = req.query.sellerType;
    if (req.query.mine === 'true') filter.ownerId = req.userId;

    const [items, total] = await Promise.all([
        Supplier.find(filter).sort({ supplierName: 1 }).skip(skip).limit(limit),
        Supplier.countDocuments(filter),
    ]);
    return ok(res, items, 200, pageMeta(page, limit, total));
});

exports.getSupplier = asyncHandler(async (req, res) => {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) throw new AppError(404, 'Fornecedor não encontrado.');
    return ok(res, supplier);
});

exports.createSupplier = asyncHandler(async (req, res) => {
    const isProducer = req.body.sellerType === 'producer';
    let farm = null;

    if (isProducer) {
        // Banca do produtor: ligada a uma fazenda dele; dados de contato vêm da fazenda/usuário
        farm = await Farm.findOne({ _id: req.body.farmId, ownerId: req.userId, deletedAt: null });
        if (!farm) throw new AppError(400, 'Escolha uma das suas fazendas para vender a produção.');

        const existing = await Supplier.findOne({ ownerId: req.userId, farmId: farm._id, sellerType: 'producer' });
        if (existing) return ok(res, existing, 200);

        if (!farm.cnpj && !farm.cpf && !req.body.supplierCNPJ) {
            throw new AppError(400, 'Cadastre o CPF ou CNPJ na fazenda antes de anunciar a produção.');
        }
        if (!farm.phone && !req.user.phone && !req.body.supplierPhone) {
            throw new AppError(400, 'Informe um telefone na fazenda para os compradores entrarem em contato.');
        }

        req.body = {
            supplierName: farm.farmName,
            supplierCNPJ: farm.cnpj || farm.cpf,
            supplierPhone: farm.phone || req.user.phone,
            supplierEmail: farm.email || req.user.email,
            supplierCity: farm.address?.city,
            supplierState: farm.address?.state,
            ...req.body,
        };
    }

    const data = check(createSchema, req.body);

    if (!isProducer && await Supplier.findOne({ supplierCNPJ: data.supplierCNPJ, sellerType: { $ne: 'producer' } })) {
        throw new AppError(409, 'Já existe um fornecedor com este CNPJ.');
    }

    const supplier = await Supplier.create({ ...data, ownerId: req.userId, farmId: farm?._id });
    return ok(res, supplier, 201);
});

exports.updateSupplier = asyncHandler(async (req, res) => {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) throw new AppError(404, 'Fornecedor não encontrado.');
    if (!isOwnerOrAdmin(req, supplier.ownerId)) {
        throw new AppError(403, 'Apenas o responsável pelo fornecedor pode editá-lo.');
    }

    supplier.set(check(updateSchema, req.body));
    await supplier.save();
    return ok(res, supplier);
});

exports.listSupplierProducts = asyncHandler(async (req, res) => {
    const products = await Product.find({ supplierId: req.params.id, active: { $ne: false } })
        .sort({ productName: 1 });
    return ok(res, products);
});
