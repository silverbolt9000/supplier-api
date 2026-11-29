const Notification = require('../models/Notification');
const Supplier = require('../models/Supplier');
const { ORDER_STATUS_LABEL } = require('../models/Order');
const { sendToUser } = require('./pushService');

const brl = (n) => `R$ ${Number(n || 0).toFixed(2).replace('.', ',')}`;

// Nunca deixa uma falha de notificação derrubar a operação principal
async function notify(userId, data) {
    if (!userId) return null;
    try {
        const n = await Notification.create({ userId, ...data });
        // Push em segundo plano: não atrasa nem derruba a operação principal
        sendToUser(userId, {
            title: n.title,
            body: n.message,
            data: { notificationId: n._id, type: n.type, kind: n.relatedTo?.kind, id: n.relatedTo?.id },
        }).catch(() => undefined);
        return n;
    } catch (error) {
        console.error('[notificação] falha ao criar:', error.message);
        return null;
    }
}

async function sellerOwnerId(supplierId) {
    const s = await Supplier.findById(supplierId).select('ownerId');
    return s?.ownerId;
}

// Novo pedido (ou proposta) -> responsável pelo vendedor
async function onOrderCreated(order, buyerName) {
    const ownerId = await sellerOwnerId(order.supplierId);
    const itemsText = order.items.map((i) => `${i.quantity} ${i.unit || 'x'} ${i.name}`).join(', ');
    return notify(ownerId, {
        type: order.hasProposal ? 'order_proposal' : 'order_new',
        title: order.hasProposal ? 'Nova proposta de compra' : 'Novo pedido recebido',
        message: `${buyerName || 'Um comprador'}: ${itemsText} — ${brl(order.total)}`,
        relatedTo: { kind: 'order', id: order._id },
    });
}

// Mudança de status -> a outra parte
async function onOrderStatusChanged(order, changedByUserId) {
    const label = ORDER_STATUS_LABEL[order.status] || order.status;
    const sellerId = await sellerOwnerId(order.supplierId);
    const target = String(changedByUserId) === String(order.buyerId) ? sellerId : order.buyerId;
    return notify(target, {
        type: 'order_status',
        title: `Pedido ${order.orderNumber}: ${label}`,
        message: order.status === 'confirmed' && order.hasProposal
            ? 'Sua proposta de preço foi aceita.'
            : `O pedido agora está "${label}".`,
        relatedTo: { kind: 'order', id: order._id },
    });
}

async function onOrderPaymentChanged(order) {
    if (order.paymentStatus !== 'paid') return null;
    return notify(order.buyerId, {
        type: 'order_payment',
        title: `Pagamento confirmado — ${order.orderNumber}`,
        message: `O vendedor registrou o pagamento de ${brl(order.total)}.`,
        relatedTo: { kind: 'order', id: order._id },
    });
}

async function onIotAlert(alert) {
    return notify(alert.ownerId, {
        type: 'iot_alert',
        title: alert.severity === 'critical' ? 'Alerta crítico no sensor' : 'Alerta no sensor',
        message: `${alert.deviceId}: ${alert.message}`,
        relatedTo: { kind: 'alert', id: alert._id },
    });
}

module.exports = { notify, onOrderCreated, onOrderStatusChanged, onOrderPaymentChanged, onIotAlert };
