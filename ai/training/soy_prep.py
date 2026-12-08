"""
Rodada da soja do PlantGuard (roda no Colab, chamado pelo PlantGuard_Soja.ipynb).

1. Baixa a base ASDID (Auburn, CC0) direto do Zenodo, classe por classe, e reduz as fotos
   para 256x256 (recorte central quadrado) sem guardar os zips gigantes.
2. Faz a triagem das fotos de soja com CLIP: separa "folha de perto" de "lavoura vista de longe".
   Fotos de lavoura não mostram o dano e confundem o modelo.
3. Agrupa fotos quase iguais (hash perceptual) para que não caiam em treino e teste ao mesmo tempo.
4. Monta o novo manifest.csv: culturas atuais + soja limpa + ASDID.
"""
import csv
import hashlib
import io
import os
import shutil
import subprocess
import sys
import zipfile

import numpy as np
from PIL import Image

ZENODO = 'https://zenodo.org/records/7304859/files/{}.zip?download=1'
# arquivo do ASDID -> classe no PlantGuard
ASDID = {
    'soybean_rust': 'asian_rust',
    'target_spot': 'target_spot',
    'frogeye': 'frogeye_leaf_spot',
    'bacterial_blight': 'bacterial_blight',
    'cercospora_leaf_blight': 'cercospora_leaf_blight',
    'downey_mildew': 'downy_mildew',
    'potassium_deficiency': 'potassium_deficiency',
    'healthy': 'healthy',
}
SIZE = 256
EXTS = ('.jpg', '.jpeg', '.png')


def square_256(img):
    img = img.convert('RGB')
    w, h = img.size
    s = min(w, h)
    img = img.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))
    return img.resize((SIZE, SIZE), Image.BILINEAR)


def download_asdid(out_dir, classes, cache_dir=None, tmp='/content/tmp_asdid'):
    """Baixa e converte cada classe; pula a classe se já estiver pronta.
    cache_dir (pasta no Drive): guarda cada classe já reduzida num zip pequeno, para não
    baixar de novo se o Colab desconectar."""
    os.makedirs(tmp, exist_ok=True)
    if cache_dir:
        os.makedirs(cache_dir, exist_ok=True)
    for name in classes:
        cls = ASDID[name]
        dest = os.path.join(out_dir, f'soybean__{cls}' if cls != 'healthy' else 'soybean__healthy_asdid')
        done_flag = os.path.join(dest, '.done')
        cache = os.path.join(cache_dir, f'asdid_{name}_256.zip') if cache_dir else None
        if not os.path.exists(done_flag) and cache and os.path.exists(cache):
            os.makedirs(dest, exist_ok=True)
            shutil.unpack_archive(cache, dest)
            open(done_flag, 'w').close()
        if os.path.exists(done_flag):
            print(f'{name}: já pronto ({len(os.listdir(dest)) - 1} fotos)')
            continue
        os.makedirs(dest, exist_ok=True)
        zpath = os.path.join(tmp, f'{name}.zip')
        print(f'Baixando {name}...', flush=True)
        subprocess.run(['wget', '-q', '-c', '-O', zpath, ZENODO.format(name)], check=True)
        n = 0
        with zipfile.ZipFile(zpath) as z:
            for info in z.infolist():
                base = os.path.basename(info.filename)
                if info.is_dir() or base.startswith('.') or not base.lower().endswith(EXTS) or '__MACOSX' in info.filename:
                    continue
                try:
                    with z.open(info) as f:
                        img = Image.open(io.BytesIO(f.read()))
                        img = square_256(img)
                    stem = hashlib.md5(info.filename.encode()).hexdigest()[:12]
                    img.save(os.path.join(dest, f'asdid_{stem}.jpg'), 'JPEG', quality=90)
                    n += 1
                except Exception as exc:
                    print('  ! ignorada', info.filename, exc)
        os.remove(zpath)
        if cache:
            shutil.make_archive(cache[:-4], 'zip', dest)
        open(done_flag, 'w').close()
        print(f'{name}: {n} fotos', flush=True)


def clip_scores(paths, batch=64):
    """Probabilidade de cada foto ser 'folha de perto' (vs. 'lavoura de longe')."""
    import torch
    from transformers import CLIPModel, CLIPProcessor
    dev = 'cuda' if torch.cuda.is_available() else 'cpu'
    model = CLIPModel.from_pretrained('openai/clip-vit-base-patch32').to(dev).eval()
    proc = CLIPProcessor.from_pretrained('openai/clip-vit-base-patch32')
    leaf = ['a close-up photo of a plant leaf', 'a photo of one leaf with spots or holes',
            'a close-up photo of an insect on a leaf', 'a photo of a single leaf on a white background']
    field = ['a photo of a crop field', 'a photo of many plants seen from above',
             'a photo of a dense plant canopy', 'a landscape photo of a farm']
    texts = leaf + field
    def as_tensor(o):  # versões novas do transformers devolvem um objeto em vez do tensor
        if torch.is_tensor(o):
            return o
        for k in ('text_embeds', 'image_embeds', 'pooler_output'):
            if getattr(o, k, None) is not None:
                return getattr(o, k)
        return o[0]

    out = []
    with torch.no_grad():
        t = proc(text=texts, return_tensors='pt', padding=True).to(dev)
        tf = as_tensor(model.get_text_features(**t))
        tf = tf / tf.norm(dim=-1, keepdim=True)
        for i in range(0, len(paths), batch):
            imgs = [Image.open(p).convert('RGB') for p in paths[i:i + batch]]
            x = proc(images=imgs, return_tensors='pt').to(dev)
            f = as_tensor(model.get_image_features(**x))
            f = f / f.norm(dim=-1, keepdim=True)
            probs = (100 * f @ tf.T).softmax(dim=-1).cpu().numpy()
            out.extend(probs[:, :len(leaf)].sum(axis=1).tolist())
    return out


