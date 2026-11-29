const tf = require('@tensorflow/tfjs');
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

class ImageProcessor {
    static async loadAndProcessImage(imagePath) {
        try {
            console.log(`🔍 Processing image: ${path.basename(imagePath)}`);

            const { data, info } = await sharp(imagePath)
                .resize(224, 224)
                .raw()
                .toBuffer({ resolveWithObject: true });

            const tensor = tf.tensor3d(new Float32Array(data), [224, 224, 3])
                .div(255.0);

            console.log(`✅ Successfully processed: ${path.basename(imagePath)}`);
            return tensor;

        } catch (error) {
            console.error(`❌ Error processing image ${path.basename(imagePath)}:`, error.message);
            throw error;
        }
    }
    // Processa uma imagem recebida por upload (buffer) no mesmo formato usado no treino:
    // RGB 224x224, valores 0-1, com dimensão de batch => [1, 224, 224, 3]
    static async loadAndProcessImageFromBuffer(buffer) {
        const { data } = await sharp(buffer)
            .rotate() // respeita orientação EXIF de fotos do celular
            .resize(224, 224)
            .removeAlpha()
            .toColourspace('srgb')
            .raw()
            .toBuffer({ resolveWithObject: true });

        return tf.tidy(() =>
            tf.tensor3d(new Float32Array(data), [224, 224, 3]).div(255.0).expandDims(0)
        );
    }

    // Método auxiliar pra processar uma imagem
    static async processSingleImage(diseasePath, imageFile, classIndex) {
        try {
            const imagePath = path.join(diseasePath, imageFile);
            const tensor = await ImageProcessor.loadAndProcessImage(imagePath);
            return { tensor, label: classIndex };
        } catch (error) {
            console.warn(`❌ Skipping ${imageFile}:`, error.message);
            return null;
        }
    }

    // Restante do código igual...
    static async loadDataset(datasetPath, plantType = 'Tomato', maxImagesPerClass = 30) {
        const features = [];
        const labels = [];
        const classNames = [];

        console.log(`🌱 Loading ${plantType} dataset...`);

        const plantPath = path.join(datasetPath, plantType, 'train');

        if (!fs.existsSync(plantPath)) {
            console.log(`❌ Plant path not found: ${plantPath}`);
            return { features: null, labels: null, classNames: [] };
        }

        const diseaseDirs = fs.readdirSync(plantPath)
            .filter(item => fs.statSync(path.join(plantPath, item)).isDirectory());

        console.log(`🏥 Found ${diseaseDirs.length} diseases for ${plantType}`);

        for (const diseaseName of diseaseDirs) {
            const classIndex = classNames.length;
            classNames.push(diseaseName);

            const diseasePath = path.join(plantPath, diseaseName);
            const imageFiles = fs.readdirSync(diseasePath)
                .filter(file => /\.(jpg|jpeg|png|JPG|JPEG|PNG)$/i.test(file))
                .slice(0, maxImagesPerClass);

            console.log(`📸 Loading ${imageFiles.length} images from ${diseaseName}`);

            let loadedCount = 0;

            for (const imageFile of imageFiles) {
                try {
                    const imagePath = path.join(diseasePath, imageFile);
                    const tensor = await ImageProcessor.loadAndProcessImage(imagePath);

                    features.push(tensor);
                    labels.push(classIndex);
                    loadedCount++;
                } catch (error) {
                    console.warn(`❌ Skipping image ${imageFile}:`, error.message);
                }
            }

            console.log(`✅ ${diseaseName}: ${loadedCount} images loaded`);
        }

        console.log(`🎉 FINAL: Loaded ${features.length} images from ${classNames.length} classes`);

        if (features.length === 0) {
            return { features: null, labels: null, classNames: [] };
        }

        // ⚠️ CORREÇÃO CRÍTICA: Converte labels para float32
        const featuresTensor = tf.stack(features);
        const labelsTensor = tf.tensor1d(labels, 'float32'); // ⚠️ MUDA PRA float32

        console.log('🔍 DEBUG - Final tensors:');
        console.log('  Features shape:', featuresTensor.shape, 'dtype:', featuresTensor.dtype);
        console.log('  Labels shape:', labelsTensor.shape, 'dtype:', labelsTensor.dtype);

        return {
            features: featuresTensor,
            labels: labelsTensor,
            classNames: classNames
        };
    }

    static async testDataset() {
        // Ajusta o caminho pro Windows
        const datasetPath = '../supplier-api/datasets/plantvillage'; // ⚠️ AJUSTA PRA TUA PASTA!

        try {
            const dataset = await this.loadDataset(datasetPath);
            console.log('🎉 Dataset loaded successfully!');
            if (dataset.features) {
                console.log('Features shape:', dataset.features.shape);
                console.log('Labels shape:', dataset.labels.shape);
            }
            console.log('Classes:', dataset.classNames);

            return dataset;
        } catch (error) {
            console.error('❌ Error loading dataset:', error);
        }
    }

}
console.log('🔍 FINAL CHECK - ImageProcessor methods:', Object.getOwnPropertyNames(ImageProcessor).filter(prop => typeof ImageProcessor[prop] === 'function'));

module.exports = { ImageProcessor };