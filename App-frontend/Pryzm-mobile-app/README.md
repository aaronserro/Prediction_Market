# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

## Production API and fixture mode

The checked-in local environment targets the production API:

```dotenv
EXPO_PUBLIC_API_URL=https://api.pryzm.ca
EXPO_PUBLIC_FIXTURE_DATA=false
```

- `false` uses production Bearer authentication plus the existing ordinary-user and role-gated administrator routes.
- `true` explicitly enables the isolated visual fixture experience, including synthetic data and session-only mutations.
- If the fixture variable is missing or invalid, production API mode remains enabled.

### Mobile administrator console

Sessions whose `/auth/me` response includes `ROLE_ADMIN` open the `/admin` console after login. Administrators can:

- review real user, pending-fund-request, and active-market totals;
- create users and administrators, including MFA authorization for administrator creation;
- inspect and deactivate users or make idempotent direct wallet deposits;
- review, approve, and reject paginated fund requests; and
- create, filter, update, close, and resolve prediction markets.

The mobile UI uses the same production endpoints as the web application with the SecureStore Bearer token. Backend authorization remains authoritative: an ordinary user token receives `403` from administrator endpoints even if a route is opened directly. Fixture mode does not grant, simulate, or populate administrator access; administrator screens always represent server data.

Expo inlines `EXPO_PUBLIC_*` values into the client bundle. Restart Metro after changing the value:

```bash
npx expo start --clear
```

Do not store secrets in `EXPO_PUBLIC_*` variables. Redis is backend-only and must never be configured in Expo. Watchlist persistence, comments, a global activity feed, rankings, notifications, and extended profile fields remain deferred because the ordinary-user API does not expose those contracts.

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
