// controllers/AnalysisController.js
// PlantGuard: usa o modelo único v2 (ai/models/plantguard-v2) quando existe;
// senão cai nos modelos antigos por cultura (v1).
const PlantGuardV2 = require('../ai/services/PlantGuardV2');
const { MultiModelLoader } = require('../ai/services/MultiModelLoader');
const { ImageProcessor } = require('../ai/services/ImageProcessor');
const { cropLabel, diseaseLabel, isKnownDisease, toKey } = require('../ai/services/diseaseLabels');
const Analysis = require('../models/Analysis');
const { AppError, ok, asyncHandler } = require('../utils/http');

const useV2 = () => process.env.PLANTGUARD_VERSION !== '1' && PlantGuardV2.isAvailable();

let loadingPromise = null;
const ensureModels = () => {
    if (!loadingPromise) {
        const job = useV2() ? PlantGuardV2.load() : MultiModelLoader.loadAllModels();
        loadingPromise = job.catch((err) => {
            loadingPromise = null; // permite nova tentativa
            throw err;
        });
    }
    return loadingPromise;
};

const availableCrops = () => (useV2() ? PlantGuardV2.supportedCrops() : Object.keys(MultiModelLoader.models));

// ---- v1 (modelos antigos por cultura) ----
const predictV1 = async (plantType, buffer) => {
    const wrapper = MultiModelLoader.models[plantType];
    const tensor = await ImageProcessor.loadAndProcessImageFromBuffer(buffer);
    const prediction = wrapper.model.predict(tensor);
    const raw = await prediction.data();
    tensor.dispose();
    prediction.dispose();
    const predictions = wrapper.classes
        .map((c, i) => ({ class: toKey(c), label: diseaseLabel(plantType, c), confidence: raw[i] }))
        .sort((a, b) => b.confidence - a.confidence);
    return {
        plantType, plantLabel: cropLabel(plantType), detectedPlantType: plantType,
        diagnosis: predictions[0].label, diagnosisClass: predictions[0].class,
        confidence: predictions[0].confidence,
        lowConfidence: predictions[0].confidence < PlantGuardV2.MIN_CONFIDENCE,
        healthy: predictions[0].class === 'healthy',
        predictions, modelVersion: wrapper.metadata?.modelName || `${plantType}-v1`,
    };
};

const analyzeV1Auto = async (buffer) => {
    // Comparar confiança entre modelos diferentes não identifica bem a cultura; é só o fallback.
    let best = null;
    for (const plantType of Object.keys(MultiModelLoader.models)) {
        try {
            const r = await predictV1(plantType, buffer);
            if (!best || r.confidence > best.confidence) best = r;
        } catch (error) {
            console.error(`Falha no modelo ${plantType}:`, error.message);
        }
    }
    return best;
};

const run = async (buffer, plantType) => {
    await ensureModels();
    const crops = availableCrops();
    if (plantType && plantType !== 'auto' && !crops.includes(plantType)) {
        throw new AppError(400, `Cultura '${plantType}' não suportada. Disponíveis: ${crops.join(', ')}`);
    }
    if (useV2()) return PlantGuardV2.predict(buffer, plantType);
    const result = plantType && plantType !== 'auto' ? await predictV1(plantType, buffer) : await analyzeV1Auto(buffer);
    if (!result) throw new AppError(422, 'Não foi possível analisar a imagem.');
    return result;
};

const respond = async (req, res, plantType) => {
    if (!req.file) throw new AppError(400, 'Nenhuma imagem enviada (campo "image").');
    const r = await run(req.file.buffer, plantType);
    const analysis = await Analysis.create({
        ownerId: req.userId,
        farmId: req.body.farmId || undefined,
        plantType: r.plantType,
        diagnosis: r.diagnosis,
        confidence: r.confidence,
        predictions: r.predictions.slice(0, 5).map(({ class: c, confidence }) => ({ class: c, confidence })),
        modelVersion: r.modelVersion,
        location: req.body.lat && req.body.lon ? { lat: Number(req.body.lat), lon: Number(req.body.lon) } : undefined,
    });
    return ok(res, {
        analysisId: analysis._id,
        ...r,
        confidencePercentage: `${(r.confidence * 100).toFixed(2)}%`,
        allPredictions: r.predictions,
        timestamp: analysis.createdAt,
    });
};

class AnalysisController {
    // POST /api/analysis/analyze — identifica a cultura automaticamente (v2)
    analyzePlant = asyncHandler(async (req, res) => respond(req, res, 'auto'));

    // POST /api/analysis/analyze/:plantType
    analyzeSpecificPlant = asyncHandler(async (req, res) => respond(req, res, req.params.plantType));

    // GET /api/analysis/status
    getModelStatus = asyncHandler(async (req, res) => {
        await ensureModels();
        if (useV2()) {
            return ok(res, { ready: true, version: 2, availablePlants: availableCrops(), model: PlantGuardV2.info() });
        }
        const models = {};
        for (const [plantType, wrapper] of Object.entries(MultiModelLoader.models)) {
            models[plantType] = {
                classes: wrapper.classes,
                totalClasses: wrapper.classes.length,
                trainingSamples: wrapper.metadata?.trainingSamples,
                modelName: wrapper.metadata?.modelName,
            };
        }
        return ok(res, { ready: true, version: 1, availablePlants: Object.keys(models), models });
    });

    // GET /api/analysis/plants — culturas suportadas, com nome em português
    getPlants = asyncHandler(async (req, res) => {
        await ensureModels();
        const crops = availableCrops();
        return ok(res, { available: crops, plants: crops.map((value) => ({ value, label: cropLabel(value) })) });
    });

    // GET /api/analysis/history
    getHistory = asyncHandler(async (req, res) => {
        const filter = { ownerId: req.userId };
        if (req.query.farmId) filter.farmId = req.query.farmId;
        const items = await Analysis.find(filter).sort({ createdAt: -1 }).limit(100).lean();
        // Análises antigas foram salvas com o nome em inglês: traduz na leitura
        return ok(res, items.map((a) => ({
            ...a,
            diagnosis: isKnownDisease(a.diagnosis) ? diseaseLabel(a.plantType, a.diagnosis) : a.diagnosis,
            plantLabel: cropLabel(a.plantType),
            predictions: (a.predictions || []).map((p) => ({ ...p, label: diseaseLabel(a.plantType, p.class) })),
        })));
    });
}

module.exports = { AnalysisController, ensureModels };
