/*
 * Converte os pesos dos modelos de JSON (texto, ~500 MB por modelo) para binário Float32 (~95 MB).
 * O MultiModelLoader usa o .bin automaticamente quando ele existe ao lado do .json.
 *
 * Uso (rodar uma vez, de dentro da pasta supplier-api):
 *   node --max-old-space-size=4096 ai/scripts/convert-weights-to-bin.js
 *   node --max-old-space-size=4096 ai/scripts/convert-weights-to-bin.js tomato-production-v1
 *
 * Os .json originais são mantidos; apague-os depois de validar, se quiser liberar espaço.
 */
const fs = require('fs');
const path = require('path');

const modelsDir = path.join(__dirname, '..', 'models');
const only = process.argv[2];

const dirs = fs.readdirSync(modelsDir)
    .filter((d) => fs.statSync(path.join(modelsDir, d)).isDirectory())
    .filter((d) => !only || d === only);

for (const dir of dirs) {
    const manifestPath = path.join(modelsDir, dir, 'weights-manifest.json');
    if (!fs.existsSync(manifestPath)) continue;
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    for (const item of manifest) {
        const jsonPath = path.join(modelsDir, dir, item.filename);
        const binPath = jsonPath.replace(/\.json$/, '.bin');
        if (fs.existsSync(binPath)) {
            console.log(`= ${dir}/${path.basename(binPath)} já existe`);
            continue;
        }
        const started = Date.now();
        const { data, shape } = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
        const expected = shape.reduce((a, b) => a * b, 1);
        if (data.length !== expected) {
            throw new Error(`${dir}/${item.filename}: ${data.length} valores, esperado ${expected}`);
        }
        const arr = Float32Array.from(data);
        const tmp = `${binPath}.tmp`;
        fs.writeFileSync(tmp, Buffer.from(arr.buffer));
        fs.renameSync(tmp, binPath);
        console.log(`+ ${dir}/${path.basename(binPath)} (${(arr.byteLength / 1e6).toFixed(1)} MB, ${((Date.now() - started) / 1000).toFixed(1)}s)`);
    }
}
console.log('Concluído.');
