
const { ImageProcessor } = require('./services/ImageProcessor');
const { ModelTrainer } = require('./services/ModelTrainer');

async function main() {
    console.log('🚀 Starting full test...');

    // 1. Carregar dataset
    const dataset = await ImageProcessor.testDataset();

    if (!dataset.features) {
        console.log('❌ No data to train');
        return;
    }

    // 2. Treinar modelo
    const model = await ModelTrainer.trainModel(dataset, 5);

    // 3. Salvar modelo
    await model.save('file://./src/ai/models/plant-model');

    console.log('✅ Model trained and saved!');
}

main().catch(console.error);