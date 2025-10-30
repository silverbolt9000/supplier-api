const tf = require('@tensorflow/tfjs');

class ModelTrainer {
    static createModel(numClasses) {
        if (!numClasses || numClasses < 2) {
            throw new Error(`Invalid number of classes: ${numClasses}`);
        }

        console.log(`🎯 Creating CNN model for ${numClasses} classes...`);

        const model = tf.sequential();

        // Block 1
        model.add(tf.layers.conv2d({
            inputShape: [224, 224, 3],
            filters: 32,
            kernelSize: 3,
            activation: 'relu',
            name: 'conv1'
        }));
        model.add(tf.layers.maxPooling2d({
            poolSize: 2,
            name: 'pool1'
        }));

        // Block 2
        model.add(tf.layers.conv2d({
            filters: 64,
            kernelSize: 3,
            activation: 'relu',
            name: 'conv2'
        }));
        model.add(tf.layers.maxPooling2d({
            poolSize: 2,
            name: 'pool2'
        }));

        // Classification head
        model.add(tf.layers.flatten({ name: 'flatten' }));
        model.add(tf.layers.dense({
            units: 128,
            activation: 'relu',
            name: 'dense1'
        }));
        model.add(tf.layers.dropout({
            rate: 0.3,
            name: 'dropout'
        }));
        model.add(tf.layers.dense({
            units: numClasses,
            activation: 'softmax',
            name: 'output'
        }));

        model.compile({
            optimizer: tf.train.adam(0.001),
            loss: 'sparseCategoricalCrossentropy',
            metrics: ['accuracy']
        });

        console.log('✅ Model architecture created');
        return model;
    }

    static async trainModel(dataset, epochs = 5) {
        // Validação do dataset
        if (!dataset || typeof dataset !== 'object') {
            throw new Error('Dataset is required');
        }

        if (!dataset.features || !dataset.labels) {
            throw new Error('Dataset must contain features and labels');
        }

        if (!dataset.classNames || !Array.isArray(dataset.classNames)) {
            throw new Error('Dataset must contain classNames array');
        }

        const numClasses = dataset.classNames.length;
        if (numClasses < 2) {
            throw new Error(`Need at least 2 classes, got ${numClasses}`);
        }

        console.log('🧠 Starting model training...');
        console.log('📊 Dataset info:');
        console.log('  - Samples:', dataset.features.shape[0]);
        console.log('  - Image size: 224x224x3');
        console.log('  - Classes:', numClasses);
        console.log('  - Class names:', dataset.classNames);

        const model = this.createModel(numClasses);

        try {
            console.log('🔄 Training in progress...');

            const history = await model.fit(dataset.features, dataset.labels, {
                epochs: epochs,
                validationSplit: 0.2,
                batchSize: 8,
                verbose: 0,
                callbacks: {
                    onEpochEnd: (epoch, logs) => {
                        const epochNum = epoch + 1;
                        const loss = logs.loss.toFixed(4);
                        const acc = logs.acc.toFixed(4);
                        const valLoss = logs.val_loss ? logs.val_loss.toFixed(4) : 'N/A';
                        const valAcc = logs.val_acc ? logs.val_acc.toFixed(4) : 'N/A';

                        console.log(`📈 Epoch ${epochNum}/${epochs} - Loss: ${loss}, Acc: ${acc}, Val Loss: ${valLoss}, Val Acc: ${valAcc}`);
                    }
                }
            });

            console.log('🎉 Training completed successfully!');
            console.log('📊 Final metrics:');
            console.log('  - Training accuracy:', history.history.acc[epochs - 1].toFixed(4));
            if (history.history.val_acc) {
                console.log('  - Validation accuracy:', history.history.val_acc[epochs - 1].toFixed(4));
            }

            return model;

        } catch (error) {
            console.error('❌ Training failed:', error.message);
            throw error;
        }
    }
}

module.exports = { ModelTrainer };