const express = require('express');
const ProductController = require('../controllers/ProductController');

const router = express.Router();

router.get('/products', ProductController.getProducts);
router.get('/products/mine', ProductController.getMyProducts);
router.get('/products/:id', ProductController.getProductById);
router.post('/products', ProductController.createProduct);
router.put('/products/:id', ProductController.updateProduct);
router.delete('/products/:id', ProductController.deleteProduct);

module.exports = router;
