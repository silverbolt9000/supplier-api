const express = require('express');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const supplierRoutes = require('./routes/supplierRoutes');
const orderRoutes = require('./routes/orderRoutes');
const productRoutes = require('./routes/productRoutes');
const traceRoutes = require('./routes/traceRoutes');
const farmRoutes = require('./routes/farmRoutes');
const analysisRoutes = require('./routes/analysis.routes');
const devicesRoutes = require('./routes/IoTRoutes/devicesRoutes');
const telemetryRoutes = require('./routes/IoTRoutes/TelemetryRoutes');
const alertRoutes = require('./routes/alertRoutes');
const authRoutes = require('./routes/authRoutes');

// Carregar variáveis de ambiente do arquivo .env
dotenv.config();

// Inicializar o Express
const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rotas da API
app.use('/api', supplierRoutes);
app.use('/api', orderRoutes);
app.use('/api', productRoutes);
app.use('/api', traceRoutes);
app.use('/api', farmRoutes);
app.use('/api/analysis', analysisRoutes);
app.use('/api/devices', devicesRoutes);
app.use('/api', telemetryRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/auth', authRoutes);
// Conectar ao MongoDB Atlas
const mongoURI = process.env.MONGO_URI;

if (!mongoURI) {
    console.error('Erro: A variável de ambiente MONGO_URI não está definida.');
    process.exit(1); // Encerra o processo se a URI não estiver definida
}

app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        message: 'Server is running',
        timestamp: new Date().toISOString()
    });
});


mongoose.connect(mongoURI)
    .then(() => console.log('MongoDB is connected and running 🏃🏃🏃🏃🏃🏃🏃'))
    .catch((err) => console.error('Erro ao conectar ao MongoDB:', err));

// Iniciar o servidor
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`📍 Health check: http://localhost:${PORT}/health`);
});