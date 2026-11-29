const mongoose = require('mongoose');

const ORDER_STATUS = ['pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'];
const PAYMENT_METHODS = ['pix', 'boleto', 'credit_card', 'on_delivery', 'to_agree'];
const SHIPPING_METHODS = ['normal', 'express', 'pickup'];

// Transições permitidas de status
const STATUS_FLOW = {
    pending: ['confirmed', 'cancelled'],
    confirmed: ['preparing', 'cancelled'],
    preparing: ['shipped', 'cancelled'],
    shipped: ['delivered'],
    delivered: [],
    cancelled: [],
};

const OrderItemSchema = new mongoose.Schema(
    {
        productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
        // Cópia dos dados no momento da compra (o produto pode mudar depois)
        name: { type: String, required: true },
        unit: { type: String },
        image: { type: String },
        // Preço anunciado e preço do pedido (diferentes quando o comprador fez proposta)
        listedUnitPrice: { type: Number, min: 0 },
        unitPrice: { type: Number, required: true, min: 0 },
        proposed: { type: Boolean, default: false },
        quantity: { type: Number, required: true, min: 0.001 },
        subtotal: { type: Number, required: true, min: 0 },
    },
    { _id: false }
);

const StatusHistorySchema = new mongoose.Schema(
    {
        status: { type: String, enum: ORDER_STATUS, required: true },
        at: { type: Date, default: Date.now },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        note: { type: String },
    },
    { _id: false }
);

// Um pedido = um comprador + um fornecedor. Um carrinho com itens de
// vários fornecedores gera um pedido por fornecedor.
const OrderSchema = new mongoose.Schema(
    {
        orderNumber: { type: String, required: true, unique: true },
        buyerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
        // 'input' = compra de insumos; 'produce' = compra da produção de um produtor
        orderType: { type: String, enum: ['input', 'produce'], default: 'input', index: true },
        // true quando algum item tem proposta de preço aguardando o vendedor aceitar
        hasProposal: { type: Boolean, default: false },
        farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm' },
        items: { type: [OrderItemSchema], validate: (v) => v.length > 0 },
        itemsTotal: { type: Number, required: true, min: 0 },
        shippingCost: { type: Number, default: 0, min: 0 },
        total: { type: Number, required: true, min: 0 },
        paymentMethod: { type: String, enum: PAYMENT_METHODS, default: 'to_agree' },
        // No MVP o pagamento é combinado com o fornecedor (sem gateway).
        paymentStatus: { type: String, enum: ['pending', 'paid', 'refunded'], default: 'pending' },
        shippingMethod: { type: String, enum: SHIPPING_METHODS, default: 'normal' },
        deliveryAddress: {
            street: String,
            number: String,
            city: String,
            state: String,
            cep: String,
            reference: String,
        },
        notes: { type: String },
        status: { type: String, enum: ORDER_STATUS, default: 'pending', index: true },
        statusHistory: [StatusHistorySchema],
        // Identificador gerado pelo app: evita pedido duplicado se o envio for repetido
        // (ex.: reenvio automático depois de ficar offline).
        clientRequestId: { type: String },
        // Campo legado dos pedidos antigos
        certification: { type: Boolean, default: false },
    },
    { timestamps: true }
);

OrderSchema.index({ buyerId: 1, clientRequestId: 1 });

module.exports = mongoose.model('Order', OrderSchema);
module.exports.ORDER_STATUS = ORDER_STATUS;
module.exports.PAYMENT_METHODS = PAYMENT_METHODS;
module.exports.SHIPPING_METHODS = SHIPPING_METHODS;
module.exports.STATUS_FLOW = STATUS_FLOW;
module.exports.ORDER_STATUS_LABEL = {
    pending: 'Aguardando vendedor',
    confirmed: 'Confirmado',
    preparing: 'Em separação',
    shipped: 'Enviado',
    delivered: 'Entregue',
    cancelled: 'Cancelado',
};
