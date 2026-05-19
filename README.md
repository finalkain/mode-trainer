# Jazz Mode Trainer

재즈 코드 → 스케일 트레이너. 모드별 구성음, 도수, 스케일 재생 기능 포함.

---

## GitHub Pages 배포 방법 (처음 한 번만)

### 1단계 — GitHub에 저장소 만들기

1. [github.com](https://github.com) 접속 → 로그인
2. 우측 상단 **+** → **New repository**
3. Repository name: `mode-trainer`
4. **Public** 선택
5. **Create repository** 클릭

### 2단계 — 맥미니에서 설정

터미널 열고 아래 순서대로 실행:

```bash
# 이 폴더로 이동 (mode-trainer 폴더 위치에 맞게 수정)
cd ~/mode-trainer

# package.json 의 homepage 수정
# "homepage": "https://YOUR_GITHUB_USERNAME.github.io/mode-trainer"
# → YOUR_GITHUB_USERNAME 을 실제 GitHub 아이디로 교체

# npm 패키지 설치
npm install

# GitHub 저장소 연결
git init
git add .
git commit -m "first commit"
git branch -M main
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/mode-trainer.git
git push -u origin main

# GitHub Pages 배포
npm run deploy
```

### 3단계 — GitHub Pages 활성화

1. GitHub 저장소 → **Settings** → **Pages**
2. Source: **Deploy from a branch**
3. Branch: **gh-pages** / **/ (root)** 선택
4. **Save**

### 완료

약 1~2분 후 아래 URL로 접속 가능:

```
https://YOUR_GITHUB_USERNAME.github.io/mode-trainer
```

---

## 이후 업데이트 방법

코드 수정 후:

```bash
npm run deploy
```

한 줄이면 자동으로 빌드 + 배포됩니다.

---

## 로컬 실행

```bash
npm start
# → http://localhost:3000
```
