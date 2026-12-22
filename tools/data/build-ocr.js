/* בונה את plugin/vendor מהמקורות הרשמיים (Apache-2.0):
     npm pack tesseract.js@5.1.1 tesseract.js-core@5.1.1   (ולחלץ כל אחת לתיקייה בשמה)
     https://github.com/tesseract-ocr/tessdata_fast  heb.traineddata
   שימוש: node build-ocr.js <התיקייה שבה כל אלה>
   בדף של תוסף אי אפשר לטעון Worker או WASM מקובץ, ולכן הליבה והעובד מאוחדים לסקריפט אחד שנטען מהזיכרון. */
const fs = require('fs'), path = require('path');
const src = process.argv[2], out = path.join(__dirname, '../../plugin/vendor');
const js = path.join(src, 'tesseract.js-5.1.1/package'), core = path.join(src, 'tesseract.js-core-5.1.1/package');
const read = (f) => fs.readFileSync(f, 'utf8');
// הבקשה למודל העברית נענית מהזיכרון (self.DafHeb מוצב לפני הסקריפט, ב-scan.js).
const model = `(function () {
  var net = self.fetch;
  self.fetch = function (url, init) {
    if (!/heb\\.traineddata$/.test(String(url))) return net.call(self, url, init);
    return Promise.resolve(new Response(self.DafHeb));
  };
})();
`;
// העובד משתמש ב-TesseractCore אם הוא כבר קיים, ואינו מנסה להוריד אותו.
const worker = model + read(path.join(core, 'tesseract-core-simd-lstm.wasm.js')) + '\n;self.TesseractCore=self.TesseractCore||self.TesseractCoreWASM;\n' + read(path.join(js, 'dist/worker.min.js'));
const b64 = (x) => Buffer.from(x).toString('base64');
fs.writeFileSync(path.join(out, 'ocr-data.js'), '/* Tesseract.js 5.1.1 ומודל העברית tessdata_fast, רישיון Apache-2.0. נוצר על ידי tools/data/build-ocr.js */\nwindow.DafOcr={worker:"' + b64(worker) + '",heb:"' + b64(fs.readFileSync(path.join(src, 'heb.traineddata'))) + '"};\n');
fs.copyFileSync(path.join(js, 'dist/tesseract.min.js'), path.join(out, 'tesseract.min.js'));
fs.copyFileSync(path.join(core, 'LICENSE'), path.join(out, 'apache-2.0.txt'));
