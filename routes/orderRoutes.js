const express = require('express');
const OrderController = require('../controllers/OrderController');

const router = express.Router();

router.post('/orders', OrderController.createOrder);
router.get('/orders', OrderController.getMyOrders);
router.get('/orders/me', OrderController.getMyOrders);
router.get('/orders/received', OrderController.getReceivedOrders);
router.get('/orders/:id', OrderController.getOrderById);
router.patch('/orders/:id/status', OrderController.updateOrderStatus);
router.patch('/orders/:id/payment', OrderController.updatePaymentStatus);

module.exports = router;
