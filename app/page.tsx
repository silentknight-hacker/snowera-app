"use client";

import React, { useEffect, useRef, useState } from "react";

type WeatherMode = "snow" | "rain" | "mist" | "clear";

interface WallpaperPreset {
  id: string;
  name: string;
  style: string;
  imageUrl?: string;
}

const DEFAULT_WALLPAPERS: WallpaperPreset[] = [
  {
    id: "alpine-night",
    name: "Alpine Midnight",
    style:
      "radial-gradient(circle at 20% 20%, #1e3a5f 0%, #0f172a 55%, #020617 100%)",
  },
  {
    id: "nordic-aurora",
    name: "Nordic Aurora",
    style:
      "linear-gradient(135deg, #042f2e 0%, #0f172a 45%, #1e1b4b 85%, #311042 100%)",
  },
  {
    id: "winter-dusk",
    name: "Winter Dusk",
    style:
      "linear-gradient(160deg, #1e293b 0%, #334155 40%, #0f172a 100%)",
  },
  {
    id: "rainy-tokyo",
    name: "Rainy Neon",
    style:
      "radial-gradient(circle at 80% 15%, #3b0764 0%, #0f172a 50%, #090d16 100%)",
  },
];

const STORAGE_KEY = "snowora_free_settings_v1";

