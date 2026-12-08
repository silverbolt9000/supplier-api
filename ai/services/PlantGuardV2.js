// ai/services/PlantGuardV2.js
// Modelo único do PlantGuard (v2): MobileNetV2 treinado no Colab (ai/training/train.py),
// exportado como tfjs graph model. Uma rede para todas as culturas, rótulos "cultura__doenca".
//
// Pasta esperada (configurável por PLANTGUARD_MODEL_DIR):
//   ai/models/plantguard-v2/model.json, group1-shard*.bin, metadata.json
const tf = require('@tensorflow/tfjs');
// Backend nativo (bem mais rápido) quando disponível; senão roda em JS puro (~0,8 s por foto).
if (process.env.PLANTGUARD_NATIVE !== 'false') {
    try { require('@tensorflow/tfjs-node'); } catch (_) { /* segue no backend JS */ }
}
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { diseaseLabel, cropLabel } = require('./diseaseLabels');

const DEFAULT_DIR = path.join(__dirname, '../models/plantguard-v2');
const MIN_CONFIDENCE = Number(process.env.PLANTGUARD_MIN_CONFIDENCE || 0.6);

let state = null; // { model, metadata, labels, crops, size }

const modelDir = () => process.env.PLANTGUARD_MODEL_DIR || DEFAULT_DIR;
const isAvailable = () => fs.existsSync(path.join(modelDir(), 'model.json'));

// Lê model.json + shards do disco e monta o modelo em memória (não precisa de tfjs-node
// nem de servidor HTTP para os pesos).
async function load() {
    if (state) return state;
    const dir = modelDir();
    const modelJson = JSON.parse(fs.readFileSync(path.join(dir, 'model.json'), 'utf8'));
    const metadata = JSON.parse(fs.readFileSync(path.join(dir, 'metadata.json'), 'utf8'));

    const weightSpecs = [];
    const buffers = [];
    for (const group of modelJson.weightsManifest) {
        weightSpecs.push(...group.weights);
        for (const p of group.paths) buffers.push(fs.readFileSync(path.join(dir, p)));
    }
    const all = Buffer.concat(buffers);
    const weightData = all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength);

    const model = await tf.loadGraphModel(tf.io.fromMemory({
        modelTopology: modelJson.modelTopology,
        weightSpecs,
        weightData,
        format: modelJson.format,
        generatedBy: modelJson.generatedBy,
        convertedBy: modelJson.convertedBy,
        signature: modelJson.signature,
        userDefinedMetadata: modelJson.userDefinedMetadata,
        modelInitializer: modelJson.modelInitializer,
    }));

    const labels = metadata.labels;
    const crops = metadata.crops || {};
    const size = metadata.input?.shape?.[1] || 224;

    // Aquecimento: a primeira inferência compila o grafo
    tf.tidy(() => model.predict(tf.zeros([1, size, size, 3])));
    state = { model, metadata, labels, crops, size };
    console.log(`🌱 PlantGuard v${metadata.version || 2} carregado (${tf.getBackend()}): ${labels.length} classes, culturas: ${Object.keys(crops).join(', ')}`);
    return state;
}

// O modelo faz o próprio pré-processamento: recebe pixels RGB 0-255.
async function toTensor(buffer, size) {
    const { data } = await sharp(buffer)
        .rotate() // orientação EXIF de fotos do celular
        .resize(size, size, { fit: 'cover' })
        .removeAlpha()
        .toColourspace('srgb')
        .raw()
        .toBuffer({ resolveWithObject: true });
    return tf.tensor4d(new Float32Array(data), [1, size, size, 3]);
}

/**
 * Analisa uma foto.
 * @param {Buffer} buffer imagem enviada
 * @param {string} [plantType] cultura informada pelo produtor; vazio/'auto' = detecta
 */
async function predict(buffer, plantType) {
    const { model, labels, crops, size, metadata } = await load();
    const input = await toTensor(buffer, size);
    const output = model.predict(input);
    const probs = Array.from(await output.data());
    input.dispose();
    output.dispose();

    // Probabilidade de cada cultura = soma das classes dela
    const cropScores = {};
    labels.forEach((l, i) => {
        const crop = l.split('__')[0];
        cropScores[crop] = (cropScores[crop] || 0) + probs[i];
    });
    const ranking = Object.entries(cropScores).sort((a, b) => b[1] - a[1]);
    const detected = ranking[0][0];

    const requested = plantType && plantType !== 'auto' ? plantType : null;
    const crop = requested || detected;

    // Restringe às doenças da cultura e renormaliza
    const idx = labels.map((l, i) => [l, i]).filter(([l]) => l.startsWith(`${crop}__`));
    const total = idx.reduce((s, [, i]) => s + probs[i], 0) || 1;
    const predictions = idx
        .map(([l, i]) => {
            const disease = l.split('__')[1];
            return { class: disease, label: diseaseLabel(crop, disease), confidence: probs[i] / total };
        })
        .sort((a, b) => b.confidence - a.confidence);

    const top = predictions[0];
    return {
        plantType: crop,
        plantLabel: cropLabel(crop),
        detectedPlantType: detected,
        detectedPlantConfidence: ranking[0][1],
        // Foto parece ser de outra cultura que a informada
        plantMismatch: !!requested && detected !== requested && ranking[0][1] > 0.8,
        diagnosis: top.label,
        diagnosisClass: top.class,
        confidence: top.confidence,
        lowConfidence: top.confidence < MIN_CONFIDENCE,
        healthy: top.class === 'healthy',
        predictions,
        modelVersion: `plantguard-v${metadata.version || 2}`,
    };
}

const supportedCrops = () => (state ? Object.keys(state.crops) : []);
const info = () => state && {
    version: state.metadata.version,
    createdAt: state.metadata.createdAt,
    classes: state.labels.length,
    crops: Object.fromEntries(Object.entries(state.crops).map(([c, ds]) => [c, ds.map((d) => diseaseLabel(c, d))])),
    testAccuracy: state.metadata.metrics?.test_accuracy,
    testMacroF1: state.metadata.metrics?.test_macro_f1,
};

const _reset = () => { state = null; }; // testes

module.exports = { isAvailable, load, predict, supportedCrops, info, MIN_CONFIDENCE, _reset };
