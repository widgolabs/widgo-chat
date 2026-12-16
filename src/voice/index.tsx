import { type MouseEvent, useEffect, useRef, useState } from "react";
import { useChatContext, useComposer } from "../react/context";

export type VoiceVariant = "simple" | "aura" | "wave";

export type VoiceButtonProps = {
  /** Recognition language; defaults to the document's language, then the browser's. */
  lang?: string;
  className?: string;
  /** Overrides the idle accessible name; defaults to `labels.voice`. */
  label?: string;
  /** Dictation look. `simple` is the quiet toggle; `aura` an aura; `wave` a live waveform. */
  variant?: VoiceVariant;
};

type Alternative = { transcript: string };
type Result = { isFinal: boolean; length: number; 0: Alternative };
type ResultList = { length: number; [index: number]: Result };
type ResultEvent = { resultIndex: number; results: ResultList };
type ErrorEvent = { error: string };

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: ResultEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  onend: (() => void) | null;
};

type RecognitionCtor = new () => Recognition;

/** The waveform has 24 rounded bars, one per band of the analyser. */
const BARS = 24;

const recognitionCtor = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
};

/** Dictation through the browser's speech-to-text; renders nothing without support. */
export function VoiceButton({
  lang,
  className,
  label,
  variant = "simple",
}: VoiceButtonProps): React.JSX.Element | null {
  const { labels } = useChatContext();
  const composer = useComposer();
  const Recognition = recognitionCtor();
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");
  const [wave, setWave] = useState<"live" | "idle" | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const base = useRef("");
  const final = useRef("");
  /** Set by a cancel, so the final result is dropped when the recognizer ends. */
  const discard = useRef(false);
  const alive = useRef(true);
  const stream = useRef<MediaStream | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const frame = useRef(0);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    // StrictMode mounts, cleans up and mounts again: every mount restarts the flag.
    alive.current = true;
    return () => {
      alive.current = false;
      recognition.current?.stop();
      recognition.current = null;
      if (frame.current) cancelAnimationFrame(frame.current);
      for (const track of stream.current?.getTracks() ?? []) track.stop();
      stream.current = null;
      void audio.current?.close();
      audio.current = null;
    };
  }, []);

  if (!Recognition) return null;

  // Every track and the context go as soon as dictation stops, however it stops.
  const stopMic = (): void => {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = 0;
    for (const track of stream.current?.getTracks() ?? []) track.stop();
    stream.current = null;
    if (audio.current) void audio.current.close();
    audio.current = null;
  };

  // Real mic levels: one analyser frame per animation frame, painted straight onto the bars.
  const startMic = async (): Promise<void> => {
    try {
      const media = navigator.mediaDevices;
      if (!media?.getUserMedia) throw new Error("no microphone");
      const next = await media.getUserMedia({ audio: true });
      if (!alive.current) {
        for (const track of next.getTracks()) track.stop();
        return;
      }
      stream.current = next;
      const scope = window as unknown as {
        AudioContext?: new () => AudioContext;
        webkitAudioContext?: new () => AudioContext;
      };
      const Ctor = scope.AudioContext ?? scope.webkitAudioContext;
      if (!Ctor) throw new Error("no audio context");
      const context = new Ctor();
      audio.current = context;
      const analyser = context.createAnalyser();
      analyser.fftSize = 64;
      context.createMediaStreamSource(next).connect(analyser);
      void context.resume();
      const data = new Uint8Array(analyser.frequencyBinCount);
      const step = Math.max(1, Math.floor(data.length / BARS));
      const tick = (): void => {
        analyser.getByteFrequencyData(data);
        for (let i = 0; i < BARS; i++) {
          let sum = 0;
          for (let j = 0; j < step; j++) sum += data[i * step + j] ?? 0;
          const bar = bars.current[i];
          if (bar) bar.style.transform = `scaleY(${0.15 + Math.min(1, sum / step / 180)})`;
        }
        frame.current = requestAnimationFrame(tick);
      };
      setWave("live");
      tick();
    } catch {
      stopMic();
      setWave("idle");
    }
  };

  const start = (): void => {
    const rec = new Recognition();
    recognition.current = rec;
    base.current = composer.getDraft();
    final.current = "";
    discard.current = false;
    rec.lang = lang ?? (document.documentElement.lang || navigator.language);
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result) continue;
        const text = result[0]?.transcript ?? "";
        if (result.isFinal) final.current += text;
        else interim += text;
      }
      composer.setDraft(base.current + final.current + interim);
    };
    rec.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setMessage(labels.voiceBlocked);
      } else if (event.error === "no-speech") {
        setMessage(labels.voiceNoSpeech);
      }
    };
    rec.onend = () => {
      recognition.current = null;
      stopMic();
      setWave(null);
      if (!alive.current) return;
      setListening(false);
      composer.setDraft(base.current + (discard.current ? "" : final.current));
    };
    try {
      rec.start();
      setListening(true);
      setMessage("");
      if (variant === "wave") {
        setWave("idle");
        void startMic();
      }
    } catch {
      recognition.current = null;
    }
  };

  const stop = (keep = true): void => {
    discard.current = !keep;
    const rec = recognition.current;
    recognition.current = null;
    rec?.stop();
    stopMic();
    setWave(null);
    setListening(false);
    setMessage("");
    composer.setDraft(base.current + (keep ? final.current : ""));
  };

  return (
    <>
      <button
        type="button"
        className={className}
        data-widgo-voice=""
        data-variant={variant}
        data-listening={listening ? "" : undefined}
        aria-pressed={listening}
        aria-label={label ?? (listening ? labels.voiceStop : labels.voice)}
        onClick={(_e: MouseEvent<HTMLButtonElement>) => (recognition.current ? stop() : start())}
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      </button>
      <span data-widgo-sr="" role="status" aria-live="polite">
        {message || (listening ? labels.listening : "")}
      </span>
      {variant === "aura" && listening ? (
        <button
          type="button"
          data-widgo-voice-stop=""
          aria-label={labels.voiceStop}
          onClick={() => stop()}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor">
            <rect x="6" y="6" width="12" height="12" rx="2.5" />
          </svg>
        </button>
      ) : null}
      {variant === "wave" && listening ? (
        <div data-widgo-voice-layer="">
          <div data-widgo-wave="" data-widgo-wave-state={wave ?? "idle"}>
            {Array.from({ length: BARS }, (_, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: a fixed set of bars, one per band
                key={i}
                ref={(el) => {
                  bars.current[i] = el;
                }}
              />
            ))}
          </div>
          <button
            type="button"
            data-widgo-voice-cancel=""
            aria-label={labels.voiceCancel}
            onClick={() => stop(false)}
          >
            ×
          </button>
          <button
            type="button"
            data-widgo-voice-confirm=""
            aria-label={labels.voiceConfirm}
            onClick={() => stop()}
          >
            ✓
          </button>
        </div>
      ) : null}
    </>
  );
}
