"""מוציא מהמסד את דפי כל מסכת ואת תחילת כל פרק. שימוש: python shas_db.py <seforim.db> <תיקיית נתונים>"""
import json, os, sys
from library_db import MASECHTOT, book_id, connect, toc

q, out = connect(sys.argv[1]), {}
for m in MASECHTOT:
    b = book_id(q, m)
    pages = [(t, l) for t, l in toc(q, b) if t.startswith('דף')]
    alt = q('select t.text, l.lineIndex from alt_toc_structure s join alt_toc_entry e on e.structureId=s.id join tocText t on t.id=e.textId '
            'join line l on l.id=e.lineId where s.bookId=? order by e.id', b)
    first = [[t, ([p for p, l in pages if l <= li] or [pages[0][0]])[-1]] for t, li in alt]
    out[m] = {'pages': [t for t, _ in pages], 'perakim': first}
json.dump(out, open(os.path.join(sys.argv[2], 'shas.json'), 'w', encoding='utf8'), ensure_ascii=False)
print(len(out), 'מסכתות,', sum(len(v['perakim']) for v in out.values()), 'פרקים')
