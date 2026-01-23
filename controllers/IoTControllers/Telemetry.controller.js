const Telemetry = require('../../models/IoTModels/Telemetry.model');
const Device = require('../../models/IoTModels/device.model');
const { evaluateClimateAlerts } = require('../../services/alertService');

exports.createTelemetry = async (req, res) => {
    try {
        const { deviceId } = req.params;
        const payload = req.body;

        const device = await Device.findOne({ deviceId });
        if (!device) {
            return res.status(404).json({ success: false, message: 'Device não encontrado' });
        }

        const telemetry = await Telemetry.create({
            device: device._id,
            deviceId,
            type: device.type,
            payload,
            timestamp: new Date(),
        });

        // 🔔 Avalia alertas
        await evaluateClimateAlerts(device, payload);

        res.status(201).json({
            success: true,
            data: telemetry,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Erro ao salvar telemetria',
            error: error.message,
        });
    }
};

exports.postTelemetry = async (req, res) => {
    try {
        const { deviceId } = req.params;
        const payload = req.body;

        const device = await Device.findOne({ deviceId });
        if (!device) {
            return res.status(404).json({
                success: false,
                message: 'Device não encontrado',
            });
        }

        const telemetry = await Telemetry.create({
            device: device._id,
            deviceId: device.deviceId,
            type: device.type,
            payload,
        });

        await evaluateClimateAlerts(device, payload);

        return res.status(201).json({
            success: true,
            data: telemetry,
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            success: false,
            message: 'Erro ao salvar telemetria',
            error: error.message,
        });
    }
};

exports.getLatestTelemetry = async (req, res) => {
    try {
        const { deviceId } = req.params;
        await evaluateClimateAlerts(device, payload);

        const telemetry = await Telemetry.findOne({ deviceId })
            .sort({ timestamp: -1 });

        if (!telemetry) {
            return res.status(404).json({
                success: false,
                message: 'Nenhuma leitura encontrada',
            });
        }

        return res.status(200).json({
            success: true,
            data: telemetry,
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: 'Erro ao buscar telemetria',
            error: error.message,
        });
    }
};
