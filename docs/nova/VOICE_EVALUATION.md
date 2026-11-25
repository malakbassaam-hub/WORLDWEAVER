# HUMANOVA / NOVA — Voice Evaluation (Kokoro-82M)

## Test sentence (used for all voices)

> "What if the world could adapt to people, instead of people having to adapt to it? Welcome to HUMANOVA. I'm NOVA, and I'll be your guide through human possibilities."

## Kokoro-82M voices under evaluation

| Voice ID | Gender | Suggested use | Status |
|---|---|---|---|
| `af_heart` | Female | Warm, empathetic guide | Candidate |
| `af_nova` | Female | Bright, clear museum guide | Candidate |
| `af_bella` | Female | Soft, gentle narrator | Candidate |
| `bf_emma` | Female | Professional, articulate | Candidate |

## Local generation requirements (not yet available in this workspace)

- **Python 3.10+** with `torch` installed (CUDA optional, CPU works)
- **Kokoro-82M** model weights (open-weight, from hexgrad/Kokoro-82M on Hugging Face)
- **FFmpeg** for audio optimization (44.1 kHz, mono, 128 kbps MP3 or WAV)

None of these are present in the current workspace. Audio samples **have not been generated**.

## Owner action required

1. Install Python, `torch`, and Kokoro-82M locally
2. Generate one sample per voice using the test sentence above
3. Optimize each sample with FFmpeg: `ffmpeg -i input.wav -ar 44100 -ac 1 -ab 128k output.mp3`
4. Place samples in `assets/audio/nova/` with filenames matching the voice ID (e.g. `af_heart.mp3`)
5. Update `src/nova/voiceConfig.ts` to point `audioUrl` at each generated file
6. Listen to all four samples and select the NOVA voice — **owner approval required before finalizing**

## Audio configuration

See `src/nova/voiceConfig.ts` for the voice→audio mapping. Each destination in `src/nova/tourFixtures.ts` has `audioUrl: null` — replaced when samples are generated.

## Fallback behavior

If audio files are missing, the tour continues with subtitles only. The `AudioSubtitle` class handles missing audio gracefully (see `src/nova/audioSubtitle.ts`).

## License

Kokoro-82M is an open-weight model. Check the Hugging Face model card for usage terms before distribution.
