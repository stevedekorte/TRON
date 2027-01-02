#!/bin/sh
# Alan-1's lines at their moments (src/briefing/message.js), lightly as a message from far off. Run from the project's root.
# canyon.mp3 stands in for journey.mp3's "Fly it out through the canyons" (6.9 to 9.05 s).
# gap.mp3 goes on "…right there" after "Put it in"; that is left out.
D=assets/source/audio/alan-briefing
L="aformat=channel_layouts=mono:sample_rates=44100,loudnorm=I=-19:TP=-3,aresample=44100"
ffmpeg -v error -y -i $D/journey.mp3 -i $D/shield.mp3 -i $D/gap.mp3 -i $D/finished.mp3 -i $D/canyon.mp3 -filter_complex "
[0]$L,asplit=4[j1][j2][j4][j5];
[j1]atrim=0:2.3,asetpts=PTS-STARTPTS,adelay=800[a];[j2]atrim=2.3:6.9,asetpts=PTS-STARTPTS,adelay=3750[b];
[4]$L,adelay=9200[c];[j4]atrim=9.05:10.75,asetpts=PTS-STARTPTS,adelay=15400[d];[j5]atrim=10.75:12.07,asetpts=PTS-STARTPTS,adelay=19600[h];
[1]$L,adelay=23400[e];[2]$L,asplit=2[g1][g2];[g1]atrim=0:2.2,asetpts=PTS-STARTPTS,adelay=29700[f];[g2]atrim=2.2:3.2,asetpts=PTS-STARTPTS,afade=t=out:st=0.9:d=0.1,adelay=32500[i];[3]$L,adelay=33750[g];
[a][b][c][d][h][e][f][i][g]amix=inputs=9:normalize=0:duration=longest,apad=pad_dur=2,highpass=f=140,lowpass=f=7000,equalizer=f=2200:t=q:w=1:g=2,acompressor=threshold=-22dB:ratio=2.5:attack=8:release=120,pan=stereo|c0=c0|c1=c0,asplit[dry][w];
[w]highpass=f=300,lowpass=f=3800,aecho=1:1:61|97|149|211|307:0.42|0.34|0.27|0.2|0.14,adelay=0|13,volume=0.5[wet];
[dry][wet]amix=inputs=2:normalize=0,volume=3dB,alimiter=limit=0.85:level=0,afade=t=out:st=37.9:d=0.8" -t 38.7 -c:a libmp3lame -b:a 128k assets/runtime/audio/alan-briefing.mp3
