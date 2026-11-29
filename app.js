// Monta o app Express (sem conectar ao banco nem abrir porta) para poder ser testado.
const express = require('express');

const authMiddleware = require('./middleware/authMiddleware');
const { notFound, errorHandler } = require('./utils/http');

const authRoutes = require('./routes/authRoutes');
const supplierRoutes = require('./routes/supplierRoutes');
const orderRoutes = require('./routes/orderRoutes');
const productRoutes = require('./routes/productRoutes');
const traceRoutes = require('./routes/traceRoutes');
const farmRoutes = require('./routes/farmRoutes');
const analysisRoutes = require('./routes/analysis.routes');
const devicesRoutes = require('./routes/IoTRoutes/devicesRoutes');
const telemetryRoutes = require('./routes/IoTRoutes/TelemetryRoutes');
const alertRoutes = require('./routes/alertRoutes');
const weatherRoutes = require('./routes/weatherRoutes');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/health', (req, res) => {
    res.json({ status: 'OK', message: 'Server is running', timestamp: new Date().toISOString() });
});

// ---- Rotas públicas ----
app.use('/api/auth', authRoutes);

// ---- Telemetria: aceita chave do dispositivo (x-device-key) ou JWT do usuário ----
app.use('/api', telemetryRoutes);

// ---- Daqui para baixo tudo exige login ----
app.use('/api', authMiddleware);

app.use('/api', supplierRoutes);
app.use('/api', orderRoutes);
app.use('/api', productRoutes);
app.use('/api', traceRoutes);
app.use('/api', farmRoutes);
app.use('/api/analysis', analysisRoutes);
app.use('/api/devices', devicesRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/weather', weatherRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
