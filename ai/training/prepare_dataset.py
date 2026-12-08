"""
Prepara a base de imagens do PlantGuard para treino.

Problema que resolve: a pasta datasets/plantvillage é a versão "aumentada" do PlantVillage,
em que cada folha aparece várias vezes (girada 90/180/270°, espelhada etc.) e as MESMAS folhas
estão em Train, Val e Test. Isso infla a acurácia medida. Aqui:

  1. junta Train/Val/Test e agrupa as imagens por folha (id antes de "___");
  2. mantém 1 imagem original por folha (a augmentation é feita no treino);
  3. separa treino/validação/teste POR FOLHA (70/15/15, determinístico);
  4. redimensiona para 256 px (o modelo usa 224) e salva em datasets/clean/;
  5. gera manifest.csv e, com --zip, datasets/plantguard_dataset.zip para enviar ao Colab.

Uso (pode rodar várias vezes: o que já foi feito é pulado):
    python ai/training/prepare_dataset.py            # todas as culturas
    python ai/training/prepare_dataset.py --crop Soybean
    python ai/training/prepare_dataset.py --dedupe   # remove imagens idênticas (soja/algodão)
    python ai/training/prepare_dataset.py --zip      # só gera o zip a partir do que já existe
"""
import argparse
import csv
import hashlib
import os
import re
import sys
import zipfile
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'datasets', 'plantvillage')
OUT = os.path.join(ROOT, 'datasets', 'clean')
IMAGES_OUT = os.path.join(OUT, 'images')
SIZE = 256
EXTS = ('.jpg', '.jpeg', '.png', '.bmp', '.webp')

# Pastas de origem -> identificador da cultura no modelo
CROPS = {
    'Apple': 'apple', 'Bell Pepper': 'pepper', 'Cherry': 'cherry', 'Corn (Maize)': 'corn',
    'Cotton': 'cotton', 'Grape': 'grape', 'Peach': 'peach', 'Potato': 'potato',
    'Soybean': 'soybean', 'Strawberry': 'strawberry', 'Tomato': 'tomato', 'Wheat': 'wheat',
}
# Classes ignoradas (fotos da planta inteira, não de folha)
SKIP_CLASSES = {('cotton', 'diseased cotton plant'), ('cotton', 'fresh cotton plant')}
# Nome normalizado das classes
CLASS_ALIASES = {
    ('cotton', 'diseased cotton leaf'): 'diseased',
    ('cotton', 'fresh cotton leaf'): 'healthy',
}
DEDUPE_CROPS = {'soybean', 'cotton'}
SPLIT_NAMES = {'train', 'val', 'valid', 'validation', 'test'}
AUG_SUFFIX = re.compile(r'(_(\d+deg|new30degflip(lr|tb)|flip(lr|tb)|newpixel\d+|newgrr|change\w*|final_masked|iai))+$', re.I)


def slug(text):
    return re.sub(r'[^a-z0-9]+', '_', text.lower()).strip('_')


def group_id(filename):
    """Identifica a folha: o UUID do PlantVillage ou o nome sem sufixo de augmentation."""
    stem = os.path.splitext(filename)[0]
    if '___' in stem:
        return stem.split('___')[0]
    return AUG_SUFFIX.sub('', stem).strip()


def is_original(filename):
    stem = os.path.splitext(filename)[0]
    tail = stem.split('___')[-1]
    return not AUG_SUFFIX.search(tail)


def split_for(group):
    h = int(hashlib.md5(group.encode('utf-8')).hexdigest()[:8], 16) % 100
    return 'train' if h < 70 else ('val' if h < 85 else 'test')


def collect(crop_dir, crop):
    """Devolve {(classe, grupo): [arquivos]} juntando Train/Val/Test."""
    groups = {}
    for dirpath, dirs, files in os.walk(crop_dir):
        dirs[:] = [d for d in dirs if not d.startswith('.')]  # ignora .ipynb_checkpoints etc.
        imgs = [f for f in files if f.lower().endswith(EXTS)]
        if not imgs:
            continue
        parts = os.path.relpath(dirpath, crop_dir).split(os.sep)
        cls_parts = [p for p in parts if p.lower() not in SPLIT_NAMES]
        if not cls_parts:
            continue
        cls_raw = cls_parts[-1].strip().lower()
        if (crop, cls_raw) in SKIP_CLASSES:
            continue
        cls = CLASS_ALIASES.get((crop, cls_raw), slug(cls_raw))
        for f in imgs:
            groups.setdefault((cls, group_id(f)), []).append(os.path.join(dirpath, f))
    return groups


