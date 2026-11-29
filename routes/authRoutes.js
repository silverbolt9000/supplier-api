const express = require('express');
const { register, login, me, updateMe, changePassword } = require('../controllers/AuthController');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/me', authMiddleware, me);
router.put('/me', authMiddleware, updateMe);
router.put('/password', authMiddleware, changePassword);

module.exports = router;
