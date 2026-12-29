"""배경음 2곡과 효과음을 합성해 assets/audio/에 저장한다. 표준 라이브러리만 쓴다.

python3 tools/make_audio.py          전부
python3 tools/make_audio.py sfx      효과음만

선율은 이 게임을 위해 새로 쓴 것이다. 파일만 바꿔 넣으면 다른 소리로 교체된다.
"""
import math
import random
import sys
import wave
from array import array
from pathlib import Path

RATE = 32000
OUT = Path(__file__).resolve().parent.parent / "assets" / "audio"
STEPS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def freq(name):
    """'F#5', 'Bb4' 같은 음 이름을 주파수로 바꾼다."""
    step = STEPS[name[0]] + name.count("#") - name[1:].count("b")
    return 440.0 * 2 ** ((step + 12 * (int(name[-1]) - 4) - 9) / 12)


def pulse(phase, duty):
    return 1.0 if phase % 1.0 < duty else -1.0


def triangle(phase):
    return 4.0 * abs(phase % 1.0 - 0.5) - 1.0


# ---------------------------------------------------------------- 배경음

class Track:
    """길이가 고정된 버퍼. 끝을 넘은 소리는 앞으로 돌아와 이음매 없이 반복된다."""

    def __init__(self, bpm, bars):
        self.eighth = 60.0 / bpm / 2.0
        self.size = round(bars * 8 * self.eighth * RATE)
        self.data = [0.0] * self.size

    def note(self, at, length, hz, volume, wave_type, vibrato=0.0):
        start = round(at * self.eighth * RATE)
        count = int(length * self.eighth * RATE)
        release = min(int(0.02 * RATE), count // 3)
        data, size = self.data, self.size
        phase = 0.0
        for i in range(count):
            t = i / RATE
            bend = 1.0
            if vibrato and t > 0.14:
                bend = 1.0 + vibrato * math.sin(t * 36.0)
            phase += hz * bend / RATE
            envelope = min(i / 60.0, 1.0) * (0.55 + 0.45 * math.exp(-t * 7.0))
            if i > count - release:
                envelope *= (count - i) / release
            value = triangle(phase) if wave_type == "tri" else pulse(phase, wave_type)
            data[(start + i) % size] += value * envelope * volume

    def drum(self, at, kind, volume):
        start = round(at * self.eighth * RATE)
        length, decay = {"kick": (0.16, 22), "snare": (0.17, 20),
                         "hat": (0.04, 90), "crash": (0.9, 4.5)}[kind]
        rng = random.Random(f"{kind}{at}")
        phase, held, last = 0.0, 0.0, 0.0
        for i in range(int(length * RATE)):
            t = i / RATE
            noise = rng.uniform(-1, 1)
            if kind == "kick":
                phase += (45 + 130 * math.exp(-t * 35)) / RATE
                value = math.sin(phase * math.tau)
            elif kind == "snare":
                if i % 3 == 0:
                    held = noise
                phase += 185 / RATE
                value = held * 0.75 + math.sin(phase * math.tau) * math.exp(-t * 25) * 0.5
            else:  # 심벌: 차분으로 낮은 소리를 뺀 잡음
                value = (noise - last) * 0.6
                last = noise
            self.data[(start + i) % self.size] += value * math.exp(-t * decay) * volume

    def melody(self, bars, volume, duty, first_bar=0):
        tokens = " ".join(bars).split()
        assert len(tokens) == len(bars) * 8, len(tokens)
        for i, token in enumerate(tokens):
            if token in "-.":
                continue
            length = 1
            while i + length < len(tokens) and tokens[i + length] == "-":
                length += 1
            self.note(first_bar * 8 + i, length * 0.94, freq(token), volume, duty, 0.006)

    def echo(self, eighths, amount):
        delay = round(eighths * self.eighth * RATE)
        source = self.data[:]
        for i in range(self.size):
            self.data[i] += source[i - delay] * amount

    def save(self, name):
        # 가장 날카로운 고음을 깎는다. 버퍼 끝에서 시작해 이음매를 맞춘다.
        low = self.data[-1]
        for i, value in enumerate(self.data):
            low += (value - low) * 0.62
            self.data[i] = low
        write(name, self.data, 0.8)


CHORDS = {
    "Em": ("E2", ["E4", "G4", "B4"]), "C": ("C2", ["E4", "G4", "C5"]),
    "D": ("D2", ["D4", "F#4", "A4"]), "G": ("G2", ["D4", "G4", "B4"]),
    "Am": ("A2", ["E4", "A4", "C5"]), "B": ("B1", ["D#4", "F#4", "B4"]),
    "Dm": ("D2", ["D4", "F4", "A4"]), "Bb": ("Bb1", ["D4", "F4", "Bb4"]),
    "A": ("A1", ["C#4", "E4", "A4"]), "Eb": ("Eb2", ["Eb4", "G4", "Bb4"]),
    "Gm": ("G2", ["D4", "G4", "Bb4"]),
}


def stage_music():
    a = ["E5 . E5 G5 B5 - A5 G5", "F#5 - E5 - B4 - - .",
         "C5 . C5 E5 G5 - F#5 E5", "D5 - F#5 - A5 - - .",
         "G5 . F#5 E5 B5 - G5 -", "D6 - B5 - G5 - - .",
         "A5 . A5 C6 B5 - A5 -", "F#5 - D#5 - B4 - - ."]
    a2 = a[:6] + ["A5 G5 F#5 G5 A5 - C6 -", "B5 - - - D#6 - B5 ."]
    b = ["E5 - - G5 C6 - B5 A5", "F#5 - - A5 D6 - - .",
         "B5 - G5 - E5 - G5 -", "B5 - - - - - . .",
         "C6 - B5 A5 G5 - E5 -", "A5 - G5 F#5 D5 - F#5 -",
         "B5 - A5 - F#5 - D#5 -", "B4 D#5 F#5 A5 B5 - - ."]
    chords = ("Em Em C D Em G Am B " * 2 + "C D Em Em C D B B").split()
    track = Track(148, 24)
    track.melody(a + a2 + b, 0.2, 0.25)
    track.echo(1.5, 0.28)
    for bar, chord in enumerate(chords):
        root, tones = CHORDS[chord]
        at = bar * 8
        for i, octave in enumerate([1, 1, 2, 1, 1, 2, 1, 2]):
            track.note(at + i, 0.8, freq(root) * octave, 0.3, "tri")
        for i in (1, 3, 5, 7):  # 뒷박 화음
            for tone in tones:
                track.note(at + i, 0.45, freq(tone), 0.045, 0.5)
        for i in (0, 4, 5):
            track.drum(at + i, "kick", 0.55)
        for i in (2, 6):
            track.drum(at + i, "snare", 0.34)
        for i in range(8):
            track.drum(at + i, "hat", 0.1 if i % 2 else 0.16)
        if bar % 8 == 7:  # 행진곡풍 작은북 굴림
            for i in range(8):
                track.drum(at + 6 + i / 4, "snare", 0.14 + i * 0.02)
        if bar % 8 == 0:
            track.drum(at, "crash", 0.2)
    track.save("music_stage")


def boss_music():
    melody = ["D5 D5 . F5 D5 . G#5 -", "A5 - G#5 - F5 - D5 -",
              "Bb4 . D5 F5 Bb5 - A5 -", "C#5 - E5 - A5 - - .",
              "D5 D5 . F5 A5 . D6 -", "Eb6 - D6 - Bb5 - G5 -",
              "A5 - F5 - D5 - F5 -", "E5 - C#5 - A4 - - .",
              "G5 - - Bb5 D6 - C6 -", "Bb5 - A5 - G5 - - .",
              "F5 - - A5 D6 - A5 -", "F5 - E5 - D5 - - .",
              "Bb5 Bb5 . D6 F6 - D6 -", "C6 C6 . E6 G6 - E6 -",
              "A5 - C#6 - E6 - C#6 -", "A5 A5 . A5 A5 G5 F5 E5"]
    chords = "Dm Dm Bb A Dm Eb Dm A Gm Gm Dm Dm Bb C A A".split()
    track = Track(168, 16)
    track.melody(melody, 0.18, 0.125)
    track.echo(0.75, 0.25)
    for bar, chord in enumerate(chords):
        root, tones = CHORDS[chord]
        at = bar * 8
        for i in range(16):  # 16분음표로 몰아치는 저음
            octave = 2 if i % 8 in (3, 6) else 1
            track.note(at + i / 2, 0.4, freq(root) * octave, 0.3, "tri")
            track.note(at + i / 2, 0.3, freq(root) * octave * 2, 0.05, 0.5)
            track.note(at + i / 2, 0.4, freq(tones[i % 3]), 0.05, 0.25)
        for i in (0, 1.5, 3, 4, 5.5):
            track.drum(at + i, "kick", 0.55)
        for i in (2, 6):
            track.drum(at + i, "snare", 0.38)
        for i in range(8):
            track.drum(at + i, "hat", 0.13)
        if bar % 4 == 0:
            track.drum(at, "crash", 0.22)
        if bar % 4 == 3:
            for i in range(4):
                track.drum(at + 6 + i / 2, "snare", 0.22 + i * 0.05)
    track.save("music_boss")


# ---------------------------------------------------------------- 효과음

def sound(name, seconds, function, peak, drive=0.0):
    """function(t, 상태)로 한 샘플씩 만든다. 상태에는 위상과 저역 통과 값이 남는다.
    drive를 주면 소리를 눌러 담아 묵직하게 만든다."""
    state = {"phase": 0.0, "low": 0.0, "rng": random.Random(name)}
    count = int(seconds * RATE)
    fade = int(0.01 * RATE)
    data = [function(i / RATE, state) * min(i / 20.0, 1.0, (count - i) / fade)
            for i in range(count)]
    if drive:
        data = [math.tanh(v * drive) for v in data]
    write(name, data, peak)


def noise(state, cutoff):
    """cutoff(0~1)가 낮을수록 둔탁한 잡음"""
    state["low"] += (state["rng"].uniform(-1, 1) - state["low"]) * cutoff
    return state["low"]


def turn(state, hz):
    state["phase"] += hz / RATE
    return state["phase"]


def tune(name, notes, step, duty, peak):
    """짧은 신호 음악. notes는 (음, 길이) 목록."""
    total = sum(length for _, length in notes) * step + 0.25
    data = [0.0] * int(total * RATE)
    at = 0.0
    for tone, length in notes:
        for voice, volume in ((1.0, 0.7), (0.5, 0.4)):
            phase = 0.0
            for i in range(int((length * step + 0.2) * RATE)):
                t = i / RATE
                index = int(at * RATE) + i
                if index >= len(data):
                    break
                phase += freq(tone) * voice / RATE
                fade = 1.0 if t < length * step else math.exp(-(t - length * step) * 25)
                data[index] += pulse(phase, duty) * volume * min(i / 60.0, 1.0) \
                    * (0.4 + 0.6 * math.exp(-t * 5)) * fade
        at += length * step
    write(name, data, peak)


def effects():
    exp = math.exp
    sound("shoot", 0.11, lambda t, s: noise(s, 0.7) * exp(-t * 45)
          + pulse(turn(s, 900 * exp(-t * 28) + 90), 0.3) * exp(-t * 38) * 0.6, 0.42)
    sound("enemy_shoot", 0.16, lambda t, s: noise(s, 0.4) * 1.4 * exp(-t * 30)
          + pulse(turn(s, 420 * exp(-t * 20) + 70), 0.5) * exp(-t * 25) * 0.5, 0.45)
    sound("cannon", 0.6, lambda t, s: noise(s, 0.25) * 2 * exp(-t * 9)
          + math.sin(turn(s, 40 + 170 * exp(-t * 14)) * math.tau) * exp(-t * 7) * 1.3, 0.8, 2.0)
    sound("explosion", 0.55, lambda t, s: noise(s, 0.06 + 0.5 * exp(-t * 14)) * 2.4 * exp(-t * 8)
          + math.sin(turn(s, 45 + 110 * exp(-t * 12)) * math.tau) * exp(-t * 9), 0.65, 2.5)
    sound("explosion_big", 1.2, lambda t, s: noise(s, 0.04 + 0.45 * exp(-t * 7)) * 2.8 * exp(-t * 3.8)
          + math.sin(turn(s, 34 + 110 * exp(-t * 9)) * math.tau) * exp(-t * 4) * 1.2, 0.7, 2.5)
    sound("throw", 0.2, lambda t, s: noise(s, 0.12 + t * 2) * math.sin(math.pi * t / 0.2) ** 2, 0.3)
    sound("jump", 0.14, lambda t, s: pulse(turn(s, 210 + 1900 * t), 0.5) * exp(-t * 14), 0.2)
    sound("hit", 0.09, lambda t, s: (pulse(turn(s, 1250), 0.3) * 0.5
          + pulse(s["phase"] * 1.47, 0.5) * 0.4 + noise(s, 0.8) * 0.5) * exp(-t * 50), 0.22)
    sound("soldier_down", 0.32, lambda t, s: pulse(turn(s, 330 - 620 * t), 0.4)
          * (1 if t % 0.04 < 0.028 else 0.35) * exp(-t * 8), 0.3)
    sound("hurt", 0.6, lambda t, s: pulse(turn(s, 620 * exp(-t * 3.2) + 25 * math.sin(t * 70)), 0.5)
          * exp(-t * 3.5) + noise(s, 0.4) * exp(-t * 25), 0.42)
    sound("warn", 0.42, lambda t, s: pulse(turn(s, 880 if t % 0.21 < 0.1 else 660), 0.25)
          * (1 if t % 0.105 < 0.08 else 0), 0.28)
    sound("bomb_fall", 0.5, lambda t, s: pulse(turn(s, 1500 - 1700 * t), 0.5)
          * (0.4 + 0.6 * t / 0.5), 0.13)
    sound("engine", 1.1, lambda t, s: (pulse(turn(s, 38 + 45 * min(t / 0.8, 1)), 0.35) * 0.6
          + noise(s, 0.1) * 1.6) * (0.6 + 0.4 * math.sin(t * 75)) * min(t * 6, 1, (1.1 - t) * 4), 0.5)
    tune("start", [("E5", 1), ("B5", 1), ("E6", 3)], 0.08, 0.25, 0.35)
    tune("clear", [("E5", 1), ("G5", 1), ("B5", 1), ("E6", 2), ("D6", 1), ("E6", 2),
                   ("G6", 1), ("F#6", 1), ("E6", 5)], 0.13, 0.25, 0.45)
    tune("game_over", [("B4", 2), ("A4", 2), ("G4", 2), ("F#4", 2), ("E4", 6)], 0.16, 0.5, 0.4)


def write(name, data, peak):
    loudest = max(map(abs, data))
    samples = array("h", (int(v / loudest * peak * 32767) for v in data))
    OUT.mkdir(parents=True, exist_ok=True)
    with wave.open(str(OUT / f"{name}.wav"), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes(samples.tobytes())
    rms = math.sqrt(sum(v * v for v in samples) / len(samples)) / 32767
    seam = abs(samples[0] - samples[-1]) / 32767
    print(f"{name:14} {len(samples) / RATE:6.2f}s peak={peak:.2f} rms={rms:.3f} seam={seam:.3f}")


if __name__ == "__main__":
    effects()
    if "sfx" not in sys.argv:
        stage_music()
        boss_music()
