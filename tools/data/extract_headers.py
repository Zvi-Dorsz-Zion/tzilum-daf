"""חותך את ראשי הדפים מקובצי ה-PDF של הש"ס (עמוד אחד בכל דף PDF, מדף ב.) לקובץ אחד עבור Node.
שימוש: python extract_headers.py <תיקייה עם PDF לכל מסכת> <תיקיית נתונים>     (אחרי shas_db.py)
דורש: pymupdf, numpy. פלט: strips.bin, strips.json"""
import glob, json, os, sys
from multiprocessing import Pool
import numpy as np, pymupdf

WIDTH, PART = 1400, 0.10

def cut(f):
    out = []
    for p in pymupdf.open(f):
        z = WIDTH / p.rect.width
        m = p.get_pixmap(matrix=pymupdf.Matrix(z, z), clip=pymupdf.Rect(0, 0, p.rect.width, p.rect.height * PART), colorspace=pymupdf.csGRAY)
        out.append((m.w, m.h, np.frombuffer(m.samples, np.uint8).reshape(m.h, m.stride)[:, :m.w].tobytes()))
    return os.path.basename(f)[:-4], out

if __name__ == '__main__':
    src, data = sys.argv[1:3]
    shas = json.load(open(os.path.join(data, 'shas.json'), encoding='utf8'))
    files = [f for f in glob.glob(os.path.join(src, '**', '*.pdf'), recursive=True) if os.path.basename(f)[:-4] in shas]
    with Pool(4) as pool:
        pages = dict(pool.imap_unordered(cut, files))
    meta, off = [], 0
    with open(os.path.join(data, 'strips.bin'), 'wb') as b:
        for m, v in shas.items():
            n = len(v['pages'])
            if len(pages.get(m, [])) < n:
                print('דילוג, מספר העמודים אינו מתאים:', m); continue
            for i in range(n):
                w, h, d = pages[m][i]
                b.write(d); meta.append([m, i, w, h, off]); off += len(d)
    json.dump(meta, open(os.path.join(data, 'strips.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print(len(meta), 'ראשי דפים')
