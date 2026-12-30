# Nexora Studio media

The guided tour and project replays use the built app, the Nexora Studio logo, and the installed English Piper voice. They show fictional workspaces. The three replays use events from the 15 December pilot in the current interface. Each replay also has a separate slide briefing inside its download.

## Rebuild from the repository root

Use Node.js, Python 3.12, installed Google Chrome, FFmpeg with libx264, and ffprobe. Install the packages in a virtual environment. The voice file and its adjacent JSON configuration come from the pinned LJSpeech model in [the deployment recipe](../../infra/media.sh). The recorder checks the model digest before use. No site login or live project access is required.

```sh
python3 -m venv .cache/media-tools
. .cache/media-tools/bin/activate
python -m pip install 'piper-tts==1.9.1' 'playwright>=1.49,<2' 'Pillow>=11,<13' 'reportlab>=4,<5' 'pypdf>=5,<7' numpy
export NEXORA_VOICE=/opt/nexora-deploy/voice/en_US-ljspeech-medium.onnx
npm --prefix web ci
npm --prefix web run build
python docs/media/screenshots.py
python docs/media/bundles.py
python docs/media/record.py
npm --prefix web run build
```

Set `NEXORA_VOICE` to the local model path on another workstation. The configuration file must sit beside it as `en_US-ljspeech-medium.onnx.json`. Local project data and browser credentials stay outside the recording. The browser loads static files from `web/dist` and serves synthetic responses for the recorded session.

- Edit `walkthrough.json` for the tour and `replays.json` for the three replay scripts. The written name stays “Nexora Studio”. The speech engine receives a pronunciation hint.
- `scenes.py` performs the actions. `graphics.py` creates the cover and chapter bar. `record.py` uses the actual speech durations for both the chapter menu and the MP4 chapter track.
- Scenes inside the 3D building are drawn frame by frame. `record.py` stops the page’s clock, moves it forward by one video frame and takes a picture, so the walk stays smooth on a slow computer. These scenes call `studio.hold()` first and wait with `studio.rest()`. The times in `scenes.py` are seconds of the finished video.
- `screenshots.py` refreshes the office illustrations in the historical reports. Original pilot dates and test counts stay separate from the capture date.
- `bundles.py` renders the PDFs, presentation, captions, video and manifest for each sample ZIP. It uses the same renderer as the private briefing worker. Edit the supplied PDF, Word or Markdown brief separately if the original project requirements change.

After a full recording, individual scenes can be replaced from the same cache. Re-record the tour’s `replays` chapter after changing a replay poster. Always rebuild the app after packaging so the chapter menu and videos ship together.

```sh
python docs/media/record.py --only office focus prd replays
python docs/media/record.py --package
npm --prefix web run build
```

To package the tour without touching the finished replays, name any tour chapter: `python docs/media/record.py --package --only office`. Replays that are not named stay as they are.

## Check a release

Run `python qa/brand_media.py --dist --decode`. It checks chapter names, cue timing, captions, media identity, rendered documents and nested ZIP hashes. It also compares the delivered videos and posters with the last reviewed copies in `reviewed-media.json`.

When media changes, inspect every new title card and the beginning, middle and end of the affected scenes. Check the audio from each finished MP4, including the three `briefing.mp4` files inside the ZIPs. Verify the spoken name independently of the captions. Only then use `python qa/brand_media.py --dist --decode --record-review` and inspect the new hashes. The saved hashes detect an unexpected substitution of previous footage or audio.

Run `qa/studio_tour.py` and `qa/project_runs.py` with `--origin` and each of `--browser chrome` and `--browser webkit` against the deployed build. For the live screenshot gallery, run `qa/acceptance.py` into a clean folder and replace the browser report after the suite passes.
