// Notificações push via Firebase Cloud Messaging (FCM).
// Fica desligado (sem erro) enquanto não houver credencial: defina no .env
//   FIREBASE_SERVICE_ACCOUNT_PATH=./secrets/firebase-service-account.json
// (Console do Firebase > Configurações do projeto > Contas de serviço > Gerar nova chave privada)
const fs = require('fs');
const path = require('path');
const User = require('../models/User');

let messaging = null;
let initTried = false;

function getMessaging() {
    if (initTried) return messaging;
    initTried = true;

    const credPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    if (!credPath) {
        console.log('[push] desativado: FIREBASE_SERVICE_ACCOUNT_PATH não definido.');
        return null;
    }
    const abs = path.resolve(credPath);
    if (!fs.existsSync(abs)) {
        console.error(`[push] desativado: arquivo de credencial não encontrado em ${abs}`);
        return null;
    }
    try {
        // eslint-disable-next-line global-require
        const admin = require('firebase-admin');
        const serviceAccount = JSON.parse(fs.readFileSync(abs, 'utf8'));
        const app = admin.apps.length ? admin.app() : admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
        messaging = admin.messaging(app);
        console.log(`[push] ativo (projeto ${serviceAccount.project_id}).`);
    } catch (error) {
        console.error('[push] falha ao iniciar firebase-admin (rodou "npm install"?):', error.message);
        messaging = null;
    }
    return messaging;
}

const INVALID_TOKEN_CODES = new Set([
    'messaging/registration-token-not-registered',
    'messaging/invalid-registration-token',
    'messaging/invalid-argument',
]);

/**
 * Envia push para todos os aparelhos do usuário. Nunca lança erro.
 * data: valores string (ex.: { kind: 'order', id: '...' }) usados pelo app para abrir a tela certa.
 */
async function sendToUser(userId, { title, body, data = {} }) {
    const fcm = getMessaging();
    if (!fcm || !userId) return { sent: 0 };

    const user = await User.findById(userId).select('pushTokens');
    const tokens = (user?.pushTokens || []).map((t) => t.token);
    if (!tokens.length) return { sent: 0 };

    const stringData = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)]));

    try {
        const res = await fcm.sendEachForMulticast({
            tokens,
            notification: { title, body },
            data: stringData,
            android: { priority: 'high', notification: { channelId: 'default', sound: 'default' } },
            apns: { payload: { aps: { sound: 'default' } } },
        });
        const invalid = res.responses
            .map((r, i) => (!r.success && INVALID_TOKEN_CODES.has(r.error?.code) ? tokens[i] : null))
            .filter(Boolean);
        if (invalid.length) {
            await User.updateOne({ _id: userId }, { $pull: { pushTokens: { token: { $in: invalid } } } });
        }
        return { sent: res.successCount, removed: invalid.length };
    } catch (error) {
        console.error('[push] falha no envio:', error.message);
        return { sent: 0 };
    }
}

module.exports = { sendToUser };
