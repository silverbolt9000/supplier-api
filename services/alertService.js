
const Alert = require('../models/Alert');
const { onIotAlert } = require('./notificationService');

async function evaluateClimateAlerts(device, telemetry) {
    const alerts = [];
    const base = { ownerId: device.ownerId, farmId: device.farmId };

    // REGRA 1 — Temperatura alta
    if (typeof telemetry.temperatura === 'number' && telemetry.temperatura > 32) {
        alerts.push({
            ...base,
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
    if (typeof telemetry.umidade === 'number' && telemetry.umidade < 40) {
        alerts.push({
            ...base,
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

    // Não repete: se já existe alerta aberto do mesmo tipo para o dispositivo, não cria outro
    // (evita dezenas de alertas e notificações iguais quando o sensor envia a cada minuto).
    const open = alerts.length
        ? await Alert.find({ deviceId: device.deviceId, resolved: false, type: { $in: alerts.map((a) => a.type) } }).select('type')
        : [];
    const openTypes = new Set(open.map((a) => a.type));
    const fresh = alerts.filter((a) => !openTypes.has(a.type));

    if (fresh.length > 0) {
        const created = await Alert.insertMany(fresh);
        await Promise.all(created.map(onIotAlert));
    }

    return fresh;
}

module.exports = {
    evaluateClimateAlerts,
};
