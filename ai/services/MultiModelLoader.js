// ai/services/MultiModelLoader.js
const tf = require('@tensorflow/tfjs');
const fs = require('fs');
const path = require('path');
const { ImageProcessor } = require('./ImageProcessor');

class MultiModelLoader {
    static models = {}; // Cache de modelos

    static async loadAllModels() {
        console.log('🌱 Loading all plant models...');

        const models = {
            'tomato': 'tomato-production-v1',
            'corn': 'corn-production-v1',
            'apple': 'apple-production-v1',
            'potato': 'potato-production-v1'
        };

        for (const [plantType, modelName] of Object.entries(models)) {
            try {
                console.log(`🔄 Loading ${plantType} model...`);
                this.models[plantType] = await this.loadModel(modelName);
                console.log(`✅ ${plantType} model loaded`);
            } catch (error) {
                console.error(`❌ Failed to load ${plantType} model:`, error.message);
            }
        }

        console.log('🎉 All models loaded! Available:', Object.keys(this.models));
        return this.models;
    }

    static async loadModel(modelName) {
        const modelDir = path.join(__dirname, '../models', modelName);

        if (!fs.existsSync(modelDir)) {
            throw new Error(`Model directory not found: ${modelDir}`);
        }

        // ... mesmo código do ModelLoader anterior
        const metadata = JSON.parse(fs.readFileSync(path.join(modelDir, 'metadata.json')));
        const modelJSONContent = fs.readFileSync(path.join(modelDir, 'model.json'), 'utf8');

        let modelJSON = JSON.parse(modelJSONContent);
        if (typeof modelJSON === 'string') {
            modelJSON = JSON.parse(modelJSON);
        }

        const model = await tf.models.modelFromJSON(modelJSON);

        // Carrega pesos
        const manifestPath = path.join(modelDir, 'weights-manifest.json');
        if (fs.existsSync(manifestPath)) {
            const weightsManifest = JSON.parse(fs.readFileSync(manifestPath));
            const weightTensors = [];

            for (const item of weightsManifest) {
                const weightPath = path.join(modelDir, item.filename);
                const binPath = weightPath.replace(/\.json$/, '.bin');

                if (fs.existsSync(binPath)) {
                    // Formato binário (Float32) gerado por ai/scripts/convert-weights-to-bin.js:
                    // carrega em segundos e usa ~4x menos disco/memória que o JSON.
                    const buf = fs.readFileSync(binPath);
                    const data = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
                    weightTensors.push(tf.tensor(data, item.shape));
                } else {
                    const weightData = JSON.parse(fs.readFileSync(weightPath, 'utf8'));
                    weightTensors.push(tf.tensor(weightData.data, weightData.shape));
                }
            }

            model.setWeights(weightTensors);
        }

        return {
            model,
            metadata,
            classes: metadata.classes,
            plantType: metadata.plantType || modelName.split('-')[0]
        };
    }

    static async detectPlantType(imageBuffer) {
        // ⚠️ FUTURO: IA pra detectar tipo de planta automaticamente
        // Por enquanto, retorna todos os resultados
        return 'auto'; // ou 'tomato', 'corn', 'apple'
    }

    static async predictAll(imageBuffer) {
        const results = {};

        for (const [plantType, modelWrapper] of Object.entries(this.models)) {
            try {
                const tensor = await ImageProcessor.loadAndProcessImageFromBuffer(imageBuffer);
                const prediction = modelWrapper.model.predict(tensor);
                const rawResults = await prediction.data();

                const predictions = modelWrapper.classes.map((className, index) => ({
                    class: className,
                    confidence: rawResults[index],
                    percentage: (rawResults[index] * 100).toFixed(2) + '%'
                }));

                predictions.sort((a, b) => b.confidence - a.confidence);

                results[plantType] = {
                    topPrediction: predictions[0],
                    allPredictions: predictions,
                    plantType: plantType
                };

                tensor.dispose();
                prediction.dispose();

            } catch (error) {
                console.error(`❌ Prediction failed for ${plantType}:`, error.message);
                results[plantType] = { error: error.message };
            }
        }

        return results;
    }
}

module.exports = { MultiModelLoader };