const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { AppError, asyncHandler } = require('../utils/http');

const generateToken = (user) =>
    jwt.sign({ userId: user._id.toString(), role: user.role }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    });

// Cadastro livre como produtor, fornecedor ou comprador. Admin é definido por script.
const SELF_ROLES = ['producer', 'supplier', 'buyer'];

const register = asyncHandler(async (req, res) => {
    const { name, email, password, phone, role } = req.body;

    if (!name || !email || !password) {
        throw new AppError(400, 'Nome, email e senha são obrigatórios.');
    }
    if (password.length < 6) {
        throw new AppError(400, 'A senha deve possuir pelo menos 6 caracteres.');
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (await User.findOne({ email: normalizedEmail })) {
        throw new AppError(409, 'Este email já está cadastrado.');
    }

    const user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password: await bcrypt.hash(password, 10),
        phone,
        role: SELF_ROLES.includes(role) ? role : 'producer',
    });

    return res.status(201).json({ success: true, token: generateToken(user), user: user.toPublic() });
});

const login = asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        throw new AppError(400, 'Email e senha são obrigatórios.');
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user || !(await bcrypt.compare(password, user.password))) {
        throw new AppError(401, 'Email ou senha inválidos.');
    }

    return res.status(200).json({ success: true, token: generateToken(user), user: user.toPublic() });
});

const me = asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId);
    if (!user) throw new AppError(404, 'Usuário não encontrado.');
    return res.status(200).json({ success: true, user: user.toPublic() });
});

const updateMe = asyncHandler(async (req, res) => {
    const user = await User.findById(req.userId);
    if (!user) throw new AppError(404, 'Usuário não encontrado.');

    if (typeof req.body.name === 'string' && req.body.name.trim()) user.name = req.body.name.trim();
    if (typeof req.body.phone === 'string') user.phone = req.body.phone.trim();
    await user.save();

    return res.status(200).json({ success: true, user: user.toPublic() });
});

const changePassword = asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
        throw new AppError(400, 'Informe a senha atual e uma nova senha com pelo menos 6 caracteres.');
    }

    const user = await User.findById(req.userId);
    if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
        throw new AppError(401, 'Senha atual incorreta.');
    }

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();
    return res.status(200).json({ success: true, message: 'Senha alterada com sucesso.' });
});

// POST /auth/push-token { token, platform } — registra o aparelho para receber push
const registerPushToken = asyncHandler(async (req, res) => {
    const { token, platform } = req.body;
    if (!token || typeof token !== 'string' || token.length > 4096) throw new AppError(400, 'Token inválido.');
    const plat = ['android', 'ios'].includes(platform) ? platform : undefined;

    // O mesmo aparelho não pode ficar com dois donos (ex.: trocou de conta)
    await User.updateMany({ _id: { $ne: req.userId } }, { $pull: { pushTokens: { token } } });
    await User.updateOne({ _id: req.userId }, { $pull: { pushTokens: { token } } });
    await User.updateOne({ _id: req.userId }, {
        $push: { pushTokens: { $each: [{ token, platform: plat, updatedAt: new Date() }], $slice: -10 } },
    });
    return res.status(200).json({ success: true });
});

// DELETE /auth/push-token { token } — chamado no logout
const removePushToken = asyncHandler(async (req, res) => {
    if (req.body?.token) {
        await User.updateOne({ _id: req.userId }, { $pull: { pushTokens: { token: req.body.token } } });
    }
    return res.status(200).json({ success: true });
});

module.exports = { register, login, me, updateMe, changePassword, registerPushToken, removePushToken };