export default function SnoworaClone() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Web Audio API refs for free ambient weather sound
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const filterNodeRef = useRef<BiquadFilterNode | null>(null);
  const soundStartedRef = useRef<boolean>(false);

  // Weather & Particle Controls
  const [mode, setMode] = useState<WeatherMode>("snow");
  const [intensity, setIntensity] = useState<number>(140);
  const [speed, setSpeed] = useState<number>(2.2);
  const [wind, setWind] = useState<number>(0.4);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  // Ambient Sound Controls
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.25);

  // Wallpaper Controls
  const [activeWallpaper, setActiveWallpaper] = useState<WallpaperPreset>(
    DEFAULT_WALLPAPERS[0]
  );
  const [customImageUrl, setCustomImageUrl] = useState<string>("");

  // UI & Live Weather Lookup
  const [hideControls, setHideControls] = useState<boolean>(false);
  const [cityQuery, setCityQuery] = useState<string>("Chennai");
  const [liveWeatherText, setLiveWeatherText] = useState<string>(
    "Snowora Free Edition • Ready"
  );
  const [loadingWeather, setLoadingWeather] = useState<boolean>(false);
  const [clock, setClock] = useState<string>("");
  const [isLoaded, setIsLoaded] = useState<boolean>(false);

  // Load saved settings from browser storage on startup
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.mode) setMode(parsed.mode);
        if (typeof parsed.intensity === "number") setIntensity(parsed.intensity);
        if (typeof parsed.speed === "number") setSpeed(parsed.speed);
        if (typeof parsed.wind === "number") setWind(parsed.wind);
        if (typeof parsed.volume === "number") setVolume(parsed.volume);
        if (parsed.cityQuery) setCityQuery(parsed.cityQuery);
        if (parsed.activeWallpaper && parsed.activeWallpaper.id !== "local-upload") {
          setActiveWallpaper(parsed.activeWallpaper);
        }
      }
    } catch {
      // Ignore storage read errors
    } finally {
      setIsLoaded(true);
    }
  }, []);

  // Auto-save settings whenever they change
  useEffect(() => {
    if (!isLoaded) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          mode,
          intensity,
          speed,
          wind,
          volume,
          cityQuery,
          activeWallpaper:
            activeWallpaper.id === "local-upload"
              ? DEFAULT_WALLPAPERS[0]
              : activeWallpaper,
        })
      );
    } catch {
      // Ignore storage write errors
    }
  }, [isLoaded, mode, intensity, speed, wind, volume, cityQuery, activeWallpaper]);

  // Initialize free procedural ambient noise once when sound is toggled on
  const toggleSound = async () => {
    const nextEnabled = !soundEnabled;
    setSoundEnabled(nextEnabled);

    if (nextEnabled && !soundStartedRef.current) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioContextClass();

      const bufferSize = 2 * ctx.sampleRate;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 900;

      const gain = ctx.createGain();
      gain.gain.value = mode === "clear" || isPaused ? 0 : volume;

      whiteNoise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      whiteNoise.start(0);

      audioCtxRef.current = ctx;
      filterNodeRef.current = filter;
      gainNodeRef.current = gain;
      soundStartedRef.current = true;
    }

    if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
      await audioCtxRef.current.resume();
    }
  };

  // Shape ambient sound to match weather mode, pause state, and volume
  useEffect(() => {
    const gainNode = gainNodeRef.current;
    const filterNode = filterNodeRef.current;
    const ctx = audioCtxRef.current;
    if (!gainNode || !filterNode || !ctx) return;

    const now = ctx.currentTime;
    if (!soundEnabled || isPaused || mode === "clear") {
      gainNode.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    if (mode === "rain") {
      filterNode.type = "bandpass";
      filterNode.frequency.setTargetAtTime(1400, now, 0.1);
      filterNode.Q.setTargetAtTime(0.7, now, 0.1);
      gainNode.gain.setTargetAtTime(volume, now, 0.1);
    } else if (mode === "mist") {
      filterNode.type = "lowpass";
      filterNode.frequency.setTargetAtTime(420, now, 0.1);
      gainNode.gain.setTargetAtTime(volume * 0.85, now, 0.1);
    } else {
      filterNode.type = "lowpass";
      filterNode.frequency.setTargetAtTime(650, now, 0.1);
      gainNode.gain.setTargetAtTime(volume * 0.45, now, 0.1);
    }
  }, [soundEnabled, volume, mode, isPaused]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close();
      }
    };
  }, []);

  // Live macOS-style menu bar clock
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClock(
        now.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  // Canvas Particle Animation Engine (Snow, Rain, Mist)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;

    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    const particles = Array.from({ length: intensity }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      radius:
        mode === "mist"
          ? Math.random() * 55 + 25
          : mode === "rain"
          ? Math.random() * 1.5 + 1
          : Math.random() * 3.2 + 1.2,
      speedY:
        mode === "rain"
          ? (Math.random() * 6 + 9) * (speed / 2)
          : mode === "mist"
          ? (Math.random() * 0.3 + 0.1) * (speed / 2)
          : (Math.random() * 1.4 + 0.6) * (speed / 2),
      drift: Math.random() * Math.PI * 2,
      opacity:
        mode === "mist"
          ? Math.random() * 0.08 + 0.03
          : Math.random() * 0.65 + 0.25,
    }));

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!isPaused && mode !== "clear") {
        for (const p of particles) {
          ctx.beginPath();

          if (mode === "snow") {
            ctx.fillStyle = `rgba(255, 255, 255, ${p.opacity})`;
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();

            p.drift += 0.015;
            p.y += p.speedY;
            p.x += Math.sin(p.drift) * 0.6 + wind;
          } else if (mode === "rain") {
            ctx.strokeStyle = `rgba(186, 230, 253, ${p.opacity})`;
            ctx.lineWidth = p.radius;
            ctx.lineCap = "round";
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + wind * 3, p.y + 14);
            ctx.stroke();

            p.y += p.speedY;
            p.x += wind * 2.2;
          } else if (mode === "mist") {
            const gradient = ctx.createRadialGradient(
              p.x,
              p.y,
              0,
              p.x,
              p.y,
              p.radius
            );
            gradient.addColorStop(0, `rgba(226, 232, 240, ${p.opacity})`);
            gradient.addColorStop(1, "rgba(226, 232, 240, 0)");
            ctx.fillStyle = gradient;
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();

            p.x += wind * 0.8 + 0.25;
            p.y += Math.sin(p.drift) * 0.15;
            p.drift += 0.005;
          }

          if (p.y > canvas.height + 20) {
            p.y = -15;
            p.x = Math.random() * canvas.width;
          }
          if (p.x > canvas.width + 40) p.x = -30;
          if (p.x < -40) p.x = canvas.width + 30;
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", resizeCanvas);
    };
  }, [mode, intensity, speed, wind, isPaused]);

  // Fetch Real-Time City Weather (Free Open-Meteo API)
  const syncLiveWeather = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    setLoadingWeather(true);

    try {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          cityQuery
        )}&count=1&language=en&format=json`
      );
      const geoData = await geoRes.json();

      if (!geoData.results || geoData.results.length === 0) {
        setLiveWeatherText(`City "${cityQuery}" not found`);
        setLoadingWeather(false);
        return;
      }

      const { latitude, longitude, name, country } = geoData.results[0];
      const weatherRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,weather_code,wind_speed_10m`
      );
      const weatherData = await weatherRes.json();
      const current = weatherData.current;
      const code = current.weather_code;

      if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86)) {
        setMode("snow");
      } else if (
        (code >= 51 && code <= 67) ||
        (code >= 80 && code <= 82) ||
        code >= 95
      ) {
        setMode("rain");
      } else if (code === 45 || code === 48) {
        setMode("mist");
      } else {
        setMode("clear");
      }

      setWind(Math.min(Math.max(current.wind_speed_10m / 15, -2.5), 2.5));
      setLiveWeatherText(
        `${name}, ${country}: ${current.temperature_2m}°C • Wind ${current.wind_speed_10m} km/h`
      );
    } catch {
      setLiveWeatherText("Could not fetch live weather — using manual mode");
    } finally {
      setLoadingWeather(false);
    }
  };

  // Upload a local wallpaper photo from your Mac
  const handleLocalFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setActiveWallpaper({
      id: "local-upload",
      name: file.name,
      style: "",
      imageUrl: objectUrl,
    });
  };

  // Reset all settings back to default
  const resetAllSettings = () => {
    localStorage.removeItem(STORAGE_KEY);
    setMode("snow");
    setIntensity(140);
    setSpeed(2.2);
    setWind(0.4);
    setVolume(0.25);
    setActiveWallpaper(DEFAULT_WALLPAPERS[0]);
    setCustomImageUrl("");
    setLiveWeatherText("Settings reset to default");
  };

  return (
    <main
      className="relative min-h-screen w-full overflow-hidden text-white select-none transition-all duration-700"
      style={
        activeWallpaper.imageUrl
          ? {
              backgroundImage: `url(${activeWallpaper.imageUrl})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }
          : { background: activeWallpaper.style }
      }
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-10"
      />

      {/* Top macOS-Style Menu Bar */}
      <header className="relative z-20 flex items-center justify-between bg-black/35 px-5 py-2 text-xs backdrop-blur-md border-b border-white/10">
        <div className="flex items-center gap-4">
          <span className="font-semibold tracking-wide text-sky-300">
            ❄️ Snowora Free
          </span>
          <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 border border-emerald-400/30">
            Free Edition • Auto-Saved
          </span>
          <span className="hidden sm:inline text-white/75">
            {liveWeatherText}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={toggleSound}
            className={`rounded-md px-2.5 py-1 transition cursor-pointer ${
              soundEnabled
                ? "bg-sky-500/30 text-sky-200 border border-sky-400/40"
                : "bg-white/10 hover:bg-white/20"
            }`}
          >
            {soundEnabled ? "🔊 Sound On" : "🔇 Sound Off"}
          </button>
          <button
            onClick={() => setIsPaused(!isPaused)}
            className="rounded-md bg-white/10 px-2.5 py-1 hover:bg-white/20 transition cursor-pointer"
          >
            {isPaused ? "▶ Resume" : "⏸ Pause"}
          </button>
          <button
            onClick={() => setHideControls(!hideControls)}
            className="rounded-md bg-white/10 px-2.5 py-1 hover:bg-white/20 transition cursor-pointer"
          >
            {hideControls ? "Show Controls" : "Clean Desktop"}
          </button>
          <span className="font-mono text-white/90">{clock}</span>
        </div>
      </header>

      {/* Floating Control Panel */}
      {!hideControls && (
        <div className="relative z-20 mx-auto mt-8 max-w-xl px-4">
          <div className="rounded-2xl bg-slate-950/65 p-6 shadow-2xl backdrop-blur-xl border border-white/15 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">
                  Snowora Desktop Atmosphere
                </h1>
                <p className="text-xs text-white/65 mt-0.5">
                  Live weather overlays, ambient sound & wallpapers — free forever
                </p>
              </div>
              <button
                onClick={resetAllSettings}
                className="rounded-lg bg-white/10 px-2.5 py-1 text-xs text-white/75 hover:bg-white/20 transition cursor-pointer"
              >
                Reset All
              </button>
            </div>

            {/* Weather Mode Selector */}
            <div>
              <label className="block text-xs font-medium text-white/75 mb-2">
                Weather Effect
              </label>
              <div className="grid grid-cols-4 gap-2">
                {(["snow", "rain", "mist", "clear"] as WeatherMode[]).map(
                  (item) => (
                    <button
                      key={item}
                      onClick={() => setMode(item)}
                      className={`rounded-xl py-2.5 text-sm font-medium capitalize transition cursor-pointer border ${
                        mode === item
                          ? "bg-sky-500/30 border-sky-400 text-white shadow-lg"
                          : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10"
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Real-Time City Weather Sync */}
            <form onSubmit={syncLiveWeather} className="space-y-2">
              <label className="block text-xs font-medium text-white/75">
                Sync With Real City Weather (Free Live Data)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder="Enter city (e.g., Shimla, Tokyo, Chennai)..."
                  className="flex-1 rounded-xl bg-white/10 px-3.5 py-2 text-sm text-white placeholder-white/40 border border-white/15 focus:outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  disabled={loadingWeather}
                  className="rounded-xl bg-sky-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-sky-400 transition cursor-pointer disabled:opacity-50"
                >
                  {loadingWeather ? "Syncing..." : "Sync Weather"}
                </button>
              </div>
            </form>

            {/* Sliders */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div>
                <div className="flex justify-between text-xs text-white/75 mb-1">
                  <span>Density</span>
                  <span>{intensity}</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={350}
                  value={intensity}
                  onChange={(e) => setIntensity(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-white/75 mb-1">
                  <span>Fall Speed</span>
                  <span>{speed.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={5}
                  step={0.1}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-white/75 mb-1">
                  <span>Wind Drift</span>
                  <span>{wind.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={-3}
                  max={3}
                  step={0.1}
                  value={wind}
                  onChange={(e) => setWind(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-white/75 mb-1">
                  <span>Audio Vol</span>
                  <span>{Math.round(volume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
            </div>

            {/* Wallpaper Switcher & Custom Upload */}
            <div className="space-y-3 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-white/75">
                  Backdrop & Wallpaper
                </label>
                <button
                  onClick={() => setActiveWallpaper(DEFAULT_WALLPAPERS[0])}
                  className="text-xs text-sky-300 hover:underline cursor-pointer"
                >
                  Restore Default
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DEFAULT_WALLPAPERS.map((wp) => (
                  <button
                    key={wp.id}
                    onClick={() => setActiveWallpaper(wp)}
                    className={`rounded-xl p-2 text-left text-xs border transition cursor-pointer ${
                      activeWallpaper.id === wp.id
                        ? "border-sky-400 bg-white/15"
                        : "border-white/10 bg-white/5 hover:bg-white/10"
                    }`}
                  >
                    <div
                      className="h-8 w-full rounded-lg mb-1.5"
                      style={{ background: wp.style }}
                    />
                    <span className="block truncate">{wp.name}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <label className="flex items-center justify-center rounded-xl bg-white/10 px-3.5 py-2 text-xs font-medium hover:bg-white/20 transition cursor-pointer border border-white/15">
                  📁 Choose Photo From Mac
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLocalFileUpload}
                    className="hidden"
                  />
                </label>

                <div className="flex flex-1 gap-2">
                  <input
                    type="text"
                    value={customImageUrl}
                    onChange={(e) => setCustomImageUrl(e.target.value)}
                    placeholder="Or paste wallpaper image URL..."
                    className="flex-1 rounded-xl bg-white/10 px-3 py-2 text-xs text-white placeholder-white/40 border border-white/15 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!customImageUrl.trim()) return;
                      setActiveWallpaper({
                        id: "custom-url",
                        name: "Custom URL",
                        style: "",
                        imageUrl: customImageUrl.trim(),
                      });
                    }}
                    className="rounded-xl bg-white/15 px-3 py-2 text-xs font-medium hover:bg-white/25 transition cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}