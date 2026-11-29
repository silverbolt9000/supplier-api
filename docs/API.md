# DigiAgroNext API — referência rápida

Base: `http://<host>:5000/api` · Formato de resposta: `{ success, data, meta? }` em sucesso, `{ success: false, message }` em erro.
Autenticação: `Authorization: Bearer <token>` em **todas** as rotas, exceto `/health`, `/api/auth/register`, `/api/auth/login` e o envio de telemetria por dispositivo (`x-device-key`).

Papéis (`role`): `producer` (padrão — compra insumos e vende a produção), `supplier` (loja de insumos), `buyer` (comprador da produção), `admin` (definido pelo script `npm run migrate:owners -- email --admin`).

## Auth
| Método | Rota | Corpo / observação |
|---|---|---|
| POST | `/auth/register` | `{ name, email, password, phone?, role? (producer\|supplier\|buyer) }` → `{ token, user }` |
| POST | `/auth/login` | `{ email, password }` → `{ token, user }` |
| GET | `/auth/me` | usuário logado |
| PUT | `/auth/me` | `{ name?, phone? }` |
| PUT | `/auth/password` | `{ currentPassword, newPassword }` |

## Fazendas (do usuário logado)
| GET | `/farms` | lista |
| POST | `/farms` | `{ farmName, cpf?, cnpj?, ownerName?, phone?, email?, address{cep,street,number,city,state}, location{lat,lon}, totalArea?, mainCrops[] }` |
| GET/PUT/DELETE | `/farms/:id` | DELETE é lógico |
| GET/PUT | `/farm` | compatibilidade: primeira fazenda do usuário |

## Vendedores (fornecedores de insumos e bancas de produtores)
| GET | `/suppliers?q=&productType=&sellerType=supplier\|producer&mine=true&page=&limit=` | paginado (`meta`) |
| GET | `/suppliers/:id` · `/suppliers/:id/products` | |
| POST | `/suppliers` | Loja de insumos: `{ supplierName, supplierCNPJ, supplierPhone, supplierEmail, ... }`. Banca do produtor: `{ sellerType: 'producer', farmId }` (dados vêm da fazenda; aceita CPF; se já existir, devolve a existente). Quem cria vira responsável |
| PUT | `/suppliers/:id` | responsável ou admin |

## Produtos e anúncios de produção
`listingType`: `input` (insumo; categorias DEFENSIVO, FERTILIZANTE, SEMENTE, MAQUINÁRIO, OUTROS) ou `produce` (produção; GRAOS, HORTIFRUTI, FRUTAS, PROTEINA_ANIMAL, LATICINIOS, PRODUCAO_OUTROS). Definido pelo tipo do vendedor.

| GET | `/products?q=&listingType=&productType=&supplierId=&farmId=&state=RS&minPrice=&maxPrice=&sort=price\|-price&page=&limit=` | |
| GET | `/products/mine?listingType=` | meus produtos/anúncios, inclusive pausados |
| GET | `/products/:id` | |
| POST | `/products` | campos-base + qualquer campo extra vai para `details`. Produção: `unit` (ex. 'saca 60kg'), `harvest`, `minOrderQuantity`, `priceNegotiable`, `availableFrom`; `farmId` = fazenda da banca |
| PUT/DELETE | `/products/:id` | responsável pelo vendedor ou admin; DELETE pausa o anúncio (`active:false`), PUT `{active:true}` reativa |

## Pedidos
| POST | `/orders` | `{ items:[{productId, quantity (aceita fração), proposedUnitPrice? (só em anúncio negociável)}], farmId? \| deliveryAddress?, paymentMethod (pix\|boleto\|credit_card\|on_delivery\|to_agree), shippingMethod (normal\|express\|pickup), notes?, clientRequestId? }` → **um pedido por vendedor** (`orderType` input/produce, `hasProposal`); respeita `minOrderQuantity`; não permite comprar o próprio anúncio; baixa estoque; `clientRequestId` evita duplicidade. Confirmar um pedido com proposta = aceitar a proposta |
| GET | `/orders` ou `/orders/me?status=&orderType=` | pedidos que fiz |
| GET | `/orders/received?status=` | pedidos recebidos pelas minhas lojas/bancas |
| GET | `/orders/:id` | comprador, fornecedor ou admin |
| PATCH | `/orders/:id/status` | `{ status, note? }` fluxo: pending → confirmed → preparing → shipped → delivered; cancelado até "preparing" (comprador só cancela em "pending"); cancelar devolve o estoque |
| PATCH | `/orders/:id/payment` | `{ paymentStatus: pending\|paid\|refunded }` (fornecedor) |

## IoT
| GET | `/devices?farmId=` | meus dispositivos |
| POST | `/devices` | `{ deviceId, name, type (solo\|clima\|irrigação\|colheita), farmId?, location? }` → devolve `apiKey` **uma vez** |
| GET/PUT | `/devices/:deviceId` | |
| POST | `/devices/:deviceId/api-key` | gera nova chave |
| POST | `/devices/:deviceId/telemetry` | header `x-device-key` (dispositivo) ou JWT do dono; corpo livre (`temperatura`, `umidade`...) |
| GET | `/devices/:deviceId/telemetry/latest` | |
| GET | `/devices/:deviceId/telemetry?from=&to=&limit=` | histórico (padrão: 7 dias) |
| GET | `/alerts` · `/alerts/active` · `/alerts/resolved` · `/alerts/active/count` | só do usuário |
| PATCH | `/alerts/:id/resolve` | |

## PlantGuard AI
| POST | `/analysis/analyze/:plantType` | multipart `image` (+ `farmId`, `lat`, `lon` opcionais) — recomendado |
| POST | `/analysis/analyze` | testa todos os modelos (menos confiável) |
| GET | `/analysis/plants` · `/analysis/status` · `/analysis/history` | |

## Rastreabilidade
| GET | `/trace` · `/trace/:productId` · `/listoftraces` | |
| POST | `/trace` | `responsible` padrão = usuário logado |
| PUT | `/trace/:id` | |

## Clima
| GET | `/weather?city_name=` ou `?lat=&lon=` | proxy da HG Brasil (`HG_WEATHER_KEY` no .env), cache de 10 min |
