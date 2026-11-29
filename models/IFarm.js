const mongoose = require('mongoose');

// Fazenda / propriedade rural. Cada fazenda pertence a um usuário (ownerId);
// um usuário pode ter várias fazendas.
const farmSchema = new mongoose.Schema(
    {
        ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        farmName: { type: String, required: true, trim: true },
        // CNPJ ou CPF do produtor (só dígitos). Opcional: muitos produtores são pessoa física.
        cnpj: { type: String, trim: true },
        cpf: { type: String, trim: true },
        ownerName: { type: String, trim: true },
        phone: { type: String, trim: true },
        email: { type: String, trim: true, lowercase: true },
        address: {
            cep: String,
            street: String,
            number: String,
            city: String,
            state: String,
        },
        location: { lat: Number, lon: Number },
        totalArea: { type: Number, min: 0 }, // hectares
        mainCrops: [{ type: String, trim: true }], // ex.: soja, milho, trigo
        deletedAt: { type: Date, default: null },
    },
    { timestamps: true }
);

module.exports = mongoose.model('Farm', farmSchema);
