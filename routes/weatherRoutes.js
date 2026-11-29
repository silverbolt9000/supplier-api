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
    if (!key) throw new AppError(503, 'Serviço de clima não configurado: defina HG_WEATHER_KEY no .env do backend.');

    const params = new URLSearchParams({ key, format: 'json-cors' });
    const { city_name: city, lat, lon, woeid } = req.query;
    if (city) params.set('city_name', city);
    else if (lat && lon) { params.set('lat', lat); params.set('lon', lon); }
    else if (woeid) params.set('woeid', woeid);
    else {
        // Sem cidade/GPS: localiza pelo IP de quem chamou. Em rede local (emulador, Wi-Fi)
        // o IP é privado, então a HG usa o IP público do servidor ("remote").
        const ip = (req.ip || '').replace('::ffff:', '');
        const isPrivate = !ip || ip === '::1' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
        params.set('user_ip', isPrivate ? 'remote' : ip);
    }

    const cacheKey = [...params.entries()].filter(([k]) => k !== 'key').join('&');
    const hit = cache.get(cacheKey);
    if (hit && Date.now() - hit.at < TTL_MS) return ok(res, hit.data);

    let body;
    try {
        const response = await fetch(`${HG_URL}?${params}`, { signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        body = await response.json();
    } catch (error) {
        console.error('[clima] falha ao consultar HG Brasil:', error.message);
        throw new AppError(502, 'Serviço de clima indisponível no momento.');
    }
    if (body?.valid_key === false) {
        throw new AppError(503, 'Chave da HG Brasil inválida: confira HG_WEATHER_KEY no .env do backend.');
    }
    if (!body?.results) throw new AppError(502, 'Resposta inesperada do serviço de clima.');

    cache.set(cacheKey, { at: Date.now(), data: body.results });
    return ok(res, body.results);
}));

module.exports = router;
