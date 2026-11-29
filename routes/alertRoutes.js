const express = require('express');
const Alert = require('../models/Alert');
const { AppError, ok, asyncHandler } = require('../utils/http');

const router = express.Router();

// Alertas sempre filtrados pelo dono (admin pode ver todos com ?all=true)
const scope = (req, extra = {}) => ({
    ...(req.user.role === 'admin' && req.query.all === 'true' ? {} : { ownerId: req.userId }),
    ...(req.query.farmId ? { farmId: req.query.farmId } : {}),
    ...extra,
});

const list = (extra) => asyncHandler(async (req, res) => {
    const alerts = await Alert.find(scope(req, extra)).sort({ createdAt: -1 }).limit(50);
    return ok(res, alerts);
});

router.get('/', list({}));
router.get('/active', list({ resolved: false }));
router.get('/resolved', list({ resolved: true }));

router.get('/active/count', asyncHandler(async (req, res) => {
    const count = await Alert.countDocuments(scope(req, { resolved: false }));
    return ok(res, count);
}));

router.patch('/:id/resolve', asyncHandler(async (req, res) => {
    const alert = await Alert.findOneAndUpdate(
        scope(req, { _id: req.params.id }),
        { resolved: true, resolvedAt: new Date() },
        { new: true }
    );
    if (!alert) throw new AppError(404, 'Alerta não encontrado.');
    return ok(res, alert);
}));

module.exports = router;
