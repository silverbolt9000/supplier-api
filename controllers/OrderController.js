const crypto = require('crypto');
const Joi = require('joi');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const Farm = require('../models/IFarm');
const notifications = require('../services/notificationService');
const {
    AppError, ok, asyncHandler, paginate, pageMeta,
} = require('../utils/http');

const { PAYMENT_METHODS, SHIPPING_METHODS, STATUS_FLOW, ORDER_STATUS } = Order;

const round2 = (n) => Math.round(n * 100) / 100;

const newOrderNumber = () => {
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    return `PED-${ymd}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
};

const createSchema = Joi.object({
    items: Joi.array().min(1).items(Joi.object({
        productId: Joi.string().hex().length(24).required(),
        quantity: Joi.number().positive().precision(3).required(),
        // Proposta de preço unitário (só vale para anúncios que aceitam proposta)
        proposedUnitPrice: Joi.number().positive().precision(2),
    })).required(),
    paymentMethod: Joi.string().valid(...PAYMENT_METHODS).default('to_agree'),
    shippingMethod: Joi.string().valid(...SHIPPING_METHODS).default('normal'),
    farmId: Joi.string().hex().length(24),
    deliveryAddress: Joi.object({
        street: Joi.string().allow(''),
        number: Joi.string().allow(''),
        city: Joi.string().allow(''),
        state: Joi.string().allow(''),
        cep: Joi.string().allow(''),
        reference: Joi.string().allow(''),
    }),
    notes: Joi.string().allow('').max(1000),
    clientRequestId: Joi.string().max(64),
});

// Baixa de estoque atômica por item; desfaz o que já foi baixado se algum item falhar.
const reserveStock = async (lines) => {
    const done = [];
    try {
        for (const line of lines) {
            const updated = await Product.findOneAndUpdate(
                { _id: line.product._id, active: { $ne: false }, productQuantity: { $gte: line.quantity } },
                { $inc: { productQuantity: -line.quantity } },
                { new: true }
            );
            if (!updated) {
                throw new AppError(409, `Estoque insuficiente para "${line.product.productName}".`, {
                    productId: line.product._id,
                    available: line.product.productQuantity,
                });
            }
            done.push(line);
        }
    } catch (error) {
        await Promise.all(done.map((l) =>
            Product.updateOne({ _id: l.product._id }, { $inc: { productQuantity: l.quantity } })));
        throw error;
    }
};

const restoreStock = (order) => Promise.all(order.items.map((item) =>
    Product.updateOne({ _id: item.productId }, { $inc: { productQuantity: item.quantity } })));

// POST /orders — cria um pedido por fornecedor a partir do carrinho
exports.createOrder = asyncHandler(async (req, res) => {
    const { error, value } = createSchema.validate(req.body, { abortEarly: false, stripUnknown: true });
    if (error) throw new AppError(400, error.details.map((d) => d.message).join('; '));

    // Idempotência: mesmo clientRequestId => devolve os pedidos já criados
    if (value.clientRequestId) {
        const existing = await Order.find({ buyerId: req.userId, clientRequestId: value.clientRequestId });
        if (existing.length) return ok(res, existing, 200);
    }

    // Junta quantidades do mesmo produto (a proposta mais recente vale)
    const qty = new Map();
    const proposals = new Map();
    value.items.forEach((i) => {
        qty.set(i.productId, (qty.get(i.productId) || 0) + i.quantity);
        if (i.proposedUnitPrice) proposals.set(i.productId, i.proposedUnitPrice);
    });

    const products = await Product.find({ _id: { $in: [...qty.keys()] }, active: { $ne: false } });
    if (products.length !== qty.size) {
        throw new AppError(400, 'Um ou mais produtos não existem ou não estão mais disponíveis.');
    }

    const lines = products.map((product) => ({ product, quantity: qty.get(String(product._id)) }));

    // Regras por item: quantidade mínima, proposta só em anúncio negociável, não comprar de si mesmo
    const sellers = await Supplier.find({ _id: { $in: [...new Set(products.map((p) => String(p.supplierId)))] } })
        .select('ownerId sellerType');
    const sellerById = new Map(sellers.map((s) => [String(s._id), s]));
    lines.forEach((line) => {
        const { product } = line;
        const seller = sellerById.get(String(product.supplierId));
        if (seller?.ownerId && String(seller.ownerId) === req.userId) {
            throw new AppError(400, `Você não pode comprar o seu próprio anúncio ("${product.productName}").`);
        }
        if (product.minOrderQuantity && line.quantity < product.minOrderQuantity) {
            throw new AppError(400, `Quantidade mínima para "${product.productName}": ${product.minOrderQuantity} ${product.unit || ''}.`.trim());
        }
        const proposal = proposals.get(String(product._id));
        if (proposal && !product.priceNegotiable) {
            throw new AppError(400, `"${product.productName}" não aceita proposta de preço.`);
        }
        line.unitPrice = proposal || product.productPrice;
        line.proposed = !!proposal && proposal !== product.productPrice;
        line.orderType = seller?.sellerType === 'producer' ? 'produce' : 'input';
    });

    // Endereço de entrega: fazenda do comprador ou endereço informado
    let deliveryAddress = value.deliveryAddress;
    let farmId;
    if (value.farmId) {
        const farm = await Farm.findOne({ _id: value.farmId, ownerId: req.userId, deletedAt: null });
        if (!farm) throw new AppError(400, 'Fazenda de entrega não encontrada.');
        farmId = farm._id;
        deliveryAddress = deliveryAddress || farm.toObject().address;
    }
    if (value.shippingMethod !== 'pickup' && !deliveryAddress) {
        throw new AppError(400, 'Informe a fazenda (farmId) ou o endereço de entrega.');
    }

    await reserveStock(lines);

    // Agrupa por fornecedor
    const bySupplier = new Map();
    lines.forEach((line) => {
        const key = String(line.product.supplierId);
        if (!bySupplier.has(key)) bySupplier.set(key, []);
        bySupplier.get(key).push(line);
    });

    try {
        const orders = await Promise.all([...bySupplier.entries()].map(([supplierId, group]) => {
            const items = group.map(({ product, quantity, unitPrice, proposed }) => ({
                productId: product._id,
                name: product.productName,
                unit: product.unit,
                image: product.productImage,
                listedUnitPrice: product.productPrice,
                unitPrice,
                proposed,
                quantity,
                subtotal: round2(unitPrice * quantity),
            }));
            const itemsTotal = round2(items.reduce((s, i) => s + i.subtotal, 0));
            return Order.create({
                orderNumber: newOrderNumber(),
                buyerId: req.userId,
                supplierId,
                orderType: group[0].orderType,
                hasProposal: items.some((i) => i.proposed),
                farmId,
                items,
                itemsTotal,
                shippingCost: 0, // frete combinado com o fornecedor no MVP
                total: itemsTotal,
                paymentMethod: value.paymentMethod,
                shippingMethod: value.shippingMethod,
                deliveryAddress,
                notes: value.notes,
                clientRequestId: value.clientRequestId,
                statusHistory: [{ status: 'pending', by: req.userId }],
            });
        }));
        await Promise.all(orders.map((o) => notifications.onOrderCreated(o, req.user.name)));
        return ok(res, orders, 201);
    } catch (err) {
        await Promise.all(lines.map((l) =>
            Product.updateOne({ _id: l.product._id }, { $inc: { productQuantity: l.quantity } })));
        throw err;
    }
});

// GET /orders e /orders/me — pedidos feitos pelo usuário (admin vê todos em /orders?all=true)
exports.getMyOrders = asyncHandler(async (req, res) => {
    const { page, limit, skip } = paginate(req.query);
    const filter = req.user.role === 'admin' && req.query.all === 'true' ? {} : { buyerId: req.userId };
    if (req.query.status && ORDER_STATUS.includes(req.query.status)) filter.status = req.query.status;
    if (['input', 'produce'].includes(req.query.orderType)) filter.orderType = req.query.orderType;

    const [items, total] = await Promise.all([
        Order.find(filter).populate('supplierId', 'supplierName supplierPhone supplierWhatsApp sellerType')
            .sort({ createdAt: -1 }).skip(skip).limit(limit),
        Order.countDocuments(filter),
    ]);
    return ok(res, items, 200, pageMeta(page, limit, total));
});

// GET /orders/received — pedidos recebidos pelos fornecedores que o usuário administra
exports.getReceivedOrders = asyncHandler(async (req, res) => {
    const { page, limit, skip } = paginate(req.query);
    const supplierIds = (await Supplier.find({ ownerId: req.userId }).select('_id')).map((s) => s._id);
    const filter = { supplierId: { $in: supplierIds } };
    if (req.query.status && ORDER_STATUS.includes(req.query.status)) filter.status = req.query.status;

    const [items, total] = await Promise.all([
        Order.find(filter).populate('buyerId', 'name email phone').populate('supplierId', 'supplierName')
            .sort({ createdAt: -1 }).skip(skip).limit(limit),
        Order.countDocuments(filter),
    ]);
    return ok(res, items, 200, pageMeta(page, limit, total));
});

// Carrega o pedido e descobre o papel do usuário nele
const loadOrderWithRole = async (req) => {
    const order = await Order.findById(req.params.id);
    if (!order) throw new AppError(404, 'Pedido não encontrado.');

    const isBuyer = String(order.buyerId) === req.userId;
    const supplier = await Supplier.findById(order.supplierId).select('ownerId');
    const isSupplier = !!supplier?.ownerId && String(supplier.ownerId) === req.userId;
    const isAdmin = req.user.role === 'admin';

    if (!isBuyer && !isSupplier && !isAdmin) throw new AppError(404, 'Pedido não encontrado.');
    return { order, isBuyer, isSupplier, isAdmin };
};

exports.getOrderById = asyncHandler(async (req, res) => {
    const { order } = await loadOrderWithRole(req);
    await order.populate([
        { path: 'supplierId', select: 'supplierName supplierPhone supplierWhatsApp supplierEmail' },
        { path: 'buyerId', select: 'name email phone' },
    ]);
    return ok(res, order);
});

// PATCH /orders/:id/status  { status, note }
// Fornecedor: avança o pedido. Comprador: só cancela enquanto "pending".
exports.updateOrderStatus = asyncHandler(async (req, res) => {
    const { status, note } = req.body;
    if (!ORDER_STATUS.includes(status)) throw new AppError(400, 'Status inválido.');

    const { order, isBuyer, isSupplier, isAdmin } = await loadOrderWithRole(req);

    if (!STATUS_FLOW[order.status].includes(status)) {
        throw new AppError(409, `Não é possível mudar de "${order.status}" para "${status}".`);
    }
    if (!isSupplier && !isAdmin) {
        const buyerCanCancel = isBuyer && status === 'cancelled' && order.status === 'pending';
        if (!buyerCanCancel) throw new AppError(403, 'Você não pode alterar este pedido.');
    }

    order.status = status;
    const autoNote = status === 'confirmed' && order.hasProposal ? 'Proposta de preço aceita pelo vendedor' : undefined;
    order.statusHistory.push({ status, by: req.userId, note: note || autoNote });
    if (status === 'cancelled') await restoreStock(order);
    await order.save();
    await notifications.onOrderStatusChanged(order, req.userId);
    return ok(res, order);
});

// PATCH /orders/:id/payment { paymentStatus } — fornecedor registra o pagamento combinado
exports.updatePaymentStatus = asyncHandler(async (req, res) => {
    const { paymentStatus } = req.body;
    if (!['pending', 'paid', 'refunded'].includes(paymentStatus)) {
        throw new AppError(400, 'paymentStatus inválido.');
    }
    const { order, isSupplier, isAdmin } = await loadOrderWithRole(req);
    if (!isSupplier && !isAdmin) throw new AppError(403, 'Apenas o fornecedor registra pagamentos.');

    order.paymentStatus = paymentStatus;
    await order.save();
    await notifications.onOrderPaymentChanged(order);
    return ok(res, order);
});
