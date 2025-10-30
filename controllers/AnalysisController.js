// controllers/AnalysisController.js
const { MultiModelLoader } = require('../ai/services/MultiModelLoader');

let modelsLoaded = false;

class AnalysisController {

    initModels = async () => {
        if (!modelsLoaded) {
            console.log('🔄 Loading all plant models...');
            await MultiModelLoader.loadAllModels();
            modelsLoaded = true;
            console.log('✅ All models ready!');
        }
    }

    analyzePlant = async (req, res) => {
        try {
            await this.initModels();

            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    error: 'No image file provided'
                });
            }

            console.log('🔍 Analyzing plant image with all models...');

            // ⚠️ OPÇÃO 1: Analisa com TODOS os modelos
            const allResults = await MultiModelLoader.predictAll(req.file.buffer);

            // Encontra a predição com maior confiança
            let bestPrediction = null;
            let bestModel = null;

            for (const [plantType, result] of Object.entries(allResults)) {
                if (result.topPrediction && result.topPrediction.confidence > (bestPrediction?.confidence || 0)) {
                    bestPrediction = result.topPrediction;
                    bestModel = plantType;
                }
            }

            return res.json({
                success: true,
                diagnosis: bestPrediction.class,
                confidence: bestPrediction.confidence,
                confidencePercentage: bestPrediction.percentage,
                detectedPlantType: bestModel,
                allModelResults: allResults,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            console.error('❌ Analysis error:', error);
            return res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // ⚠️ NOVO: Analisa com modelo específico
    analyzeSpecificPlant = async (req, res) => {
        try {
            await this.initModels();

            const { plantType } = req.params; // tomato, corn, apple
            const modelWrapper = MultiModelLoader.models[plantType];

            if (!modelWrapper) {
                return res.status(400).json({
                    success: false,
                    error: `Plant type '${plantType}' not supported. Available: ${Object.keys(MultiModelLoader.models)}`
                });
            }

            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    error: 'No image file provided'
                });
            }

            const tensor = await ImageProcessor.loadAndProcessImageFromBuffer(req.file.buffer);
            const prediction = modelWrapper.model.predict(tensor);
            const rawResults = await prediction.data();

            const predictions = modelWrapper.classes.map((className, index) => ({
                class: className,
                confidence: rawResults[index],
                percentage: (rawResults[index] * 100).toFixed(2) + '%'
            }));

            predictions.sort((a, b) => b.confidence - a.confidence);

            tensor.dispose();
            prediction.dispose();

            return res.json({
                success: true,
                plantType: plantType,
                diagnosis: predictions[0].class,
                confidence: predictions[0].confidence,
                confidencePercentage: predictions[0].percentage,
                allPredictions: predictions,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            console.error('❌ Specific analysis error:', error);
            return res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    getModelStatus = async (req, res) => {
        try {
            await this.initModels();

            const status = {};
            for (const [plantType, modelWrapper] of Object.entries(MultiModelLoader.models)) {
                status[plantType] = {
                    loaded: true,
                    classes: modelWrapper.classes,
                    totalClasses: modelWrapper.classes.length,
                    plantType: plantType
                };
            }

            return res.json({
                success: true,
                modelsLoaded: true,
                availablePlants: Object.keys(MultiModelLoader.models),
                models: status,
                ready: true
            });

        } catch (error) {
            return res.json({
                success: false,
                modelsLoaded: false,
                error: error.message,
                ready: false
            });
        }
    }
}

module.exports = { AnalysisController };