# FrameLab App

FrameLab is a video toolkit for inspecting MP4 and MOV clips, grading color during playback, and exporting MP4s. The Windows edition runs in its own window and uses native FFmpeg for local exports.

## Interface source

The [interface snapshot](interface/src/) includes the app shell, dark theme, home and download pages, settings, hardware status, and color-grading controls. It includes the English and Vietnamese strings. The source is from FrameLab commit `1c94f4e`.

Use this snapshot as a reference for the interface. The components import application state, media workers, and engine modules from the full FrameLab project.

The interface source is available under the [MIT License](LICENSE).
