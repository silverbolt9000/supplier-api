// ai/check-zip-files.js
const fs = require('fs');
const path = require('path');

function checkForZipFiles() {
    const basePath = '../supplier-api/datasets/plantvillage';

    function checkFolder(folderPath) {
        console.log(`\n🔍 Checking: ${folderPath}`);

        const items = fs.readdirSync(folderPath);
        const zipFiles = items.filter(item => /\.(zip|rar|7z)$/i.test(item));
        const otherFiles = items.filter(item => !fs.statSync(path.join(folderPath, item)).isDirectory());

        if (zipFiles.length > 0) {
            console.log('✅ Found ZIP files:', zipFiles);
        }

        if (otherFiles.length > 0) {
            console.log('📄 Other files:', otherFiles);
        }

        // Verifica subpastas
        items.forEach(item => {
            const fullPath = path.join(folderPath, item);
            if (fs.statSync(fullPath).isDirectory()) {
                checkFolder(fullPath);
            }
        });
    }

    checkFolder(basePath);
}

checkForZipFiles();