const mongoose = require('mongoose');
const Product = require('./Product');

const MachinerySchema = new mongoose.Schema({
    machineryType: { type: String, required: true },
    model: { type: String, required: true },
    year: { type: Number, required: true },
    power: { type: Number, required: true },
    hoursUsed: { type: Number },
    condition: { type: String, enum: ['NEW', 'USED'], required: true }
});

module.exports = Product.discriminator('MAQUINARIO', MachinerySchema);