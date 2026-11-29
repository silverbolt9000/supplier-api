// controllers/AnalysisController.js
const { MultiModelLoader } = require('../ai/services/MultiModelLoader');
const { ImageProcessor } = require('../ai/services/ImageProcessor');
const Analysis = require('../models/Analysis');
const { AppError, ok, asyncHandler } = require('../utils/http');

let loadingPromise = null;
const ensureModels = () => {
    if (!loadingPromise) {
        loadingPromise = MultiModelLoader.loadAllModels().catch((err) => {
            loadingPromise = null; // permite nova tentativa
            throw err;
        });
    }
    return loadingPromise;
};

const predictWith = async (modelWrapper, buffer) => {
    const tensor = await ImageProcessor.loadAndProcessImageFromBuffer(buffer);
    const prediction = modelWrapper.model.predict(tensor);
    const raw = await prediction.data();
    tensor.dispose();
    prediction.dispose();

    return modelWrapper.classes
        .map((className, i) => ({ class: className, confidence: raw[i] }))
        .sort((a, b) => b.confidence - a.confidence);
};

const saveHistory = (req, plantType, predictions, modelVersion) =>
    Analysis.create({
        ownerId: req.userId,
        farmId: req.body.farmId || undefined,
        plantType,
        diagnosis: predictions[0].class,
        confidence: predictions[0].confidence,
        predictions: predictions.slice(0, 5),
        modelVersion,
        location: req.body.lat && req.body.lon
            ? { lat: Number(req.body.lat), lon: Number(req.body.lon) } : undefined,
    });

const format = (analysis, plantType, predictions) => ({
    analysisId: analysis._id,
    plantType,
    diagnosis: predictions[0].class,
    confidence: predictions[0].confidence,
    confidencePercentage: `${(predictions[0].confidence * 100).toFixed(2)}%`,
    allPredictions: predictions,
    timestamp: analysis.createdAt,
});

class AnalysisController {
    // POST /api/analysis/analyze — tenta todos os modelos e fica com a maior confiança.
    // Atenção: comparar confiança entre modelos diferentes não identifica a cultura com
    // segurança; prefira /analyze/:plantType.
    analyzePlant = asyncHandler(async (req, res) => {
        if (!req.file) throw new AppError(400, 'Nenhuma imagem enviada (campo "image").');
        await ensureModels();

        let best = null;
        for (const [plantType, wrapper] of Object.entries(MultiModelLoader.models)) {
            try {
                const predictions = await predictWith(wrapper, req.file.buffer);
                if (!best || predictions[0].confidence > best.predictions[0].confidence) {
                    best = { plantType, predictions, modelVersion: wrapper.metadata?.modelName };
                }
            } catch (error) {
                console.error(`Falha no modelo ${plantType}:`, error.message);
            }
        }
        if (!best) throw new AppError(422, 'Não foi possível analisar a imagem.');

        const analysis = await saveHistory(req, best.plantType, best.predictions, best.modelVersion);
        return ok(res, { ...format(analysis, best.plantType, best.predictions), detectedPlantType: best.plantType });
    });

    // POST /api/analysis/analyze/:plantType
    analyzeSpecificPlant = asyncHandler(async (req, res) => {
        if (!req.file) throw new AppError(400, 'Nenhuma imagem enviada (campo "image").');
        await ensureModels();

        const { plantType } = req.params;
        const wrapper = MultiModelLoader.models[plantType];
        if (!wrapper) {
            throw new AppError(400, `Cultura '${plantType}' não suportada. Disponíveis: ${Object.keys(MultiModelLoader.models).join(', ')}`);
        }

        const predictions = await predictWith(wrapper, req.file.buffer);
        const analysis = await saveHistory(req, plantType, predictions, wrapper.metadata?.modelName);
        return ok(res, format(analysis, plantType, predictions));
    });

    // GET /api/analysis/status
    getModelStatus = asyncHandler(async (req, res) => {
        await ensureModels();
        const models = {};
        for (const [plantType, wrapper] of Object.entries(MultiModelLoader.models)) {
            models[plantType] = {
                classes: wrapper.classes,
                totalClasses: wrapper.classes.length,
                trainingSamples: wrapper.metadata?.trainingSamples,
                modelName: wrapper.metadata?.modelName,
            };
        }
        return ok(res, { ready: true, availablePlants: Object.keys(models), models });
    });

    // GET /api/analysis/plants
    getPlants = asyncHandler(async (req, res) => {
        await ensureModels();
        return ok(res, { available: Object.keys(MultiModelLoader.models) });
    });

    // GET /api/analysis/history
    getHistory = asyncHandler(async (req, res) => {
        const filter = { ownerId: req.userId };
        if (req.query.farmId) filter.farmId = req.query.farmId;
        const items = await Analysis.find(filter).sort({ createdAt: -1 }).limit(100);
        return ok(res, items);
    });
}

module.exports = { AnalysisController, ensureModels };
