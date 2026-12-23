#!/bin/sh
# Makes the sound and video the browser tests play: a second of ffmpeg's own
# test picture and a plain tone, as each kind of file.
cd "$(dirname "$0")" || exit 1
make() { ffmpeg -v error -y -bitexact -f lavfi -i testsrc=size=96x64:rate=5:duration=1 -f lavfi -i sine=frequency=440:duration=1:sample_rate=48000 -map_metadata -1 "$@"; }
sound() { make -map 1:a -ac 1 "$@"; }
sound -b:a 32k tone.mp3
sound -c:a aac -b:a 32k tone.m4a
sound -c:a aac -b:a 32k tone.aac
sound -c:a flac -ar 8000 tone.flac
sound -c:a libvorbis -b:a 48k tone.ogg
sound -c:a libopus -b:a 16k tone.opus
sound -c:a pcm_s16le -ar 8000 tone.wav
sound -c:a pcm_s16be -ar 8000 tone.aiff
film() { make -map 0:v -map 1:a -ac 1 -pix_fmt yuv420p "$@"; }
film -c:v libx264 -c:a aac -b:a 32k -movflags +faststart film.mp4
film -c:v libx264 -c:a aac -b:a 32k film.mov
film -c:v libx264 -c:a aac -b:a 32k film.mkv
film -c:v libx264 -c:a aac -b:a 32k -f 3gp film.3gp
film -c:v libvpx-vp9 -c:a libopus -b:a 16k film.webm
film -c:v libtheora -c:a libvorbis -b:a 48k film.ogv
film -c:v libx265 -x265-params log-level=none -tag:v hvc1 -c:a aac -b:a 32k iphone.mp4
