const mongoose = require('mongoose');

const ROLES = ['producer', 'supplier', 'buyer', 'admin'];

const userSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        password: { type: String, required: true, minlength: 6 },
        phone: { type: String, trim: true },
        // producer = produtor rural (compra insumos e vende a produção)
        // supplier = fornecedor de insumos, buyer = comprador da produção
        // (cerealista, cooperativa, mercado), admin = equipe DigiAgroNext
        role: { type: String, enum: ROLES, default: 'producer' },
        // Tokens FCM dos aparelhos do usuário (um por aparelho/instalação)
        pushTokens: [{
            token: { type: String, required: true },
            platform: { type: String, enum: ['android', 'ios'] },
            updatedAt: { type: Date, default: Date.now },
            _id: false,
        }],
    },
    { timestamps: true }
);

userSchema.methods.toPublic = function toPublic() {
    return {
        id: this._id,
        name: this.name,
        email: this.email,
        phone: this.phone,
        role: this.role || 'producer',
    };
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
