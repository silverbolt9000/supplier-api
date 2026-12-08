"""
Treina o modelo único do PlantGuard (v2) a partir da base limpa gerada por prepare_dataset.py.

- Transfer learning com MobileNetV2 (ImageNet), uma rede só para todas as culturas,
  com rótulos no formato "cultura__doenca".
- Split por folha (vem do manifest.csv), então as métricas de teste são honestas.
- Augmentation no treino (giro, espelho, zoom, brilho, contraste).
- O pré-processamento fica DENTRO do modelo: o backend envia pixels 0-255 em [1,224,224,3].
- Exporta: saved_model/, tfjs/ (graph model, pesos float16) e metadata.json com classes e métricas.

Uso no Colab (GPU):
    python train.py --data /content/data --out /content/out
Teste rápido sem GPU (sem baixar pesos):
    python train.py --data ./data --out ./out --weights none --epochs 1 --fine-tune-epochs 0 --limit 20
"""
import argparse
import csv
import json
import os
import shutil
import subprocess
import sys
import time

import numpy as np
import tensorflow as tf

IMG = 224


def load_manifest(data_dir, limit=None):
    rows = list(csv.DictReader(open(os.path.join(data_dir, 'manifest.csv'), encoding='utf-8')))
    if limit:  # amostra por classe/split para teste rápido
        seen, kept = {}, []
        for r in rows:
            k = (r['label'], r['split'])
            if seen.get(k, 0) < limit:
                seen[k] = seen.get(k, 0) + 1
                kept.append(r)
        rows = kept
    rows = drop_broken(rows, data_dir)
    labels = sorted({r['label'] for r in rows})
    return rows, labels


def drop_broken(rows, data_dir):
    """Remove imagens vazias ou corrompidas (um arquivo ruim derruba o treino inteiro)."""
    from concurrent.futures import ThreadPoolExecutor
    from PIL import Image

    def ok(r):
        try:
            with Image.open(os.path.join(data_dir, r['path'])) as im:
                im.load()
            return True
        except Exception:
            return False

    with ThreadPoolExecutor(16) as pool:
        flags = list(pool.map(ok, rows))
    bad = [r['path'] for r, f in zip(rows, flags) if not f]
    if bad:
        print(f'{len(bad)} imagem(ns) com defeito ignorada(s):', bad[:10])
    return [r for r, f in zip(rows, flags) if f]


def make_ds(rows, data_dir, label_idx, batch, training):
    paths = [os.path.join(data_dir, r['path']) for r in rows]
    ys = [label_idx[r['label']] for r in rows]
    ds = tf.data.Dataset.from_tensor_slices((paths, ys))
    if training:
        ds = ds.shuffle(len(paths), reshuffle_each_iteration=True)

    def load(path, y):
        img = tf.io.decode_jpeg(tf.io.read_file(path), channels=3)
        if training:
            img = tf.image.random_crop(tf.image.resize(img, (256, 256)), (IMG, IMG, 3))
        else:
            img = tf.image.resize(img, (IMG, IMG))
        return tf.cast(img, tf.float32), y

    return ds.map(load, num_parallel_calls=tf.data.AUTOTUNE).batch(batch).prefetch(tf.data.AUTOTUNE)


def build(num_classes, weights):
    base = tf.keras.applications.MobileNetV2(input_shape=(IMG, IMG, 3), include_top=False,
                                             weights=None if weights == 'none' else 'imagenet', pooling='avg')
    base.trainable = False
    inp = tf.keras.Input((IMG, IMG, 3), name='image')
    x = tf.keras.layers.Rescaling(1 / 127.5, offset=-1, name='preprocess')(inp)  # = mobilenet_v2.preprocess_input
    x = base(x, training=False)
    x = tf.keras.layers.Dropout(0.3)(x)
    out = tf.keras.layers.Dense(num_classes, activation='softmax', name='probs')(x)
    model = tf.keras.Model(inp, out, name='plantguard_v2')

    augment = tf.keras.Sequential([
        tf.keras.layers.RandomFlip('horizontal_and_vertical'),
        tf.keras.layers.RandomRotation(0.25),
        tf.keras.layers.RandomZoom(0.15),
        tf.keras.layers.RandomBrightness(0.15, value_range=(0, 255)),
        tf.keras.layers.RandomContrast(0.15),
    ], name='augment')
    t_in = tf.keras.Input((IMG, IMG, 3))
    trainer = tf.keras.Model(t_in, model(augment(t_in)), name='trainer')
    return model, trainer, base


def class_weights(rows, label_idx):
    counts = np.bincount([label_idx[r['label']] for r in rows], minlength=len(label_idx))
    total, n = counts.sum(), len(label_idx)
    return {i: float(total / (n * c)) if c else 0.0 for i, c in enumerate(counts)}


def evaluate(model, ds, labels):
    from sklearn.metrics import classification_report, confusion_matrix
    y_true, y_pred = [], []
    for x, y in ds:
        y_true.extend(y.numpy().tolist())
        y_pred.extend(np.argmax(model.predict(x, verbose=0), axis=1).tolist())
    rep = classification_report(y_true, y_pred, labels=list(range(len(labels))), target_names=labels,
                                output_dict=True, zero_division=0)
    cm = confusion_matrix(y_true, y_pred, labels=list(range(len(labels))))
    print(classification_report(y_true, y_pred, labels=list(range(len(labels))), target_names=labels, zero_division=0))
    return rep, cm.tolist()


