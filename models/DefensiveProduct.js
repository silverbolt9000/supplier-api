const mongoose = require('mongoose');
const Product = require('./Product');

const DefensiveSchema = new mongoose.Schema({
    category: { type: String, enum: ['HERBICIDA', 'INSECTICIDA', 'FUNGICIDA', 'BACTERICIDA', 'ACARICIDA', 'RODENTICIDA'], required: true },
    activeIngredient: { type: String, required: true },
    concentration: { type: Number, required: true },
    registrationCode: { type: String, required: true },
    expirationDate: { type: Date, required: true },
    quantity: { type: Number, required: true }
});

module.exports = Product.discriminator('DEFENSIVO', DefensiveSchema);