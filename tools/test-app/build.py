"""מכין תיקיית בדיקה: אוצריא מדומה עם ספרים אמיתיים מהמסד, ודף שמריץ את התוסף על תמונות.
שימוש: python build.py <seforim.db> <תיקיית בדיקה>
בתיקיית הבדיקה צריכות להיות התמונות photos/<שם>.jpg וקובץ expected.json, למשל: {"1": "עירובין דף יב עמוד ב", "blank": null}
אחר כך: node dev-server.js <תיקיית בדיקה>, ופותחים http://127.0.0.1:8766/t/test.html
לבדיקה בתוך WebView באנדרואיד: ראו ../test-android."""
import json, os, re, sys
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(here, '../data'))
from library_db import book_id, connect, toc

db, out = sys.argv[1:3]
q = connect(db); books = os.path.join(out, 'books'); os.makedirs(books, exist_ok=True)
expected = json.load(open(os.path.join(out, 'expected.json'), encoding='utf8'))
titles = {m.group(1) for v in expected.values() if v and (m := re.match(r'(.+) דף ', v))}
for m in sorted(titles):
    for t in (m, 'רשב״א על ' + m, 'ר"ן על ' + m, 'נימוקי יוסף על ' + m):
        b = book_id(q, t)
        if not b: continue
        text = '\n'.join(x for (x,) in q('select content from line where bookId=? order by lineIndex', b)) if t == m else ''
        json.dump({'toc': toc(q, b), 'text': text}, open(os.path.join(books, t.replace('"', '_') + '.json'), 'w', encoding='utf8'), ensure_ascii=False)
names = [t for (t,) in q("select title from book where title like '% על %'")]
json.dump(names, open(os.path.join(books, '_titles.json'), 'w', encoding='utf8'), ensure_ascii=False)
page = open(os.path.join(here, '../../plugin/index.html'), encoding='utf8').read()
mock = open(os.path.join(here, 'mock.js'), encoding='utf8').read(); run = open(os.path.join(here, 'run.js'), encoding='utf8').read()
for name, base, server in (('test.html', '<base href="/plugin/">', ''), ('test-android.html', '', 'http://127.0.0.1:8766')):
    h = page.replace('<meta charset="utf-8">', f'<meta charset="utf-8">{base}<script>window.SERVER={json.dumps(server)};\n{mock}</script>')
    h = h.replace('</body>', f'<script>window.EXPECTED={json.dumps(expected, ensure_ascii=False)};\n{run}</script></body>')
    open(os.path.join(out, name), 'w', encoding='utf8').write(h)
print('מוכן:', ', '.join(sorted(titles)))
