"""plain/ 의 problems.json 과 s/*.webp 를 암호화해서 저장소에 넣는다.
사용: ME_KEY=<me_key.k 값> python3 tools/pack.py <plain 폴더>        암호화
      ME_KEY=<me_key.k 값> python3 tools/pack.py --open <plain 폴더>  저장소 파일을 다시 풀기
plain 폴더와 열쇠는 저장소에 올리지 않는다."""
import base64, os, sys, pathlib
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
root = pathlib.Path(__file__).resolve().parent.parent
box = AESGCM(base64.b64decode(os.environ['ME_KEY']))
undo = '--open' in sys.argv
plain = pathlib.Path(sys.argv[-1])
(plain / 's').mkdir(parents=True, exist_ok=True)
(root / 's').mkdir(exist_ok=True)
if undo:
    for f in [root / 'problems.enc', *sorted((root / 's').glob('*.enc'))]:
        b = f.read_bytes()
        out = plain / 'problems.json' if f.parent == root else plain / 's' / (f.stem + '.webp')
        out.write_bytes(box.decrypt(b[:12], b[12:], None))
else:
    for f in [plain / 'problems.json', *sorted((plain / 's').glob('*.webp'))]:
        out = root / 'problems.enc' if f.name == 'problems.json' else root / 's' / (f.stem + '.enc')
        data = f.read_bytes()
        if out.exists():
            b = out.read_bytes()
            try:
                if box.decrypt(b[:12], b[12:], None) == data: continue
            except Exception: pass
        iv = os.urandom(12)
        out.write_bytes(iv + box.encrypt(iv, data, None))