def dhash(path):
    img = Image.open(path).convert('L').resize((9, 8), Image.BILINEAR)
    a = np.asarray(img, dtype=np.int16)
    bits = (a[:, 1:] > a[:, :-1]).flatten()
    return int(''.join('1' if b else '0' for b in bits), 2)


def near_duplicate_groups(paths, max_dist=6):
    """Une fotos com dHash a até max_dist bits de distância (mesma folha fotografada de novo)."""
    h = np.array([dhash(p) for p in paths], dtype=np.uint64)
    parent = list(range(len(paths)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i in range(len(h)):
        x = np.bitwise_xor(h[i + 1:], h[i])
        if not len(x):
            continue
        d = np.unpackbits(x.view(np.uint8).reshape(-1, 8), axis=1).sum(axis=1)
        for j in np.nonzero(d <= max_dist)[0]:
            a, b = find(i), find(i + 1 + int(j))
            if a != b:
                parent[b] = a
    return [find(i) for i in range(len(paths))]


def split_for(group):
    v = int(hashlib.md5(group.encode('utf-8')).hexdigest()[:8], 16) % 100
    return 'train' if v < 70 else ('val' if v < 85 else 'test')


def build_manifest(data_dir, asdid_dir, min_leaf=0.5, merge_insects=False, use_clip=True):
    """Gera data_dir/manifest.csv novo a partir do antigo (manifest_v2.csv) + ASDID."""
    old = os.path.join(data_dir, 'manifest_v2.csv')
    if not os.path.exists(old):
        shutil.copy(os.path.join(data_dir, 'manifest.csv'), old)
    rows = list(csv.DictReader(open(old, encoding='utf-8')))
    keep = [r for r in rows if r['crop'] != 'soybean']
    soy = [r for r in rows if r['crop'] == 'soybean']

    # fotos do ASDID copiadas para dentro de data_dir/images
    for d in sorted(os.listdir(asdid_dir)):
        src = os.path.join(asdid_dir, d)
        if not os.path.isdir(src):
            continue
        disease = d.split('__', 1)[1]
        disease = 'healthy' if disease == 'healthy_asdid' else disease
        label = f'soybean__{disease}'
        dst = os.path.join(data_dir, 'images', label)
        os.makedirs(dst, exist_ok=True)
        for f in os.listdir(src):
            if not f.endswith('.jpg'):
                continue
            if not os.path.exists(os.path.join(dst, f)):
                shutil.copy(os.path.join(src, f), os.path.join(dst, f))
            soy.append({'path': f'images/{label}/{f}', 'label': label, 'crop': 'soybean',
                        'disease': disease, 'group': '', 'split': '', 'source': 'ASDID (CC0)'})

    paths = [os.path.join(data_dir, r['path']) for r in soy]
    if use_clip:
        scores = clip_scores(paths)
        for r, s in zip(soy, scores):
            r['leaf_score'] = round(float(s), 3)
    else:
        for r in soy:
            r['leaf_score'] = 1.0

    groups = near_duplicate_groups(paths)
    for r, g in zip(soy, groups):
        r['group'] = f"soybean:{soy[g]['path']}"
        r['split'] = split_for(r['group'])
        if merge_insects and r['disease'] in ('caterpillar', 'diabrotica_speciosa'):
            r['disease'] = 'insect_damage'
            r['label'] = 'soybean__insect_damage'

    accepted = [r for r in soy if r['leaf_score'] >= min_leaf]
    rejected = [r for r in soy if r['leaf_score'] < min_leaf]
    fields = ['path', 'label', 'crop', 'disease', 'group', 'split', 'source']
    with open(os.path.join(data_dir, 'manifest.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction='ignore')
        w.writeheader()
        w.writerows(keep + accepted)
    with open(os.path.join(data_dir, 'soy_triage.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=fields + ['leaf_score'], extrasaction='ignore')
        w.writeheader()
        w.writerows(sorted(soy, key=lambda r: r['leaf_score']))

    from collections import Counter
    c_acc = Counter(r['label'] for r in accepted)
    c_rej = Counter(r['label'] for r in rejected)
    print(f'{"classe da soja":40s} aceitas  descartadas (lavoura de longe)')
    for lb in sorted(set(c_acc) | set(c_rej)):
        print(f'{lb:40s} {c_acc[lb]:7d}  {c_rej[lb]:7d}')
    print(f'Grupos de fotos quase iguais: {len(soy) - len(set(groups))} fotos agrupadas com outra')
    return accepted, rejected


def contact_sheet(rows, data_dir, out_path, title_n=60, cols=10):
    """Mosaico para conferir a triagem a olho."""
    rows = rows[:title_n]
    if not rows:
        return
    t = 128
    sheet = Image.new('RGB', (cols * t, ((len(rows) + cols - 1) // cols) * t), (246, 244, 236))
    for i, r in enumerate(rows):
        im = Image.open(os.path.join(data_dir, r['path'])).convert('RGB').resize((t, t))
        sheet.paste(im, ((i % cols) * t, (i // cols) * t))
    sheet.save(out_path)


if __name__ == '__main__':
    print('Use pelo notebook PlantGuard_Soja.ipynb', file=sys.stderr)
