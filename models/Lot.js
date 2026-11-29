const mongoose = require('mongoose');

// Lote de produção rastreável (ex.: "Soja safra 25/26 — talhão 3").
// Tem um código curto público usado no QR code.
const CertificationSchema = new mongoose.Schema({
    type: { type: String, required: true }, // ex.: Orgânico, GlobalG.A.P.
    issuedBy: String,
    issuedDate: Date,
    expiryDate: Date,
    documentUrl: String,
}, { _id: false });

const LotSchema = new mongoose.Schema(
    {
        code: { type: String, required: true, unique: true },
        ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm', required: true },
        productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', index: true }, // anúncio ligado
        crop: { type: String, required: true, trim: true }, // cultura/produto: soja, milho, leite...
        harvest: { type: String, trim: true },
        field: { type: String, trim: true }, // talhão
        quantity: { type: Number, min: 0 },
        unit: { type: String },
        description: { type: String },
        status: {
            type: String,
            enum: ['growing', 'harvested', 'stored', 'sold'],
            default: 'growing',
        },
        certifications: [CertificationSchema],
        isPublic: { type: Boolean, default: true }, // página pública do QR
    },
    { timestamps: true }
);

module.exports = mongoose.model('Lot', LotSchema);
