const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config();

const app = require('./app');

const { MONGO_URI, JWT_SECRET } = process.env;
const PORT = process.env.PORT || 5000;

if (!MONGO_URI) {
    console.error('Erro: a variável de ambiente MONGO_URI não está definida (veja .env.example).');
    process.exit(1);
}
if (!JWT_SECRET) {
    console.error('Erro: a variável de ambiente JWT_SECRET não está definida (veja .env.example).');
    process.exit(1);
}

mongoose.connect(MONGO_URI)
    .then(() => {
        console.log('MongoDB conectado.');
        app.listen(PORT, () => {
            console.log(`Servidor rodando na porta ${PORT}`);
            console.log(`Health check: http://localhost:${PORT}/health`);

            // Carrega os modelos do PlantGuard em segundo plano para a 1ª análise não demorar.
            // Desative com PRELOAD_MODELS=false (ex.: em máquinas com pouca memória).
            if (process.env.PRELOAD_MODELS !== 'false') {
                const { ensureModels } = require('./controllers/AnalysisController');
                ensureModels()
                    .then(() => console.log('Modelos do PlantGuard prontos.'))
                    .catch((e) => console.error('Falha ao pré-carregar modelos do PlantGuard:', e.message));
            }
        });
    })
    .catch((err) => {
        console.error('Erro ao conectar ao MongoDB:', err.message);
        process.exit(1);
    });
