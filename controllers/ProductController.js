const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const {
    AppError, ok, asyncHandler, paginate, pageMeta, escapeRegex, isOwnerOrAdmin,
} = require('../utils/http');

const BASE_FIELDS = [
    'productName', 'productType', 'productManufacturer', 'productDescription',
    'productPrice', 'productQuantity', 'supplierId', 'productImage', 'unit', 'active',
];
const IGNORED = ['_id', 'id', 'details', 'createdAt', 'updatedAt', '__v', 'type', 'blockchainHash', 'blockchainTimestamp'];
const SUPPLIER_FIELDS = 'supplierName supplierPhone supplierEmail supplierImage supplierWhatsApp';

// Separa os campos-base do produto dos campos específicos do tipo (vão para "details").
const splitBody = (body) => {
    const base = {};
    const details = { ...(body.details || {}) };
    Object.entries(body).forEach(([key, value]) => {
        if (BASE_FIELDS.includes(key)) base[key] = value;
        else if (!IGNORED.includes(key)) details[key] = value;
    });
    return { base, details };
};

// Quem pode mexer nos produtos de um fornecedor: o responsável por ele ou admin.
// Fornecedores antigos sem responsável ficam liberados para qualquer usuário logado
// até serem atribuídos (ver scripts/assign-orphans.js).
const assertCanManageSupplier = async (req, supplierId) => {
    const supplier = await Supplier.findById(supplierId);
    if (!supplier) throw new AppError(400, 'Fornecedor informado não existe.');
    if (supplier.ownerId && !isOwnerOrAdmin(req, supplier.ownerId)) {
        throw new AppError(403, 'Você não administra este fornecedor.');
    }
    return supplier;
};

exports.getProducts = asyncHandler(async (req, res) => {
    const { page, limit, skip } = paginate(req.query);
    const filter = { active: { $ne: false } };

    if (req.query.q) {
        const rx = new RegExp(escapeRegex(req.query.q), 'i');
        filter.$or = [{ productName: rx }, { productDescription: rx }, { productManufacturer: rx }];
    }
    if (req.query.productType) filter.productType = req.query.productType;
    if (req.query.supplierId) filter.supplierId = req.query.supplierId;
    if (req.query.minPrice || req.query.maxPrice) {
        filter.productPrice = {};
        if (req.query.minPrice) filter.productPrice.$gte = Number(req.query.minPrice);
        if (req.query.maxPrice) filter.productPrice.$lte = Number(req.query.maxPrice);
    }

    const sort = req.query.sort === 'price' ? { productPrice: 1 }
        : req.query.sort === '-price' ? { productPrice: -1 }
            : { createdAt: -1 };

    const [items, total] = await Promise.all([
        Product.find(filter).populate('supplierId', SUPPLIER_FIELDS).sort(sort).skip(skip).limit(limit),
        Product.countDocuments(filter),
    ]);
    return ok(res, items, 200, pageMeta(page, limit, total));
});

exports.getProductById = asyncHandler(async (req, res) => {
    const product = await Product.findById(req.params.id).populate('supplierId', SUPPLIER_FIELDS);
    if (!product) throw new AppError(404, 'Produto não encontrado.');
    return ok(res, product);
});

exports.createProduct = asyncHandler(async (req, res) => {
    const { base, details } = splitBody(req.body);
    if (!base.supplierId) throw new AppError(400, 'supplierId é obrigatório.');
    await assertCanManageSupplier(req, base.supplierId);

    const product = await Product.create({ ...base, details });
    return ok(res, product, 201);
});

exports.updateProduct = asyncHandler(async (req, res) => {
    const product = await Product.findById(req.params.id);
    if (!product) throw new AppError(404, 'Produto não encontrado.');
    await assertCanManageSupplier(req, product.supplierId);

    const { base, details } = splitBody(req.body);
    delete base.supplierId; // produto não troca de fornecedor
    product.set(base);
    if (Object.keys(details).length) product.details = { ...(product.details || {}), ...details };
    await product.save();
    return ok(res, product);
});

// Exclusão lógica: o produto some do catálogo mas continua nos pedidos antigos.
exports.deleteProduct = asyncHandler(async (req, res) => {
    const product = await Product.findById(req.params.id);
    if (!product) throw new AppError(404, 'Produto não encontrado.');
    await assertCanManageSupplier(req, product.supplierId);

    product.active = false;
    await product.save();
    return ok(res, { id: product._id, deleted: true });
});
