// ai/save-with-tfjs-node.js
const { ImageProcessor } = require('./services/ImageProcessor');
const { ModelTrainer } = require('./services/ModelTrainer');
const tf = require('@tensorflow/tfjs');
const path = require('path');
const fs = require('fs');

async function main() {
    console.log('🚀 Training with tfjs-node...');

    try {
        const dataset = await ImageProcessor.loadDataset(
            '../supplier-api/datasets/plantvillage',
            'Tomato',
            20
        );

        if (!dataset.features) {
            console.log('❌ No data to train');
            return;
        }

        const model = await ModelTrainer.trainModel(dataset, 2);

        // ⚠️ AGORA DEVE FUNCIONAR COM tfjs-node
        const savePath = 'file://./ai/models/tomato-node';
        console.log('💾 Saving to:', savePath);

        await model.save(savePath);
        console.log('✅ Model saved with tfjs-node!');

    } catch (error) {
        console.error('❌ Error with tfjs-node:', error.message);

        // ⚠️ SE AINDA FALHAR, USA MÉTODO ALTERNATIVO
        await saveModelAlternative();
    }
}

async function saveModelAlternative() {
    console.log('🔄 Trying alternative approach...');

    // Treina modelo menor pra teste
    const dataset = await ImageProcessor.loadDataset(
        '../supplier-api/datasets/plantvillage',
        'Tomato',
        10
    );

    const model = await ModelTrainer.trainModel(dataset, 1);

    // Método alternativo: salva como JSON + pesos
    const modelDir = './ai/models/tomato-alternative';
    if (!fs.existsSync(modelDir)) {
        fs.mkdirSync(modelDir, { recursive: true });
    }

    // Salva topology
    const modelJSON = model.toJSON();
    fs.writeFileSync(path.join(modelDir, 'model.json'), JSON.stringify(modelJSON));

    // Salva pesos manualmente
    const weights = [];
    model.layers.forEach((layer, i) => {
        const layerWeights = layer.getWeights();
        if (layerWeights.length > 0) {
            weights.push({
                layer: layer.name,
                weights: layerWeights.map(w => ({
                    shape: w.shape,
                    data: Array.from(w.dataSync())
                }))
            });
        }
    });

    fs.writeFileSync(
        path.join(modelDir, 'weights.json'),
        JSON.stringify(weights)
    );

    // Salva metadados
    const metadata = {
        classes: dataset.classNames,
        inputShape: [224, 224, 3],
        savedAt: new Date().toISOString()
    };

    fs.writeFileSync(
        path.join(modelDir, 'metadata.json'),
        JSON.stringify(metadata, null, 2)
    );

    console.log('✅ Model saved manually!');
    console.log('📁 Check folder:', modelDir);
}

main();