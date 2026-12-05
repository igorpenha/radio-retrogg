# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Android and Windows builds

The Android wrapper uses Capacitor and is already generated in `android/`. It requires a JDK and Android SDK (installing Android Studio provides the SDK tools). In PowerShell, point the build to the Android Studio JDK and SDK, then build a debug APK:

```powershell
$env:JAVA_HOME = "$env:ProgramFiles\Android\Android Studio\jbr"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
npm run android:apk:debug
```

The APK is written to `android\app\build\outputs\apk\debug\app-debug.apk`. For a release APK, configure Android signing credentials in Gradle before building; do not distribute an unsigned release build.

The Windows desktop wrapper uses Electron and NSIS. Build the installer with:

```powershell
npm run desktop:build
```

The installer is written to `release\`. The NSIS configuration creates both a Desktop shortcut and a Start Menu shortcut.
