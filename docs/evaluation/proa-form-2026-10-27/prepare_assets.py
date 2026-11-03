"""Package existing application captures without altering their pixels."""
import hashlib
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DEST = Path(__file__).resolve().parent
SOURCES = {
    'first-access': 'invitations/first-access.png',
    'login': 'login/desktop-1600.png',
    'forgot-password': 'auth/forgot-password/implementation.png',
    'reset-password': 'auth/reset-password/implementation.png',
    'dashboard': 'final-dashboard/shipper/implementation-1600.png',
    'locations': 'master-data/catalogs/locations-1440.png',
    'products': 'master-data/catalogs/products-1440.png',
    'packagings': 'master-data/catalogs/packagings-1440.png',
    'demands': 'master-data/quotation/shipper/list-1600.png',
    'operation': 'master-data/quotation/shipper/operation-1600.png',
    'commercial': 'master-data/quotation/shipper/commercial-1600.png',
    'carriers': 'master-data/quotation/shipper/publish-1600.png',
    'antt': 'antt-simplification/real-1600.png',
    'demand-detail': 'master-data/quotation/shipper/detail-1600.png',
    'proposals': 'master-data/quotation/shipper/received-1600.png',
    'historical': 'intelligence-central/intelligence-predictions-1600.png',
    'chat': 'intelligence/chat-contextual-real.png',
}

def main():
    (DEST / 'images').mkdir(exist_ok=True)
    manifest_path = DEST / 'images-manifest.json'
    previous = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    result = {}
    for key, relative in SOURCES.items():
        source = ROOT / 'docs/validation' / relative
        target = DEST / 'images' / f'{key}.png'
        shutil.copyfile(source, target)
        result[key] = {
            'source': str(source.relative_to(ROOT)),
            'file': str(target.relative_to(DEST)),
            'sha256': hashlib.sha256(target.read_bytes()).hexdigest(),
            **{k: v for k, v in previous.get(key, {}).items() if k.startswith('drive_')},
        }
    manifest_path.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
    print(f'{len(result)} capturas copiadas sem modificar pixels.')

if __name__ == '__main__':
    main()
