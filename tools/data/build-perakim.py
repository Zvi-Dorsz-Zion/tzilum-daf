# בונה את plugin/js/data-shas.js: לכל מסכת טווח הדפים והפרקים, כולל נוסח ראש הדף המודפס.
# שימוש: python build-perakim.py <shas.json> <hdr_out.json> <פלט>
import json,sys,re,difflib
sh,hd,out=sys.argv[1:4];S=json.load(open(sh,encoding='utf8'));H=json.load(open(hd,encoding='utf8'))
O="ראשון שני שלישי רביעי חמישי ששי שביעי שמיני תשיעי עשירי".split()+["אחד עשר","שנים עשר","שלשה עשר","ארבעה עשר","חמשה עשר","ששה עשר","שבעה עשר","שמונה עשר","תשעה עשר","עשרים","עשרים ואחד","עשרים ושנים","עשרים ושלשה","עשרים וארבעה"]
sim=lambda a,b:difflib.SequenceMatcher(None,a,b).ratio()
res=[];log=[]
for m,v in S.items():
    ps=[];base=51 if m=='תמיד' else 4
    for o in [x for x in H if x['m']==m]:
        n=o['n'];c=[]
        for t in o['t']:
            a=re.split(r'\s(?:פרק|פרס|פרה)\s',' '+t+' ')[0];a=' '.join(re.findall('[א-ת]+',a))
            if a: c.append(a)
        best=[a for a in c if sim(a[:len(n)+1],n)>.72 and len(a)<=len(n)+22]
        name=max(best,key=len) if best and (len(set(best))==1 or len(best)==1) else (best[0] if best else n)
        if name!=n: log.append(f'{m} {o["k"]+1}: {n} → {name}')
        ps.append([name,O[o['k']],o['from'],o['to']])
    res.append({'m':m,'a':base,'z':base+len(v['pages'])-1,'p':ps})
open(out,'w',encoding='utf8',newline='\n').write('/* נוצר על ידי tools/data/build-perakim.py — אין לערוך ידנית. מיקום = דף×2, ועוד 1 לעמוד ב. */\n(function(r){var S='+json.dumps(res,ensure_ascii=False,separators=(',',':'))+';if(typeof module!=="undefined"&&module.exports)module.exports=S;else r.DafShas=S;})(typeof window!=="undefined"?window:globalThis);\n')
print(len(res),sum(len(r['p']) for r in res));print(' ; '.join(log))
