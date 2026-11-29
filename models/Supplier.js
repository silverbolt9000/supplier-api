const mongoose = require('mongoose');

// Fornecedor. ownerId = usuário que administra o fornecedor no app
// (recebe os pedidos e cadastra produtos).
const SupplierSchema = new mongoose.Schema(
    {
        ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
        supplierName: { type: String, required: true, trim: true },
        supplierCNPJ: { type: String, required: true, trim: true }, // só dígitos
        supplierPhone: { type: String, required: true, trim: true },
        supplierEmail: { type: String, required: true, trim: true, lowercase: true },
        supplierImage: { type: String },
        supplierWhatsApp: { type: String },
        supplierAddress: { type: String },
        supplierCity: { type: String },
        supplierState: { type: String },
        productType: { type: String },
        supplierDescription: { type: String },
        active: { type: Boolean, default: true },
        SupplierCreatedAt: { type: Date, default: Date.now },
    },
    { timestamps: true }
);

module.exports = mongoose.model('Supplier', SupplierSchema);
