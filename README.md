# 📡 Agro Supplier API

API REST desenvolvida em **Node.js + Express**, utilizando **MongoDB (Mongoose)**, focada no ecossistema agrícola.  
Ela centraliza dados de fornecedores, fazendas, sensores IoT, telemetria, alertas e reconhecimento de pragas por imagem, servindo como backend para aplicações mobile e web no setor agro.

---

## 🌱 Principais Funcionalidades

### 🚜 Gestão de Fornecedores
- Cadastro de fornecedores
- Listagem geral
- Consulta por ID
- Atualização de dados

---

### 🌾 Cadastro de Fazenda
- Cadastro de informações da fazenda
- Associação com sensores, dispositivos e alertas
- Base para análises e monitoramento agrícola

---

### 📍 Sensores / Dispositivos IoT
- Cadastro de sensores e dispositivos
- Consulta de dispositivos cadastrados
- Associação com fazendas
- Preparado para integração com hardware de campo

---

### 📊 Telemetria
- Registro contínuo de dados de sensores
- Consulta da telemetria mais recente
- Histórico de dados ambientais (ex: temperatura, umidade, etc.)

---

### 🐛 Reconhecimento de Pragas por Foto
- Criação de **datasets**
- Upload de imagens
- Classificação de pragas via reconhecimento por imagem
- Base para uso de modelos de Machine Learning / IA

---

### ⚠️ Alertas
- Geração de alertas automáticos via backend
- Consulta de alertas ativos
- Integração com app mobile para notificações em tempo real

---

## 🧠 Tecnologias Utilizadas

- **Node.js**
- **Express**
- **MongoDB**
- **Mongoose**
- **REST API**
- Upload de imagens (`multipart/form-data`)
- Estrutura modular (controllers, routes, models)

---

## 🚀 Endpoints Principais

### 🔹 Fornecedores (Suppliers)

| Método | Rota | Descrição |
|------|------|-----------|
| GET | `/api/suppliers` | Lista todos os fornecedores |
| GET | `/api/suppliers/:id` | Busca fornecedor por ID |
| POST | `/api/suppliers` | Cadastra novo fornecedor |
| PUT | `/api/suppliers/:id` | Atualiza fornecedor |

---

### 🔹 Fazenda

| Método | Rota | Descrição |
|------|------|-----------|
| GET | `/api/farm` | Retorna dados da fazenda |
| POST | `/api/farm` | Cadastra fazenda |
| PUT | `/api/farm/:id` | Atualiza dados da fazenda |

---

### 🔹 Sensores / Dispositivos

| Método | Rota | Descrição |
|------|------|-----------|
| GET | `/api/devices` | Lista dispositivos |
| POST | `/api/devices` | Cadastra novo dispositivo |
| GET | `/api/devices/:deviceId/telemetry/latest` | Última telemetria |
| POST | `/api/devices/:deviceId/telemetry` | Envia telemetria |

---

### 🔹 Telemetria

| Método | Rota | Descrição |
|------|------|-----------|
| POST | `/api/telemetry` | Envia dados de sensores |
| GET | `/api/telemetry/latest` | Retorna dados mais recentes |

---

### 🔹 Reconhecimento de Pragas

| Método | Rota | Descrição |
|------|------|-----------|
| POST | `/api/pests/recognize` | Upload de imagem para classificação |
| POST | `/api/pests/dataset` | Criação de dataset |

> As imagens devem ser enviadas via `multipart/form-data`.

---

### 🔹 Alertas

| Método | Rota | Descrição |
|------|------|-----------|
| GET | `/api/alerts` | Lista todos os alertas |
| GET | `/api/alerts?status=active` | Lista alertas ativos |
| PATCH | `/api/alerts/:id/resolve` | Marca alerta como resolvido |

---

## 🧩 Como Executar Localmente

### 1️⃣ Clonar o repositório
```bash
git clone https://github.com/silverbolt9000/supplier-api.git
cd supplier-api
### 2️⃣ Instalar as dependências
```bash
npm install



### 3️⃣ Criar arquivo .env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/agro

### 4️⃣ Executar o projeto
npm start

### 📂 Estrutura do Projeto
├── controllers/     # Lógica de negócio
├── models/          # Schemas Mongoose
├── routes/          # Rotas da API
├── middlewares/     # Middlewares globais
├── uploads/         # Imagens e arquivos
├── server.js        # Inicialização da API
└── README.md        # Documentação


### 🧪 Testes

Utilize Postman ou Insomnia

Para upload de imagens, usar multipart/form-data

As respostas seguem padrão JSON


