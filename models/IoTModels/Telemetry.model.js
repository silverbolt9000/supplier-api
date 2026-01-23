const mongoose = require('mongoose');

const TelemetrySchema = new mongoose.Schema(
    {
        device: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Device',
            required: true,
        },

        deviceId: {
            type: String,
            required: true,
            index: true,
        },

        type: {
            type: String,
            required: true, // clima | solo | irrigacao
        },

        payload: {
            type: mongoose.Schema.Types.Mixed,
            required: true,
        },

        timestamp: {
            type: Date,
            default: Date.now,
            index: true,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model('Telemetry', TelemetrySchema);