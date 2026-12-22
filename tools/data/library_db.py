"""גישה לקריאה בלבד למסד הספרייה (seforim.db), ופונקציות עזר לטקסט."""
import re, sqlite3
from urllib.parse import quote

MASECHTOT = ['ברכות', 'שבת', 'עירובין', 'פסחים', 'יומא', 'סוכה', 'ביצה', 'ראש השנה', 'תענית', 'מגילה', 'מועד קטן', 'חגיגה', 'יבמות', 'כתובות', 'נדרים',
             'נזיר', 'סוטה', 'גיטין', 'קידושין', 'בבא קמא', 'בבא מציעא', 'בבא בתרא', 'סנהדרין', 'מכות', 'שבועות', 'עבודה זרה', 'הוריות', 'זבחים', 'מנחות',
             'חולין', 'בכורות', 'ערכין', 'תמורה', 'כריתות', 'מעילה', 'תמיד', 'נדה']
VAL = dict(zip('אבגדהוזחטיכלמנסעפצק', [*range(1, 10), *range(10, 100, 10), 100]))
FINALS = str.maketrans('ךםןףץ', 'כמנפצ')

def connect(path):
    c = sqlite3.connect('file:' + quote(path.replace('\\', '/')) + '?mode=ro&immutable=1', uri=True)
    return lambda sql, *a: c.execute(sql, a).fetchall()

def pos_of(text):
    """'דף יב:' → 25 (דף×2, ועוד 1 לעמוד ב)."""
    m = re.match(r'(?:<h\d>)?דף ([א-ת]+)([.:])', text)
    return sum(VAL.get(ch, 0) for ch in m[1]) * 2 + (m[2] == ':') if m else None

def book_id(q, title):
    r = q('select id from book where title=?', title)
    return r[0][0] if r else None

def toc(q, book):
    return q('select t.text, l.lineIndex from tocEntry e join tocText t on t.id=e.textId join line l on l.id=e.lineId where e.bookId=? order by l.lineIndex', book)

def words(t):
    return re.findall('[א-ת]{3,}', re.sub('[\u0591-\u05c7]', '', re.sub('<[^>]+>', '', t)).translate(FINALS))

def pairs(lines):
    s = set()
    for t in lines:
        w = words(t); s |= {a + ' ' + b for a, b in zip(w, w[1:])}
    return s

def by_page(q, book):
    """[(מיקום, [שורות])] לפי כותרות הדפים שבטקסט."""
    out = []
    for (t,) in q('select content from line where bookId=? order by lineIndex', book):
        p = pos_of(t) if re.match(r'<h\d>', t) else None
        if p: out.append((p, []))
        elif out: out[-1][1].append(t)
    return out
