"""
Escribe lo que se dice en un video, una frase por renglón con su tiempo, como lo guarda el panel. Todo pasa en este equipo.
  uv run --no-project --python 3.12 --with faster-whisper guias/transcribir.py video.mp4 > guias/transcripciones/05.txt
Tarda más o menos lo que dura el video. Después se lee completa: los nombres propios son lo que más confunde.
"""
import re
import subprocess
import sys

import numpy as np
from faster_whisper import WhisperModel

NOMBRES = 'ATHENEA+, distribuidor, Tigo, ETB, Movistar, Claro, Vanti, EPM, BBVA, Banco de Bogotá, Pichincha, AV Villas, Netflix, Prime Video, Game Pass, libranza, comisión, Tienda.'
LARGA = 150

sonido = subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], stdout=subprocess.PIPE, check=True).stdout
modelo = WhisperModel('large-v3-turbo', device='cpu', compute_type='int8')
partes, _ = modelo.transcribe(np.frombuffer(sonido, np.int16).astype(np.float32) / 32768, language='es', vad_filter=True, word_timestamps=True, condition_on_previous_text=False, initial_prompt=NOMBRES)
palabras = [(p.start, p.word) for parte in partes for p in parte.words]


def texto(frase):
    return ''.join(p for _, p in frase).strip()


def cortar(frase):
    """Una frase larga se parte en la coma más cercana a la mitad."""
    comas = [i + 1 for i, (_, p) in enumerate(frase[:-1]) if p.endswith((',', ';', ':'))]
    if len(texto(frase)) <= LARGA or not comas:
        return [frase]
    en = min(comas, key=lambda i: abs(len(texto(frase[:i])) - len(texto(frase)) / 2))
    return cortar(frase[:en]) + cortar(frase[en:])


frase = []
for i, (inicio, palabra) in enumerate(palabras):
    frase.append((inicio, palabra))
    sigue = palabras[i + 1][1].strip()[:1] if i + 1 < len(palabras) else 'A'
    if palabra.endswith(('.', '?', '!', '…')) and (sigue.isupper() or sigue in '¿¡'):
        for parte in cortar(frase):
            print(f'{int(parte[0][0]) // 60}:{int(parte[0][0]) % 60:02d}', re.sub(r'(\d),(\d{3})\b', r'\1.\2', texto(parte)))
        frase = []
if frase:
    print(f'{int(frase[0][0]) // 60}:{int(frase[0][0]) % 60:02d}', texto(frase))
