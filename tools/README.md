# כלי הבנייה והבדיקה

אף אחד מאלה אינו נחוץ לשימוש בתוסף. `<נתונים>` ו-`<בדיקה>` הן תיקיות עבודה מחוץ למאגר.

## בניית קובצי הנתונים (`data/`)
צריך: מסד הספרייה `seforim.db`, קובצי PDF של הש"ס (קובץ לכל מסכת, מדף ב.), Python עם `pymupdf` ו-`numpy`, ו-Node.

| שלב | פקודה | תוצאה |
|---|---|---|
| 1 | `python shas_db.py seforim.db <נתונים>` | דפים ופרקים |
| 2 | `python extract_headers.py <PDF> <נתונים>` | ראשי הדפים |
| 3 | `node build-templates.js <נתונים> ../../plugin/js/data-numbers.js all` | דוגמה לכל מספר דף |
| 4 | `node header-lines.js <נתונים>` ואז `header-ocr.html` דרך `test-app/dev-server.js` | נוסח ראשי הדפים |
| 5 | `python build-perakim.py <נתונים>/shas.json <נתונים>/hdr_out.json ../../plugin/js/data-shas.js` | מסכתות ופרקים |
| 6 | `python rif_map.py seforim.db ../../plugin/js/data-rif.js --check` | המרה לדפי הרי"ף |
| 7 | `node build-ocr.js <חבילות Tesseract>` | מנוע הזיהוי |

בדיקת קריאת המספרים על ראשי דפים מעוותים, ממסכתות שלא שימשו ללימוד: בונים דוגמאות עם `even` במקום `all`, ואז `node test-numbers.js <נתונים> <דוגמאות> 60 1 1` (הפרמטר האחרון הוא רמת הקושי, 1 עד 3). עם `ERASE=1` המספר נמחק, ואז אסור שתהיה אף פתיחה בטוחה.

## בדיקת התוסף (`test-app/`)
ההסבר בראש `build.py`. בודק תמונות אמיתיות, את כפתור "איתור" ואת מסלול המצלמה, מול אוצריא מדומה. אינו מחליף בדיקה באוצריא עצמה.

## בדיקה ב-WebView של אנדרואיד (`test-android/`)
אפליקציה זעירה שטוענת את התוסף מ-`file://`. בונים אותה כאשר `assets/p` מכיל את תוכן `plugin/` ואת `test-android.html` שיצר `build.py`, מריצים `adb reverse tcp:8766 tcp:8766`, וקוראים את התוצאות ב-`adb logcat -s DAFWV`.
