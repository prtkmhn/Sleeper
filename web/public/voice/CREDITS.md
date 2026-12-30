The words are Lull's own (src/voice/words.json).

They are spoken by a machine, not by a person: the model phonon-31m-en by Gradium,
https://huggingface.co/gradium/phonon-31m-en, revision 92741c5b07d085ff840e26fea8ce43110b87852f,
with two voices of https://huggingface.co/gradium/phonon-voices: "Everly" (here Anna) and
"Spencer" (here Theo). Model and voices are under the Apache License 2.0,
https://www.apache.org/licenses/LICENSE-2.0. It builds on Pocket TTS and Mimi by Kyutai.

`anna.safetensors` and `theo.safetensors` are the two voice files, unchanged.
Each `.voice` file holds the lines of one set or guide for one speaker, one AAC file (m4a) after
the other; src/voice/lines.json says how long each is. scripts/voice.py made them: trimmed, 70 Hz
high pass, 3.5 dB less above about 6 kHz, levelled to -20 LUFS, mono, 48 kbit/s.

"Your own words" runs phonon-tts (MIT or Apache 2.0) by Gradium on the phone.
