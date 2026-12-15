import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { SpeakerHigh, SpeakerSlash } from "@phosphor-icons/react";
import { IconKey } from "./ui";

type Pulse = [
  offset: number,
  from: number,
  to: number,
  duration: number,
  wave: OscillatorType,
];
const sounds: Record<"click" | "shutter" | "seek" | "boop", Pulse[]> = {
  click: [[0, 910, 290, 0.055, "triangle"]],
  shutter: [
    [0, 2100, 310, 0.04, "sawtooth"],
    [0.068, 1200, 180, 0.07, "triangle"],
  ],
  seek: [
    [0, 180, 490, 0.09, "triangle"],
    [0.07, 380, 95, 0.05, "square"],
    [0.125, 610, 135, 0.08, "triangle"],
  ],
  boop: [
    [0, 430, 850, 0.14, "sine"],
    [0.07, 820, 660, 0.1, "sine"],
  ],
};
type Cue = number | keyof typeof sounds;
const Sound = createContext({
  enabled: false,
  toggle: () => {},
  play: (_cue?: Cue) => {},
});
export const useSound = () => useContext(Sound);

export function SoundProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false);
  const context = useRef<AudioContext | null>(null);
  useEffect(
    () => () => {
      void context.current?.close();
      context.current = null;
    },
    [],
  );
  function tone(cue: Cue = "click") {
    if (!window.AudioContext) return;
    const audio = (context.current ??= new AudioContext());
    if (audio.state === "suspended") void audio.resume();
    const pulses: Pulse[] =
      typeof cue === "number"
        ? [[0, cue, cue * 1.5, 0.15, "triangle"]]
        : sounds[cue];
    const now = audio.currentTime;
    for (const [offset, from, to, duration, wave] of pulses) {
      const osc = audio.createOscillator(),
        gain = audio.createGain(),
        start = now + offset;
      osc.type = wave;
      osc.frequency.setValueAtTime(from, start);
      osc.frequency.exponentialRampToValueAtTime(to, start + duration);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(
        wave === "square" || wave === "sawtooth" ? 0.022 : 0.06,
        start + 0.003,
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain).connect(audio.destination);
      osc.start(start);
      osc.stop(start + duration);
    }
  }
  return (
    <Sound.Provider
      value={{
        enabled,
        toggle() {
          if (!enabled) tone();
          setEnabled(!enabled);
        },
        play(cue) {
          if (enabled) tone(cue);
        },
      }}
    >
      {children}
    </Sound.Provider>
  );
}

export function SoundKey() {
  const { enabled, toggle } = useSound();
  return (
    <IconKey label="Sound" aria-pressed={enabled} onClick={toggle}>
      {enabled ? <SpeakerHigh weight="fill" /> : <SpeakerSlash weight="fill" />}
    </IconKey>
  );
}
