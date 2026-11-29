const mongoose = require('mongoose');

// Etapa de rastreabilidade. Pode pertencer a um lote (lotId, modelo novo) ou
// a um produto (productId, modelo antigo, mantido por compatibilidade).
const STEP_TYPES = ['planting', 'fertilizing', 'spraying', 'irrigation', 'harvesting', 'storage',
    'processing', 'transport', 'sale', 'inspection', 'other'];

const traceStepSchema = new mongoose.Schema({
    lotId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lot', index: true },
    productId: { type: String, required: function needsProduct() { return !this.lotId; } },
    type: { type: String, enum: STEP_TYPES, default: 'other' },
    stage: String, // título livre (ex.: "Plantio da soja")
    description: String,
    responsible: String,
    timestamp: Date,
    location: String,
    geo: { lat: Number, lon: Number },
    inputs: [{ name: String, quantity: Number, unit: String, _id: false }], // insumos usados
    images: [String],
    // Encadeamento: hash desta etapa inclui o hash da anterior. Se alguém alterar
    // uma etapa antiga direto no banco, a verificação acusa (base para blockchain no futuro).
    prevHash: String,
    blockchainHash: String,
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('TraceStep', traceStepSchema);
module.exports.STEP_TYPES = STEP_TYPES;
