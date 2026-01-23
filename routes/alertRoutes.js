const express = require('express');
const router = express.Router();
const Alert = require('../models/Alert');

// Lista todos os alertas
router.get('/', async (req, res) => {
    try {
        const alerts = await Alert.find()
            .sort({ createdAt: -1 })
            .limit(50);

        res.json({
            success: true,
            data: alerts,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Erro ao buscar alertas',
        });
    }
});

// Marca alerta como resolvido
router.patch('/:id/resolve', async (req, res) => {
    try {
        const alert = await Alert.findByIdAndUpdate(
            req.params.id,
            { resolved: true },
            { new: true }
        );

        res.json({
            success: true,
            data: alert,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Erro ao resolver alerta',
        });
    }
});

//endpoint de alertas ativos modelo de req: /alerts?status=active
// GET /alerts/active
router.get('/active', async (req, res) => {
    try {
        const alerts = await Alert.find({ resolved: false })
            .sort({ createdAt: -1 })
            .limit(50);

        res.json({
            success: true,
            data: alerts,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Erro ao buscar alertas ativos',
        });
    }
});


// Retorna apenas a quantidade de alertas ativos
// GET /alerts/active/count
router.get('/active/count', async (req, res) => {
    try {
        const count = await Alert.countDocuments({ resolved: false });

        res.json({
            success: true,
            data: count,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Erro ao contar alertas ativos',
        });
    }
});

// endpoint para mostrar os alertas já resolvidos
// GET /alerts/resolved
router.get('/resolved', async (req, res) => {
    try {
        const alerts = await Alert.find({ resolved: true })
            .sort({ createdAt: -1 })
            .limit(50);
        res.json({
            success: true,
            data: alerts,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Erro ao buscar alertas resolvidos',
        });
    }
});




module.exports = router;
