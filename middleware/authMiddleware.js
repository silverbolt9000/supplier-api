const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AppError } = require('../utils/http');

// Exige um JWT válido (header "Authorization: Bearer <token>") e carrega o usuário.
const authMiddleware = async (req, res, next) => {
    try {
        const [scheme, token] = (req.headers.authorization || '').split(' ');

        if (scheme !== 'Bearer' || !token) {
            throw new AppError(401, 'Token de autenticação não informado.');
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            throw new AppError(401, 'Token de autenticação inválido ou expirado.');
        }

        const user = await User.findById(decoded.userId).select('name email role phone');
        if (!user) {
            throw new AppError(401, 'Usuário não encontrado.');
        }

        req.userId = user._id.toString();
        req.user = user;
        return next();
    } catch (error) {
        return next(error);
    }
};

// Restringe a rota a determinados papéis: requireRole('admin'), requireRole('supplier', 'admin')...
const requireRole = (...roles) => (req, res, next) =>
    roles.includes(req.user?.role)
        ? next()
        : next(new AppError(403, 'Você não tem permissão para esta ação.'));

module.exports = authMiddleware;
module.exports.authMiddleware = authMiddleware;
module.exports.requireRole = requireRole;
