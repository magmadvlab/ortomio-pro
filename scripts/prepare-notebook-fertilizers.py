"""Extract public registration facts from three MASAF amendments with pdfplumber 0.11.11.

Pass PDFs in February, May, September order. Output contains product ID, maker ID,
name, decree, Italian organic-use flag, and whether the category is vinasse.
"""
import hashlib
import json
from pathlib import Path
import re
import sys

import pdfplumber

manifests = [
    ('0081633', 522, '7d70766c91572fc8b3a44ead44af938695b18fd68f92d57e12debd4cc95f8b67'),
    ('0253118', 735, '895f29989114c679e33b86503a5297042f01a97a95546f9a87cbd5a47cbb88cb'),
    ('0455681', 521, '72062c498abf8fa6e46419539a3c4ca34695fec1dd502e5c83847cc279b5381e'),
]
rows = {}
for path, (decree, count, digest) in zip(sys.argv[1:], manifests, strict=True):
    if hashlib.sha256(Path(path).read_bytes()).hexdigest() != digest:
        raise ValueError(f'Unexpected source {decree}')
    start = len(rows)
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages[2:]:
            table = page.extract_table()
            if not table or 'biologico' not in table[0][-1]:
                raise ValueError(page.page_number)
            for maker, _, number, name, category, flag in table[1:]:
                number = ''.join(number.split())
                if (not re.fullmatch(r'[0-9]{7}/[0-9]{2}', number) or number in rows or
                        not re.fullmatch(r'[0-9]{5}/[0-9]{2}', maker) or flag not in ('S','N') or not name):
                    raise ValueError(number)
                rows[number] = [maker, ' '.join(name.split()), decree, flag, 'borlanda' in category.lower()]
    if len(rows) - start != count:
        raise ValueError(f'Incomplete extraction {decree}')
print('{')
print(',\n'.join('  '+json.dumps(k)+': '+json.dumps(v, ensure_ascii=False) for k,v in sorted(rows.items())))
print('}')
