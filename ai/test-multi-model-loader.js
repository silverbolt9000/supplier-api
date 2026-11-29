// ai/test-multi-models.js
const { MultiModelLoader } = require('./services/MultiModelLoader');
const fs = require('fs');
const path = require('path');

async function testMultiModels() {
    console.log('🧪 Testing all plant models...');

    await MultiModelLoader.loadAllModels();

    // Testa com uma imagem de cada tipo
    const testImages = {
        tomato: '../supplier-api/datasets/plantvillage/Tomato/train/Healthy/0a0b16c3-4256-4759-9355-4a8f64ba1cff___RS_HL 1847.JPG',
        corn: '../supplier-api/datasets/plantvillage/Corn (Maize)/train/Healthy/0a0b16c3-4256-4759-9355-4a8f64ba1cff___RS_HL 1847.JPG', // ⚠️ AJUSTE
        apple: '../supplier-api/datasets/plantvillage/Apple/train/Healthy/0a0b16c3-4256-4759-9355-4a8f64ba1cff___RS_HL 1847.JPG' // ⚠️ AJUSTE
    };

    for (const [plantType, imagePath] of Object.entries(testImages)) {
        if (fs.existsSync(imagePath)) {
            console.log(`\n🌱 Testing ${plantType}...`);
            const imageBuffer = fs.readFileSync(imagePath);
            const results = await MultiModelLoader.predictAll(imageBuffer);

            console.log(`📊 ${plantType} results:`);
            Object.entries(results).forEach(([model, result]) => {
                if (result.topPrediction) {
                    console.log(`   ${model}: ${result.topPrediction.class} (${result.topPrediction.percentage})`);
                }
            });
        }
    }
}

testMultiModels().catch(console.error);