#!/bin/bash
set -euo pipefail
umask 022
cd /opt/nexora-deploy
mkdir -p voice
base='https://huggingface.co/rhasspy/piper-voices/resolve/58a8b9408e89ae616f72cdef2df05ebce43aa58d/en/en_US/ljspeech/medium'
for file in MODEL_CARD en_US-ljspeech-medium.onnx.json en_US-ljspeech-medium.onnx; do
 curl --retry 2 --fail --silent --show-error -L "$base/$file" -o "voice/$file.part"
 mv "voice/$file.part" "voice/$file"
done
echo '6f52a751e2349abe7a76735eb09dc1875298c77ea2342ffd2fef79ff81b87f22  voice/en_US-ljspeech-medium.onnx'|sha256sum -c -
python3 -m venv media
media/bin/pip -q install --only-binary=:all: 'piper-tts==1.9.1' 'pillow>=11,<13' 'reportlab>=4,<5' 'pypdf>=5,<7'
media/bin/python -c 'from piper import PiperVoice;from PIL import Image; print("Narration modules available")'
