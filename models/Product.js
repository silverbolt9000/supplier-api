// Importar o mongoose no início do arquivo
const mongoose = require('mongoose');

const baseOptions = {
    discriminatorKey: 'type', // Para identificar o tipo específico
    collection: 'products',
    timestamps: true
};

// Categorias de insumos (vendidos por fornecedores) e de produção (vendida por produtores)
const INPUT_TYPES = ['DEFENSIVO', 'FERTILIZANTE', 'SEMENTE', 'MAQUINÁRIO', 'OUTROS'];
const PRODUCE_TYPES = ['GRAOS', 'HORTIFRUTI', 'FRUTAS', 'PROTEINA_ANIMAL', 'LATICINIOS', 'PRODUCAO_OUTROS'];

// Definir o schema do produto (insumo ou anúncio de produção)
const productSchema = new mongoose.Schema({
    // 'input' = insumo de fornecedor; 'produce' = produção anunciada por produtor
    listingType: {
        type: String,
        enum: ['input', 'produce'],
        default: 'input',
        index: true
    },
    productName: {
        type: String,
        required: true,
        minlength: 3,
        maxlength: 100
    },
    productType: {
        type: String,
        required: true,
        enum: [...INPUT_TYPES, ...PRODUCE_TYPES],
        default: 'OUTROS'
    },
    productManufacturer: {
        type: String,
        // Produção não tem fabricante
        required: function requiredForInputs() { return this.listingType !== 'produce'; },
        minlength: 3,
        maxlength: 100
    },
    // Opcional: o cadastro rápido pode deixar sem descrição
    productDescription: {
        type: String,
        trim: true,
        default: '',
        maxlength: 1000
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
    // ---- Campos da produção ----
    farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm' }, // origem
    harvest: { type: String, trim: true }, // safra, ex.: '2025/26'
    minOrderQuantity: { type: Number, min: 0, default: 0 },
    // true = aceita proposta de preço do comprador (productPrice vira preço de referência)
    priceNegotiable: { type: Boolean, default: false },
    availableFrom: { type: Date },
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
productSchema.index({ farmId: 1 });

const Product = mongoose.model('Product', productSchema);

module.exports = Product;
module.exports.INPUT_TYPES = INPUT_TYPES;
module.exports.PRODUCE_TYPES = PRODUCE_TYPES;
