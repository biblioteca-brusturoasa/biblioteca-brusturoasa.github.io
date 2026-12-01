import json, re, subprocess, tempfile
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
ROOT=Path(__file__).resolve().parents[2]
PAGES=['index.html','admin.html','neuroform/index.html','resetare-parola.html']
errors=[]; warnings=[]; count=0
class Page(HTMLParser):
 def __init__(self):
  super().__init__(convert_charrefs=True); self.ids=set();self.scripts=[];self.inline=[];self.active=False;self.lang='';self.images=0
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='html': self.lang=a.get('lang','')
  if a.get('id'):
   if a['id'] in self.ids: errors.append('ID duplicat: '+a['id'])
   self.ids.add(a['id'])
  if tag=='img':
   self.images+=1
   if 'alt' not in a: errors.append('Imagine fara alt')
  if tag=='script':
   if a.get('src'): self.scripts.append(a['src'])
   elif a.get('type','').lower() in ('','text/javascript','application/javascript','module'):
    self.active=True;self.inline.append('')
 def handle_data(self,data):
  if self.active:self.inline[-1]+=data
 def handle_endtag(self,tag):
  if tag=='script':self.active=False
with tempfile.TemporaryDirectory() as tmp:
 for name in PAGES:
  p=ROOT/name; text=p.read_text(encoding='utf-8'); page=Page();page.feed(text)
  if page.lang!='ro':errors.append(name+': limba lipsa')
  for src in page.scripts:
   u=urlsplit(src)
   if not u.scheme and not u.netloc and not (p.parent/unquote(u.path)).is_file():errors.append(name+': script lipsa '+src)
  for i,s in enumerate(page.inline):
   f=Path(tmp)/('inline'+str(i)+'.js');f.write_text(s,encoding='utf-8');r=subprocess.run(['node','--check',str(f)],capture_output=True)
   count+=1
   if r.returncode:errors.append(name+': script inline invalid '+str(i))
  if 'Versiune de pregătire' in text:warnings.append(name+': declaratie accesibilitate nefinalizata')
 for p in ROOT.rglob('*.js'):
  if '.git' in p.parts:continue
  count+=1
  if subprocess.run(['node','--check',str(p)],capture_output=True).returncode:errors.append('JS invalid: '+str(p.relative_to(ROOT)))
 for p in ROOT.glob('*.json'):
  try:json.loads(p.read_text(encoding='utf-8'))
  except ValueError:errors.append('JSON invalid: '+p.name)
 for p in ROOT.rglob('*'):
  if not p.is_file() or '.git' in p.parts:continue
  if re.search(r' \(\d+\)\.',p.name):warnings.append('Copie numerotata: '+str(p.relative_to(ROOT)))
  if p.suffix.lower() in ('.zip','.db','.sqlite','.sqlite3','.pem','.pfx') or p.name.startswith('.env'):errors.append('Fisier potential privat: '+str(p.relative_to(ROOT)))
 print('Scripturi verificate:',count)
 for w in warnings:print('AVERTISMENT:',w)
 for e in errors:print('EROARE:',e)
 print('Erori:',len(errors),'Avertismente:',len(warnings))
 raise SystemExit(bool(errors))
