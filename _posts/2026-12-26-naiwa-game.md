---
date: 2026-12-26 01:00:00
layout: post
title: 合成大奶娃：小站上线了一款奶蛙小游戏
subtitle: 从奶蛙 v1 到神奶蛙，打开网页就能玩
description: 小站新上线「合成大奶娃」：一款零依赖的纯前端合成小游戏，11 个等级、自研物理、支持手机，点开就能玩。
image: https://xxliam.github.io/assets/img/uploads/naiwa-tujian.png
optimized_image: https://xxliam.github.io/assets/img/uploads/naiwa-tujian.png
category: life
tags:
  - game
  - 合成大奶娃
  - 奶蛙
  - 小游戏
game_url: /naiwa/
pin: true
author: xxliam
---

小站多了一个可以玩的角落 —— **「合成大奶娃」**，也叫奶蛙游戏。它是一个纯前端的合成小游戏，打开网页就能玩：不用登录，不用下载，手机上也能直接上手。

## 怎么玩

规则很简单：移动鼠标或手指瞄准，点击（触屏是松手）把奶蛙投进盒子；两只相同等级的奶蛙撞在一起，就会合成更高一级。

- 共有 **11 个等级**：奶蛙 v1 → 奶蛙 v2 → … → 奶蛙 v10 → **神奶蛙**
- 开局只会随机掉落前 5 级（奶蛙 v1 ～ 奶蛙 v5），后面的等级要靠一路合成
- 奶蛙卡在警戒线上方、并且停住累计超过 1.5 秒，本局结束
- 每 2000 分攒一枚复活币，越线时可以用它清掉警戒线以上的奶蛙，继续这一局
- 两只神奶蛙撞在一起会一起炸掉，额外加 500 分，并送一枚复活币

键盘也能玩：`←` `→` 微调位置，空格 / 回车投放，`R` 重开。音效是 WebAudio 实时合成的，点 **「设置」** 可以拖动滑条调节音量，拉到最左就是静音。

## 关于这个改编版

这个游戏的原作是 [YHSome](https://github.com/YHSome) 的 [《合成大奶娃》（BigNaiWa）](https://github.com/YHSome/BigNaiWa)，原作在线玩：[yhsome.github.io/BigNaiWa/](https://yhsome.github.io/BigNaiWa/)。物理引擎（PBD）、按贴图轮廓生成的碰撞箱都是原作者手写的，零依赖、零构建。

我把原作搬到了小站的 `/naiwa/` 下，并做了一些改编：

- 等级名称改为 **奶蛙 v1 ～ v10 + 神奶蛙**
- 移除了赞助二维码和原来的在线排行榜，把排行榜弹窗换成了「作者简介」
- 把原来的静音开关改成「设置」按钮，音量用滑条调节
- 适配了站内路径与静态资源，部署在 GitHub Pages

这个改编版仅供学习娱乐使用，原作及素材版权归原作者所有。喜欢的话可以去给原作者点个 star。

## 来玩吧

- 在线游玩：[xxliam.github.io/naiwa/](https://xxliam.github.io/naiwa/)
- 原作仓库：[github.com/YHSome/BigNaiWa](https://github.com/YHSome/BigNaiWa)
- 原作者博客：[yhsome.github.io](https://yhsome.github.io/)
