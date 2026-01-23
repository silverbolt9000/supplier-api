const Device = require('./../../models/IoTModels/device.model');

/**
 * GET /api/devices
 * Lista todos os devices
 */
exports.getAllDevices = async (req, res) => {
    try {
        const devices = await Device.find().sort({ createdAt: -1 });

        return res.status(200).json({
            success: true,
            data: devices,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Erro ao listar devices',
            error: error.message,
        });
    }
};

/**
 * POST /api/devices
 * Cria um novo device
 */
exports.createDevice = async (req, res) => {
    try {
        const { deviceId, name, type, location } = req.body;

        if (!deviceId || !name || !type) {
            return res.status(400).json({
                success: false,
                message: 'deviceId, name e type são obrigatórios',
            });
        }

        const exists = await Device.findOne({ deviceId });
        if (exists) {
            return res.status(409).json({
                success: false,
                message: 'Device já cadastrado',
            });
        }

        const newDevice = await Device.create({
            deviceId,
            name,
            type,
            status: 'online',
            location,
        });

        return res.status(201).json({
            success: true,
            data: newDevice,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Erro ao criar device',
            error: error.message,
        });
    }
};
