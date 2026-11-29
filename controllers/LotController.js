const crypto = require('crypto');
const Joi = require('joi');
const Lot = require('../models/Lot');
const TraceStep = require('../models/TraceStep');
const Farm = require('../models/IFarm');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const { AppError, ok, asyncHandler, isOwnerOrAdmin } = require('../utils/http');

const { STEP_TYPES } = TraceStep;

// Código curto e legível: L + ano + 6 caracteres sem ambiguidade (sem 0/O, 1/I)
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => {
    const bytes = crypto.randomBytes(6);
    const rand = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
    return `L${String(new Date().getFullYear()).slice(2)}-${rand}`;
};

const check = (schema, body) => {
    const { error, value } = schema.validate(body, { abortEarly: false, stripUnknown: true });
    if (error) throw new AppError(400, error.details.map((d) => d.message).join('; '));
    return value;
};

const lotSchema = Joi.object({
    farmId: Joi.string().hex().length(24).required(),
    crop: Joi.string().trim().min(2).max(80).required(),
    harvest: Joi.string().allow(''),
    field: Joi.string().allow(''),
    quantity: Joi.number().min(0),
    unit: Joi.string().allow(''),
    description: Joi.string().allow('').max(1000),
    status: Joi.string().valid('growing', 'harvested', 'stored', 'sold'),
    productId: Joi.string().hex().length(24).allow(null),
    isPublic: Joi.boolean(),
    certifications: Joi.array().items(Joi.object({
        type: Joi.string().required(),
        issuedBy: Joi.string().allow(''),
        issuedDate: Joi.date(),
        expiryDate: Joi.date(),
        documentUrl: Joi.string().allow(''),
    })),
});
const updateSchema = lotSchema.fork(['farmId', 'crop'], (s) => s.optional()).keys({ farmId: Joi.forbidden() });

const stepSchema = Joi.object({
    type: Joi.string().valid(...STEP_TYPES).default('other'),
    stage: Joi.string().trim().min(2).max(120).required(),
    description: Joi.string().allow('').max(2000),
    timestamp: Joi.date(),
    location: Joi.string().allow(''),
    geo: Joi.object({ lat: Joi.number(), lon: Joi.number() }),
    inputs: Joi.array().items(Joi.object({
        name: Joi.string().required(), quantity: Joi.number(), unit: Joi.string().allow(''),
    })),
    images: Joi.array().items(Joi.string()).max(10),
    responsible: Joi.string().allow(''),
});

const hashStep = (prevHash, step) => crypto.createHash('sha256').update(JSON.stringify({
    prevHash: prevHash || null,
    lotId: String(step.lotId),
    type: step.type,
    stage: step.stage,
    description: step.description || '',
    timestamp: new Date(step.timestamp).toISOString(),
    location: step.location || '',
    inputs: (step.inputs || []).map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit })),
    images: step.images || [],
})).digest('hex');

// Confere a cadeia de hashes das etapas (em ordem de registro)
const verifyChain = (steps) => {
    let prev;
    for (const s of steps) {
        if ((s.prevHash || undefined) !== prev) return false;
        if (hashStep(prev, s) !== s.blockchainHash) return false;
        prev = s.blockchainHash;
    }
    return true;
};

const assertOwnFarm = async (req, farmId) => {
    const farm = await Farm.findOne({ _id: farmId, deletedAt: null });
    if (!farm || !isOwnerOrAdmin(req, farm.ownerId)) throw new AppError(400, 'Fazenda não encontrada.');
    return farm;
};

const assertOwnProduct = async (req, productId) => {
    if (!productId) return;
    const product = await Product.findById(productId);
    const seller = product && await Supplier.findById(product.supplierId).select('ownerId');
    if (!product || !isOwnerOrAdmin(req, seller?.ownerId)) {
        throw new AppError(400, 'Anúncio não encontrado entre os seus.');
    }
};

const loadOwnLot = async (req) => {
    const lot = await Lot.findById(req.params.id);
    if (!lot || !isOwnerOrAdmin(req, lot.ownerId)) throw new AppError(404, 'Lote não encontrado.');
    return lot;
};

const stepsOf = (lotId) => TraceStep.find({ lotId }).sort({ createdAt: 1, _id: 1 });

exports.listLots = asyncHandler(async (req, res) => {
    const filter = { ownerId: req.userId };
    if (req.query.farmId) filter.farmId = req.query.farmId;
    const lots = await Lot.find(filter).populate('farmId', 'farmName address.city address.state')
        .populate('productId', 'productName').sort({ updatedAt: -1 });
    return ok(res, lots);
});

