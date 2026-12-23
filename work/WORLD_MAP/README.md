# 백지도: 세계지도 외우기

통합사회 지리 파트를 공부하면서 세계지도를 외우는 웹페이지입니다. 휴대폰 화면을 기준으로 만들었고 PC에서도 됩니다.
서버나 빌드 과정이 없어서 `index.html`을 바로 열면 실행됩니다.

## 화면

- **지도**: 나라 / 기후 / 문화권 / 지형·바다를 보고, 누르면 수도나 기후와 암기 포인트가 나옵니다. 이름과 수도로 검색할 수 있습니다.
- **퀴즈**: 나라 찾기, 나라 이름, 수도, 기후, 문화권, 지형 찾기, 지형 이름. 틀린 문제는 그 판 끝에 한 번 더 나옵니다.
- **내 백지도**: 나라 찾기·나라 이름을 맞힌 나라에 색이 칠해집니다. 날을 두고 다시 맞히면 진해지고 틀리면 하얘집니다.

복습 간격은 맞힐 때마다 1, 3, 7, 14, 30일로 늘어납니다. 기록은 그 브라우저(localStorage)에만 저장됩니다.

## 파일

| 파일 | 내용 |
|---|---|
| `src/data-study.js` | 나라 이름, 수도, 암기 포인트, 기후, 문화권, 지형. **학습 내용은 여기만 고치면 됩니다** |
| `src/data-geo.js` | 지도 도형 (자동 생성, 직접 고치지 않음) |
| `src/data-climate.js` | 기후 도형 (자동 생성, 직접 고치지 않음) |
| `src/study.js` | 문제 만들기, 복습 간격 |
| `src/map.js` | 지도 그리기, 확대, 누른 곳 판별 |
| `src/app.js` | 화면과 버튼 |

## 테스트

```bash
node --test tests/*.test.js
node tests/e2e/mobile.cjs   # Playwright 필요
```

## 지도 데이터 다시 만들기

다른 폴더에서 `npm i world-atlas world-countries all-the-cities topojson-client topojson-server topojson-simplify d3-geo` 후:

```bash
node scripts/build-data.mjs <그 폴더>/node_modules
```

기후는 PyPI의 `kgcpy` 1.1.8 wheel을 풀고, 같은 폴더에 `pngjs`도 설치한 뒤:

```bash
node scripts/build-climate.mjs <그 폴더>/node_modules <푼 폴더>/kgcpy/kmz_int_reshape.png
```

## 자료와 표기

- 기후: Rubel 외(2017) 쾨펜-가이거 기후 구분. [doi:10.1127/metz/2016/0816](https://doi.org/10.1127/metz/2016/0816), `kgcpy`(BSD-3)에 포함된 자료를 0.25도로 줄이고 교과서의 13개 기후로 묶었습니다.
  열대 우림에 열대 몬순(Am)을, 냉대 습윤에 Ds를 넣었습니다.
- 고산 기후는 쾨펜 구분에 없어서 저위도의 서늘한 온대(Cwb·Cfb 등)와 중·저위도의 한대(E)를 고산으로 바꿔 칠했습니다. 근사치입니다.
- 온대와 냉대의 경계는 최한월 영하 3℃입니다. 서울은 온대 겨울 건조로 정리했고, 냉대로 보는 교과서도 있다고 안내합니다.

- 국경: Natural Earth 1:50m (world-atlas). 나라 정보: world-countries (ODbL). 수도 위치: GeoNames (CC BY 4.0). 라이브러리: d3-geo, topojson-client (ISC).
- 원본이 러시아로 표시한 크림반도는 우크라이나로 바꿨고, 빠져 있는 독도는 따로 찍었습니다.
- 투발루는 원본에 도형이 없어 문제로 나오지 않습니다.
- 산맥·강·사막은 위치를 외우기 위한 대략적인 표시입니다.
- 문화권 경계는 교과서마다 달라서, 분류가 갈리는 나라는 문화권 문제에서 뺐습니다.
