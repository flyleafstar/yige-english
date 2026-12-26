# 一格英语 · Demo 1.4

拍下课本，练习关键词拼读，跟着绘本原图逐句听读、录音，再连起来听自己读的故事。家长可以设置星星奖励。

## 快速体验

在仓库根目录运行 `python3 serve.py`，打开 [一格英语](http://127.0.0.1:18732/)。

- 试用单词课，点「拍照建课 → 用示例课本试试识别」，确认词表后生成练习。
- 试用跟读，点「绘本跟读 → 新建绘本」，选取自己的英文正文照片，核对句子并保存。录音时需允许麦克风权限。
- 家庭照片、个人录音及备份不随源码提供。浏览器会按网址分别保存学习进度，换设备前请先备份。

## 启动

Mac 端运行仓库根目录的 `启动一格英语.command`，或在此目录执行 `python3 serve.py`。本机服务监听 `127.0.0.1:18732`，只提供 web 里的静态文件。启动器使用这台 Mac 已装好的 `/usr/bin/python3`。业务逻辑全在浏览器运行，无需安装 Node、申请密钥或注册账号。浏览器按来源隔离数据，换端口、协议或域名之前请先导出备份。

## 以后部署到 iPad

1. 在干净的副本中执行 `python3 build.py`，使用 `web/` 的内容作为静态站点根目录，保留目录层级并随附 `licenses/`，确保入口是 index.html。若有 `web/local/`，务必排除。设置受信任的 HTTPS 地址，建议只向家庭成员开放。
2. 保证 JS 与 webmanifest 的 MIME 类型正确，并按原样提供 `vendor/eng.traineddata.gz` 二进制文件，避免托管服务自动把所有路径改写到首页。如果设置内容安全策略，需要允许同源 worker、WebAssembly、blob 音频与 data 图片。无须服务器端数据库或上传接口。
3. 在 iPad 的 Safari 打开网址，使用分享菜单添加到主屏幕。先打开主屏幕版本并在联网状态等待资源缓存，再进行录音、备份导入和离线测试。[Apple 官方步骤](https://support.apple.com/zh-cn/guide/ipad/ipad8f1f7a29/ipados) 及 [麦克风与摄像头的安全上下文要求](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)。
4. 仅运行 Mac 上的 HTTP 本机服务无法在 iPad 获取麦克风的安全上下文。当前交付未做公网部署。iPad 真机仍需验收权限、照片格式、休眠唤醒、静音开关、文件保存位置和多次冷启动后的本地数据。

## 代码与数据

- `web/app.js` 处理页面、录音确认流程、打卡和贴纸。练习进度在点下一题或保存后写入，当天同课可继续。
- `web/lessons.js` 存放词表、组合、课程推断和干扰项规则。`web/scan.js` 在浏览器中识别英文，单词课关闭弹窗后不再保留照片，绘本保留完整画面的 JPEG。
- `web/sound.js` 处理示范音、中文提示、单词 10 秒和绘本 30 秒录音上限和回听。可解码时转换为 16 kHz 单声道 WAV。未能解码的格式尝试保留浏览器的原始音频，跨设备能否播放取决于目标浏览器。
- `web/store.js` 使用 IndexedDB 数据库 lili-phonics。状态与音频在同一事务提交，二进制以 ArrayBuffer 写入。ZIP 备份按日期分目录，包括原始练习索引 lili.json。当前导入接受应用导出、未重新压缩、250 MB 以内的原始包。适合首期家庭试用，大量长期录音仍需分批备份方案。
- App 通过 service worker 预缓存本地资源，具体清单由构建脚本生成。更改 web 资源后运行 `python3 build.py` 更新 `web/sw.js`，重新打包并部署。更新时先关掉使用旧版本的页面，再打开。清除浏览器数据可能删除录音，请先做备份。

## 本轮验收

- 已在本机 Chrome、WebKit 26 自动化浏览器中通过示例图及另一张轻微倾斜的测试图识别、建课、换课、答错重试、进度恢复、三关和贴纸打卡。
- Chrome 已验证模拟麦克风录音、重录、单条下载、刷新回听、删除、ZIP 导出、导入新环境、重复导入、生成重练课程，以及拒绝麦克风时的自主跟读。单条下载与 ZIP 中同一段内容逐字节相同。
- WebKit 用 Web Audio 合成输入流播放内置单词代替麦克风，验证触屏操作、录音、回放、保存和刷新后回听。发现并修正了 WebKit 环境不能直接持久化 Blob 的问题。
- Chrome 在断网条件下通过缓存重开、示例图片识别和发音练习。检查了 1366×860、1024×768、834×1194、390×844 等视口。测试使用独立的临时浏览器上下文，没有录制家庭成员声音。
- 已使用家庭提供的 9 张真实绘本照片验收，尚未验证实体摄像头、真实儿童声音和 iPad 真机。儿童自主复习意愿和长期学习效果需要家庭试用。

## 照片建课更新

- 拍照仍为单张。相册支持一次选择 1 至 12 张图，按顺序在浏览器中处理。优先选词表和拼读练习页，剩余正文词可补选。单次最多 64 词，超过 8 词分组。每节仍使用原有的 1 至 8 词存档格式。
- `web/layout.js` 处理局部明暗和线条，`web/select.js` 依据英文识别的行列、位置、字号和置信度选词。表格内置信度低的词以橙色提示核对。不会把看不清的封面硬凑成一课。照片处理不能保证每次正确。
- `web/plan.js` 排序和分课。选词完成后才使用 `web/longA.js` 的美式英语读音索引，给部分词标出长元音 a 的拼写。读法有分歧时保留整词示范。并非所有词都提供逐音听读。新录入的 26 个整词示范音与长元音示范在本机合成，`web/moreAudio.js` 仅参与播放。
- `web/local/` 只供这台 Mac 打开本次真实导出包。名称按封面标注，课程和词来自应用备份。该目录不进入网页部署包或离线缓存。不要将这个本机目录公开托管。该目录已设为 Git 忽略。
- 批量测试采用独立浏览器资料。9 张图合并得到 24 个词表词和 6 个额外词，分 7 节课。单靠这组输入不能推断其他绘本的识别率。

## 绘本跟读

- `reader.html` 与首页共享同源 IndexedDB。以照片整页和句子为单位存储，书架、成长档案均可进入。照片按原比例保留，最长边最多 1900 像素，存为 JPEG。原图中拍到的其他内容也会保存。
- `storyscan.js` 在浏览器中先找词行，再估计弯曲文本的基线，对比页面识别与逐行识别，保留句子的原图位置。前文中有唯一匹配时可能补全被遮挡的首字母。橙黄色核对提示用于提醒家长检查。按图上从上到下的顺序读，不能保证自动识别所有版式。
- `reader.js` 管理分句示范、播放、自动翻页、续读、重录和整本 WAV 导出。也可以随时导出已录部分，按 16 kHz 单声道合成，句间留 0.35 秒。超过 40 分钟可用备份保留分句音频。重录仅在保存后替换旧版本。每本限 40 页，每页限 100 句，每句最多 500 字符。
- `store.js` 的 books 字段和二进制资源随 ZIP 导出，兼容早先仅有单词的备份。家庭备份导入只合并新记录，若需在已有同本书的设备恢复另一个朗读版本，从书架导入单本 ZIP，选择另存副本。注意总备份大小限制为 250 MB，大量绘本建议分册备份。
- 这次示例在 Mac 的 `web/local/story.zip`。应用生成 6 页 19 句后，开发机按识别结果用本地 Kokoro af_bella 合成英文示范并附入 ZIP。识别过程不使用示范文本。新书使用设备上的本地英语朗读声音。部署包中不含家庭照片、图文书包或录音，需另在 iPad 端导入绘本 ZIP。
- 安装包中内置网站代码。请勿将 `web/local` 一起发布。

## 拼读与奖励

- `web/keywords.js` 统计正文的英文词，优先选择能可靠拼读的常用词及本阶段的长元音 a，过滤常见虚词，最多取 5 个。遇到不确定的读音只示范整词。书页先由 OCR 生成可校对的句子，生成后即进拼读。原绘本也可从逐句跟读区打开拼读。
- `web/audio-export.js` 对单个单词、当前句、当前页、所有已录句提供 MP3 和 WAV。使用本地编码器和 Web Share 文件能力检测，系统不支持时可直接保存。录音输出不混入照片、教材文字或示范音。ZIP 才能恢复绘本。
- `web/rewards.js` 在同一份本地档案中保存家长设置、奖品图片、兑换记录。按关卡、关键词轮次、首次录齐书页计星。通过任务编号去重，余额由任务总数减去已兑换星数得出。旧版在此浏览器留下的进度会在首次打开后计入。导入外部练习备份不赠星，导出也不含星星、家长口令校验值、奖品或兑换记录。导入包不是家庭账户迁移功能。
- 密码用 Web Crypto 生成随机盐和 PBKDF2 校验值。输错 5 次暂停 30 秒。家长需首先设定密码，无在线找回。专注时离开后返回或刷新均要求解锁，应用内正常导航不受影响。这里只用于日常防误触，浏览器本地数据和导出的文件都未做密码加密。防止切换 App 必须结合 [iPad 引导式访问](https://support.apple.com/zh-cn/111795)。
- 请只在同一浏览器打开一个练习页面。并发写入会检查版本，拒绝覆盖另一标签页较新的记录。当前无云同步，未在微信或真实 iPad 上验收。

## 复测

依赖 Python Playwright、Chrome 与兼容的 Playwright WebKit。此次 Chrome 使用 Playwright 1.66.1，WebKit 使用 Playwright 1.55.0 对应的 WebKit 26。单独开测试端口，避免碰到日常档案。

```sh
python3 serve.py --port 18733
# 在另一个终端运行
python3 tests/verify.py chrome
python3 tests/verify.py webkit
python3 tests/webkit_record.py
python3 tests/offline.py
# 以下 reader 和 family 测试依赖开发机的 6 页 19 句绘本样本 web/local/story.zip，仓库不含该文件。
python3 tests/reader.py chrome full
python3 tests/reader.py wk
python3 tests/family.py chrome
python3 tests/family.py wk
# 传入本机照片路径，按需要增加张数
python3 tests/photos.py chrome /path/to/example.jpg
```

## 资源

- MP3 导出使用独立的 [LAME](https://lame.sourceforge.io/) 编码模块 [@breezystack/lamejs 1.2.7](https://www.npmjs.com/package/@breezystack/lamejs/v/1.2.7)，许可说明及源代码链接在 licenses/lamejs.txt。

- [CMUdict](https://github.com/cmusphinx/cmudict) 的发音索引由 `python3 phonics_index.py /path/to/cmudict.dict` 构建，许可见 licenses/CMUdict.txt。

- [Tesseract.js](https://github.com/naptha/tesseract.js) 和 [核心文件](https://github.com/naptha/tesseract.js-core) 7.0.0，Apache-2.0。英文模型来自 [naptha/tessdata](https://github.com/naptha/tessdata) 的 @tesseract.js-data/eng 1.0.0，使用 4.0.0_best_int。
- [Open Letter Sounds](https://github.com/purplecomputerorg/openlettersounds) 的 en-us/marin 单字母音，CC0，许可与说明随音频提供。
- [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) 与 [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) 在开发机本地生成中文引导与英文整词 MP3。使用 zf_xiaobei、af_heart 和 af_bella 合成声。网站不含模型权重。
- [Lucide](https://github.com/lucide-icons/lucide) 图标、[Nunito](https://github.com/googlefonts/nunito) 字体、[fflate](https://github.com/101arrowz/fflate) 0.8.4。对应声明见 licenses。
- 角色和场景为本项目通过内置 imagegen 生成的插画，提示词和文件位置见《插画记录.md》。练习词单和图片识别样例由本项目编制。
