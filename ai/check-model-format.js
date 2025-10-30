// ai/check-model-format.js
const fs = require('fs');
const path = require('path');

function checkModelFormat() {
    const modelPath = './ai/models/tomato-production-v1/model.json';

    console.log('🔍 Checking model.json format...');

    try {
        const content = fs.readFileSync(modelPath, 'utf8');
        console.log('📄 File length:', content.length);
        console.log('📄 First 200 chars:', content.substring(0, 200));

        // Tenta parsear
        const parsed = JSON.parse(content);
        console.log('✅ JSON parsed successfully');
        console.log('📊 Type:', typeof parsed);
        console.log('📊 Keys:', Object.keys(parsed));

        if (typeof parsed === 'string') {
            console.log('⚠️ WARNING: model.json contains a JSON string!');
            console.log('Trying to parse again...');
            const doubleParsed = JSON.parse(parsed);
            console.log('Double parsed type:', typeof doubleParsed);
            console.log('Double parsed keys:', Object.keys(doubleParsed));
        }

    } catch (error) {
        console.error('❌ Error checking model:', error);
    }
}

checkModelFormat();