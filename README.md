# 수학 시험 연습

주차를 고르면 시험 범위 문제가 랜덤으로 크게 뜨는 연습 페이지. 전용 아이디로 로그인해야 문제가 보임. 맞음·틀림 기록은 기기마다 따로 남음.

- `index.html` 화면 전체
- `problems.enc`, `s/*.enc` 암호화된 문제와 해설 그림. 열쇠는 Supabase `me_key`
- `setup.sql` DB 설정 (`me_login` 아이디·비밀번호, `me_key` 열쇠)
- `tools/pack.py` 문제 파일 암호화·복호화

새 주차: `pack.py --open`으로 풀기 → `problems.json`의 `weeks`, `names`, `dim`, `text`와 `s/번호.webp` 추가 → `pack.py`로 다시 암호화
