// ai/check-structure.js
const fs = require('fs');
const path = require('path');

console.log('📁 Current directory structure:');
console.log('Working directory:', process.cwd());

const checkPath = './ai/models';
console.log('Models path exists:', fs.existsSync(checkPath));

if (fs.existsSync(checkPath)) {
    console.log('Contents:', fs.readdirSync(checkPath));
}

// Mostra caminho absoluto
console.log('Absolute path would be:', path.resolve('./ai/models/tomato-model-v1'));