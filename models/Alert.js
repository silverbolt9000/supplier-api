const mongoose = require('mongoose');

const AlertSchema = new mongoose.Schema(
    {
        device: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Device',
            required: true,
        },

        deviceId: {
            type: String,
            required: true,
        },

        ownerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            index: true,
        },

        farmId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Farm',
        },

        resolvedAt: {
            type: Date,
        },

        type: {
            type: String,
            required: true, // ex: LOW_HUMIDITY, HIGH_TEMP
        },

        metric: {
            type: String, // temperatura, umidade, pressao...
        },

        value: {
            type: Number, // valor que gerou o alerta
        },

        threshold: {
            type: Number, // limite configurado
        },

        severity: {
            type: String,
            enum: ['info', 'warning', 'critical'],
            default: 'warning',
        },

        message: {
            type: String,
            required: true,
        },

        resolved: {
            type: Boolean,
            default: false,
            index: true,
        }
    },
    {
        timestamps: true,
    }
);

module.exports = mongoose.model('Alert', AlertSchema);
