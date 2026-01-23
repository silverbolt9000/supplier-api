
const Alert = require('../models/Alert');

async function evaluateClimateAlerts(device, telemetry) {
    const alerts = [];

    // REGRA 1 — Temperatura alta
    if (telemetry.temperatura > 32) {
        alerts.push({
            device: device._id,
            deviceId: device.deviceId,
            type: 'HIGH_TEMPERATURE',
            metric: 'temperatura',
            value: telemetry.temperatura,
            threshold: 32,
            severity: 'critical',
            message: 'Temperatura acima do limite recomendado',
        });
    }

    // REGRA 2 — Umidade baixa
    if (telemetry.umidade < 40) {
        alerts.push({
            device: device._id,
            deviceId: device.deviceId,
            type: 'LOW_HUMIDITY',
            metric: 'umidade',
            value: telemetry.umidade,
            threshold: 40,
            severity: 'warning',
            message: 'Umidade abaixo do ideal para a cultura',
        });
    }

    if (alerts.length > 0) {
        await Alert.insertMany(alerts);
    }

    return alerts;
}

module.exports = {
    evaluateClimateAlerts,
};
