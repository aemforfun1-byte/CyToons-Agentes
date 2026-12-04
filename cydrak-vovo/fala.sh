#!/bin/bash
# uso: fala.sh entrada.opus saida.mp3
ffmpeg -loglevel error -y -i "$1" -af "silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.6:stop_threshold=-45dB,asetrate=48000*0.78,aresample=48000,atempo=1.12,lowpass=f=5000,aecho=0.8:0.85:60|180:0.35|0.2,volume=1.6" "$2"
