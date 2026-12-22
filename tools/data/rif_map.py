"""בונה את plugin/js/data-rif.js: איזה עמוד ברי"ף מקביל לכל דף בגמרא, לפי התאמת הטקסט.
שימוש: python rif_map.py <seforim.db> <פלט> [--check]     דורש numpy
--check מודד כמה ממפרשי הרי"ף מצטטים את הגמרא במקום שהטבלה אומרת (כדקה)."""
import collections, json, sys, time
import numpy as np
from library_db import MASECHTOT, book_id, by_page, connect, pairs

q, out = connect(sys.argv[1]), {}
gemara = {}
def pages(m):
    if m not in gemara: gemara[m] = {p: pairs(t) for p, t in by_page(q, book_id(q, m))}
    return gemara[m]

for m in MASECHTOT:
    b = book_id(q, 'רי"ף ' + m)
    rif = by_page(q, b) if b else []
    if len(rif) < 4: continue
    G = pages(m); keys = sorted(G); df = collections.Counter(g for s in G.values() for g in s)
    S = np.array([[sum(1 / df[x] for x in g & G[k]) for k in keys] for g in (pairs(t) for _, t in rif)])
    # המסלול העולה הטוב ביותר: הרי"ף הולך לפי סדר הגמרא
    D, B = S.copy(), np.zeros(S.shape, int)
    for r in range(1, len(rif)):
        a = 0
        for k in range(len(keys)):
            if D[r - 1][k] > D[r - 1][a]: a = k
            B[r][k] = a; D[r][k] = S[r][k] + D[r - 1][a]
    k = int(D[-1].argmax()); path = [k]
    for r in range(len(rif) - 1, 0, -1): k = int(B[r][k]); path.append(k)
    out[m] = [x for (p, _), k in zip(rif, reversed(path)) for x in (p, keys[k])]

with open(sys.argv[2], 'w', encoding='utf8', newline='\n') as f:
    f.write('/* דפי הרי"ף מול דפי הגמרא, לפי התאמת הטקסט: [עמוד ברי"ף, מיקום בגמרא, ...]. מיקום = דף×2, ועוד 1 לעמוד ב. */\n'
            '(function(r){var R=' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) +
            ';if(typeof module!=="undefined"&&module.exports)module.exports=R;else r.DafRif=R;})(typeof window!=="undefined"?window:globalThis);\n')
print(len(out), 'מסכתות')

if '--check' in sys.argv:
    t0 = time.time()
    for s in ['ר"ן על ', 'נימוקי יוסף על ', 'מלחמת השם על ', 'המאור הקטן על ', 'המאור הגדול על ', 'שלטי הגיבורים על ', 'ספר הזכות על ', 'השגות הראב"ד ']:
        n = plain = table = 0
        for m in out:
            b = book_id(q, s + m)
            if not b or time.time() - t0 > 60: continue
            P, G = by_page(q, b), pages(m)
            for p, t in P[::max(1, len(P) // 12)]:
                g = pairs(t[:14]); top = sorted(((len(g & v), k) for k, v in G.items()), reverse=True)[:2]
                if top[0][0] < 5 or (top[0][0] < top[1][0] * 1.5 and abs(top[0][1] - top[1][1]) > 1): continue
                near = min(range(0, len(out[m]), 2), key=lambda i: abs(out[m][i] - p))
                n += 1; plain += abs(top[0][1] - p) <= 2; table += abs(top[0][1] - out[m][near + 1]) <= 3
        print(s.strip(), '| בלי המרה', plain, '| עם הטבלה', table, '| מתוך', n)
