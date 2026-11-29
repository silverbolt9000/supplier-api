const mongoose = require('mongoose');

const Product = require('./Product');


const FertilizerSchema = new mongoose.Schema({
    fertilizerType: { type: String, enum: ['ORGANIC', 'MINERAL', 'FOLIAR', 'NPK'], required: true },
    composition: { type: String, required: true },
    nutrientLevel: { type: Number, required: true },
    expirationDate: { type: Date, required: true },
    packageWeight: { type: Number, required: true }
});

module.exports = Product.discriminator('FERTILIZER', FertilizerSchema);