// Proteções básicas sem dependências externas.
// (Equivalente simplificado ao helmet + express-rate-limit; dá para trocar por eles depois.)

// Cabeçalhos de segurança para todas as respostas
const securityHeaders = (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'); // imagens usadas pelo app
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
        res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    }
    next();
};

/**
 * Limite de requisições por IP numa janela de tempo (memória do processo).
 * Ex.: rateLimit({ windowMs: 15 * 60 * 1000, max: 20 }) => 20 tentativas a cada 15 min.
 * Em produção com várias instâncias, trocar por Redis.
 */
const rateLimit = ({ windowMs, max, message = 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' }) => {
    const hits = new Map(); // ip -> { count, resetAt }

    setInterval(() => {
        const now = Date.now();
        for (const [ip, entry] of hits) if (entry.resetAt <= now) hits.delete(ip);
    }, windowMs).unref();

    return (req, res, next) => {
        const ip = req.ip || req.socket?.remoteAddress || 'desconhecido';
        const now = Date.now();
        let entry = hits.get(ip);
        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs };
            hits.set(ip, entry);
        }
        entry.count += 1;

        res.setHeader('RateLimit-Limit', String(max));
        res.setHeader('RateLimit-Remaining', String(Math.max(0, max - entry.count)));
        if (entry.count > max) {
            res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
            return res.status(429).json({ success: false, message });
        }
        return next();
    };
};

module.exports = { securityHeaders, rateLimit };
