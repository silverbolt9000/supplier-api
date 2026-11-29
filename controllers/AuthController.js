const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const generateToken = (userId) => {
    return jwt.sign(
        { userId },
        process.env.JWT_SECRET,
        {
            expiresIn: '7d',
        }
    );
};

const register = async (req, res) => {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
        return res.status(400).json({
            message: 'Nome, email e senha são obrigatórios.',
        });
    }

    if (password.length < 6) {
        return res.status(400).json({
            message: 'A senha deve possuir pelo menos 6 caracteres.',
        });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
        email: normalizedEmail,
    });

    if (existingUser) {
        return res.status(409).json({
            message: 'Este email já está cadastrado.',
        });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
    });

    const token = generateToken(user._id.toString());

    return res.status(201).json({
        token,
        user: {
            id: user._id,
            name: user.name,
            email: user.email,
        },
    });
};

const login = async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            message: 'Email e senha são obrigatórios.',
        });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = await User.findOne({
        email: normalizedEmail,
    });

    if (!user) {
        return res.status(401).json({
            message: 'Email ou senha inválidos.',
        });
    }

    const passwordMatches = await bcrypt.compare(
        password,
        user.password
    );

    if (!passwordMatches) {
        return res.status(401).json({
            message: 'Email ou senha inválidos.',
        });
    }

    const token = generateToken(user._id.toString());

    return res.status(200).json({
        token,
        user: {
            id: user._id,
            name: user.name,
            email: user.email,
        },
    });
};

const me = async (req, res) => {
    const user = await User.findById(req.userId).select('-password');

    if (!user) {
        return res.status(404).json({
            message: 'Usuário não encontrado.',
        });
    }

    return res.status(200).json({
        user,
    });
};

module.exports = {
    register,
    login,
    me,
};