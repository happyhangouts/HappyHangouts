#!/bin/sh
# Fallback master for ffmpeg 6 (the library's mux.sh needs ffmpeg 7): two-pass loudnorm to −14 LUFS / −1.5 dBTP, AAC 192k, picture copied.
# usage: sh tools/mux_ff6.sh video.mp4 mix.wav out.mp4
set -e; LC_ALL=C; export LC_ALL
V="$1"; A="$2"; O="$3"
J=$(ffmpeg -hide_banner -nostats -i "$A" -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
g() { echo "$J" | sed -n "s/.*\"$1\" : \"\(.*\)\".*/\1/p"; }
F="loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset):linear=true,aresample=192000,alimiter=limit=0.8:level=false:attack=1:release=50,aresample=48000"
ffmpeg -hide_banner -loglevel error -y -i "$V" -i "$A" -map 0:v -map 1:a -c:v copy -af "$F" -c:a aac -b:a 192k -shortest -movflags +faststart "$O.tmp.mp4"
mv "$O.tmp.mp4" "$O"
ffmpeg -hide_banner -nostats -i "$O" -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|Peak):" | tr -s ' ' | tr '\n' ' '; echo; echo "$O"
