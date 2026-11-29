const mongoose = require('mongoose');

// Caixa de notificações do usuário (pedidos, propostas, alertas de sensores...).
// Base também para push (FCM) no futuro: cada notificação criada pode ser enviada ao aparelho.
const NotificationSchema = new mongoose.Schema(
    {
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        type: {
            type: String,
            enum: ['order_new', 'order_proposal', 'order_status', 'order_payment', 'iot_alert', 'system'],
            required: true,
        },
        title: { type: String, required: true },
        message: { type: String, required: true },
        // Para onde o app navega ao tocar
        relatedTo: {
            kind: { type: String, enum: ['order', 'alert', 'product', 'lot'] },
            id: { type: mongoose.Schema.Types.ObjectId },
        },
        read: { type: Boolean, default: false },
    },
    { timestamps: true }
);

NotificationSchema.index({ userId: 1, read: 1, createdAt: -1 });
// Notificações lidas somem depois de 90 dias
NotificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600, partialFilterExpression: { read: true } });

module.exports = mongoose.model('Notification', NotificationSchema);
