// ai/list-plants.js
const fs = require('fs');
const path = require('path');

function listAvailablePlants() {
    const datasetPath = '../supplier-api/datasets/plantvillage';

    const plants = fs.readdirSync(datasetPath)
        .filter(item => fs.statSync(path.join(datasetPath, item)).isDirectory())
        .filter(plant => {
            // Verifica se tem pasta train com conteúdo
            const trainPath = path.join(datasetPath, plant, 'train');
            return fs.existsSync(trainPath) &&
                fs.readdirSync(trainPath).some(item =>
                    fs.statSync(path.join(trainPath, item)).isDirectory()
                );
        });

    console.log('🌿 Available plants with data:');
    plants.forEach(plant => {
        const trainPath = path.join(datasetPath, plant, 'train');
        const diseases = fs.readdirSync(trainPath)
            .filter(item => fs.statSync(path.join(trainPath, item)).isDirectory());

        console.log(`  ${plant}: ${diseases.length} diseases - [${diseases.join(', ')}]`);
    });

    return plants;
}

listAvailablePlants();