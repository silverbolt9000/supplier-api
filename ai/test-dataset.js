// ai/test-dataset.js
const { ImageProcessor } = require('./services/ImageProcessor');

async function main() {

    console.log('🔍 DEBUG - ImageProcessor imported:');
    console.log('🔍 DEBUG - loadAndProcessImage type:', typeof ImageProcessor.loadAndProcessImage);
    console.log('🔍 DEBUG - All static methods:', Object.getOwnPropertyNames(ImageProcessor).filter(prop => typeof ImageProcessor[prop] === 'function'));
    console.log('🚀 Starting dataset test with REAL structure...');

    const datasetPath = '../supplier-api/datasets/plantvillage';

    // Testa com Tomato primeiro (geralmente tem boa variedade)
    const dataset = await ImageProcessor.loadDataset(datasetPath, 'Tomato', 30);

    if (dataset.features) {
        console.log('🎉 Dataset loaded successfully!');
        console.log('Features shape:', dataset.features.shape);
        console.log('Labels shape:', dataset.labels.shape);
        console.log('Classes:', dataset.classNames);
    } else {
        console.log('❌ Failed to load dataset');
    }
}

main().catch(console.error);