exports.createLot = asyncHandler(async (req, res) => {
    const data = check(lotSchema, req.body);
    await assertOwnFarm(req, data.farmId);
    await assertOwnProduct(req, data.productId);

    let lot;
    for (let attempt = 0; attempt < 5 && !lot; attempt += 1) {
        try {
            lot = await Lot.create({ ...data, code: newCode(), ownerId: req.userId });
        } catch (e) {
            if (e.code !== 11000) throw e; // código repetido: tenta outro
        }
    }
    return ok(res, lot, 201);
});

exports.getLot = asyncHandler(async (req, res) => {
    const lot = await loadOwnLot(req);
    await lot.populate([
        { path: 'farmId', select: 'farmName address.city address.state' },
        { path: 'productId', select: 'productName' },
    ]);
    const steps = await stepsOf(lot._id);
    return ok(res, { ...lot.toObject(), steps, integrity: verifyChain(steps) });
});

exports.updateLot = asyncHandler(async (req, res) => {
    const lot = await loadOwnLot(req);
    const data = check(updateSchema, req.body);
    await assertOwnProduct(req, data.productId);
    lot.set(data);
    await lot.save();
    return ok(res, lot);
});

exports.addStep = asyncHandler(async (req, res) => {
    const lot = await loadOwnLot(req);
    const data = check(stepSchema, req.body);

    const last = await TraceStep.findOne({ lotId: lot._id }).sort({ createdAt: -1, _id: -1 });
    const step = new TraceStep({
        ...data,
        lotId: lot._id,
        timestamp: data.timestamp || new Date(),
        responsible: data.responsible || req.user.name,
        recordedBy: req.userId,
        prevHash: last?.blockchainHash,
    });
    step.blockchainHash = hashStep(last?.blockchainHash, step);
    await step.save();

    if (data.type === 'harvesting' && lot.status === 'growing') {
        lot.status = 'harvested';
        await lot.save();
    }
    return ok(res, step, 201);
});

// Lote ligado a um anúncio (para mostrar "rastreável" no detalhe do produto)
exports.getLotByProduct = asyncHandler(async (req, res) => {
    const lot = await Lot.findOne({ productId: req.params.productId, isPublic: true });
    if (!lot) throw new AppError(404, 'Este anúncio não tem lote rastreável.');
    return ok(res, { code: lot.code, crop: lot.crop, harvest: lot.harvest, status: lot.status });
});

// ---------- Público (sem login): usado pelo QR code ----------

const publicUrl = (req, code) => {
    const base = process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`;
    return `${base.replace(/\/$/, '')}/rastreio/${code}`;
};

const loadPublic = async (code) => {
    const lot = await Lot.findOne({ code: String(code).toUpperCase(), isPublic: true })
        .populate('farmId', 'farmName address.city address.state');
    if (!lot) throw new AppError(404, 'Lote não encontrado.');
    const steps = await stepsOf(lot._id);
    return { lot, steps };
};

const publicView = (lot, steps) => ({
    code: lot.code,
    crop: lot.crop,
    harvest: lot.harvest,
    field: lot.field,
    status: lot.status,
    quantity: lot.quantity,
    unit: lot.unit,
    description: lot.description,
    certifications: lot.certifications,
    farm: lot.farmId ? {
        name: lot.farmId.farmName,
        city: lot.farmId.address?.city,
        state: lot.farmId.address?.state,
    } : null,
    steps: steps.map((s) => ({
        type: s.type, stage: s.stage, description: s.description, timestamp: s.timestamp,
        location: s.location, inputs: s.inputs, images: s.images, responsible: s.responsible,
    })),
    integrity: verifyChain(steps),
    createdAt: lot.createdAt,
});

exports.getPublicLot = asyncHandler(async (req, res) => {
    const { lot, steps } = await loadPublic(req.params.code);
    return ok(res, { ...publicView(lot, steps), url: publicUrl(req, lot.code) });
});

exports.getPublicQr = asyncHandler(async (req, res) => {
    const { lot } = await loadPublic(req.params.code);
    let QRCode;
    try {
        // eslint-disable-next-line global-require
        QRCode = require('qrcode');
    } catch (e) {
        throw new AppError(501, 'Geração de QR indisponível: rode "npm install" no backend.');
    }
    const png = await QRCode.toBuffer(publicUrl(req, lot.code), { width: 512, margin: 2 });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(png);
});

const STEP_LABEL = {
    planting: 'Plantio', fertilizing: 'Adubação', spraying: 'Aplicação', irrigation: 'Irrigação',
    harvesting: 'Colheita', storage: 'Armazenagem', processing: 'Beneficiamento', transport: 'Transporte',
    sale: 'Venda', inspection: 'Inspeção', other: 'Etapa',
};
const STATUS_LABEL = { growing: 'Em cultivo', harvested: 'Colhido', stored: 'Armazenado', sold: 'Vendido' };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '');

// GET /rastreio/:code — página pública que o consumidor abre ao ler o QR
exports.renderPublicPage = async (req, res) => {
    let view;
    try {
        const { lot, steps } = await loadPublic(req.params.code);
        view = publicView(lot, steps);
    } catch (e) {
        return res.status(404).send('<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lote não encontrado</title><body style="font-family:system-ui;padding:24px"><h1>Lote não encontrado</h1><p>Confira o código impresso na embalagem.</p></body></html>');
    }
    const origin = view.farm ? [view.farm.name, [view.farm.city, view.farm.state].filter(Boolean).join('/')].filter(Boolean).join(' — ') : '';
    const stepsHtml = view.steps.map((s) => `
      <li>
        <div class="dot"></div>
        <div class="step">
          <div class="when">${esc(fmtDate(s.timestamp))} · ${esc(STEP_LABEL[s.type] || 'Etapa')}</div>
          <div class="title">${esc(s.stage)}</div>
          ${s.description ? `<p>${esc(s.description)}</p>` : ''}
          ${s.inputs?.length ? `<p class="muted">Insumos: ${s.inputs.map((i) => esc([i.name, i.quantity, i.unit].filter((x) => x !== undefined && x !== '').join(' '))).join(', ')}</p>` : ''}
          ${s.location ? `<p class="muted">Local: ${esc(s.location)}</p>` : ''}
          ${(s.images || []).map((u) => `<img src="${esc(u)}" alt="">`).join('')}
        </div>
      </li>`).join('');
    const certs = (view.certifications || []).map((c) => `<span class="chip">${esc(c.type)}${c.issuedBy ? ` · ${esc(c.issuedBy)}` : ''}</span>`).join(' ');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(`<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(view.crop)} — rastreabilidade ${esc(view.code)}</title>
