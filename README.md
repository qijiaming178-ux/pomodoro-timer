# 番茄钟 Pomodoro Timer

一个简洁的桌面番茄钟应用，基于 Electron 开发。

## 功能

- 专注 / 短休 / 长休 三种模式切换（默认 25 / 5 / 15 分钟）
- 自定义各阶段时长和长休间隔
- 阶段结束声音提醒（Web Audio 生成）
- 系统桌面通知
- 今日完成番茄数统计（本地保存，每日自动重置）
- 圆环进度可视化
- 一键跳过 / 重置

## 运行

首次运行需安装依赖：

```bash
npm install
```

然后启动：

```bash
npm start
```

## 打包成 .app（可选）

```bash
npm run build
```

打包后的 `.dmg` 在 `dist/` 目录下。

## 文件结构

- `main.js` — Electron 主进程，创建窗口和处理通知
- `index.html` — UI 结构
- `styles.css` — 样式
- `renderer.js` — 计时逻辑、状态管理、本地存储
