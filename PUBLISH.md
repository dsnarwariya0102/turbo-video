# Publish checklist

## 1) One-time accounts

1. GitHub account: https://github.com/signup
2. npm account: https://www.npmjs.com/signup  
   Enable 2FA on npm (required for publishing).

## 2) Replace GitHub username

In these files, replace `YOUR_GITHUB_USERNAME` with your real GitHub username:

- `package.json`
- `react-native-turbo-video.podspec`
- `README.md` (if linked)

## 3) Push to GitHub

```bash
cd ~/Desktop/react-native-turbo-video

# init + first commit (if not done)
git init
git add .
git commit -m "Initial release of react-native-turbo-video 2.0.0"

# create private/public repo on GitHub website, then:
git branch -M main
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/react-native-turbo-video.git
git push -u origin main
```

Or with GitHub CLI:

```bash
brew install gh
gh auth login
gh repo create react-native-turbo-video --public --source=. --remote=origin --push
```

## 4) Publish to npm

```bash
cd ~/Desktop/react-native-turbo-video

# login (browser or OTP)
npm login

# verify who you are
npm whoami

# preview what will be uploaded
npm pack --dry-run

# publish public package
npm publish --access public
```

## 5) Verify

```bash
npm view react-native-turbo-video
```

Install in an app:

```bash
yarn add react-native-turbo-video
# or
npm install react-native-turbo-video
```

## Later updates

1. Bump version in `package.json` (and optionally podspec)
2. Commit + push to GitHub
3. `npm publish`

Version rules:

- bug fix → `2.0.1`
- new feature → `2.1.0`
- breaking change → `3.0.0`
