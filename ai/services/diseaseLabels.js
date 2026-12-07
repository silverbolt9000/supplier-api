// Nomes em português para as culturas e doenças do PlantGuard.
const CROPS = {
    apple: 'Maçã', cherry: 'Cereja', corn: 'Milho', cotton: 'Algodão', grape: 'Uva',
    peach: 'Pêssego', pepper: 'Pimentão', potato: 'Batata', soybean: 'Soja',
    strawberry: 'Morango', tomato: 'Tomate', wheat: 'Trigo',
};

const DISEASES = {
    healthy: 'Saudável',
    diseased: 'Doente (doença não especificada)',
    apple_scab: 'Sarna-da-macieira',
    black_rot: 'Podridão-negra',
    cedar_apple_rust: 'Ferrugem (cedro-maçã)',
    powdery_mildew: 'Oídio',
    cercospora_leaf_spot: 'Cercosporiose (mancha-de-cercospora)',
    common_rust: 'Ferrugem-comum',
    northern_leaf_blight: 'Helmintosporiose (queima-do-norte)',
    esca_black_measles: 'Esca (sarampo-negro)',
    leaf_blight: 'Queima-das-folhas (isariopsis)',
    bacterial_spot: 'Mancha-bacteriana',
    early_blight: 'Pinta-preta (alternaria)',
    late_blight: 'Requeima',
    leaf_scorch: 'Queima-das-folhas',
    septoria_leaf_spot: 'Septoriose',
    yellow_leaf_curl_virus: 'Vírus do enrolamento amarelo',
    leaf_mold: 'Mofo-das-folhas',
    target_spot: 'Mancha-alvo',
    mosaic_virus: 'Vírus do mosaico',
    spider_mites: 'Ácaro-rajado',
    caterpillar: 'Lagarta (dano)',
    diabrotica_speciosa: 'Vaquinha (Diabrotica speciosa)',
    asian_rust: 'Ferrugem-asiática',
    rust: 'Ferrugem',
};

const humanize = (s) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

const cropLabel = (crop) => CROPS[crop] || humanize(crop);
const diseaseLabel = (_crop, disease) => DISEASES[disease] || humanize(disease);

module.exports = { cropLabel, diseaseLabel, CROPS, DISEASES };
