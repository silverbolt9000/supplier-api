const mongoose = require('mongoose');

// Vendedor do marketplace. ownerId = usuário que administra a loja
// (recebe os pedidos e cadastra produtos/anúncios).
//  - sellerType 'supplier': loja de insumos (defensivos, sementes, máquinas...)
//  - sellerType 'producer': produtor vendendo a própria produção; ligado a uma fazenda
// O nome "Supplier" foi mantido para não quebrar dados e telas existentes.
const SupplierSchema = new mongoose.Schema(
    {
        ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
        sellerType: { type: String, enum: ['supplier', 'producer'], default: 'supplier', index: true },
        farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm' },
        supplierName: { type: String, required: true, trim: true },
        supplierCNPJ: { type: String, required: true, trim: true }, // CNPJ ou CPF (produtor), só dígitos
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
