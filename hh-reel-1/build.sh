#!/bin/sh
# One command: Happy Hangouts · Reel 1 (Isometric People Scene, 1080×1920, 30 fps)
#   sh build.sh                 uses vo_scratch.wav (the TTS guide track)
#   sh build.sh my_voice.wav    uses your own recording (keep the same pacing: the picture is timed to the lines in film.js VO)
# Output: happy-hangouts-reel1.mp4, subtitles_hinglish.srt, poster.jpg
set -e
LIB=/root/lemo-opuscar
HERE=$(cd "$(dirname "$0")" && pwd)
VO=${1:-$HERE/vo_scratch.wav}; case "$VO" in /*) ;; *) VO="$PWD/$VO";; esac
[ -f "$LIB/core/render/video.mjs" ] || { echo "set LIB to the Lemo-Opuscar library folder"; exit 1; }
PY="$LIB/.venv/bin/python"
cd "$LIB"
for l in vsco2ce vcsl salamander; do [ -d "core/audio/instruments/$l" ] || sh tools/fetch.sh instruments $l; done
node core/render/events.mjs "$HERE" --size 1080x1920
"$PY" "$HERE/audio.py" "$HERE" --vo "$VO"
node core/render/video.mjs "$HERE" --fps 30 --size 1080x1920 --workers 3 --out "$HERE/out/video.mp4"
# master: the library's mux.sh needs ffmpeg 7; on ffmpeg 6 use the two-pass loudnorm fallback
if ffmpeg -version | head -1 | grep -q "version [7-9]"; then sh core/render/mux.sh "$HERE/out/video.mp4" "$HERE/mix.wav" "$HERE/happy-hangouts-reel1.mp4" 30 0
else sh "$HERE/tools/mux_ff6.sh" "$HERE/out/video.mp4" "$HERE/mix.wav" "$HERE/happy-hangouts-reel1.mp4"; fi
node core/render/readcheck.mjs "$HERE" --size 1080x1920 > "$HERE/out/readcheck.txt" && echo "readcheck ok" || { tail -20 "$HERE/out/readcheck.txt"; exit 1; }
node "$HERE/tools/cues.mjs" "$HERE" "$HERE/out/cues.json"
"$PY" core/render/srt.py "$HERE/out/cues.json" "$HERE/subtitles_hinglish.srt"
node core/render/still.mjs "$HERE" 36.8 --q nosub=1 --size 1080x1920 --out "$HERE/out" --prefix poster_ >/dev/null
cp "$HERE/out/poster_36.8.jpg" "$HERE/poster.jpg"
echo "done: $HERE/happy-hangouts-reel1.mp4"
