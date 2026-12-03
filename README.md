# 深空截击 Deep Space Intercept

竖屏单指射击小游戏：左右拖动炮台瞄准，击落三路来袭敌机；接住升级卡后三选一强化。
无尽波次：跨 4 个星区，每 10 波出现旗舰/母舰；第 10 波起每 5 波敌机强化一级（血脉加厚、速度提升），守到防线失守为止。

- 随机事件：第 6 波起随机出现敌机突袭、陨石雨、补给空投，波次越高概率越大。
- 微信小游戏工程（`compileType: "game"`），竖屏 360×640 设计分辨率，自适应留黑边。
- 本地素材，无网络依赖；音效由 WebAudio 振荡器实时合成。
- 排行榜：微信好友榜（开放数据域）+ 本机前 5 名兜底。

## 目录

```
game.js                 游戏入口（渲染、输入、玩法、结算）
game.json               小游戏配置（开放数据域）
project.config.json     微信开发者工具工程配置
openDataContext/        好友排行榜（开放数据域，绘制到 sharedCanvas）
assets/00-15.png        精灵图（上游模板 WebP 转 PNG）
preview/index.html      浏览器预览壳（模拟 wx API，无好友榜）
LICENSE                 Apache License 2.0
NOTICE                  上游来源与修改说明
```

## 在微信开发者工具运行

1. 打开微信开发者工具，导入本目录，项目类型选“小游戏”。
2. AppID 可先用测试号；好友排行榜需要真实 AppID 与登录态，测试号下自动退化为本机榜。
3. 基础库建议 2.19.0 以上（`wx.createWebAudioContext`）。

## 浏览器预览

```bash
node preview/serve.js
# 打开 http://127.0.0.1:8793/preview/
```

预览服务对资源返回 `Cache-Control: no-store`，避免改完代码后浏览器仍使用旧 `game.js`。

预览壳把触摸、存储、音频映射到浏览器 API；没有开放数据域，因此排行榜显示本机前 5 名。

## 上线前检查

- 微信后台名称可用性：《深空截击》需在注册小游戏时确认未被占用。
- 个人主体 IAA：无内购、无强联网；排行榜如审核有异议，可只保留本机榜（移除 `openDataContext` 与相关按钮）。
- 小游戏备案、类目与隐私声明按微信后台要求提交。
- 上游为 Apache-2.0，保留 LICENSE/NOTICE；素材为上游模板内置生成的原创图。

## 调试接口

浏览器控制台或开发者工具中可通过 `__omGame` 查看状态：

```js
__omGame.state()   // 阶段、波次、血量、敌人位置等
__omGame.restart()
__omGame.openRank()
// 仅浏览器预览（wx.__dev）：
__omGame.devJump(10)   // 跳到第 10 波（含旗舰）
__omGame.devCard()     // 立即掉落一张升级卡
__omGame.devEvent(1)   // 触发敌机突袭（2 陨石雨，3 补给空投）
```
