import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Subtitles,
  Music,
  Settings,
  SkipBack,
  SkipForward,
  RotateCcw,
  RotateCw,
  PictureInPicture2,
  Upload,
  Film,
  Check,
  Loader2,
  AlertCircle,
  ChevronRight,
  Lock,
  Unlock,
} from 'lucide-react';
import { parseSubtitles, getActiveCue } from '../utils/subtitles';

function formatTime(sec) {
  if (!sec || Number.isNaN(sec) || !Number.isFinite(sec)) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function VideoPlayer({
  video,
  playlist,
  onSelectVideo,
  onNextVideo,
  onPrevVideo,
  hasNext,
  hasPrev,
  onAddLocalSubtitle,
  onAddLocalAudio,
  onOpenDriveSubPicker,
  onOpenDriveAudioPicker,
  isDriveConnected,
  resumeTime = 0,
  onProgress,
}) {
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const extAudioRef = useRef(null);
  const synthCtxRef = useRef(null);
  const synthGainRef = useRef(null);
  const hideTimerRef = useRef(null);
  const subInputRef = useRef(null);
  const audioInputRef = useRef(null);
  const lastProgressSyncRef = useRef(0);
  const appliedResumeForIdRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  const [showUnlockPrompt, setShowUnlockPrompt] = useState(false);
  const [seekFeedback, setSeekFeedback] = useState(null); // { dir: 'back' | 'forward', key: number }
  const unlockTimerRef = useRef(null);
  const lastTapRef = useRef({ time: 0, x: 0 });
  const singleTapTimerRef = useRef(null);
  const seekFeedbackTimerRef = useRef(null);

  const isTouchDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)')?.matches || navigator.maxTouchPoints > 0);

  // Active menus: null | 'audio' | 'subtitles' | 'settings' | 'videos'
  const [activeMenu, setActiveMenu] = useState(null);

  // Quality / Variant
  const [selectedQualitySrc, setSelectedQualitySrc] = useState('');
  const [selectedQualityLabel, setSelectedQualityLabel] = useState('Original');
  const [dataSaverMode, setDataSaverMode] = useState(false);

  // Audio track state
  const [nativeAudioTracks, setNativeAudioTracks] = useState([]);
  const [activeAudioId, setActiveAudioId] = useState('orig');

  // Subtitle state
  const [activeSubId, setActiveSubId] = useState(null);
  const [parsedCues, setParsedCues] = useState([]);
  const [subSize, setSubSize] = useState('md'); // sm | md | lg

  // Reset state when video changes
  useEffect(() => {
    if (!video) return;
    setErrorMsg('');
    setIsBuffering(true);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setActiveAudioId('orig');
    setNativeAudioTracks([]);
    setSelectedQualitySrc(video.src);
    setSelectedQualityLabel(video.qualityOptions?.[0]?.label || 'Original');
    setActiveMenu(null);

    if (video.subtitles && video.subtitles.length > 0) {
      setActiveSubId(video.subtitles[0].id);
    } else {
      setActiveSubId(null);
      setParsedCues([]);
    }
  }, [video?.id]);

  // Parse active subtitle track
  useEffect(() => {
    let cancelled = false;
    async function loadSub() {
      if (!video || !activeSubId) {
        setParsedCues([]);
        return;
      }
      const track = (video.subtitles || []).find((s) => s.id === activeSubId);
      if (!track) {
        setParsedCues([]);
        return;
      }
      try {
        let raw = track.raw;
        if (!raw && track.url) {
          const res = await fetch(track.url);
          if (!res.ok) throw new Error('Could not load subtitle file');
          raw = await res.text();
        }
        if (!cancelled) {
          setParsedCues(parseSubtitles(raw || ''));
        }
      } catch (err) {
        console.error('Subtitle load error:', err);
        if (!cancelled) setParsedCues([]);
      }
    }
    loadSub();
    return () => {
      cancelled = true;
    };
  }, [video, activeSubId]);

  // Stop demo synth audio cleanly
  const stopSynthAudio = useCallback(() => {
    if (synthCtxRef.current) {
      try {
        synthCtxRef.current.close();
      } catch (_) {}
      synthCtxRef.current = null;
      synthGainRef.current = null;
    }
  }, []);

  // Start demo synth audio (ambient chord) when external-synth track is chosen
  const startSynthAudio = useCallback(() => {
    stopSynthAudio();
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = isMuted ? 0 : volume * 0.12;
      master.connect(ctx.destination);

      const freqs = [220, 277.18, 329.63, 440];
      freqs.forEach((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        osc.connect(master);
        osc.start();
      });

      synthCtxRef.current = ctx;
      synthGainRef.current = master;
    } catch (e) {
      console.warn('Web Audio not available:', e);
    }
  }, [isMuted, volume, stopSynthAudio]);

  // Sync external audio or native audioTracks whenever activeAudioId changes
  const allAudioTracks = [
    ...(video?.audioTracks || [{ id: 'orig', label: 'Original Audio', lang: 'en', type: 'native' }]),
    ...nativeAudioTracks,
  ];
  const currentAudioTrack = allAudioTracks.find((t) => t.id === activeAudioId) || allAudioTracks[0];

  useEffect(() => {
    const vid = videoRef.current;
    const ext = extAudioRef.current;
    if (!vid) return;

    stopSynthAudio();
    if (ext) {
      ext.pause();
    }

    if (!currentAudioTrack || currentAudioTrack.type === 'native') {
      vid.muted = isMuted;
      if (vid.audioTracks && vid.audioTracks.length > 0) {
        for (let i = 0; i < vid.audioTracks.length; i++) {
          vid.audioTracks[i].enabled = i === 0;
        }
      }
    } else if (currentAudioTrack.type === 'native-track' && vid.audioTracks) {
      vid.muted = isMuted;
      for (let i = 0; i < vid.audioTracks.length; i++) {
        vid.audioTracks[i].enabled = i === currentAudioTrack.index;
      }
    } else if (currentAudioTrack.type === 'external' && ext) {
      vid.muted = true;
      ext.src = currentAudioTrack.src;
      ext.currentTime = vid.currentTime;
      ext.playbackRate = playbackRate;
      ext.volume = isMuted ? 0 : volume;
      if (!vid.paused) {
        ext.play().catch(() => {});
      }
    } else if (currentAudioTrack.type === 'external-synth') {
      vid.muted = true;
      if (!vid.paused) {
        startSynthAudio();
      }
    }

    return () => {
      stopSynthAudio();
    };
  }, [activeAudioId, video?.id, video?.audioTracks?.length]);

  // Sync volume & mute
  useEffect(() => {
    const vid = videoRef.current;
    const ext = extAudioRef.current;
    const isUsingExternal =
      currentAudioTrack &&
      (currentAudioTrack.type === 'external' || currentAudioTrack.type === 'external-synth');

    if (vid) {
      vid.volume = volume;
      vid.muted = isUsingExternal ? true : isMuted;
    }
    if (ext) {
      ext.volume = isMuted ? 0 : volume;
    }
    if (synthGainRef.current) {
      synthGainRef.current.gain.value = isMuted ? 0 : volume * 0.12;
    }
  }, [volume, isMuted, currentAudioTrack]);

  // Sync playbackRate
  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = playbackRate;
    if (extAudioRef.current) extAudioRef.current.playbackRate = playbackRate;
  }, [playbackRate]);

  // Controls auto-hide
  const bumpControls = useCallback(() => {
    if (isLocked) {
      setShowUnlockPrompt(true);
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = setTimeout(() => {
        setShowUnlockPrompt(false);
      }, 3000);
      return;
    }
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (isPlaying && !activeMenu) {
        setShowControls(false);
      }
    }, 3000);
  }, [isLocked, isPlaying, activeMenu]);

  useEffect(() => {
    bumpControls();
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
      if (seekFeedbackTimerRef.current) clearTimeout(seekFeedbackTimerRef.current);
    };
  }, [isPlaying, activeMenu, bumpControls]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch((err) => {
        setErrorMsg(err.message || 'Playback failed.');
      });
    } else {
      vid.pause();
    }
  }, []);

  const seekTo = useCallback((time) => {
    const vid = videoRef.current;
    if (!vid) return;
    const clamped = Math.max(0, Math.min(time, vid.duration || 0));
    vid.currentTime = clamped;
    setCurrentTime(clamped);
    if (extAudioRef.current && currentAudioTrack?.type === 'external') {
      extAudioRef.current.currentTime = clamped;
    }
  }, [currentAudioTrack]);

  const triggerSeekFeedback = useCallback((dir) => {
    setSeekFeedback({ dir, key: Date.now() });
    if (seekFeedbackTimerRef.current) clearTimeout(seekFeedbackTimerRef.current);
    seekFeedbackTimerRef.current = setTimeout(() => {
      setSeekFeedback(null);
    }, 650);
  }, []);

  const handleVideoTapOrClick = (e) => {
    e.stopPropagation();
    if (isLocked) {
      bumpControls();
      return;
    }
    if (activeMenu) {
      setActiveMenu(null);
      return;
    }

    if (!isTouchDevice) {
      togglePlay();
      return;
    }

    // Mobile / Tablet touch: detect double-tap left/right for -10s / +10s
    const now = Date.now();
    const rect = containerRef.current?.getBoundingClientRect();
    const relX = rect ? (e.clientX - rect.left) / rect.width : 0.5;
    const isDoubleTap = now - lastTapRef.current.time < 300;

    if (isDoubleTap) {
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
      lastTapRef.current = { time: 0, x: relX };

      if (relX < 0.4) {
        seekTo((videoRef.current?.currentTime || 0) - 10);
        triggerSeekFeedback('back');
      } else if (relX > 0.6) {
        seekTo((videoRef.current?.currentTime || 0) + 10);
        triggerSeekFeedback('forward');
      } else {
        togglePlay();
      }
    } else {
      lastTapRef.current = { time: now, x: relX };
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = setTimeout(() => {
        setShowControls((prev) => !prev);
      }, 260);
    }
  };

  const detectNativeAudioTracks = (vid) => {
    if (vid?.audioTracks && vid.audioTracks.length > 1) {
      const list = [];
      for (let i = 0; i < vid.audioTracks.length; i++) {
        const t = vid.audioTracks[i];
        list.push({
          id: `native-${i}`,
          index: i,
          label: t.label || `Audio Track ${i + 1} (${t.language || 'und'})`,
          lang: t.language || 'und',
          type: 'native-track',
        });
      }
      setNativeAudioTracks(list);
    }
  };

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    const vid = videoRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) {
        el.requestFullscreen().then(() => {
          window.screen?.orientation?.lock?.('landscape').catch(() => {});
        }).catch(() => {});
      } else if (vid && vid.webkitEnterFullscreen) {
        vid.webkitEnterFullscreen();
      }
    } else {
      window.screen?.orientation?.unlock?.();
      document.exitFullscreen?.();
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const vid = videoRef.current;
    if (!vid) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (vid.requestPictureInPicture) {
        await vid.requestPictureInPicture();
      }
    } catch (e) {
      console.warn('PiP error:', e);
    }
  }, []);

  const switchQuality = (q) => {
    const vid = videoRef.current;
    setSelectedQualityLabel(q.label);
    setDataSaverMode(q.label.includes('144p'));
    if (!vid || q.src === selectedQualitySrc) return;
    const savedTime = vid.currentTime;
    const wasPlaying = !vid.paused;
    setSelectedQualitySrc(q.src);
    setIsBuffering(true);
    setTimeout(() => {
      if (videoRef.current) {
        videoRef.current.currentTime = savedTime;
        if (wasPlaying) videoRef.current.play().catch(() => {});
      }
    }, 50);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (isLocked) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          e.preventDefault();
          togglePlay();
          break;
        case 'm':
          setIsMuted((m) => !m);
          break;
        case 'f':
          toggleFullscreen();
          break;
        case 'c':
          if (video?.subtitles?.length) {
            setActiveSubId((prev) => (prev ? null : video.subtitles[0].id));
          }
          break;
        case 'arrowright':
          seekTo((videoRef.current?.currentTime || 0) + 10);
          break;
        case 'arrowleft':
          seekTo((videoRef.current?.currentTime || 0) - 10);
          break;
        case 'arrowup':
          e.preventDefault();
          setVolume((v) => Math.min(1, +(v + 0.1).toFixed(2)));
          break;
        case 'arrowdown':
          e.preventDefault();
          setVolume((v) => Math.max(0, +(v - 0.1).toFixed(2)));
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLocked, togglePlay, toggleFullscreen, seekTo, video]);

  const activeCue = getActiveCue(parsedCues, currentTime);

  const handleLocalSubFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const raw = await file.text();
    const newId = `local-${Date.now()}`;
    onAddLocalSubtitle({
      id: newId,
      label: file.name.replace(/\.(srt|vtt)$/i, ''),
      lang: 'custom',
      raw,
    });
    setActiveSubId(newId);
    setActiveMenu(null);
    e.target.value = '';
  };

  const handleLocalAudioFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const newId = `audio-${Date.now()}`;
    onAddLocalAudio({
      id: newId,
      label: file.name.replace(/\.[^.]+$/, ''),
      lang: 'custom',
      type: 'external',
      src: url,
    });
    setActiveAudioId(newId);
    setActiveMenu(null);
    e.target.value = '';
  };

  const subSizeClass =
    subSize === 'sm'
      ? 'text-sm md:text-base px-2.5 py-1'
      : subSize === 'lg'
      ? 'text-xl md:text-2xl px-4 py-2'
      : 'text-base md:text-lg px-3 py-1.5';

  if (!video) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[420px] bg-zinc-950 rounded-2xl border border-zinc-800/80 text-zinc-400 p-8 text-center">
        <Film className="w-12 h-12 mb-3 text-indigo-400 opacity-80" />
        <p className="text-lg font-medium text-zinc-200">No video selected</p>
        <p className="text-sm mt-1">Select a video from your Google Drive library or paste a Drive link.</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onMouseMove={bumpControls}
      onTouchStart={bumpControls}
      onClick={() => {
        if (activeMenu) setActiveMenu(null);
      }}
      className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden border border-zinc-800/80 shadow-2xl select-none group"
    >
      {/* Hidden external audio element for synchronized alternate audio tracks */}
      <audio ref={extAudioRef} preload="auto" />

      {/* Hidden file inputs */}
      <input
        ref={subInputRef}
        type="file"
        accept=".srt,.vtt"
        className="hidden"
        onChange={handleLocalSubFile}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg"
        className="hidden"
        onChange={handleLocalAudioFile}
      />

      {/* Video Element */}
      <video
        ref={videoRef}
        src={selectedQualitySrc || video.src}
        preload={dataSaverMode ? 'metadata' : 'auto'}
        playsInline
        onClick={handleVideoTapOrClick}
        onDoubleClick={() => {
          if (!isLocked && !isTouchDevice) toggleFullscreen();
        }}
        onPlay={() => {
          setIsPlaying(true);
          if (currentAudioTrack?.type === 'external' && extAudioRef.current) {
            extAudioRef.current.currentTime = videoRef.current.currentTime;
            extAudioRef.current.play().catch(() => {});
          } else if (currentAudioTrack?.type === 'external-synth') {
            startSynthAudio();
          }
        }}
        onPause={() => {
          setIsPlaying(false);
          if (extAudioRef.current) extAudioRef.current.pause();
          stopSynthAudio();
          if (videoRef.current && onProgress) {
            onProgress(videoRef.current.currentTime || 0, videoRef.current.duration || 0);
          }
        }}
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={(e) => {
          setIsBuffering(false);
          detectNativeAudioTracks(e.currentTarget);
        }}
        onLoadedMetadata={(e) => {
          const vid = e.currentTarget;
          setDuration(vid.duration || 0);
          setIsBuffering(false);
          if (resumeTime > 2 && appliedResumeForIdRef.current !== `${video.id}-${resumeTime}`) {
            appliedResumeForIdRef.current = `${video.id}-${resumeTime}`;
            if (resumeTime < (vid.duration || Infinity) - 2) {
              vid.currentTime = resumeTime;
              setCurrentTime(resumeTime);
            }
          }
          detectNativeAudioTracks(vid);
        }}
        onTimeUpdate={(e) => {
          const vid = e.currentTarget;
          setCurrentTime(vid.currentTime);
          if (vid.buffered.length > 0) {
            setBufferedEnd(vid.buffered.end(vid.buffered.length - 1));
          }
          const now = Date.now();
          if (onProgress && vid.currentTime > 1 && now - lastProgressSyncRef.current > 5000) {
            lastProgressSyncRef.current = now;
            onProgress(vid.currentTime, vid.duration || 0);
          }
          // Drift correction for external audio track
          if (
            currentAudioTrack?.type === 'external' &&
            extAudioRef.current &&
            !vid.paused &&
            Math.abs(extAudioRef.current.currentTime - vid.currentTime) > 0.25
          ) {
            extAudioRef.current.currentTime = vid.currentTime;
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          stopSynthAudio();
          if (hasNext) onNextVideo();
        }}
        onError={() => {
          setIsBuffering(false);
          setErrorMsg(
            'Unable to play this video. If this is a Google Drive file, ensure it is shared as "Anyone with the link" or sign in with Google Drive.'
          );
        }}
        className="w-full h-full object-contain bg-black"
      />

      {/* Buffering Spinner */}
      {isBuffering && !errorMsg && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none bg-black/20">
          <Loader2 className="w-12 h-12 text-indigo-400 animate-spin" />
        </div>
      )}

      {/* Error Overlay */}
      {errorMsg && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 p-6 text-center z-20">
          <AlertCircle className="w-12 h-12 text-rose-400 mb-3" />
          <p className="text-zinc-100 font-medium max-w-md">{errorMsg}</p>
          <button
            onClick={() => {
              setErrorMsg('');
              videoRef.current?.load();
            }}
            className="mt-4 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition"
          >
            Retry Playback
          </button>
        </div>
      )}

      {/* Custom Subtitle Overlay */}
      {activeCue && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 z-10 pointer-events-none text-center max-w-[85%] transition-all duration-200 ${
            showControls ? 'bottom-24' : 'bottom-8'
          }`}
        >
          <span
            className={`inline-block rounded-lg bg-black/75 backdrop-blur-sm text-white font-medium leading-snug whitespace-pre-line shadow-lg ${subSizeClass}`}
          >
            {activeCue.text}
          </span>
        </div>
      )}

      {/* Mobile Double-Tap Seek Feedback (-10s / +10s) */}
      {seekFeedback && (
        <div
          key={seekFeedback.key}
          className={`absolute inset-y-0 ${
            seekFeedback.dir === 'back' ? 'left-0 w-1/3' : 'right-0 w-1/3'
          } flex items-center justify-center pointer-events-none z-20`}
        >
          <div className="flex flex-col items-center gap-1 px-4 py-3 rounded-2xl bg-black/65 backdrop-blur-md text-white animate-pulse">
            {seekFeedback.dir === 'back' ? (
              <RotateCcw className="w-7 h-7 text-indigo-400" />
            ) : (
              <RotateCw className="w-7 h-7 text-indigo-400" />
            )}
            <span className="text-xs font-semibold">
              {seekFeedback.dir === 'back' ? '-10s' : '+10s'}
            </span>
          </div>
        </div>
      )}

      {/* Locked Screen Floating Unlock Button */}
      {isLocked && showUnlockPrompt && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-x-0 bottom-6 flex justify-center z-30 pointer-events-auto"
        >
          <button
            onClick={() => {
              setIsLocked(false);
              setShowUnlockPrompt(false);
              setShowControls(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700 text-white text-xs font-semibold shadow-2xl backdrop-blur-md transition"
          >
            <Unlock className="w-4 h-4 text-indigo-400" />
            Screen Locked • Tap to Unlock
          </button>
        </div>
      )}

      {/* Top Gradient Header */}
      <div
        className={`absolute top-0 inset-x-0 p-4 bg-gradient-to-b from-black/80 via-black/40 to-transparent flex items-center justify-between transition-opacity duration-300 z-10 ${
          !isLocked && showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="min-w-0">
          <h2 className="text-white font-semibold text-sm md:text-base truncate">{video.title}</h2>
          <p className="text-xs text-zinc-300/80 truncate">
            {currentAudioTrack?.label} • {activeSubId ? 'CC On' : 'CC Off'}
          </p>
        </div>

        {/* Quick Video Switcher Button */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setActiveMenu(activeMenu === 'videos' ? null : 'videos');
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-medium backdrop-blur-md transition"
        >
          <Film className="w-3.5 h-3.5 text-indigo-300" />
          Switch Video
        </button>
      </div>

      {/* Bottom Controls */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute bottom-0 inset-x-0 pt-10 pb-3 px-4 bg-gradient-to-t from-black/95 via-black/70 to-transparent transition-opacity duration-300 z-20 ${
          !isLocked && showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Seek Bar */}
        <div className="relative group/seek mb-3 flex items-center">
          <div className="w-full h-1.5 group-hover/seek:h-2 transition-all bg-white/20 rounded-full overflow-hidden relative">
            <div
              className="absolute inset-y-0 left-0 bg-white/30 rounded-full"
              style={{ width: `${duration ? (bufferedEnd / duration) * 100 : 0}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-indigo-500 rounded-full"
              style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            onChange={(e) => seekTo(Number(e.target.value))}
            className="absolute inset-0 w-full opacity-0 cursor-pointer"
          />
        </div>

        {/* Control Buttons Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 md:gap-2.5">
            {hasPrev && (
              <button
                onClick={onPrevVideo}
                title="Previous Video"
                className="p-1.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition"
              >
                <SkipBack className="w-4 h-4 md:w-5 md:h-5" />
              </button>
            )}

            <button
              onClick={togglePlay}
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              className="p-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition"
            >
              {isPlaying ? <Pause className="w-4 h-4 md:w-5 md:h-5" /> : <Play className="w-4 h-4 md:w-5 md:h-5" />}
            </button>

            {hasNext && (
              <button
                onClick={onNextVideo}
                title="Next Video"
                className="p-1.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition"
              >
                <SkipForward className="w-4 h-4 md:w-5 md:h-5" />
              </button>
            )}

            <button
              onClick={() => seekTo(currentTime - 10)}
              title="Rewind 10s"
              className="hidden sm:flex p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              onClick={() => seekTo(currentTime + 10)}
              title="Forward 10s"
              className="hidden sm:flex p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition"
            >
              <RotateCw className="w-4 h-4" />
            </button>

            {/* Volume */}
            <div className="flex items-center gap-1.5 ml-1">
              <button
                onClick={() => setIsMuted((m) => !m)}
                title="Mute (M)"
                className="p-1.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 md:w-5 md:h-5" />
                ) : (
                  <Volume2 className="w-4 h-4 md:w-5 md:h-5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setVolume(val);
                  if (val > 0 && isMuted) setIsMuted(false);
                }}
                className="hidden md:block w-20 accent-indigo-500 cursor-pointer"
              />
            </div>

            <span className="text-xs text-zinc-300 font-mono ml-1.5">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          {/* Right Controls: Audio, Subtitles, Video/Settings, PiP, Fullscreen */}
          <div className="flex items-center gap-1 md:gap-1.5 relative">
            {/* Audio Track Switcher */}
            <button
              onClick={() => setActiveMenu(activeMenu === 'audio' ? null : 'audio')}
              title="Change Audio Track"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                activeMenu === 'audio'
                  ? 'bg-indigo-600 text-white'
                  : 'text-zinc-200 hover:text-white hover:bg-white/10'
              }`}
            >
              <Music className="w-4 h-4" />
              <span className="hidden sm:inline">Audio</span>
            </button>

            {/* Subtitles Switcher */}
            <button
              onClick={() => setActiveMenu(activeMenu === 'subtitles' ? null : 'subtitles')}
              title="Subtitles / CC (C)"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                activeMenu === 'subtitles' || activeSubId
                  ? 'bg-indigo-600/90 text-white'
                  : 'text-zinc-200 hover:text-white hover:bg-white/10'
              }`}
            >
              <Subtitles className="w-4 h-4" />
              <span className="hidden sm:inline">Subtitles</span>
            </button>

            {/* Quality & Speed */}
            <button
              onClick={() => setActiveMenu(activeMenu === 'settings' ? null : 'settings')}
              title="Video Quality & Speed"
              className={`p-1.5 rounded-lg transition ${
                activeMenu === 'settings'
                  ? 'bg-indigo-600 text-white'
                  : 'text-zinc-200 hover:text-white hover:bg-white/10'
              }`}
            >
              <Settings className="w-4 h-4 md:w-5 md:h-5" />
            </button>

            <button
              onClick={togglePiP}
              title="Picture-in-Picture"
              className="hidden sm:flex p-1.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition"
            >
              <PictureInPicture2 className="w-4 h-4 md:w-5 md:h-5" />
            </button>

            <button
              onClick={() => {
                setActiveMenu(null);
                setIsLocked(true);
                setShowControls(false);
                setShowUnlockPrompt(true);
                if (unlockTimerRef.current) clearTimeout(unlockTimerRef.current);
                unlockTimerRef.current = setTimeout(() => {
                  setShowUnlockPrompt(false);
                }, 2500);
              }}
              title="Lock Screen (Prevent Mistouch)"
              className="p-1.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition"
            >
              <Lock className="w-4 h-4 md:w-5 md:h-5" />
            </button>

            <button
              onClick={toggleFullscreen}
              title="Fullscreen (F)"
              className="p-1.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition"
            >
              {isFullscreen ? (
                <Minimize className="w-4 h-4 md:w-5 md:h-5" />
              ) : (
                <Maximize className="w-4 h-4 md:w-5 md:h-5" />
              )}
            </button>

            {/* Popover Menus */}
            {activeMenu === 'audio' && (
              <div className="absolute bottom-12 right-0 w-72 max-w-[calc(100vw-2rem)] bg-zinc-900/95 backdrop-blur-xl border border-zinc-700/80 rounded-xl shadow-2xl p-2 z-30">
                <div className="px-2.5 py-1.5 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  Audio Track
                </div>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {allAudioTracks.map((track) => (
                    <button
                      key={track.id}
                      onClick={() => {
                        setActiveAudioId(track.id);
                        setActiveMenu(null);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs transition ${
                        activeAudioId === track.id
                          ? 'bg-indigo-600/20 text-indigo-300 font-medium'
                          : 'text-zinc-200 hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate">{track.label}</span>
                      {activeAudioId === track.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  ))}
                </div>
                <div className="border-t border-zinc-800 mt-2 pt-2 space-y-1">
                  {allAudioTracks.length <= 1 && (
                    <p className="px-2.5 py-1 text-[10px] leading-snug text-zinc-400">
                      Browsers hide embedded multi-language audio in MKV/MP4 by default. Attach an audio file below or use Safari.
                    </p>
                  )}
                  <button
                    onClick={() => audioInputRef.current?.click()}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-300 hover:bg-white/10 transition"
                  >
                    <Upload className="w-3.5 h-3.5 text-indigo-400" />
                    Load Audio File (.mp3 / .m4a)
                  </button>
                  {isDriveConnected && (
                    <button
                      onClick={() => {
                        setActiveMenu(null);
                        onOpenDriveAudioPicker();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-indigo-300 hover:bg-indigo-500/10 transition"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                      Pick Audio from Google Drive
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeMenu === 'subtitles' && (
              <div className="absolute bottom-12 right-0 w-72 max-w-[calc(100vw-2rem)] bg-zinc-900/95 backdrop-blur-xl border border-zinc-700/80 rounded-xl shadow-2xl p-2 z-30">
                <div className="px-2.5 py-1.5 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  Subtitles / CC
                </div>
                <div className="space-y-1 max-h-44 overflow-y-auto">
                  <button
                    onClick={() => {
                      setActiveSubId(null);
                      setActiveMenu(null);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs transition ${
                      !activeSubId
                        ? 'bg-indigo-600/20 text-indigo-300 font-medium'
                        : 'text-zinc-200 hover:bg-white/10'
                    }`}
                  >
                    <span>Off</span>
                    {!activeSubId && <Check className="w-3.5 h-3.5" />}
                  </button>
                  {(video.subtitles || []).map((sub) => (
                    <button
                      key={sub.id}
                      onClick={() => {
                        setActiveSubId(sub.id);
                        setActiveMenu(null);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs transition ${
                        activeSubId === sub.id
                          ? 'bg-indigo-600/20 text-indigo-300 font-medium'
                          : 'text-zinc-200 hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate">{sub.label}</span>
                      {activeSubId === sub.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  ))}
                </div>

                {/* Subtitle Size */}
                <div className="border-t border-zinc-800 mt-2 pt-2 px-2.5 flex items-center justify-between">
                  <span className="text-xs text-zinc-400">Text Size</span>
                  <div className="flex gap-1">
                    {['sm', 'md', 'lg'].map((sz) => (
                      <button
                        key={sz}
                        onClick={() => setSubSize(sz)}
                        className={`px-2 py-0.5 rounded text-xs uppercase ${
                          subSize === sz
                            ? 'bg-indigo-600 text-white'
                            : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-zinc-800 mt-2 pt-2 space-y-1">
                  <button
                    onClick={() => subInputRef.current?.click()}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-zinc-300 hover:bg-white/10 transition"
                  >
                    <Upload className="w-3.5 h-3.5 text-indigo-400" />
                    Upload Subtitle (.srt / .vtt)
                  </button>
                  {isDriveConnected && (
                    <button
                      onClick={() => {
                        setActiveMenu(null);
                        onOpenDriveSubPicker();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-indigo-300 hover:bg-indigo-500/10 transition"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                      Pick Subtitle from Google Drive
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeMenu === 'settings' && (
              <div className="absolute bottom-12 right-0 w-64 max-w-[calc(100vw-2rem)] bg-zinc-900/95 backdrop-blur-xl border border-zinc-700/80 rounded-xl shadow-2xl p-2 z-30">
                <div className="px-2.5 py-1 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  Video Quality
                </div>
                <div className="space-y-1 mb-2">
                  {(video.qualityOptions && video.qualityOptions.length > 0
                    ? video.qualityOptions
                    : [
                        { label: 'Original (Auto)', src: video.src },
                        { label: '144p (Data Saver)', src: video.src, isDataSaver: true },
                      ]
                  ).map((q) => {
                    const isSelected = selectedQualityLabel === q.label;
                    return (
                      <button
                        key={q.label}
                        onClick={() => {
                          switchQuality(q);
                          setActiveMenu(null);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition ${
                          isSelected
                            ? 'bg-indigo-600/20 text-indigo-300 font-medium'
                            : 'text-zinc-200 hover:bg-white/10'
                        }`}
                      >
                        <span>{q.label}</span>
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                      </button>
                    );
                  })}
                </div>
                {dataSaverMode && !(video.qualityOptions || []).some((q) => q.label.includes('144p') && q.src !== video.src) && (
                  <p className="px-2.5 pb-2 text-[10px] leading-snug text-amber-300/80">
                    Data Saver reduces pre-buffering. Upload a <code className="text-amber-200">_144p.mp4</code> copy in Drive for true 144p bandwidth.
                  </p>
                )}
                <div className="border-t border-zinc-800 my-1.5" />

                <div className="px-2.5 py-1 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  Playback Speed
                </div>
                <div className="grid grid-cols-3 gap-1 p-1">
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
                    <button
                      key={rate}
                      onClick={() => {
                        setPlaybackRate(rate);
                        setActiveMenu(null);
                      }}
                      className={`py-1.5 rounded-lg text-xs font-medium transition ${
                        playbackRate === rate
                          ? 'bg-indigo-600 text-white'
                          : 'bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeMenu === 'videos' && (
              <div className="absolute bottom-12 right-0 w-72 max-w-[calc(100vw-2rem)] bg-zinc-900/95 backdrop-blur-xl border border-zinc-700/80 rounded-xl shadow-2xl p-2 z-30">
                <div className="px-2.5 py-1.5 text-xs font-semibold text-zinc-400 uppercase tracking-wider">
                  Switch Video
                </div>
                <div className="space-y-1 max-h-60 overflow-y-auto">
                  {playlist.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        onSelectVideo(item);
                        setActiveMenu(null);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs transition ${
                        item.id === video.id
                          ? 'bg-indigo-600/20 text-indigo-300 font-medium'
                          : 'text-zinc-200 hover:bg-white/10'
                      }`}
                    >
                      <span className="truncate pr-2">{item.title}</span>
                      {item.id === video.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
