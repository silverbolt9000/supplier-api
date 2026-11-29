const express = require('express');
const {
    register, login, me, updateMe, changePassword, registerPushToken, removePushToken,
} = require('../controllers/AuthController');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', authMiddleware, me);
router.put('/me', authMiddleware, updateMe);
router.put('/password', authMiddleware, changePassword);
router.post('/push-token', authMiddleware, registerPushToken);
router.delete('/push-token', authMiddleware, removePushToken);

module.exports = router;
