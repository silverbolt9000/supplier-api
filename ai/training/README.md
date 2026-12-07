# PlantGuard v2: como treinar e colocar o modelo no ar

## Por que um modelo novo

A pasta `datasets/plantvillage` é a versão "aumentada" do PlantVillage. Cada folha aparece várias vezes (girada, espelhada), e as mesmas folhas estão no treino, na validação e no teste. Na maçã com sarna, por exemplo, eram 2.016 imagens, mas só 630 folhas diferentes, e todas as folhas do teste também estavam no treino. Por isso a acurácia medida era otimista.

O v2 corrige isso:

- **Base limpa:** 1 imagem por folha, e a divisão treino/validação/teste é feita por folha (70/15/15). O teste mede o desempenho em folhas que o modelo nunca viu.
- **Modelo:** um só para todas as culturas, MobileNetV2 pré-treinado. Tem uns 5 MB, contra 92 MB dos 4 modelos antigos.
- **Diagnóstico:**
  - o modelo identifica a cultura pela foto;
  - avisa quando a confiança é baixa;
  - avisa quando a foto parece ser de outra cultura que a selecionada;
  - mostra o nome da doença em português.

## Base limpa (já gerada)

`datasets/clean/`: 39.881 imagens, 34 classes, 11 culturas.

Classes com poucas amostras: batata saudável (152), cedro-maçã (275), pêssego saudável (360), uva saudável (423) e milho cercospora (513). Mais fotos dessas classes melhoram o modelo.

Para refazer ou acrescentar fotos:

```powershell
cd D:\projetos-apps\supplier-api
python ai/training/prepare_dataset.py              # processa o que for novo
python ai/training/prepare_dataset.py --dedupe     # remove imagens repetidas (soja/algodão)
```

Para incluir novas fotos, crie a pasta `datasets/plantvillage/<Cultura>/<Doença>/` (ex.: `Soybean/Asian Rust/`, `Wheat/Leaf Rust/`) e rode os dois comandos.

## Treino no Google Colab (grátis, com GPU)

1. Gere o zip no PowerShell:

   ```powershell
   cd D:\projetos-apps\supplier-api\datasets\clean
   tar -a -c -f ..\plantguard_dataset.zip manifest.csv images
   ```

2. No Google Drive, crie a pasta `plantguard` e envie `datasets\plantguard_dataset.zip` para ela (cerca de 940 MB).
3. Abra `ai/training/PlantGuard_Colab.ipynb` no Colab (colab.research.google.com → Upload).
4. Escolha **Ambiente de execução → Alterar tipo → GPU T4** e depois **Executar tudo**. Autorize o acesso ao Drive quando pedir.
5. O treino leva de 30 a 60 minutos. A última célula mostra a acurácia no teste e as classes mais fracas.
6. No fim, dois arquivos aparecem em `plantguard` no Drive:
   - `plantguard-v2.zip`: o modelo para o backend;
   - `plantguard-v2-savedmodel.zip`: backup no formato TensorFlow.

## Colocar no backend

1. Baixe `plantguard-v2.zip` e extraia em `D:\projetos-apps\supplier-api\ai\models\plantguard-v2\`. A pasta deve conter `model.json`, `group1-shard*.bin` e `metadata.json`.
2. Reinicie o backend. O log deve mostrar `🌱 PlantGuard v2 carregado ...`.
3. Confira em `GET /api/analysis/status`: a resposta traz a versão, as culturas e a acurácia do teste.

A pasta `ai/models` não vai para o Git. Se o modelo v2 não existir, o backend usa os modelos antigos automaticamente.

Variáveis opcionais no `.env`:

- `PLANTGUARD_MIN_CONFIDENCE`: padrão 0.6. Abaixo desse valor, o app pede outra foto.
- `PLANTGUARD_VERSION=1`: força os modelos antigos.

## Próximas fontes de dados (soja e trigo)

| Cultura | Base | O que traz | Observação |
|---|---|---|---|
| Soja | [ASDID, Auburn (Zenodo)](https://zenodo.org/records/7304859) | Ferrugem, cercospora, mancha-alvo, olho-de-rã, míldio, crestamento bacteriano, saudável | 43 GB; baixar só `soybean_rust.zip`, `target_spot.zip` e `frogeye.zip` |
| Soja | [Multi-Class Soybean (Mendeley)](https://data.mendeley.com/datasets/6fhphxg297) | Ferrugem, cercospora, crestamento, SDS, saudável | Fotos de campo |
| Várias | [Digipathos, Embrapa](https://www.digipathos-rep.cnptia.embrapa.br/) | Doenças de culturas brasileiras (soja, milho, trigo, feijão...) | Poucas imagens por doença; útil para validar com casos do Brasil |
| Trigo | [Wheat disease, John Innes (Zenodo)](https://zenodo.org/records/7573133) | Ferrugem-amarela, ferrugem-marrom, septoria, oídio, saudável | Amostra pública de 999 imagens |
| Trigo | [Wheat Plant Diseases (Zenodo)](https://zenodo.org/record/15056570) | 14 mil imagens, várias doenças e pragas | Conferir a licença antes de usar |

Antes de usar qualquer base, confira a licença (uso comercial).
