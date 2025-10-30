// models/SoilTelemetry.js
const mongoose = require('mongoose');

const SoilTelemetrySchema = new mongoose.Schema({
    deviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Device', required: true },
    timestamp: { type: Date, default: Date.now },
    temperature: { type: Number },   // °C
    moisture: { type: Number },      // % (0-100)
    ph: { type: Number },            // pH scale ~ 3-9
    ec: { type: Number },            // conductividade (opcional)
    battery: { type: Number },       // % bateria (opcional)
    raw: { type: mongoose.Schema.Types.Mixed } // para dados brutos
});

SoilTelemetrySchema.index({ deviceId: 1, timestamp: -1 });

module.exports = mongoose.model('SoilTelemetry', SoilTelemetrySchema);
