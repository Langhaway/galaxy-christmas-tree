# 星河粒子圣诞树 · 安卓 App 打包指南

本项目已完整接入 **Capacitor Android 原生工程**（`com.galaxy.christmastree`），包含：
- WebGL2 硬件加速与深空暗色沉浸启动页（无白屏闪烁）
- 自托管 MediaPipe 手势引擎与摄像头权限（离线秒开 3→2→1 手势烟花）
- 原生海报保存（`Documents/`）与原生系统分享面板（支持直发微信 / QQ / 相册）
- 原生横屏锁定与沉浸状态栏控制
- 自定义深蓝星空金色圣诞树桌面图标

---

## 方式 A：免装 Android Studio，用 GitHub Actions 云端一键生成 `.apk`（最省事）

本机无需安装 Java 或 Android Studio，只需将本项目推送到 GitHub：

1. 在项目根目录初始化并推送到你的 GitHub 仓库（公开或私有仓库均可）：
   ```powershell
   cd C:\Users\hxsd\.gemini\antigravity\scratch\galaxy-christmas-tree
   git init
   git add .
   git commit -m "init galaxy christmas tree android app"
   git branch -M main
   git remote add origin https://github.com/<你的用户名>/<你的仓库名>.git
   git push -u origin main
   ```
2. 打开 GitHub 仓库页面 → 点击顶部 **Actions** → 选中 **Build Android APK**（每次 push 会自动运行，也可以点右侧 **Run workflow** 手动触发）。
3. 等待约 3~5 分钟构建完成，在页面底部 **Artifacts** 下载 `galaxy-christmas-tree-debug-apk`，解压即可得到 **`app-debug.apk`**，传到安卓手机直接安装体验。

---

## 方式 B：本机使用 Android Studio 打包 `.apk`

如果本机已安装 Android Studio（自带 JDK 与 Android SDK）：

1. 同步最新前端代码到安卓工程：
   ```powershell
   npm.cmd run android:sync
   ```
2. 用 Android Studio 打开 `android/` 目录：
   ```powershell
   npm.cmd run android:open
   ```
3. 等待 Gradle 同步完成 → 顶部菜单选择 **Build → Build Bundle(s) / APK(s) → Build APK(s)**。
4. 构建完成后，安装包位于：`android/app/build/outputs/apk/debug/app-debug.apk`。

> 如需上架应用商店，可在 Android Studio 选择 **Build → Generate Signed Bundle / APK** 生成正式签名版 `.apk` 或 `.aab`。


---

## iPhone（iOS）与全平台 PWA 一键加桌面指南

本项目现已完整支持 **PWA（渐进式 Web 应用）**，推送到 GitHub 后除了自动打包安卓 `.apk`，还会同步触发 **Deploy PWA to GitHub Pages** 工作流（在仓库 `Settings → Pages → Source` 选 **GitHub Actions** 即可生成免费的 `https://<你的用户名>.github.io/<仓库名>/` 链接；也可直接将 `dist/` 拖进 Vercel / Cloudflare Pages）。

1. **iPhone（iOS）**：用 **Safari** 打开部署后的 HTTPS 链接 → 点击页面右上角 **「加桌面」** 查看指引，或直接点 Safari 底部 **分享 ⇪ → 添加到主屏幕**。桌面会出现金色星河圣诞树图标，打开后**全屏无地址栏、支持离线与手势模型缓存**。
2. **安卓浏览器**：Chrome / Edge 打开后点右上角 **「装桌面」** 即可原生弹窗一键安装到主屏幕（同时也可直接安装上面的 `.apk` 原生包）。
