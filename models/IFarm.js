const mongoose = require('mongoose');

const farmSchema = new mongoose.Schema({
    farmName: { type: String, required: true },
    cnpj: { type: String, required: true, unique: true },
    ownerName: { type: String },
    phone: { type: String },
    email: { type: String },
    address: {
        cep: String,
        street: String,
        number: String,
        city: String,
        state: String
    }
}, { timestamps: true });

module.exports = mongoose.model('Farm', farmSchema);
