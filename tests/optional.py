import sys, os

sys.path.insert(0, os.path.dirname(__file__))
from live import call, ref, Path

base = Path(
    os.environ.get("STUDIO_AUDIO", r"E:\AI-Tools\VoiceStudio\Data\Models\Audio")
)
for key in sys.argv[1:]:
    if key == "frcrn":
        call(key, op="process", mode="FRCRN", files=[str(ref)], audioRoot=str(base))
    else:
        engine, folder = {
            "whisper": ("Faster Whisper", "faster-whisper-large-v3-turbo"),
            "sense": ("SenseVoice", "SenseVoiceSmall"),
            "nano": ("Fun-ASR-Nano", "Fun-ASR-Nano-2512"),
        }[key]
        call(
            key,
            op="asr",
            files=[str(ref)],
            asr=engine,
            device="cuda",
            language="auto",
            precision="float16",
            asrDir=str(base / folder),
        )
