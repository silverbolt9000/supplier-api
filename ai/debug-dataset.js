// ai/debug-dataset.js
const fs = require('fs');
const path = require('path');

function exploreDataset(startPath, maxDepth = 3) {
    console.log(`🔍 Exploring: ${startPath}`);

    function explore(currentPath, depth = 0) {
        if (depth > maxDepth) return;

        const indent = '  '.repeat(depth);

        try {
            const items = fs.readdirSync(currentPath);

            items.forEach(item => {
                const fullPath = path.join(currentPath, item);
                const stats = fs.statSync(fullPath);

                if (stats.isDirectory()) {
                    console.log(`${indent}📁 ${item}/`);
                    explore(fullPath, depth + 1);
                } else {
                    // Mostra apenas algumas imagens por pasta
                    if (items.filter(i => /\.(jpg|jpeg|png)$/i.test(i)).length <= 10) {
                        console.log(`${indent}  📄 ${item}`);
                    }
                }
            });

            // Resumo da pasta
            const files = items.filter(item => !fs.statSync(path.join(currentPath, item)).isDirectory());
            const images = files.filter(file => /\.(jpg|jpeg|png)$/i.test(file));
            if (images.length > 0) {
                console.log(`${indent}  📊 ${images.length} images in this folder`);
            }

        } catch (error) {
            console.log(`${indent}❌ Cannot read: ${currentPath}`);
        }
    }

    explore(startPath);
}

// Explora desde a raiz do dataset
exploreDataset('../supplier-api/datasets/plantvillage');