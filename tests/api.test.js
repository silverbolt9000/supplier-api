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
            .send({ farmName: 'Fazenda Boa Vista', cpf: '123.456.789-00', mainCrops: ['soja'],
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
}
