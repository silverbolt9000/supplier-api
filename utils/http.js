// Utilitários HTTP compartilhados: erros, respostas padrão, async handler, validação e paginação.

class AppError extends Error {
    constructor(status, message, details) {
        super(message);
        this.status = status;
        this.details = details;
    }
}

// Resposta padrão de sucesso: { success: true, data, meta? }
const ok = (res, data, status = 200, meta) => {
    const body = { success: true, data };
    if (meta) body.meta = meta;
    return res.status(status).json(body);
};

const asyncHandler = (fn) => (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);

// Valida req.body com um schema Joi e substitui pelo valor limpo.
const validate = (schema) => (req, res, next) => {
    const { error, value } = schema.validate(req.body, {
        abortEarly: false,
        stripUnknown: true,
    });
    if (error) {
        return next(new AppError(400, error.details.map((d) => d.message).join('; ')));
    }
    req.body = value;
    return next();
};

const paginate = (query) => {
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    return { page, limit, skip: (page - 1) * limit };
};

const pageMeta = (page, limit, total) => ({
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
});

const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isOwnerOrAdmin = (req, ownerId) =>
    req.user?.role === 'admin' || (ownerId && String(ownerId) === String(req.userId));

const notFound = (req, res) =>
    res.status(404).json({
        success: false,
        message: `Rota não encontrada: ${req.method} ${req.originalUrl}`,
    });

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
    let status = err.status || 500;
    let message = err.message;

    if (err.name === 'ValidationError') {
        status = 400;
        message = Object.values(err.errors).map((e) => e.message).join('; ');
    } else if (err.name === 'CastError') {
        status = 400;
        message = `Valor inválido para ${err.path}.`;
    } else if (err.code === 11000) {
        status = 409;
        message = `Registro duplicado: ${Object.keys(err.keyValue || {}).join(', ')}.`;
    } else if (err.name === 'MulterError') {
        status = 400;
        message = err.code === 'LIMIT_FILE_SIZE' ? 'Arquivo muito grande.' : err.message;
    } else if (err.type === 'entity.parse.failed') {
        status = 400;
        message = 'JSON inválido no corpo da requisição.';
    }

    if (status >= 500) {
        console.error('[erro]', req.method, req.originalUrl, err instanceof AppError ? err.message : err);
        // Erros previstos (AppError, ex.: 502/503) mantêm a mensagem; erros inesperados não vazam detalhes
        if (!(err instanceof AppError)) message = 'Erro interno do servidor.';
    }

    const body = { success: false, message };
    if (err.details) body.details = err.details;
    return res.status(status).json(body);
};

module.exports = {
    AppError,
    ok,
    asyncHandler,
    validate,
    paginate,
    pageMeta,
    escapeRegex,
    isOwnerOrAdmin,
    notFound,
    errorHandler,
};
