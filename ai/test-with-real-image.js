// ai/test-with-real-image.js
const { ModelLoader } = require('./services/MultiModelLoader');
const fs = require('fs');
const path = require('path');
const tf = require('@tensorflow/tfjs');

async function testWithRealImage() {
    console.log('🧪 Testing with real plant image...');

    try {
        const modelWrapper = await ModelLoader.loadModel('tomato-production-v1');

        // ⚠️ BUSCA UMA IMAGEM REAL NO DATASET
        const datasetPath = '../supplier-api/datasets/plantvillage';
        let testImagePath = '';

        // Tenta encontrar qualquer imagem .jpg no dataset
        const findImage = (dir) => {
            const items = fs.readdirSync(dir);
            for (const item of items) {
                const fullPath = path.join(dir, item);
                if (fs.statSync(fullPath).isDirectory()) {
                    const found = findImage(fullPath);
                    if (found) return found;
                } else if (item.toLowerCase().endsWith('.jpg')) {
                    return fullPath;
                }
            }
            return null;
        };

        testImagePath = findImage(datasetPath);

        if (testImagePath && fs.existsSync(testImagePath)) {
            console.log('📸 Using real image:', testImagePath);
            const imageBuffer = fs.readFileSync(testImagePath);

            const prediction = await ModelLoader.predict(imageBuffer, modelWrapper);

            console.log('\n🎯 PREDICTION RESULTS:');
            console.log('🏆 Top result:', prediction.topPrediction);
            console.log('📊 All possibilities:');
            prediction.allPredictions.forEach(p => {
                console.log(`   ${p.class}: ${p.percentage}`);
            });

        } else {
            console.log('⚠️ No real image found, testing with tensor directly...');

            // ⚠️ CORREÇÃO: Cria um tensor direto, sem usar Sharp
            const testTensor = tf.randomNormal([1, 224, 224, 3]); // Formato correto
            const predictionTensor = modelWrapper.model.predict(testTensor);
            const results = await predictionTensor.data();

            const predictions = modelWrapper.classes.map((className, index) => ({
                class: className,
                confidence: results[index],
                percentage: (results[index] * 100).toFixed(2) + '%'
            }));

            predictions.sort((a, b) => b.confidence - a.confidence);

            console.log('\n🎯 RANDOM TENSOR PREDICTION:');
            console.log('🏆 Top result:', predictions[0]);
            console.log('📊 All possibilities:');
            predictions.forEach(p => {
                console.log(`   ${p.class}: ${p.percentage}`);
            });

            // Limpa memória
            testTensor.dispose();
            predictionTensor.dispose();
        }

    } catch (error) {
        console.error('❌ Test failed:', error.message);
    }
}

testWithRealImage();