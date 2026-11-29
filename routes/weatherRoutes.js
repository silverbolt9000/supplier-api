const express = require('express');
const { AppError, ok, asyncHandler } = require('../utils/http');

// Proxy da HG Brasil: a chave fica só no servidor (HG_WEATHER_KEY), não no app.
// GET /api/weather?city_name=Passo Fundo,RS  |  ?lat=-28.26&lon=-52.4
const router = express.Router();
const HG_URL = 'https://api.hgbrasil.com/weather';
const cache = new Map(); // chave da consulta -> { at, data }
const TTL_MS = 10 * 60 * 1000;

router.get('/', asyncHandler(async (req, res) => {
    const key = process.env.HG_WEATHER_KEY;
    if (!key) throw new AppError(503, 'Serviço de clima não configurado (HG_WEATHER_KEY).');

    const params = new URLSearchParams({ key, format: 'json-cors' });
    const { city_name: city, lat, lon, woeid } = req.query;
    if (city) params.set('city_name', city);
    else if (lat && lon) { params.set('lat', lat); params.set('lon', lon); }
    else if (woeid) params.set('woeid', woeid);
    else params.set('user_ip', req.ip?.replace('::ffff:', '') || 'remote');

    const cacheKey = [...params.entries()].filter(([k]) => k !== 'key').join('&');
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < TTL_MS) return ok(res, hit.data);

    const response = await fetch(`${HG_URL}?${params}`, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new AppError(502, 'Falha ao consultar o serviço de clima.');
    const body = await response.json();
    if (!body?.results) throw new AppError(502, 'Resposta inesperada do serviço de clima.');

    cache.set(cacheKey, { at: Date.now(), data: body.results });
    return ok(res, body.results);
}));

module.exports = router;
