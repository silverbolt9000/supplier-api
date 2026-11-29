const express = require('express');
const Notification = require('../models/Notification');
const { ok, asyncHandler, paginate, pageMeta } = require('../utils/http');

const router = express.Router();

// GET /api/notifications?unread=true&page=&limit=
router.get('/', asyncHandler(async (req, res) => {
    const { page, limit, skip } = paginate(req.query);
    const filter = { userId: req.userId };
    if (req.query.unread === 'true') filter.read = false;
    const [items, total] = await Promise.all([
        Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
        Notification.countDocuments(filter),
    ]);
    return ok(res, items, 200, pageMeta(page, limit, total));
}));

// GET /api/notifications/unread-count
router.get('/unread-count', asyncHandler(async (req, res) =>
    ok(res, await Notification.countDocuments({ userId: req.userId, read: false }))));

// PATCH /api/notifications/read-all
router.patch('/read-all', asyncHandler(async (req, res) => {
    const r = await Notification.updateMany({ userId: req.userId, read: false }, { read: true });
    return ok(res, { updated: r.modifiedCount });
}));

// PATCH /api/notifications/:id/read
router.patch('/:id/read', asyncHandler(async (req, res) => {
    const n = await Notification.findOneAndUpdate(
        { _id: req.params.id, userId: req.userId }, { read: true }, { new: true });
    return ok(res, n);
}));

module.exports = router;
