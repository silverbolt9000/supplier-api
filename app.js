// Monta o app Express (sem conectar ao banco nem abrir porta) para poder ser testado.
const path = require('path');
const express = require('express');

const authMiddleware = require('./middleware/authMiddleware');
const { notFound, errorHandler } = require('./utils/http');
const { securityHeaders, rateLimit } = require('./middleware/security');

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
const uploadRoutes = require('./routes/uploadRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const lotRoutes = require('./routes/lotRoutes');

const app = express();
app.disable('x-powered-by');
// Atrás de proxy (Render, Railway, Nginx...) use TRUST_PROXY=1 para o IP real do cliente
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
app.use(securityHeaders);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/health', (req, res) => {
    res.json({ status: 'OK', message: 'Server is running', timestamp: new Date().toISOString() });
});

// ---- Arquivos públicos (fotos dos anúncios etc.) ----
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), { maxAge: '7d', index: false }));

// ---- Rotas públicas ----
// Login/cadastro: no máximo 20 tentativas por IP a cada 15 minutos (contra força bruta)
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: Number(process.env.AUTH_RATE_LIMIT) || 20 });
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth', authRoutes);

// ---- Rastreabilidade pública (QR code): página /rastreio/:code e /api/public/lots/:code ----
app.use(lotRoutes.publicRouter);

// ---- Telemetria: aceita chave do dispositivo (x-device-key) ou JWT do usuário ----
app.use('/api', telemetryRoutes);

// ---- Daqui para baixo tudo exige login ----
app.use('/api', authMiddleware);
// Limite geral por IP (alto; protege contra loops/abuso)
app.use('/api', rateLimit({ windowMs: 60 * 1000, max: Number(process.env.API_RATE_LIMIT) || 600 }));

app.use('/api', supplierRoutes);
app.use('/api', orderRoutes);
app.use('/api', productRoutes);
app.use('/api', traceRoutes);
app.use('/api', lotRoutes);
app.use('/api', farmRoutes);
app.use('/api/analysis', analysisRoutes);
app.use('/api/devices', devicesRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/weather', weatherRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/notifications', notificationRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
