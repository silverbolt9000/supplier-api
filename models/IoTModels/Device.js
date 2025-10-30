// models/Device.js
const mongoose = require('mongoose');

const DeviceSchema = new mongoose.Schema({
    name: { type: String, required: true },            // ex: "Sensor Solo - Talhão A"
    deviceType: { type: String, default: 'soil' },     // 'soil' por enquanto
    manufacturer: { type: String, default: '' },
    model: { type: String, default: '' },
    location: {
        lat: { type: Number },
        lon: { type: Number },
        description: { type: String, default: '' }       // ex: "Talhão 5 - Norte"
    },
    meta: { type: mongoose.Schema.Types.Mixed },       // livre para atributos extras
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Device', DeviceSchema);
