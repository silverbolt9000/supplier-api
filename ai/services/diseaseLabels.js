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
    frogeye_leaf_spot: 'Mancha-olho-de-rã',
    bacterial_blight: 'Crestamento bacteriano',
    cercospora_leaf_blight: 'Crestamento foliar de cercospora',
    downy_mildew: 'Míldio',
    potassium_deficiency: 'Deficiência de potássio',
    insect_damage: 'Dano de inseto (desfolha)',
    rust: 'Ferrugem',
};

// Nomes que aparecem nos modelos antigos (v1) e em análises já salvas
const ALIASES = {
    diseased_cotton_leaf: 'diseased', diseased_cotton_plant: 'diseased',
    fresh_cotton_leaf: 'healthy', fresh_cotton_plant: 'healthy',
    esca_black_measles: 'esca_black_measles', esca: 'esca_black_measles',
    leaf_blight_isariopsis_leaf_spot: 'leaf_blight',
    tomato_yellow_leaf_curl_virus: 'yellow_leaf_curl_virus',
    cercospora_leaf_spot_gray_leaf_spot: 'cercospora_leaf_spot',
    common_rust_: 'common_rust',
};

const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const humanize = (s) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

// Aceita o identificador do v2 ("early_blight"), o nome do v1 ("Early Blight")
// ou o formato do PlantVillage ("Tomato___Early_blight").
const toKey = (disease) => {
    const raw = String(disease || '');
    const key = slug(raw.includes('___') ? raw.split('___').pop() : raw);
    return ALIASES[key] || key;
};

const cropLabel = (crop) => CROPS[slug(crop)] || humanize(String(crop || ''));
const isKnownDisease = (disease) => !!DISEASES[toKey(disease)];
const diseaseLabel = (_crop, disease) => DISEASES[toKey(disease)] || humanize(String(disease || ''));

module.exports = { cropLabel, diseaseLabel, isKnownDisease, toKey, CROPS, DISEASES };
