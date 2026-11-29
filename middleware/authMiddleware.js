const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
        return res.status(401).json({
            message: 'Token de autenticação não informado.',
        });
    }

    const [, token] = authHeader.split(' ');

    if (!token) {
        return res.status(401).json({
            message: 'Token de autenticação inválido.',
        });
    }

    try {
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        req.userId = decoded.userId;

        next();
    } catch (error) {
        return res.status(401).json({
            message: 'Token de autenticação inválido ou expirado.',
        });
    }
};

module.exports = authMiddleware;