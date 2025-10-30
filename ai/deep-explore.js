// ai/deep-explore.js
const fs = require('fs');
const path = require('path');

function deepExplore(startPath) {
    console.log(`🔍 Deep exploring: ${startPath}\n`);

    function explore(currentPath, depth = 0, maxDepth = 4) {
        if (depth > maxDepth) return;

        const indent = '  '.repeat(depth);
        const items = fs.readdirSync(currentPath);

        // Filtra apenas diretórios
        const directories = items.filter(item =>
            fs.statSync(path.join(currentPath, item)).isDirectory()
        );

        // Filtra arquivos (mostra só se tiver imagens)
        const files = items.filter(item =>
            !fs.statSync(path.join(currentPath, item)).isDirectory()
        );
        const imageFiles = files.filter(file => /\.(jpg|jpeg|png)$/i.test(file));

        if (imageFiles.length > 0) {
            console.log(`${indent}📸 ${path.basename(currentPath)}: ${imageFiles.length} images`);
            if (imageFiles.length <= 3) {
                imageFiles.forEach(file => console.log(`${indent}  📄 ${file}`));
            }
        }

        // Explora subdiretórios
        directories.forEach(dir => {
            explore(path.join(currentPath, dir), depth + 1, maxDepth);
        });
    }

    explore(startPath);
}

deepExplore('../supplier-api/datasets/plantvillage');