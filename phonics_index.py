"""Regenerate web/longA.js from CMUdict (path supplied on command line)."""
from collections import defaultdict
from pathlib import Path
import re, sys
entries=defaultdict(list)
for line in Path(sys.argv[1]).read_text().splitlines():
    raw,*ph=line.split('#')[0].split()
    word=raw.split('(')[0]
    if re.fullmatch('[a-z]{2,12}',word):
        entries[word].append([p.rstrip('012') for p in ph])
letters=dict(zip('bdfghjklmnprstvwz','B D F G HH JH K L M N P R S T V W Z'.split()))
index=defaultdict(list)
for w,pron in sorted(entries.items()):
    # Spelling tiles only. These do not turn on sound-by-sound playback.
    if len(w)>2:
        if w.startswith('th') and all(p[0] in ('TH','DH') for p in pron):index['initialTh'].append(w)
        if w.endswith('eir') and all(p[-2:]==['EH','R'] for p in pron):index['endEir'].append(w)
        if w.count('ea')==1 and all('IY' in p for p in pron):index['longEa'].append(w)
        if w.count('ai')==1 and all(('EY' in p or 'EH' in p) for p in pron):index['spellAi'].append(w)
    if any('EY' not in p for p in pron):continue
    n=pron[0].count('EY')
    if any(p.count('EY')!=n for p in pron):continue
    spelling=re.findall('ai|ay|ey',w)
    if len(spelling)==n and 'ei' not in w and 'eigh' not in w:
        bits=re.findall('ai|ay|ey|.',w)
        phones=['EY' if len(b)>1 else letters.get(b) for b in bits]
        if all(p==phones for p in pron):index['blend'].append(w)
        index['team'].append(w)
    elif not spelling and w.count('a')==n==1 and re.search('a[^aeiouyw]',w) and not re.search('e[iy]|eigh|[aeiou]a|a[^aeiouy]e$',w):
        index['single'].append(w)
source='// Derived from CMUdict, see licenses/CMUdict.txt. Used after OCR for teaching only.\n'
for key in ['blend','team','single','initialTh','endEir','longEa','spellAi']:
    source+="export const "+key+"=new Set('"+' '.join(index[key])+"'.split(' '));\n"
    print(key,len(index[key]))
Path(__file__).with_name('web').joinpath('longA.js').write_text(source)
