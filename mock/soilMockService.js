// mock/soilMockService.js
const SoilTelemetry = require('../models/IoTModels/SoilTelemetry');
const Device = require('../models/IoTModels/Device');

/**
 * This module keeps a registry of intervals per deviceId and inserts fake telemetry.
 * Simple but effective for local/homolog testing.
 */

const mocks = {}; // deviceId -> { intervalId, config }

function randomBetween(min, max, jitter = 0.1) {
    const range = max - min;
    const base = min + Math.random() * range;
    // small jitter
    return +(base * (1 + (Math.random() - 0.5) * jitter)).toFixed(2);
}

async function generateAndSave(deviceId) {
    // Optionally we could pull device meta from DB
    const temperature = randomBetween(12, 30); // °C
    const moisture = randomBetween(8, 65);     // %
    const ph = +(randomBetween(4.5, 7.8, 0.02)).toFixed(2);
    const ec = +randomBetween(0.2, 2.5).toFixed(2); // dS/m
    const battery = +randomBetween(30, 100).toFixed(0);

    const telemetry = new SoilTelemetry({
        deviceId, temperature, moisture, ph, ec, battery,
        raw: { simulated: true }
    });
    await telemetry.save();
    // optional: console log
    console.log(`Mock telemetry saved for ${deviceId}: T=${temperature}°C M=${moisture}% pH=${ph}`);
}

module.exports = {
    startMockForDevice: async (deviceId, intervalMs = 5000) => {
        if (mocks[deviceId]) return; // already running
        // Validate device exists
        const device = await Device.findById(deviceId).lean();
        if (!device) throw new Error('Device not found');

        const id = setInterval(() => {
            generateAndSave(deviceId).catch(err => console.error('Mock save error', err));
        }, intervalMs);

        mocks[deviceId] = { intervalId: id, config: { intervalMs } };
        console.log(`Started soil mock for ${deviceId} (${intervalMs}ms)`);
    },

    stopMockForDevice: (deviceId) => {
        const m = mocks[deviceId];
        if (!m) return;
        clearInterval(m.intervalId);
        delete mocks[deviceId];
        console.log(`Stopped soil mock for ${deviceId}`);
    },

    stopAll: () => {
        Object.keys(mocks).forEach(k => clearInterval(mocks[k].intervalId));
    }
};
