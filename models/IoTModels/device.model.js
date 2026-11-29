const crypto = require('crypto');
const mongoose = require('mongoose');

const DeviceSchema = new mongoose.Schema(
    {
        deviceId: { type: String, required: true, unique: true, index: true },
        name: { type: String, required: true },
        type: { type: String, enum: ['solo', 'clima', 'irrigação', 'colheita'], required: true },
        status: { type: String, enum: ['online', 'offline'], default: 'offline' },
        location: { lat: Number, lon: Number, description: String },
        ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
        farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm', index: true },
        // Chave que o dispositivo físico usa para enviar telemetria (header x-device-key).
        apiKey: { type: String, select: false, index: true },
        lastSeenAt: { type: Date },
    },
    { timestamps: true }
);

DeviceSchema.statics.generateApiKey = () => crypto.randomBytes(24).toString('hex');

module.exports = mongoose.model('Device', DeviceSchema);
