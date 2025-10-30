// routes/farmRoutes.js
const express = require('express');
const OrderController = require('../controllers/OrderController');

const router = express.Router();

router.post('/orders', OrderController.createOrder);
router.get('/orders', OrderController.getOrders);
router.get('/orders/:id', OrderController.getOrderById);
router.put('/orders/:id', OrderController.updateOrder);
router.delete('/orders/:id', OrderController.deleteOrder);

module.exports = router;
