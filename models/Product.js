// Importar o mongoose no início do arquivo
const mongoose = require('mongoose');

const baseOptions = {
    discriminatorKey: 'type', // Para identificar o tipo específico
    collection: 'products',
    timestamps: true
};

// Definir o schema do produto
const productSchema = new mongoose.Schema({
    productName: {
        type: String,
        required: true,
        minlength: 3,
        maxlength: 100
    },
    productType: {
        type: String,
        required: true,
        enum: ['DEFENSIVO', 'FERTILIZANTE', 'SEMENTE', 'MAQUINÁRIO', 'OUTROS'],
        default: 'OUTROS'
    },
    productManufacturer: {
        type: String,
        required: true,
        minlength: 3,
        maxlength: 100
    },
    productDescription: {
        type: String,
        required: true,
        minlength: 10,
        maxlength: 500
    },
    productPrice: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },
    productQuantity: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },
    supplierId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Supplier',
        required: true
    },
    productImage: {
        type: String, // URL opcional
        default: 'https://external-content.duckduckgo.com/iu/?u=https%3A%2F%2Fwww.pngitem.com%2Fpimgs%2Fm%2F27-272007_transparent-product-icon-png-product-vector-icon-png.png&f=1&nofb=1&ipt=831e10ea7d8a26365c115435d7592acbe206a657764189d969cddd5155be4678' // Imagem padrão
    },
    // Campos específicos por tipo (ex.: princípio ativo de defensivos,
    // composição de fertilizantes, potência de máquinas).
    details: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    unit: {
        type: String, // ex.: 'L', 'kg', 'saco 50kg', 'unidade'
        default: 'unidade'
    },
    active: {
        type: Boolean,
        default: true
    },
    blockchainHash: {
        type: String,
    },
    blockchainTimestamp: {
        type: Date,
        default: Date.now
    }
}, baseOptions);

// Criar o modelo baseado no schema
productSchema.index({ supplierId: 1, active: 1 });
productSchema.index({ productType: 1 });

const Product = mongoose.model('Product', productSchema);

module.exports = Product;
