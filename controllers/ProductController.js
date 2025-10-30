const Product = require('../models/Product');

exports.createProduct = async (req, res) => {
    try {
        const {
            productName,
            productType,
            productManufacturer,
            productDescription,
            productPrice,
            productQuantity,
            supplierId,
            productImage
        } = req.body;

        const newProduct = new Product({
            productName,
            productType,
            productManufacturer,
            productDescription,
            productPrice,
            productQuantity,
            supplierId,
            productImage
        });

        await newProduct.save();

        res.status(201).json({
            message: 'Produto cadastrado com sucesso!',
            product: newProduct
        });
    } catch (error) {
        console.error('Erro ao cadastrar produto:', error);
        res.status(500).json({ message: 'Erro ao cadastrar produto', error });
    }
};

exports.getProducts = async (req, res) => {
    try {
        const products = await Product.find()
            .populate('supplierId', 'supplierName phone email');

        res.status(200).json({ products });
    } catch (error) {
        console.error('Erro ao buscar produtos:', error);
        res.status(500).json({ message: 'Erro ao buscar produtos', error });
    }
};

exports.getProductById = async (req, res) => {
    try {
        console.log("🔎 ID recebido na rota:", req.params.id);

        const productId = req.params.id;

        if (!productId) {
            return res.status(400).json({ message: 'ID não fornecido' });
        }

        const product = await Product.findById(productId)
            .populate('supplierId', 'supplierName phone email');

        if (!product) {
            return res.status(404).json({ message: 'Produto não encontrado' });
        }

        return res.status(200).json({ product });
    } catch (error) {
        console.error('Erro ao buscar produto:', error);
        return res.status(500).json({ message: 'Erro ao buscar produto', error });
    }
};
