# 初芽 · 补拍一张，值得吗？

**[亲手走一次](https://damocles1-study.github.io/chuya-lab/合行/)** · [从教小芽转弯开始](https://damocles1-study.github.io/chuya-lab/初芽.html) · [下载离线实验](https://github.com/Damocles1-study/chuya-lab/releases/download/v1.0.0-demo/Chuya-Lab.zip) · [逐图结果](合行/report.json)

地图上有七块石头，手里只有十二格电。往前走一步要用一格，再拍一张看不清的路标也要用一格。你会在这个岔路口按快门吗？

[![第 25 号地图，小芽停在 11 号格，向下的指示正对石头](docs/screenshots/retake.jpg)](https://damocles1-study.github.io/chuya-lab/合行/)

*打开「显示真值」，往前一步。补拍纠正了方向，却用掉了抵达终点需要的最后一格电。再换到 203 号图，这次补拍救回一局。*

## 只看总数，会以为什么也没发生

程序用 512 张合成地图选择参数。固定策略后，在另 1,024 张地图上重走，初拍组和按需补拍组各到达 **878 次**。把相同的地图逐张配对，补拍救回 35 局，又失去 35 局，合计多用 151 格电。

[![逐像素对照 16 乘 16 的原照、二值图和模板，查看各方向得分](docs/screenshots/pixel.jpg)](https://damocles1-study.github.io/chuya-lab/合行/#eye)

*[拆开一张照片](https://damocles1-study.github.io/chuya-lab/合行/#eye)。在原照上拖动金框，找出亮度差怎样影响方向判断。模板匹配只见当前这一张图。*

[![把相机持续偏转，重新核对五种策略的到达、误读和耗电](docs/screenshots/shift.jpg)](https://damocles1-study.github.io/chuya-lab/合行/#proof)

*[换成偏转相机](https://damocles1-study.github.io/chuya-lab/合行/#proof)。初拍组到达 441 次，按需补拍组只到达 329 次。同一种偏转留到了下一张，补拍没能纠正它。*

## 一开始，只有转弯这件事

从[第一次绕路](https://damocles1-study.github.io/chuya-lab/)到[教小芽转弯](https://damocles1-study.github.io/chuya-lab/初芽.html)，问题是奖励怎么传回走过的格子。按下「顺着教」或「倒着教」，观察同一条经验按不同顺序更新动作价值。

[![把时间拖到第五步，逐项查看该格上下左右的动作价值](docs/screenshots/teaching.jpg)](https://damocles1-study.github.io/chuya-lab/初芽.html)

*停在某一步，看右侧四个方向的值怎么变。后来的[记路](https://damocles1-study.github.io/chuya-lab/记路.html)、[看路](https://damocles1-study.github.io/chuya-lab/看路.html)和[惜电](https://damocles1-study.github.io/chuya-lab/惜电.html)把走过的次数、路标和能量预算分别放进决策，最后才在「合行」里合到一起。*

## 对照同一张地图

离线包解压后打开 `初芽.html`，或直接打开 `合行/index.html`。浏览器根据地图、位置和拍次生成照片，重算每次决定。仓库里保留[事先写下的规则](合行/协议.md)、[实验细节](合行/README.md)和[早期记录](实验室/实验记录.md)。

在仓库根目录用 Python 3 和 Node.js 运行下面的检查。默认复算不需要 GPU、联网服务或额外模型文件。

```sh
python3 -B verify.py
cd 合行
python3 -I -B -S -X utf8 run.py > ../replay.json
cmp ../replay.json report.json
python3 -I -B -S -X utf8 audit.py
node verify.cjs
node session.cjs
```

Python 复算固定试验，JavaScript 另算像素距离、地图路径和配对结果。数字只反映这批合成输入，公开种子便于复现。所有画面均来自实际网页，开发有 AI 协助。没有接入真实道路、摄像头或移动设备。
