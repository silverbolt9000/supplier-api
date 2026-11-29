/*
 * Migração única para os dados criados antes de existir "dono" (ownerId).
 *
 * Uso:  node scripts/assign-orphans.js seu@email.com [--admin]
 *
 *  - atribui ao usuário as fazendas, dispositivos, alertas e fornecedores sem ownerId;
 *  - gera apiKey para dispositivos que não têm (imprime na tela);
 *  - remove o índice único antigo de CNPJ das fazendas (cnpj_1), que impedia
 *    fazendas sem CNPJ;
 *  - com --admin, promove o usuário a administrador.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Farm = require('../models/IFarm');
const Supplier = require('../models/Supplier');
const Alert = require('../models/Alert');
const Device = require('../models/IoTModels/device.model');

const run = async () => {
    const [email, flag] = process.argv.slice(2);
    if (!email) {
        console.log('Uso: node scripts/assign-orphans.js seu@email.com [--admin]');
        process.exit(1);
    }

    await mongoose.connect(process.env.MONGO_URI);
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) throw new Error(`Usuário ${email} não encontrado. Cadastre-se no app primeiro.`);

    if (flag === '--admin') {
        user.role = 'admin';
        await user.save();
        console.log(`${email} agora é admin.`);
    }

    const orphan = { $or: [{ ownerId: { $exists: false } }, { ownerId: null }] };
    for (const [name, Model] of [['fazendas', Farm], ['fornecedores', Supplier], ['dispositivos', Device], ['alertas', Alert]]) {
        const r = await Model.updateMany(orphan, { $set: { ownerId: user._id } });
        console.log(`${name}: ${r.modifiedCount} atribuídos`);
    }
    await Farm.updateMany({ deletedAt: { $exists: false } }, { $set: { deletedAt: null } });

    const noKey = await Device.find({ $or: [{ apiKey: { $exists: false } }, { apiKey: null }] }).select('+apiKey');
    for (const device of noKey) {
        device.apiKey = Device.generateApiKey();
        await device.save();
        console.log(`apiKey do dispositivo ${device.deviceId}: ${device.apiKey}`);
    }

    try {
        await Farm.collection.dropIndex('cnpj_1');
        console.log('Índice único cnpj_1 removido de farms.');
    } catch (e) {
        if (e.codeName !== 'IndexNotFound' && e.code !== 27) throw e;
    }

    await mongoose.disconnect();
    console.log('Concluído.');
};

run().catch((e) => {
    console.error(e.message);
    process.exit(1);
});
