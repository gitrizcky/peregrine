# Render Report

Command (from motion-graphics/src):
`npx --no-install remotion render PromoVideo --codec=h264 --pixel-format=yuv420p --output=../renders/final-promo-30s.mp4`

Timing: 1m31s wall (user 53s). Output 11.8 MB, 900/900 frames rendered and encoded.

Warnings: Remotion printed "Rendering videos requires glibc 2.35 or higher... Your system has glibc 2.34." The render nonetheless completed. The same warning appears on every `remotion ffprobe/ffmpeg` call and the tools work.

ffprobe (previews/ffprobe.json): h264, 1080x1920, r_frame_rate 30/1, duration 30.000000, nb_read_frames 900, size 11842063 bytes. Reported pix_fmt is yuvj420p (full-range 4:2:0, i.e. yuv420p with JPEG range flag), not strictly "yuv420p".

Previews: previews/render/t00s, t03s, t07s, t10s, t15s, t20s, t25s, t29s .png (extracted from the MP4).
