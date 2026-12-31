<p align="center"><img src="build/icon.png" width="96" alt="小书 Little Library logo"></p>
<h1 align="center">小书 Little Library</h1>
<p align="center">Read your own books, and hear them in a natural voice. Free and offline, on Windows and Android.</p>
<p align="center"><a href="#中文">中文</a></p>

![The home screen, a shelf of books, a book being read aloud, and a note written beside the page](docs/pictures.png)

## Download

| | |
|---|---|
| **Windows** | [Little-Library-Setup.exe](https://github.com/pinganrufeng/little-library/releases/latest/download/Little-Library-Setup.exe) |
| **Android** | [Little-Library.apk](https://github.com/pinganrufeng/little-library/releases/latest/download/Little-Library.apk) |
| Older 32-bit Android phones | [Little-Library-older-phones.apk](https://github.com/pinganrufeng/little-library/releases/latest/download/Little-Library-older-phones.apk) |

Windows may show a blue warning because the app isn't signed yet. Click **More info**, then **Run anyway**. Android asks you to allow installs from your browser.

On Android the voice is one more download of 68 MB, inside the app. After that it works without internet. New versions come through **Settings → Updates**.

## What it does

- **Build your own library.** Add a book, pick its category and the month you want to read it. Research papers get a shelf of their own.
- **Listen when your eyes are tired.** There are 10 English voices and one Chinese voice, all made on your own device. The page follows the voice, and the **1×** button on the player makes it slower or faster.
- **Open what you have.** It reads EPUB, PDF, Word, text and web page files. Scanned PDFs open as they are, without the voice.
- **Find your place quickly.** A side panel shows the chapters, or small pictures of the original pages.
- **Write while you read.** A small button floats beside the page, and every note ends up in one journal.
- **Remember it.** Write a question about what you read, and the app asks you later.
- **Keep the habit.** Set daily reading reminders that ring.

A new library starts with one short free book, *As a Man Thinketh*, and one open research paper about reading, so you can try everything at once.

Your books, notes and voice stay on your device. There is no account. The app goes online only when you ask for a voice, an update or a free copy.

## What's new

- **1.3.1:** On Android, updates now come through your browser.
- **1.3.0:** A faster natural voice, and updates from inside the app.
- **Coming next:** a slider for the reading speed, from 0.5× to 2×. It is already in the code here.

Found a problem? [Tell us here](https://github.com/pinganrufeng/little-library/issues).

## Build it

```sh
npm install
node scripts/voices.js   # the voice models, 85 MB
npm start                # run it on a computer
```

- Windows installer: `npx electron-builder --win dir --x64`, then `makensis -DVER=1.3.1 build/setup.nsi`
- Android: `gradle assembleRelease` in `android/`, with your own key in `KEYFILE` and `KEYPASS`

The code is under the [MIT licence](LICENSE). The voices and libraries have their own licences: see [LICENSES.md](LICENSES.md). The English voice, Supertonic 2, comes with [rules on use](LICENSE-Supertonic.txt).

## 中文

小书可以打开你自己的书，用自然的声音读给你听。免费，不用上网，Windows 和安卓都能用。

- **下载：** [Windows](https://github.com/pinganrufeng/little-library/releases/latest/download/Little-Library-Setup.exe) · [安卓](https://github.com/pinganrufeng/little-library/releases/latest/download/Little-Library.apk)
- 支持 EPUB、PDF、Word、文本和网页文件。扫描版 PDF 直接看原版，不能朗读。
- 有 10 种英文声音和 1 种中文声音，都在你的设备上合成，页面跟着声音走。按播放栏上的 **1×** 可以调快慢。
- 想法都写在同一本日记里，看书时旁边有一个小按钮。
- 书和论文各有书架，按月份和类别排好。每天可以响铃提醒你读书。
- 可以给自己写问题，过些日子应用会再问你，帮你记住读过的内容。
- 书、笔记和声音都留在你的设备上，不用注册。以后在**设置 → 更新**里升级。
