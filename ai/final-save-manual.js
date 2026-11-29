// ai/final-save-manual.js
const { ImageProcessor } = require('./services/ImageProcessor');
const { ModelTrainer } = require('./services/ModelTrainer');
const tf = require('@tensorflow/tfjs');
const fs = require('fs');
const path = require('path');

class ModelSaver {
    static async saveModelComplete(model, dataset, modelName = 'plant-model') {
        const modelDir = `./ai/models/${modelName}`;

        // Garante que o diretório existe
        if (!fs.existsSync(modelDir)) {
            fs.mkdirSync(modelDir, { recursive: true });
            console.log('✅ Created directory:', modelDir);
        }

        console.log('💾 Saving model manually...');

        try {
            // 1. Salva a arquitetura do modelo
            const modelJSON = model.toJSON();
            fs.writeFileSync(
                path.join(modelDir, 'model.json'),
                JSON.stringify(modelJSON, null, 2)
            );
            console.log('✅ model.json saved');

            // 2. Salva os pesos de cada layer
            const weightsManifest = [];
            const weightPromises = [];

            model.layers.forEach((layer, layerIndex) => {
                const layerWeights = layer.getWeights();
                if (layerWeights.length > 0) {
                    layerWeights.forEach((weight, weightIndex) => {
                        const weightData = Array.from(weight.dataSync());
                        const weightFilename = `weights_${layerIndex}_${weightIndex}.json`;

                        fs.writeFileSync(
                            path.join(modelDir, weightFilename),
                            JSON.stringify({
                                shape: weight.shape,
                                data: weightData
                            })
                        );

                        weightsManifest.push({
                            layer: layer.name || `layer_${layerIndex}`,
                            filename: weightFilename,
                            shape: weight.shape,
                            length: weightData.length
                        });
                    });
                }
            });

            // 3. Salva o manifesto de pesos
            fs.writeFileSync(
                path.join(modelDir, 'weights-manifest.json'),
                JSON.stringify(weightsManifest, null, 2)
            );
            console.log('✅ weights manifest saved');

            // 4. Salva metadados completos
            const metadata = {
                modelName: modelName,
                classes: dataset.classNames,
                inputShape: [224, 224, 3],
                outputShape: [dataset.classNames.length],
                totalParams: model.countParams(),
                architecture: 'CNN-2Layer',
                trainingSamples: dataset.features.shape[0],
                savedAt: new Date().toISOString(),
                labels: dataset.classNames.reduce((acc, className, index) => {
                    acc[index] = className;
                    return acc;
                }, {})
            };

            fs.writeFileSync(
                path.join(modelDir, 'metadata.json'),
                JSON.stringify(metadata, null, 2)
            );
            console.log('✅ metadata.json saved');

            // 5. Cria um loader simples
            const loaderCode = `
// Model Loader for ${modelName}
const tf = require('@tensorflow/tfjs');
const fs = require('fs');
const path = require('path');

class ModelLoader {
    static async loadModel(modelDir) {
        const metadataPath = path.join(modelDir, 'metadata.json');
        const modelPath = path.join(modelDir, 'model.json');
        const manifestPath = path.join(modelDir, 'weights-manifest.json');
        
        const metadata = JSON.parse(fs.readFileSync(metadataPath));
        const modelJSON = JSON.parse(fs.readFileSync(modelPath));
        const weightsManifest = JSON.parse(fs.readFileSync(manifestPath));
        
        const model = await tf.models.modelFromJSON(modelJSON);
        
        // Carrega pesos
        const weights = [];
        weightsManifest.forEach(item => {
            const weightPath = path.join(modelDir, item.filename);
            const weightData = JSON.parse(fs.readFileSync(weightPath));
            weights.push(tf.tensor(weightData.data, weightData.shape));
        });
        
        model.setWeights(weights);
        return { model, metadata };
    }
}

module.exports = { ModelLoader };
`;

            fs.writeFileSync(path.join(modelDir, 'MultiModelLoader.js'), loaderCode);
            console.log('✅ MultiModelLoader.js saved');

            // Lista todos os arquivos salvos
            const files = fs.readdirSync(modelDir);
            console.log('🎉 Model saved successfully!');
            console.log('📁 Files created:', files);
            console.log('📍 Model directory:', path.resolve(modelDir));

            return {
                success: true,
                modelDir: path.resolve(modelDir),
                files: files
            };

        } catch (error) {
            console.error('❌ Error saving model:', error);
            return { success: false, error: error.message };
        }
    }
}

async function main() {
    console.log('🚀 Training and saving model (MANUAL APPROACH)...');

    try {
        // Treina com poucos dados pra teste rápido
        const dataset = await ImageProcessor.loadDataset(
            '../supplier-api/datasets/plantvillage',
            'Peach',
            50
        );

        if (!dataset.features) {
            console.log('❌ No data to train');
            return;
        }

        console.log(`📊 Training with ${dataset.features.shape[0]} images`);

        const model = await ModelTrainer.trainModel(dataset, 2);

        // Salva o modelo
        const result = await ModelSaver.saveModelComplete(
            model,
            dataset,
            'peach-production-v1'
        );

        if (result.success) {
            console.log('🎉 ALL DONE! Model is ready for production!');
            console.log('📍 Model location:', result.modelDir);
        }

    } catch (error) {
        console.error('❌ Final error:', error);
    }
}

main();