def process_crop(folder, crop, rows):
    crop_dir = os.path.join(SRC, folder)
    if not os.path.isdir(crop_dir):
        return
    groups = collect(crop_dir, crop)
    jobs = []
    for (cls, group), files in sorted(groups.items()):
        originals = [f for f in files if is_original(os.path.basename(f))] or files
        src = sorted(originals)[0]
        label = f'{crop}__{cls}'
        safe_group = slug(group)[:60] or hashlib.md5(group.encode()).hexdigest()[:12]
        rel = os.path.join('images', label, f'{safe_group}.jpg')
        row = {'path': rel.replace(os.sep, '/'), 'label': label, 'crop': crop, 'disease': cls,
               'group': f'{crop}:{group}', 'split': split_for(f'{crop}:{group}'), 'source': os.path.relpath(src, ROOT)}
        jobs.append((src, os.path.join(OUT, rel), row))

    def work(job):
        src, dst, row = job
        if os.path.exists(dst):
            return row, 'skip'
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        try:
            with Image.open(src) as im:
                im = im.convert('RGB')
                w, h = im.size
                scale = SIZE / min(w, h)
                if scale < 1:
                    im = im.resize((round(w * scale), round(h * scale)), Image.BILINEAR)
                tmp = dst + '.part'  # se o processo cair no meio, não fica um arquivo vazio/cortado
                im.save(tmp, 'JPEG', quality=90)
            os.replace(tmp, dst)
            return row, 'new'
        except Exception as exc:  # imagem corrompida: ignora
            print(f'  ! ignorada {src}: {exc}', file=sys.stderr)
            return row, 'error'

    done = skipped = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        for row, status in pool.map(work, jobs):
            if status == 'error':
                continue
            rows.append(row)
            done += status == 'new'
            skipped += status == 'skip'
    print(f'{folder}: {len(groups)} folhas ({done} novas, {skipped} já prontas)')


def write_manifest(rows):
    existing = {}
    path = os.path.join(OUT, 'manifest.csv')
    if os.path.exists(path):
        with open(path, newline='', encoding='utf-8') as f:
            for r in csv.DictReader(f):
                existing[r['path']] = r
    for r in rows:
        existing[r['path']] = r
    tmp = path + '.tmp'  # escrita atômica: se o processo cair no meio, o manifest antigo continua inteiro
    with open(tmp, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=['path', 'label', 'crop', 'disease', 'group', 'split', 'source'])
        w.writeheader()
        for r in sorted(existing.values(), key=lambda x: x['path']):
            w.writerow(r)
    os.replace(tmp, path)
    return list(existing.values())


def summary(rows):
    from collections import Counter
    c = Counter((r['label'], r['split']) for r in rows)
    labels = sorted({r['label'] for r in rows})
    print(f'\n{"classe":45s} treino  val  teste')
    for lb in labels:
        print(f'{lb:45s} {c[(lb, "train")]:6d} {c[(lb, "val")]:4d} {c[(lb, "test")]:6d}')
    print(f'TOTAL: {len(rows)} imagens, {len(labels)} classes')


def dedupe():
    """Remove do manifest imagens idênticas (mesmo conteúdo). Se aparecem com rótulos diferentes, descarta todas."""
    path = os.path.join(OUT, 'manifest.csv')
    rows = list(csv.DictReader(open(path, newline='', encoding='utf-8')))
    def digest(r):
        with open(os.path.join(OUT, r['path']), 'rb') as f:
            return hashlib.md5(f.read()).hexdigest()

    # Só nas culturas sem id de folha (PlantVillage já foi deduplicado pelo UUID da folha)
    check = [r for r in rows if r['crop'] in DEDUPE_CROPS]
    by_hash = {f'_{i}': [r] for i, r in enumerate(rows) if r['crop'] not in DEDUPE_CROPS}
    with ThreadPoolExecutor(max_workers=16) as pool:
        for r, h in zip(check, pool.map(digest, check)):
            by_hash.setdefault(h, []).append(r)
    keep, dropped = [], 0
    for group in by_hash.values():
        if len({r['label'] for r in group}) > 1:
            dropped += len(group)
            continue
        group.sort(key=lambda r: r['path'])
        first = dict(group[0])
        first['split'] = min((r['split'] for r in group), key=['train', 'val', 'test'].index)  # tudo no mesmo split
        keep.append(first)
        dropped += len(group) - 1
    tmp = path + '.tmp'
    with open(tmp, 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(sorted(keep, key=lambda r: r['path']))
    os.replace(tmp, path)
    print(f'duplicatas removidas do manifest: {dropped}')
    return keep


def make_zip():
    """Zip só com as imagens do manifest (sem duplicatas). No Windows é mais rápido usar:
    cd datasets/clean ; tar -a -c -f ..\\plantguard_dataset.zip manifest.csv images"""
    zpath = os.path.join(ROOT, 'datasets', 'plantguard_dataset.zip')
    rows = list(csv.DictReader(open(os.path.join(OUT, 'manifest.csv'), newline='', encoding='utf-8')))
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_STORED) as z:  # JPEG já é comprimido
        z.write(os.path.join(OUT, 'manifest.csv'), 'manifest.csv')
        for r in rows:
            z.write(os.path.join(OUT, r['path']), r['path'])
    print(f'zip gerado: {zpath} ({os.path.getsize(zpath) / 1e6:.0f} MB)')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--crop', help='processa só esta pasta (ex.: Soybean)')
    ap.add_argument('--zip', action='store_true', help='gera o zip para o Colab')
    ap.add_argument('--dedupe', action='store_true', help='remove imagens idênticas do manifest')
    args = ap.parse_args()
    os.makedirs(IMAGES_OUT, exist_ok=True)

    rows = []
    if args.dedupe:
        summary(dedupe())
    elif not args.zip or args.crop:
        for folder, crop in CROPS.items():
            if args.crop and folder != args.crop:
                continue
            process_crop(folder, crop, rows)
        all_rows = write_manifest(rows)
        summary(all_rows)
    if args.zip:
        make_zip()


if __name__ == '__main__':
    main()
