"""Derive the local snapshot from Ministry of Health open data (IODL 2.0)."""
import csv
import hashlib
import json
import sys
from pathlib import Path
from datetime import datetime

source = Path(sys.argv[1])
if hashlib.sha256(source.read_bytes()).hexdigest() != '2f605f7485b7f8b95b4d0ef1fe99e57c2648a91a41709a5be2620f79454adbbf':
    raise ValueError("Unexpected edition. Review the date and source before updating.")


def iso(value):
    return datetime.strptime(value, "%d/%m/%Y").date().isoformat() if value != '-' else None


products = {}
with source.open(encoding='utf-8-sig', newline='') as stream:
    for row in csv.DictReader(stream, delimiter=';'):
        if row['sostanze_attive'] != 'SULPHUR (ZOLFO)':
            continue
        key = row['num_registrazione']
        if key in products:
            raise ValueError(key)
        products[key] = dict(name=row['denominazione_prodotto'], status=row['stato_amministrativo'],
                             start=iso(row['data_registrazione']), end=iso(row['data_scadenza_autorizzazione']),
                             revoked=iso(row['data_decorrenza_revoca']))
if len(products) != 396:
    raise ValueError("Incomplete catalogue")
print('{')
print(',\n'.join('  '+json.dumps(k)+': '+json.dumps(v, ensure_ascii=False) for k,v in sorted(products.items())))
print('}')
