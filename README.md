# FrameLab App

FrameLab is a portable Windows app for inspecting, color grading, and exporting video. Open an MP4 or MOV, check its resolution and frame rate, then adjust the look or export an MP4 for TikTok, Reels, or Shorts. The app is available in English and Vietnamese.

- **Inspect video** to check codec, resolution, frame rate, bitrate, and duration.
- **Color grade** with a live before-and-after preview, presets, and controls for color and detail.
- **Export locally** with the bundled native FFmpeg engine. Choose your resolution, frame rate, and quality settings.

## Windows download

The Windows ZIP is pending publication in this repository. [FrameLab-App releases](https://github.com/Thinking1x/FrameLab-App/releases)

The portable app requires 64-bit Windows 10 or 11. When the package is available, download **FrameLab-Engine-win64.zip**, extract the entire folder, and double-click **FrameLab.exe**. Python and FFmpeg are bundled, so you can open the app without running an installer or using npm.

Your videos stay on your PC when you use the bundled engine. Manage usage statistics in **Settings → Usage statistics**.

## Interface source

The [interface snapshot](interface/src/) includes the app shell, dark theme, home and download pages, settings, hardware status, and color-grading controls. It includes the English and Vietnamese strings. The source is from FrameLab commit `1c94f4e`.

Use this snapshot as a reference for the interface. The components import application state, media workers, and engine modules from the full FrameLab project.

The interface source is available under the [MIT License](LICENSE).
