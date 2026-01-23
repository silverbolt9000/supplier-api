const mongoose = require('mongoose');

const DeviceSchema = new mongoose.Schema(
    {
        deviceId: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },

        name: {
            type: String,
            required: true,
        },

        type: {
            type: String,
            enum: ['solo', 'clima', 'irrigação', 'colheita'],
            required: true,
        },

        status: {
            type: String,
            enum: ['online', 'offline'],
            default: 'offline',
        },

        location: {
            lat: Number,
            lon: Number,
            description: String,
        },
    },
    {
        timestamps: true, // createdAt / updatedAt
    }
);

module.exports = mongoose.model('Device', DeviceSchema);