<style>
 body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;background:#f4f7f2;color:#1b2a1b}
 header{background:#2E7D32;color:#fff;padding:24px 20px}
 header h1{margin:0 0 4px;font-size:24px} header p{margin:0;opacity:.9}
 main{max-width:720px;margin:0 auto;padding:16px 20px 40px}
 .card{background:#fff;border-radius:12px;padding:16px;margin-bottom:16px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
 .muted{color:#5b6b5b;font-size:14px} .chip{display:inline-block;background:#E8F5E9;color:#2E7D32;border-radius:999px;padding:4px 10px;font-size:13px;margin:2px}
 .ok{color:#2E7D32} .warn{color:#C62828}
 ul{list-style:none;margin:0;padding:0} li{display:flex;gap:12px}
 .dot{width:12px;height:12px;border-radius:6px;background:#2E7D32;margin-top:6px;flex:none}
 .step{border-left:2px solid #A5D6A7;padding:0 0 16px 12px;margin-left:-19px;padding-left:24px}
 .when{font-size:13px;color:#5b6b5b} .title{font-weight:600}
 img{max-width:100%;border-radius:8px;margin-top:8px}
 footer{text-align:center;color:#5b6b5b;font-size:12px;margin-top:24px}
</style></head><body>
<header><h1>${esc(view.crop)}${view.harvest ? ` · safra ${esc(view.harvest)}` : ''}</h1><p>${esc(origin)}</p></header>
<main>
 <div class="card">
  <div class="muted">Lote ${esc(view.code)} · ${esc(STATUS_LABEL[view.status] || '')}${view.quantity ? ` · ${esc(view.quantity)} ${esc(view.unit || '')}` : ''}${view.field ? ` · talhão ${esc(view.field)}` : ''}</div>
  ${view.description ? `<p>${esc(view.description)}</p>` : ''}
  ${certs ? `<div>${certs}</div>` : ''}
  <p class="${view.integrity ? 'ok' : 'warn'}">${view.integrity ? '✔ Registros íntegros: nenhuma etapa foi alterada depois de registrada.' : '⚠ Atenção: a sequência de registros não confere.'}</p>
 </div>
 <div class="card"><h2 style="margin-top:0;font-size:18px">Linha do tempo</h2>
  ${view.steps.length ? `<ul>${stepsHtml}</ul>` : '<p class="muted">Nenhuma etapa registrada ainda.</p>'}
 </div>
 <footer>Rastreabilidade DigiAgroNext</footer>
</main></body></html>`);
};
