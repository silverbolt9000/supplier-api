const express = require('express');
const supplierController = require('../controllers/SupplierController');

const router = express.Router();

router.get('/suppliers', supplierController.listSuppliers);
router.get('/suppliers/:id', supplierController.getSupplier);
router.get('/suppliers/:id/products', supplierController.listSupplierProducts);
router.post('/suppliers', supplierController.createSupplier);
router.put('/suppliers/:id', supplierController.updateSupplier);

module.exports = router;
