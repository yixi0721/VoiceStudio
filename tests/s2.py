import sys, os

sys.path.insert(0, os.path.dirname(__file__))
from live import call, ref

for op in sys.argv[1:]:
    call(
        op,
        op=op,
        exp="StudioQA3",
        version="v2",
        steps=[True] * 3,
        rows=[
            dict(
                name="ref.wav",
                path=str(ref),
                speaker="sys",
                text="今天的天气很好，阳光透过窗户照进房间，让人感到格外温暖。",
                language="ZH",
            )
        ],
        kind="SoVITS",
        lr=0.0001,
        batch=1,
        rank=16,
        grad=True,
        textLR=0.4,
        epochs=1,
        interval=1,
        half=True,
        latest=True,
        save=True,
        dpo=False,
    )
