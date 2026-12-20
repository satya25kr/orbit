# Orbit — Firebase + Netlify starter

This is a Vite + Firebase modular-SDK starter for Orbit. It includes:
- Firebase email/password authentication and email verification email
- Firestore live feed, profile documents, comments, conversations and messages
- Firebase Storage image uploads (5 MB cap; JPEG/PNG/WebP)
- Firestore and Storage security rules
- Netlify static-site configuration

## Important status

This is an integration starter, not a deployed production service. You must create/configure your own Firebase project, add its web-app config, enable services, deploy rules, test access, and deploy the site. No Firebase project, account, credentials, or Netlify site has been created for you.

The UI currently has a working live feed, post publishing, comments, profile editing and one-to-one text messaging once Firebase is configured. Likes, image deletion cleanup, username uniqueness enforcement, chat pagination, moderation tools, rate limiting and admin workflows are not implemented yet.

## 1. Create Firebase project

1. Open https://console.firebase.google.com/ and create a project.
2. Add a Web App and copy its Firebase config.
3. In Authentication → Sign-in method, enable Email/Password.
4. In Authentication settings, configure an authorized domain for your Netlify site after deployment.
5. Create Cloud Firestore in a location close to your expected users. Choose a region carefully: database location cannot simply be changed later.
6. Enable Cloud Storage.
7. Replace the placeholder values in `src/firebase.js` with your web app config.

Firebase web config is public app configuration, not a server secret. Real access control comes from Firebase Security Rules and App Check. Never put service-account private keys or Admin SDK credentials in browser code.

## 2. Install and run locally

Requirements: Node.js LTS and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## 3. Deploy security rules

Install Firebase CLI and sign in:

```bash
npm install -g firebase-tools
firebase login
firebase use --add
firebase deploy --only firestore:rules,storage
```

Select the project you created. Keep Firestore and Storage in locked/production mode; deploy and test these rules before inviting users. Use the Firebase Emulator Suite and rules unit tests before production.

## 4. Deploy to Netlify

1. Push this project to a private Git repository you control.
2. In Netlify, choose Add new site → Import an existing project and connect that repository.
3. Build command: `npm run build`
4. Publish directory: `dist`
5. Deploy. Add your Netlify domain to Firebase Authentication → Settings → Authorized domains.
6. Test signup, email verification, login, logout, posts, uploads and two-account chat.

No environment variable is required for the standard Firebase browser config in this starter. If you later add private server-side functions, store their secrets in Netlify environment variables and never expose them to client bundles.

## Data model

- `users/{uid}` — public profile fields; keep private account data out of this document.
- `posts/{postId}` — author, text, image URL, timestamp.
- `posts/{postId}/comments/{commentId}` — comments.
- `conversations/{conversationId}` — exactly two member UIDs and chat summary.
- `conversations/{conversationId}/messages/{messageId}` — message records.

## Security notes before launch

- These rules are a starting point. Have them reviewed and test positive and negative access cases.
- Usernames are not yet guaranteed unique. Add a trusted Cloud Function/transaction-backed reservation collection before relying on usernames for identity.
- Add Firebase App Check (web reCAPTCHA Enterprise or the currently supported provider) for Firestore and Storage, then enforce it after testing.
- Add server-side rate limits and moderation/report workflows. Client-side checks are not security controls.
- Add message blocking/reporting, pagination, retention controls and abuse handling before public launch.
- For production chat, consider server-controlled conversation creation and carefully validated membership updates.
- Do not collect precise location, school, phone number or other sensitive profile details from users.
- Keep test-mode rules disabled. Never deploy `allow read, write: if true`.

## Official documentation

- Firebase Web setup: https://firebase.google.com/docs/web/setup
- Firebase Authentication: https://firebase.google.com/docs/auth/web/start
- Firestore: https://firebase.google.com/docs/firestore/quickstart
- Firestore security: https://firebase.google.com/docs/firestore/security/get-started
- Storage security: https://firebase.google.com/docs/storage/security
- Firebase App Check: https://firebase.google.com/docs/app-check/web/recaptcha-provider
- Netlify deploys: https://docs.netlify.com/site-deploys/create-deploys/
