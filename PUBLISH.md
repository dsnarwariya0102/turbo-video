# Publish `react-native-turbo-video` to npm

GitHub repo: https://github.com/dsnarwariya0102/turbo-video

## Step 1 — Create an npm account (one time)

1. Open https://www.npmjs.com/signup
2. Create account
3. Verify your email
4. Enable **2FA** (npm requires it for publishing):
   - https://www.npmjs.com/settings/~/account

## Step 2 — Open terminal in the package folder

```bash
cd ~/Desktop/react-native-turbo-video
```

If you work from the GitHub clone instead:

```bash
cd ~/Desktop/turbo-video
# or wherever you cloned https://github.com/dsnarwariya0102/turbo-video.git
```

## Step 3 — Login to npm

```bash
npm login
```

It will ask for:

- Username
- Password
- Email
- OTP from your authenticator app (if 2FA is on)

Check login:

```bash
npm whoami
```

You should see your npm username.

## Step 4 — Confirm package name is free

```bash
npm view react-native-turbo-video
```

If it says `404 Not Found`, the name is free. Good.

## Step 5 — Preview what will be published

```bash
npm pack --dry-run
```

You should see `src/`, `android/`, `ios/`, `README.md`, `LICENSE`, podspec.

## Step 6 — Publish publicly

```bash
npm publish --access public
```

First publish may ask for OTP again. Enter it.

## Step 7 — Verify on npm

```bash
npm view react-native-turbo-video
```

Or open:

https://www.npmjs.com/package/react-native-turbo-video

## Step 8 — Install in any app

```bash
yarn add react-native-turbo-video
# or
npm install react-native-turbo-video
```

Then:

```bash
cd ios && pod install
```

## Push the metadata update to GitHub (recommended)

I updated `package.json` / podspec with your GitHub URL. Commit and push:

```bash
cd ~/Desktop/react-native-turbo-video
git add package.json react-native-turbo-video.podspec PUBLISH.md
git commit -m "Add npm publish metadata for GitHub repo"
git push origin main
```

If your local folder is not linked to GitHub yet:

```bash
git remote add origin https://github.com/dsnarwariya0102/turbo-video.git
git push -u origin main
```

## Next versions later

1. Change version in `package.json`  
   - bugfix: `2.0.1`  
   - feature: `2.1.0`  
   - breaking: `3.0.0`
2. Commit + push to GitHub
3. Run `npm publish --access public` again
