# FrameLab

**A free video editor for short edits, for Windows.** Cut to the beat, add moving text and effects, put words behind your characters, and export an MP4 for TikTok, Reels or Shorts. Your videos are processed on your own PC.

[**⬇ Download for Windows**](https://github.com/Thinking1x/FrameLab-App/releases/latest/download/FrameLab-Engine-win64.zip) · [What's new](https://github.com/Thinking1x/FrameLab-App/releases/latest) · [Website](https://framelabs.pages.dev) · [Tiếng Việt](#tiếng-việt)

![The FrameLab Creator with a preview, a timeline, effects and a title](docs/creator.png)

## Install

1. [Download the ZIP](https://github.com/Thinking1x/FrameLab-App/releases/latest/download/FrameLab-Engine-win64.zip) (about 215 MB).
2. Extract the whole folder, for example to Documents. Do not start the app from inside the ZIP.
3. Double-click **FrameLab.exe**. You can continue as a guest or sign in.

Windows may show "Windows protected your PC", because FrameLab is not code-signed yet. Choose **More info → Run anyway**. Every release page shows the SHA-256 of the ZIP, so you can check your download.

After that, FrameLab tells you when a new version is out and installs it when you press **Update now**.

**You need** 64-bit Windows 10 or 11. The AI tools also need an NVIDIA, AMD or Intel graphics card with Vulkan.

## What you can do

**Edit in the Creator**

- Cut on a timeline with video layers, sounds, markers and beat marks.
- Speed ramps with graphs, slow motion, and keyframes for clips, texts and effects.
- Compound clips: put many parts into one clip and move, zoom or speed them up together.
- Ready-made effects for zooms, shakes, flashes, glitches and scene changes, with a preview of your own video.
- Auto captions for English speech, word-by-word timing and animated text looks. Letters can also invert the picture or show the video inside them.
- Cut out anime characters automatically and put text behind them.
- Split the voice from the music, change how a voice sounds, and use the built-in sound effects.

**Improve a video**

- **Color Grading** with a live before-and-after view.
- **AI Upscale** for a sharper, larger picture.
- **Frame Interpolation** for smooth 48 to 120 fps.
- **All-in-One** does several of these steps in one run and encodes the video only once.

**Check and export**

- See the codec, resolution, frame rate, bitrate and frame timing of a file.
- Export with your graphics card or your processor, one video or a whole batch.
- **FrameLab Patcher** prepares an MP4 for upload. This is experimental: no app controls what a platform does with your video afterwards.

Some AI tools download their models the first time you use them. FrameLab shows the size before it starts.

## Free, Pro and Max

| | Standard | Pro | Max |
|---|---|---|---|
| Price | Free | 6.99 USD a month or 49.99 USD a year | 12.99 USD a month or 80 USD a year |
| Exports | up to 1080p, 60 fps | up to 4K, 120 fps | up to 4K, 120 fps |
| AI Upscale | up to 1080p | up to 4K | up to 4K |
| Color Grading | main tools | all tools | all tools |
| Frame Interpolation | – | ✓ | ✓ |
| FrameLab Patcher | one video a day, up to 1080p and 48 fps | no limits | no limits |
| Your own AI agent edits with you | – | – | ✓ |

The first month of Pro costs 4.99 USD. You can also try Pro free for 7 days, once per PC: sign in and open **Settings → License**.

To buy Pro or Max, open **Contact** in the app or write to [@mespto on TikTok](https://www.tiktok.com/@mespto).

## Privacy

- Your videos are processed on your PC. FrameLab does not upload them.
- FrameLab goes online for updates, sign-in, licenses, model downloads and usage statistics.
- Usage statistics are on by default. They include a random device ID, app version, system, language, IP address, approximate location and the export features you use, but never videos or file names. You can read the full list, turn them off or delete them under **Settings → Usage statistics**.
- An AI agent is off until you turn it on. It then sees the names, texts and times of the open project, and small pictures of the video if you allow it.

## Something does not work?

Double-click **Collect debug info.cmd** in the FrameLab folder. It saves a report in the `logs` folder. Look through it first, because it can contain the names of your videos. Then send the newest report through **Contact** in the app.

**To remove FrameLab**, delete its folder. Your settings are in `%LOCALAPPDATA%\FrameLab`. Delete that folder too if you do not need them any more.

## Tiếng Việt

**FrameLab là ứng dụng dựng video ngắn miễn phí cho Windows.** Cắt theo nhịp, thêm chữ chuyển động và hiệu ứng, đặt chữ phía sau nhân vật, rồi xuất MP4 cho TikTok, Reels hoặc Shorts. Video được xử lý ngay trên máy của bạn.

1. [Tải file ZIP](https://github.com/Thinking1x/FrameLab-App/releases/latest/download/FrameLab-Engine-win64.zip) (khoảng 215 MB).
2. Giải nén cả thư mục, ví dụ vào Documents. Đừng chạy ứng dụng ngay trong file ZIP.
3. Nhấp đúp **FrameLab.exe**. Bạn có thể dùng với tư cách khách hoặc đăng nhập.

Nếu Windows hiện "Windows protected your PC", hãy chọn **More info → Run anyway**, vì ứng dụng chưa được ký số. Để đổi ngôn ngữ, bấm **English** ở góc dưới bên phải và chọn tiếng Việt.

Bản Standard miễn phí và xuất video tới 1080p, 60 fps. Bạn có thể dùng thử Pro miễn phí 7 ngày: đăng nhập rồi mở **Cài đặt → Bản quyền**.

## Source code and licenses

[`interface/src`](interface/src/) holds an early snapshot of FrameLab's interface as a reference. It is older than the app and does not run on its own. The source in this repository is under the [MIT License](LICENSE).

The Windows app includes FFmpeg, Python and other open-source software. Their licenses are in the `licenses` folder of the app.
