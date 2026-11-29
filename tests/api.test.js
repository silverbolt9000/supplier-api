/*
 * Teste de integração do fluxo principal da API.
 *
 * Roda contra um MongoDB de TESTE (o banco é apagado no fim!):
 *   MONGO_URI_TEST="mongodb://localhost:27017/digiagronext_test" npm test
 *
 * Sem MONGO_URI_TEST os testes são ignorados.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

const URI = process.env.MONGO_URI_TEST;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'segredo-de-teste';

if (!URI) {
    test('integração (defina MONGO_URI_TEST para rodar)', { skip: true }, () => {});
} else {
    const mongoose = require('mongoose');
    const request = require('supertest');
    const app = require('../app');

    const api = () => request(app);
    const ctx = {};

    const register = async (name, role) => {
        const res = await api().post('/api/auth/register')
            .send({ name, email: `${name}-${Date.now()}@teste.com`, password: '123456', role });
        assert.equal(res.status, 201, JSON.stringify(res.body));
        return { token: `Bearer ${res.body.token}`, user: res.body.user };
    };

    before(async () => {
        await mongoose.connect(URI);
        await mongoose.connection.dropDatabase();
        ctx.producer = await register('produtor', 'producer');
        ctx.supplierUser = await register('fornecedor', 'supplier');
        ctx.other = await register('outro', 'producer');
        ctx.buyer = await register('comprador', 'buyer');
    });

    after(async () => {
        await mongoose.connection.dropDatabase();
        await mongoose.disconnect();
    });

    test('rotas exigem login', async () => {
        assert.equal((await api().get('/api/products')).status, 401);
        assert.equal((await api().get('/api/farms')).status, 401);
    });

    test('fazenda pertence ao usuário', async () => {
        const res = await api().post('/api/farms').set('Authorization', ctx.producer.token)
            .send({ farmName: 'Fazenda Boa Vista', cpf: '123.456.789-00', phone: '(54) 98888-7777', mainCrops: ['soja'],
                address: { street: 'Linha 3', number: 's/n', city: 'Passo Fundo', state: 'RS', cep: '99000-000' } });
        assert.equal(res.status, 201, JSON.stringify(res.body));
        assert.equal(res.body.data.cpf, '12345678900');
        ctx.farmId = res.body.data._id;

        const mine = await api().get('/api/farm').set('Authorization', ctx.producer.token);
        assert.equal(mine.body.data._id, ctx.farmId);

        const other = await api().get(`/api/farms/${ctx.farmId}`).set('Authorization', ctx.other.token);
        assert.equal(other.status, 404);
        const otherFirst = await api().get('/api/farm').set('Authorization', ctx.other.token);
        assert.equal(otherFirst.status, 404);
    });

    test('fornecedor e produto (CNPJ formatado aceito)', async () => {
        const s = await api().post('/api/suppliers').set('Authorization', ctx.supplierUser.token)
            .send({ supplierName: 'Agro Insumos Sul', supplierCNPJ: '12.345.678/0001-90',
                supplierPhone: '(54) 99999-0000', supplierEmail: 'contato@agro.com', supplierWhatsApp: '(54) 99999-0000' });
        assert.equal(s.status, 201, JSON.stringify(s.body));
        assert.equal(s.body.data.supplierCNPJ, '12345678000190');
        assert.equal(s.body.data.supplierWhatsApp, '54999990000');
        ctx.supplierId = s.body.data._id;

        const upd = await api().put(`/api/suppliers/${ctx.supplierId}`).set('Authorization', ctx.supplierUser.token)
            .send({ supplierAddress: 'Rua A, 10' });
        assert.equal(upd.status, 200);
        const forbidden = await api().put(`/api/suppliers/${ctx.supplierId}`).set('Authorization', ctx.producer.token)
            .send({ supplierAddress: 'x' });
        assert.equal(forbidden.status, 403);

        const p = await api().post('/api/products').set('Authorization', ctx.supplierUser.token)
            .send({ productName: 'Fungicida X', productType: 'DEFENSIVO', productManufacturer: 'Fabricante',
                productDescription: 'Fungicida para ferrugem asiática', productPrice: 150.5, productQuantity: 10,
                supplierId: ctx.supplierId, activeIngredient: 'azoxistrobina' });
        assert.equal(p.status, 201, JSON.stringify(p.body));
        assert.equal(p.body.data.details.activeIngredient, 'azoxistrobina');
        ctx.productId = p.body.data._id;

        const list = await api().get('/api/products?q=ferrugem').set('Authorization', ctx.producer.token);
        assert.equal(list.body.data.length, 1);
        assert.equal(list.body.meta.total, 1);
    });

    test('pedido: cria, baixa estoque, fornecedor confirma, comprador não cancela depois', async () => {
        const body = { items: [{ productId: ctx.productId, quantity: 4 }], farmId: ctx.farmId,
            paymentMethod: 'pix', clientRequestId: 'req-1' };
        const res = await api().post('/api/orders').set('Authorization', ctx.producer.token).send(body);
        assert.equal(res.status, 201, JSON.stringify(res.body));
        const order = res.body.data[0];
        assert.equal(order.total, 602);
        assert.equal(order.deliveryAddress.city, 'Passo Fundo');

        // reenvio com o mesmo clientRequestId não duplica
        const again = await api().post('/api/orders').set('Authorization', ctx.producer.token).send(body);
        assert.equal(again.status, 200);
        assert.equal(again.body.data[0]._id, order._id);

        const prod = await api().get(`/api/products/${ctx.productId}`).set('Authorization', ctx.producer.token);
        assert.equal(prod.body.data.productQuantity, 6);

        const tooMuch = await api().post('/api/orders').set('Authorization', ctx.producer.token)
            .send({ items: [{ productId: ctx.productId, quantity: 7 }], shippingMethod: 'pickup' });
        assert.equal(tooMuch.status, 409);

        const received = await api().get('/api/orders/received').set('Authorization', ctx.supplierUser.token);
        assert.equal(received.body.data.length, 1);

        const hidden = await api().get(`/api/orders/${order._id}`).set('Authorization', ctx.other.token);
        assert.equal(hidden.status, 404);

        const confirm = await api().patch(`/api/orders/${order._id}/status`).set('Authorization', ctx.supplierUser.token)
            .send({ status: 'confirmed' });
        assert.equal(confirm.status, 200);

        const cancel = await api().patch(`/api/orders/${order._id}/status`).set('Authorization', ctx.producer.token)
            .send({ status: 'cancelled' });
        assert.equal(cancel.status, 403);

        const supplierCancel = await api().patch(`/api/orders/${order._id}/status`).set('Authorization', ctx.supplierUser.token)
            .send({ status: 'cancelled', note: 'sem frete' });
        assert.equal(supplierCancel.status, 200);
        const prod2 = await api().get(`/api/products/${ctx.productId}`).set('Authorization', ctx.producer.token);
        assert.equal(prod2.body.data.productQuantity, 10);

        const mine = await api().get('/api/orders/me').set('Authorization', ctx.producer.token);
        assert.equal(mine.body.data[0].status, 'cancelled');
    });

    test('IoT: dispositivo envia telemetria com chave e gera alerta do dono', async () => {
        const d = await api().post('/api/devices').set('Authorization', ctx.producer.token)
            .send({ deviceId: 'est-01', name: 'Estação 1', type: 'clima', farmId: ctx.farmId });
        assert.equal(d.status, 201, JSON.stringify(d.body));
        const { apiKey } = d.body.data;
        assert.ok(apiKey);

        const bad = await api().post('/api/devices/est-01/telemetry').set('x-device-key', 'errada').send({ temperatura: 35 });
        assert.equal(bad.status, 401);

        const t = await api().post('/api/devices/est-01/telemetry').set('x-device-key', apiKey)
            .send({ temperatura: 35, umidade: 30 });
        assert.equal(t.status, 201, JSON.stringify(t.body));
        assert.equal(t.body.data.alertsCreated, 2);

        const latest = await api().get('/api/devices/est-01/telemetry/latest').set('Authorization', ctx.producer.token);
        assert.equal(latest.status, 200);
        assert.equal(latest.body.data.payload.temperatura, 35);

        const count = await api().get('/api/alerts/active/count').set('Authorization', ctx.producer.token);
        assert.equal(count.body.data, 2);
        const otherCount = await api().get('/api/alerts/active/count').set('Authorization', ctx.other.token);
        assert.equal(otherCount.body.data, 0);
        const otherLatest = await api().get('/api/devices/est-01/telemetry/latest').set('Authorization', ctx.other.token);
        assert.equal(otherLatest.status, 404);
    });

    test('produtor anuncia a safra e comprador faz proposta', async () => {
        const store = await api().post('/api/suppliers').set('Authorization', ctx.producer.token)
            .send({ sellerType: 'producer', farmId: ctx.farmId });
        assert.equal(store.status, 201, JSON.stringify(store.body));
        assert.equal(store.body.data.sellerType, 'producer');
        assert.equal(store.body.data.supplierCNPJ, '12345678900');
        const storeId = store.body.data._id;

        const again = await api().post('/api/suppliers').set('Authorization', ctx.producer.token)
            .send({ sellerType: 'producer', farmId: ctx.farmId });
        assert.equal(again.status, 200);
        assert.equal(again.body.data._id, storeId);

        const wrongType = await api().post('/api/products').set('Authorization', ctx.producer.token)
            .send({ productName: 'Soja', productType: 'DEFENSIVO', productDescription: 'Soja em grão',
                productPrice: 130, productQuantity: 1000, supplierId: storeId });
        assert.equal(wrongType.status, 400);

        const listing = await api().post('/api/products').set('Authorization', ctx.producer.token)
            .send({ productName: 'Soja em grão', productType: 'GRAOS', productDescription: 'Soja safra 25/26, umidade 13%',
                productPrice: 130, productQuantity: 1000, unit: 'saca 60kg', harvest: '2025/26',
                minOrderQuantity: 100, priceNegotiable: true, supplierId: storeId });
        assert.equal(listing.status, 201, JSON.stringify(listing.body));
        assert.equal(listing.body.data.listingType, 'produce');
        assert.equal(listing.body.data.farmId, ctx.farmId);
        const listingId = listing.body.data._id;

        const market = await api().get('/api/products?listingType=produce&state=RS').set('Authorization', ctx.buyer.token);
        assert.equal(market.body.data.length, 1);
        assert.equal(market.body.data[0].farmId.address.city, 'Passo Fundo');
        const inputs = await api().get('/api/products?listingType=input').set('Authorization', ctx.buyer.token);
        assert.ok(inputs.body.data.every((p) => p.listingType !== 'produce'));

        const own = await api().post('/api/orders').set('Authorization', ctx.producer.token)
            .send({ items: [{ productId: listingId, quantity: 100 }], shippingMethod: 'pickup' });
        assert.equal(own.status, 400);

        const belowMin = await api().post('/api/orders').set('Authorization', ctx.buyer.token)
            .send({ items: [{ productId: listingId, quantity: 50 }], shippingMethod: 'pickup' });
        assert.equal(belowMin.status, 400);

        const order = await api().post('/api/orders').set('Authorization', ctx.buyer.token)
            .send({ items: [{ productId: listingId, quantity: 200, proposedUnitPrice: 125 }],
                shippingMethod: 'normal', deliveryAddress: { street: 'Armazém 3', city: 'Carazinho', state: 'RS' } });
        assert.equal(order.status, 201, JSON.stringify(order.body));
        const o = order.body.data[0];
        assert.equal(o.orderType, 'produce');
        assert.equal(o.hasProposal, true);
        assert.equal(o.items[0].listedUnitPrice, 130);
        assert.equal(o.total, 25000);

        const received = await api().get('/api/orders/received').set('Authorization', ctx.producer.token);
        assert.ok(received.body.data.some((x) => x._id === o._id));

        const confirm = await api().patch(`/api/orders/${o._id}/status`).set('Authorization', ctx.producer.token)
            .send({ status: 'confirmed' });
        assert.equal(confirm.status, 200);
        assert.match(confirm.body.data.statusHistory.at(-1).note, /Proposta/);

        const mine = await api().get('/api/products/mine').set('Authorization', ctx.producer.token);
        assert.equal(mine.body.data[0].productQuantity, 800);
    });

    test('notificações: vendedor recebe proposta, comprador recebe confirmação', async () => {
        const seller = await api().get('/api/notifications').set('Authorization', ctx.producer.token);
        assert.ok(seller.body.data.some((n) => n.type === 'order_proposal'), JSON.stringify(seller.body));
        const buyer = await api().get('/api/notifications?unread=true').set('Authorization', ctx.buyer.token);
        assert.ok(buyer.body.data.some((n) => n.type === 'order_status' && /aceita/.test(n.message)));
        const count = await api().get('/api/notifications/unread-count').set('Authorization', ctx.buyer.token);
        assert.ok(count.body.data >= 1);
        await api().patch('/api/notifications/read-all').set('Authorization', ctx.buyer.token);
        const after = await api().get('/api/notifications/unread-count').set('Authorization', ctx.buyer.token);
        assert.equal(after.body.data, 0);
        const iot = await api().get('/api/notifications').set('Authorization', ctx.producer.token);
        assert.ok(iot.body.data.some((n) => n.type === 'iot_alert'));
    });

    test('alerta não se repete enquanto estiver aberto', async () => {
        const d = await api().get('/api/devices/est-01').set('Authorization', ctx.producer.token);
        assert.equal(d.status, 200);
        const key = (await api().post('/api/devices/est-01/api-key').set('Authorization', ctx.producer.token)).body.data.apiKey;
        const t = await api().post('/api/devices/est-01/telemetry').set('x-device-key', key).send({ temperatura: 36, umidade: 20 });
        assert.equal(t.body.data.alertsCreated, 0);
    });

    test('rastreabilidade por lote com QR e página pública', async () => {
        const lot = await api().post('/api/lots').set('Authorization', ctx.producer.token)
            .send({ farmId: ctx.farmId, crop: 'Soja', harvest: '2025/26', field: 'Talhão 3', quantity: 1000, unit: 'saca 60kg' });
        assert.equal(lot.status, 201, JSON.stringify(lot.body));
        const { _id: lotId, code } = lot.body.data;
        assert.match(code, /^L\d{2}-[A-Z2-9]{6}$/);

        for (const step of [
            { type: 'planting', stage: 'Plantio', inputs: [{ name: 'Semente soja', quantity: 60, unit: 'kg/ha' }] },
            { type: 'spraying', stage: 'Fungicida para ferrugem' },
            { type: 'harvesting', stage: 'Colheita' },
        ]) {
            const r = await api().post(`/api/lots/${lotId}/steps`).set('Authorization', ctx.producer.token).send(step);
            assert.equal(r.status, 201, JSON.stringify(r.body));
        }

        const mine = await api().get(`/api/lots/${lotId}`).set('Authorization', ctx.producer.token);
        assert.equal(mine.body.data.steps.length, 3);
        assert.equal(mine.body.data.integrity, true);
        assert.equal(mine.body.data.status, 'harvested');

        const other = await api().get(`/api/lots/${lotId}`).set('Authorization', ctx.other.token);
        assert.equal(other.status, 404);

        const pub = await api().get(`/api/public/lots/${code}`); // sem login
        assert.equal(pub.status, 200);
        assert.equal(pub.body.data.farm.city, 'Passo Fundo');
        assert.equal(pub.body.data.integrity, true);

        const page = await api().get(`/rastreio/${code}`);
        assert.equal(page.status, 200);
        assert.match(page.text, /Fungicida para ferrugem/);

        const qr = await api().get(`/api/public/lots/${code}/qr.png`);
        assert.equal(qr.status, 200);
        assert.equal(qr.headers['content-type'], 'image/png');

        // adulteração direta no banco é detectada
        const TraceStep = require('../models/TraceStep');
        await TraceStep.updateOne({ lotId, type: 'spraying' }, { stage: 'Nada aplicado' });
        const tampered = await api().get(`/api/public/lots/${code}`);
        assert.equal(tampered.body.data.integrity, false);
    });

    test('push: token do aparelho fica com o último usuário logado', async () => {
        const r1 = await api().post('/api/auth/push-token').set('Authorization', ctx.producer.token).send({ token: 'tok-aparelho-1', platform: 'android' });
        assert.equal(r1.status, 200);
        await api().post('/api/auth/push-token').set('Authorization', ctx.buyer.token).send({ token: 'tok-aparelho-1', platform: 'android' });
        const User = require('../models/User');
        const producer = await User.findById(ctx.producer.user.id);
        const buyer = await User.findById(ctx.buyer.user.id);
        assert.equal(producer.pushTokens.length, 0);
        assert.equal(buyer.pushTokens.length, 1);
        await api().delete('/api/auth/push-token').set('Authorization', ctx.buyer.token).send({ token: 'tok-aparelho-1' });
        assert.equal((await User.findById(ctx.buyer.user.id)).pushTokens.length, 0);
    });
}