def convert_tfjs(saved_dir, tfjs_dir):
    cmd = ['tensorflowjs_converter', '--input_format=tf_saved_model', '--output_format=tfjs_graph_model',
           '--signature_name=serving_default', '--saved_model_tags=serve', '--quantize_float16=*',
           saved_dir, tfjs_dir]
    print('>', ' '.join(cmd))
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stdout[-2000:], r.stderr[-4000:], sep='\n')
        print('!! Conversão para tfjs falhou. O saved_model foi salvo; dá para converter depois.')
        return False
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--epochs', type=int, default=8, help='épocas com a base congelada')
    ap.add_argument('--fine-tune-epochs', type=int, default=10)
    ap.add_argument('--fine-tune-layers', type=int, default=40, help='camadas finais da base liberadas no ajuste fino')
    ap.add_argument('--batch', type=int, default=64)
    ap.add_argument('--weights', default='imagenet', choices=['imagenet', 'none'])
    ap.add_argument('--limit', type=int, help='máx. de imagens por classe/split (teste rápido)')
    ap.add_argument('--version', type=int, default=2, help='número da versão gravado no metadata.json')
    args = ap.parse_args()

    tf.keras.utils.set_random_seed(42)
    os.makedirs(args.out, exist_ok=True)
    rows, labels = load_manifest(args.data, args.limit)
    label_idx = {l: i for i, l in enumerate(labels)}
    split = {s: [r for r in rows if r['split'] == s] for s in ('train', 'val', 'test')}
    print({s: len(v) for s, v in split.items()}, f'{len(labels)} classes')

    train_ds = make_ds(split['train'], args.data, label_idx, args.batch, True)
    val_ds = make_ds(split['val'], args.data, label_idx, args.batch, False)
    test_ds = make_ds(split['test'], args.data, label_idx, args.batch, False)

    model, trainer, base = build(len(labels), args.weights)
    cw = class_weights(split['train'], label_idx)
    ckpt = os.path.join(args.out, 'best.weights.h5')
    cbs = lambda: [
        tf.keras.callbacks.ModelCheckpoint(ckpt, monitor='val_accuracy', save_best_only=True, save_weights_only=True),
        tf.keras.callbacks.EarlyStopping(monitor='val_accuracy', patience=3, restore_best_weights=True),
        tf.keras.callbacks.ReduceLROnPlateau(monitor='val_loss', factor=0.3, patience=2),
    ]
    t0 = time.time()
    trainer.compile(tf.keras.optimizers.Adam(1e-3), 'sparse_categorical_crossentropy', metrics=['accuracy'])
    trainer.fit(train_ds, validation_data=val_ds, epochs=args.epochs, class_weight=cw, callbacks=cbs())

    if args.fine_tune_epochs > 0:
        base.trainable = True
        for layer in base.layers[:-args.fine_tune_layers]:
            layer.trainable = False
        for layer in base.layers:  # BatchNorm sempre congelada
            if isinstance(layer, tf.keras.layers.BatchNormalization):
                layer.trainable = False
        trainer.compile(tf.keras.optimizers.Adam(1e-5), 'sparse_categorical_crossentropy', metrics=['accuracy'])
        trainer.fit(train_ds, validation_data=val_ds, epochs=args.fine_tune_epochs, class_weight=cw, callbacks=cbs())
    if os.path.exists(ckpt):
        trainer.load_weights(ckpt)

    print('\n=== Avaliação no TESTE (folhas nunca vistas no treino) ===')
    report, cm = evaluate(model, test_ds, labels)

    saved_dir = os.path.join(args.out, 'saved_model')
    tfjs_dir = os.path.join(args.out, 'tfjs')
    shutil.rmtree(saved_dir, ignore_errors=True)
    shutil.rmtree(tfjs_dir, ignore_errors=True)
    model.export(saved_dir)
    converted = convert_tfjs(saved_dir, tfjs_dir)

    crops = {}
    for l in labels:
        c, d = l.split('__', 1)
        crops.setdefault(c, []).append(d)
    meta = {
        'name': 'plantguard', 'version': args.version, 'createdAt': time.strftime('%Y-%m-%dT%H:%M:%S'),
        'architecture': 'MobileNetV2 (ImageNet) + Dense', 'format': 'tfjs_graph_model',
        'input': {'shape': [1, IMG, IMG, 3], 'range': [0, 255], 'preprocessing': 'none (feito dentro do modelo)'},
        'labels': labels, 'crops': crops,
        'dataset': {s: len(v) for s, v in split.items()},
        'metrics': {
            'test_accuracy': report['accuracy'],
            'test_macro_f1': report['macro avg']['f1-score'],
            'per_class': {l: {k: round(report[l][k], 4) for k in ('precision', 'recall', 'f1-score', 'support')} for l in labels},
            'confusion_matrix': cm,
        },
        'trainingSeconds': round(time.time() - t0),
    }
    target = tfjs_dir if converted else args.out
    with open(os.path.join(target, 'metadata.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)
    if target != args.out:
        shutil.copy(os.path.join(target, 'metadata.json'), args.out)
    print(f"\nAcurácia no teste: {report['accuracy']:.4f} | F1 macro: {report['macro avg']['f1-score']:.4f}")
    print(f'Modelo para o backend: {target}')
    return 0 if converted else 1


if __name__ == '__main__':
    sys.exit(main())
