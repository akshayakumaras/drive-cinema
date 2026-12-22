import React, { useState, useEffect, useCallback } from 'react';
import {
  HardDrive,
  Plus,
  Film,
  Folder,
  Search,
  LogOut,
  ArrowLeft,
  Subtitles,
  Music,
  Play,
  ListVideo,
  History,
  Trash2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import VideoPlayer from './components/VideoPlayer';
import DriveModal from './components/DriveModal';
import { DEMO_VIDEOS } from './data/demoVideos';
import {
  buildDriveStreamUrl,
  buildDriveTextUrl,
  requestDriveAccessToken,
  fetchDriveUser,
  listDriveMedia,
  formatBytes,
} from './utils/driveApi';

export default function App() {
  const [playlist, setPlaylist] = useState(DEMO_VIDEOS);
  const [currentVideoId, setCurrentVideoId] = useState(DEMO_VIDEOS[0].id);

  // Google Drive Auth & Browser state
  const [clientId, setClientId] = useState(() => localStorage.getItem('drivecinema_client_id') || '');
  const [accessToken, setAccessToken] = useState(null);
  const [driveUser, setDriveUser] = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [authError, setAuthError] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState('link');

  // Sidebar tab: 'playlist' | 'history' | 'drive'
  const [sidebarTab, setSidebarTab] = useState('playlist');
  // Picker mode when choosing subtitle/audio from Drive: null | 'subtitle' | 'audio'
  const [drivePickerMode, setDrivePickerMode] = useState(null);

  // Cross-device watch history state
  const [historyItems, setHistoryItems] = useState([]);
  const [resumeTime, setResumeTime] = useState(0);

  // Drive explorer state
  const [folderStack, setFolderStack] = useState([{ id: 'root', name: 'My Drive' }]);
  const [driveQuery, setDriveQuery] = useState('');
  const [driveMedia, setDriveMedia] = useState({ folders: [], videos: [], subtitles: [], audios: [] });
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [driveError, setDriveError] = useState('');

  const currentIndex = playlist.findIndex((v) => v.id === currentVideoId);
  const currentVideo = playlist[currentIndex] || playlist[0];

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch('/api/history');
      if (res.ok) {
        const data = await res.json();
        setHistoryItems(data.items || []);
      }
    } catch (err) {
      console.warn('Failed to fetch history:', err);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  useEffect(() => {
    if (sidebarTab === 'history') {
      fetchHistory();
    }
  }, [sidebarTab, fetchHistory]);

  const syncVideoHistory = useCallback(async (videoObj, currentTime = 0, duration = 0) => {
    if (!videoObj || !videoObj.id || !videoObj.src) return;
    try {
      const res = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: videoObj.id,
          title: videoObj.title,
          subtitle: videoObj.subtitle,
          sourceType: videoObj.sourceType,
          src: videoObj.src,
          currentTime,
          duration,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setHistoryItems(data.items || []);
      }
    } catch (err) {
      console.warn('Failed to save history:', err);
    }
  }, []);

  const deleteHistoryItem = async (e, id) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        const data = await res.json();
        setHistoryItems(data.items || []);
      }
    } catch (err) {
      console.warn('Failed to delete history item:', err);
    }
  };

  const clearAllHistory = async () => {
    try {
      const res = await fetch('/api/history', { method: 'DELETE' });
      if (res.ok) {
        setHistoryItems([]);
      }
    } catch (err) {
      console.warn('Failed to clear history:', err);
    }
  };

  const playFromHistory = (item) => {
    // Strip stale token if any and use current token if connected
    let streamSrc = item.src;
    if (item.id.startsWith('drive-')) {
      const fileId = item.id.replace(/^drive-/, '');
      streamSrc = buildDriveStreamUrl(fileId, accessToken);
    }

    const restoredVideo = {
      id: item.id,
      title: item.title,
      subtitle: item.subtitle || 'Resumed from History',
      sourceType: item.sourceType || 'drive',
      src: streamSrc,
      audioTracks: [{ id: 'orig', label: 'Original Audio', lang: 'und', type: 'native' }],
      subtitles: [],
    };

    setPlaylist((prev) => {
      const exists = prev.find((v) => v.id === restoredVideo.id);
      if (exists) return prev;
      return [restoredVideo, ...prev];
    });
    setResumeTime(item.currentTime || 0);
    setCurrentVideoId(restoredVideo.id);
  };

  const loadDriveFolder = useCallback(
    async (folderId, query = '') => {
      if (!accessToken) return;
      setLoadingDrive(true);
      setDriveError('');
      try {
        const res = await listDriveMedia(accessToken, { folderId, query });
        setDriveMedia(res);
      } catch (err) {
        setDriveError(err.message || 'Failed to load Google Drive files.');
      } finally {
        setLoadingDrive(false);
      }
    },
    [accessToken]
  );

  useEffect(() => {
    if (accessToken) {
      const currentFolder = folderStack[folderStack.length - 1];
      loadDriveFolder(currentFolder.id, driveQuery);
    }
  }, [accessToken, folderStack, loadDriveFolder]);

  const handleSaveClientId = (id) => {
    setClientId(id);
    localStorage.setItem('drivecinema_client_id', id);
  };

  const handleConnectOAuth = async (idToUse) => {
    setIsConnecting(true);
    setAuthError('');
    try {
      const { accessToken: token } = await requestDriveAccessToken(idToUse || clientId);
      setAccessToken(token);
      const user = await fetchDriveUser(token).catch(() => null);
      setDriveUser(user);
      setModalOpen(false);
      setSidebarTab('drive');
    } catch (err) {
      setAuthError(err.message || 'Google Drive sign-in failed.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = () => {
    setAccessToken(null);
    setDriveUser(null);
    setDriveMedia({ folders: [], videos: [], subtitles: [], audios: [] });
    setFolderStack([{ id: 'root', name: 'My Drive' }]);
    setSidebarTab('playlist');
  };

  const handleAddPublicLink = ({ fileId, title }) => {
    const newVideo = {
      id: `drive-${fileId}`,
      title,
      subtitle: 'Google Drive Stream',
      sourceType: 'drive',
      src: buildDriveStreamUrl(fileId, accessToken),
      audioTracks: [{ id: 'orig', label: 'Original Audio', lang: 'und', type: 'native' }],
      subtitles: [],
    };

    setPlaylist((prev) => {
      const exists = prev.find((v) => v.id === newVideo.id);
      if (exists) return prev;
      return [newVideo, ...prev];
    });
    setResumeTime(0);
    setCurrentVideoId(newVideo.id);
    syncVideoHistory(newVideo, 0, 0);
  };

  const openDriveVideo = (file) => {
    const baseName = file.name.replace(/\.[^.]+$/, '').toLowerCase();

    // Auto-discover companion subtitles & audio tracks in the same Drive folder
    const matchedSubs = driveMedia.subtitles
      .filter((s) => s.name.toLowerCase().startsWith(baseName))
      .map((s) => ({
        id: `drive-sub-${s.id}`,
        label: s.name.replace(/\.[^.]+$/, ''),
        lang: 'drive',
        url: buildDriveTextUrl(s.id, accessToken),
      }));

    const matchedAudios = driveMedia.audios
      .filter((a) => a.name.toLowerCase().startsWith(baseName))
      .map((a) => ({
        id: `drive-aud-${a.id}`,
        label: a.name.replace(/\.[^.]+$/, ''),
        lang: 'drive',
        type: 'external',
        src: buildDriveStreamUrl(a.id, accessToken),
      }));

    // Auto-discover quality variants (e.g. Movie_144p.mp4, Movie_360p.mp4, Movie_720p.mp4)
    const cleanRoot = baseName.replace(/[_-]?(144p|240p|360p|480p|720p|1080p|4k)$/i, '');
    const variantFiles = driveMedia.videos.filter((v) => {
      if (v.id === file.id) return false;
      const vBase = v.name.replace(/\.[^.]+$/, '').toLowerCase();
      return vBase.startsWith(cleanRoot) && /(144p|240p|360p|480p|720p|1080p)/i.test(vBase);
    });

    const qualityOptions = [
      { label: 'Original', src: buildDriveStreamUrl(file.id, accessToken) },
      ...variantFiles.map((vf) => {
        const resMatch = vf.name.match(/(144p|240p|360p|480p|720p|1080p)/i);
        return {
          label: resMatch ? resMatch[1].toLowerCase() : vf.name,
          src: buildDriveStreamUrl(vf.id, accessToken),
        };
      }),
    ];

    if (!qualityOptions.some((q) => q.label.includes('144p'))) {
      qualityOptions.push({
        label: '144p (Data Saver)',
        src: buildDriveStreamUrl(file.id, accessToken),
      });
    }

    const newVideo = {
      id: `drive-${file.id}`,
      title: file.name,
      subtitle: `Google Drive • ${formatBytes(file.size)}`,
      sourceType: 'drive',
      src: buildDriveStreamUrl(file.id, accessToken),
      qualityOptions,
      audioTracks: [
        { id: 'orig', label: 'Original Audio', lang: 'und', type: 'native' },
        ...matchedAudios,
      ],
      subtitles: matchedSubs,
    };

    setPlaylist((prev) => {
      const idx = prev.findIndex((v) => v.id === newVideo.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = newVideo;
        return copy;
      }
      return [newVideo, ...prev];
    });
    setResumeTime(0);
    setCurrentVideoId(newVideo.id);
    syncVideoHistory(newVideo, 0, 0);
  };

  const attachDriveSubtitle = (subFile) => {
    const newSub = {
      id: `drive-sub-${subFile.id}`,
      label: subFile.name.replace(/\.(srt|vtt)$/i, ''),
      lang: 'drive',
      url: buildDriveTextUrl(subFile.id, accessToken),
    };
    setPlaylist((prev) =>
      prev.map((v) =>
        v.id === currentVideo.id
          ? { ...v, subtitles: [...(v.subtitles || []).filter((s) => s.id !== newSub.id), newSub] }
          : v
      )
    );
    setDrivePickerMode(null);
  };

  const attachDriveAudio = (audioFile) => {
    const newAudio = {
      id: `drive-aud-${audioFile.id}`,
      label: audioFile.name.replace(/\.[^.]+$/, ''),
      lang: 'drive',
      type: 'external',
      src: buildDriveStreamUrl(audioFile.id, accessToken),
    };
    setPlaylist((prev) =>
      prev.map((v) =>
        v.id === currentVideo.id
          ? { ...v, audioTracks: [...(v.audioTracks || []).filter((a) => a.id !== newAudio.id), newAudio] }
          : v
      )
    );
    setDrivePickerMode(null);
  };

  const handleAddLocalSubtitle = (subTrack) => {
    setPlaylist((prev) =>
      prev.map((v) =>
        v.id === currentVideo.id ? { ...v, subtitles: [...(v.subtitles || []), subTrack] } : v
      )
    );
  };

  const handleAddLocalAudio = (audioTrack) => {
    setPlaylist((prev) =>
      prev.map((v) =>
        v.id === currentVideo.id ? { ...v, audioTracks: [...(v.audioTracks || []), audioTrack] } : v
      )
    );
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Top Navbar */}
      <header className="border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Play className="w-4 h-4 text-white fill-white ml-0.5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white">DriveCinema</h1>
              <p className="text-[11px] text-zinc-400 hidden sm:block">
                Google Drive Video Player • Audio, Subtitles & Playlist
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => {
                setModalTab('link');
                setModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 transition"
            >
              <Plus className="w-4 h-4 text-indigo-400" />
              <span className="hidden sm:inline">Paste Drive Link</span>
            </button>

            {accessToken ? (
              <div className="flex items-center gap-2 pl-2 pr-1.5 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="text-xs font-medium text-emerald-300 hidden md:inline">
                  {driveUser?.displayName || 'Drive Connected'}
                </span>
                <button
                  onClick={handleDisconnect}
                  title="Disconnect Google Drive"
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setModalTab('oauth');
                  setModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white shadow-lg shadow-indigo-600/20 transition"
              >
                <HardDrive className="w-4 h-4" />
                Connect Google Drive
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Video Player & Info */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-4">
          <VideoPlayer
            video={currentVideo}
            playlist={playlist}
            onSelectVideo={(v) => {
              setResumeTime(0);
              setCurrentVideoId(v.id);
            }}
            hasNext={currentIndex < playlist.length - 1}
            hasPrev={currentIndex > 0}
            onNextVideo={() => {
              if (currentIndex < playlist.length - 1) {
                setResumeTime(0);
                setCurrentVideoId(playlist[currentIndex + 1].id);
              }
            }}
            onPrevVideo={() => {
              if (currentIndex > 0) {
                setResumeTime(0);
                setCurrentVideoId(playlist[currentIndex - 1].id);
              }
            }}
            resumeTime={resumeTime}
            onProgress={(time, dur) => syncVideoHistory(currentVideo, time, dur)}
            onAddLocalSubtitle={handleAddLocalSubtitle}
            onAddLocalAudio={handleAddLocalAudio}
            isDriveConnected={Boolean(accessToken)}
            onOpenDriveSubPicker={() => {
              setSidebarTab('drive');
              setDrivePickerMode('subtitle');
            }}
            onOpenDriveAudioPicker={() => {
              setSidebarTab('drive');
              setDrivePickerMode('audio');
            }}
          />

          {/* Video Details Bar */}
          {currentVideo && (
            <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-white">{currentVideo.title}</h2>
                  <span
                    className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full ${
                      currentVideo.sourceType === 'drive'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30'
                    }`}
                  >
                    {currentVideo.sourceType === 'drive' ? 'Google Drive' : 'Demo Stream'}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-1">{currentVideo.subtitle}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800">
                  {(currentVideo.audioTracks || []).length} Audio Track(s)
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800">
                  {(currentVideo.subtitles || []).length} Subtitle(s)
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right: Playlist & Google Drive Explorer */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-zinc-900/60 border border-zinc-800/80 rounded-2xl flex flex-col overflow-hidden max-h-[680px]">
          {/* Sidebar Tabs */}
          <div className="grid grid-cols-3 border-b border-zinc-800">
            <button
              onClick={() => {
                setSidebarTab('playlist');
                setDrivePickerMode(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-3.5 text-xs font-semibold transition border-b-2 ${
                sidebarTab === 'playlist'
                  ? 'border-indigo-500 text-white bg-zinc-900/80'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <ListVideo className="w-3.5 h-3.5" />
              Videos ({playlist.length})
            </button>
            <button
              onClick={() => {
                setSidebarTab('history');
                setDrivePickerMode(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-3.5 text-xs font-semibold transition border-b-2 ${
                sidebarTab === 'history'
                  ? 'border-indigo-500 text-white bg-zinc-900/80'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              History ({historyItems.length})
            </button>
            <button
              onClick={() => setSidebarTab('drive')}
              className={`flex items-center justify-center gap-1.5 py-3.5 text-xs font-semibold transition border-b-2 ${
                sidebarTab === 'drive'
                  ? 'border-indigo-500 text-white bg-zinc-900/80'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <HardDrive className="w-3.5 h-3.5" />
              Drive
            </button>
          </div>

          {sidebarTab === 'playlist' ? (
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {playlist.map((item, idx) => {
                const active = item.id === currentVideo?.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setResumeTime(0);
                      setCurrentVideoId(item.id);
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition flex items-start gap-3 ${
                      active
                        ? 'bg-indigo-600/15 border-indigo-500/40 text-white'
                        : 'bg-zinc-950/50 border-zinc-800/70 text-zinc-300 hover:bg-zinc-800/60'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-semibold ${
                        active ? 'bg-indigo-600 text-white' : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      {active ? <Play className="w-3.5 h-3.5 fill-white" /> : idx + 1}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{item.title}</p>
                      <p className="text-[11px] text-zinc-400 truncate mt-0.5">{item.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : sidebarTab === 'history' ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              {historyItems.length > 0 && (
                <div className="px-3 py-2 border-b border-zinc-800 flex items-center justify-between">
                  <span className="text-[11px] text-zinc-400">Synced across devices</span>
                  <button
                    onClick={clearAllHistory}
                    className="flex items-center gap-1 text-[11px] text-rose-400 hover:text-rose-300 font-medium transition"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear All
                  </button>
                </div>
              )}
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {historyItems.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center text-zinc-500 px-4">
                    <History className="w-8 h-8 mb-2 opacity-60" />
                    <p className="text-xs font-medium text-zinc-300">No watch history yet</p>
                    <p className="text-[11px] mt-1">
                      Videos you play here or on your phone will appear here so you can resume anytime.
                    </p>
                  </div>
                ) : (
                  historyItems.map((item) => {
                    const pct =
                      item.duration > 0 ? Math.min(100, Math.round((item.currentTime / item.duration) * 100)) : 0;
                    return (
                      <div
                        key={item.id}
                        onClick={() => playFromHistory(item)}
                        className="group cursor-pointer p-3 rounded-xl bg-zinc-950/60 hover:bg-zinc-800/70 border border-zinc-800/80 transition"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-zinc-100 truncate">{item.title}</p>
                            <p className="text-[10px] text-zinc-400 truncate mt-0.5">
                              {item.sourceType === 'drive' ? 'Google Drive' : 'Demo'} •{' '}
                              {new Date(item.updatedAt).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                          <button
                            onClick={(e) => deleteHistoryItem(e, item.id)}
                            title="Delete from history"
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {pct > 0 && (
                          <div className="mt-2">
                            <div className="w-full h-1 bg-zinc-800 rounded-full overflow-hidden">
                              <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                            <p className="text-[10px] text-zinc-500 mt-1">{pct}% watched • Tap to resume</p>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden">
              {!accessToken ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 text-indigo-400 flex items-center justify-center mb-3">
                    <HardDrive className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-semibold text-white">Browse Your Google Drive</h3>
                  <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                    Sign in to browse folders, stream private videos, and auto-load Drive subtitles & audio tracks.
                  </p>
                  <button
                    onClick={() => {
                      setModalTab('oauth');
                      setModalOpen(true);
                    }}
                    className="mt-4 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-medium text-white transition"
                  >
                    Sign in with Google Drive
                  </button>
                  <button
                    onClick={() => {
                      setModalTab('link');
                      setModalOpen(true);
                    }}
                    className="mt-2 text-xs text-indigo-400 hover:text-indigo-300"
                  >
                    Or paste a public Drive link
                  </button>
                </div>
              ) : (
                <>
                  {/* Picker Mode Banner */}
                  {drivePickerMode && (
                    <div className="px-3 py-2 bg-indigo-600/20 border-b border-indigo-500/30 flex items-center justify-between text-xs text-indigo-200">
                      <span>
                        Select a {drivePickerMode === 'subtitle' ? '.srt / .vtt subtitle' : 'audio file'} to attach
                      </span>
                      <button
                        onClick={() => setDrivePickerMode(null)}
                        className="text-indigo-300 hover:text-white font-medium"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {/* Search & Breadcrumb */}
                  <div className="p-3 border-b border-zinc-800 space-y-2">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const current = folderStack[folderStack.length - 1];
                        loadDriveFolder(current.id, driveQuery);
                      }}
                      className="flex gap-1.5"
                    >
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={driveQuery}
                          onChange={(e) => setDriveQuery(e.target.value)}
                          placeholder="Search Drive files..."
                          className="w-full pl-8 pr-2.5 py-1.5 bg-zinc-950 border border-zinc-800 rounded-lg text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const current = folderStack[folderStack.length - 1];
                          loadDriveFolder(current.id, driveQuery);
                        }}
                        className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                        title="Refresh"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </form>

                    {folderStack.length > 1 && (
                      <button
                        onClick={() => setFolderStack((prev) => prev.slice(0, -1))}
                        className="flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back to {folderStack[folderStack.length - 2].name}
                      </button>
                    )}
                  </div>

                  {/* Drive File List */}
                  <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                    {loadingDrive ? (
                      <div className="flex items-center justify-center py-10 text-zinc-400">
                        <Loader2 className="w-5 h-5 animate-spin mr-2" />
                        <span className="text-xs">Loading Drive...</span>
                      </div>
                    ) : driveError ? (
                      <div className="text-xs text-rose-400 p-3 bg-rose-500/10 rounded-xl">{driveError}</div>
                    ) : (
                      <>
                        {driveMedia.folders.map((folder) => (
                          <button
                            key={folder.id}
                            onClick={() => {
                              setDriveQuery('');
                              setFolderStack((prev) => [...prev, { id: folder.id, name: folder.name }]);
                            }}
                            className="w-full flex items-center gap-2.5 p-2.5 rounded-xl hover:bg-zinc-800/70 text-left text-xs text-zinc-200 transition"
                          >
                            <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                            <span className="truncate font-medium">{folder.name}</span>
                          </button>
                        ))}

                        {(!drivePickerMode || drivePickerMode === 'video') &&
                          driveMedia.videos.map((vid) => (
                            <button
                              key={vid.id}
                              onClick={() => openDriveVideo(vid)}
                              className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-zinc-950/50 hover:bg-indigo-600/15 border border-zinc-800/60 text-left text-xs transition"
                            >
                              <Film className="w-4 h-4 text-indigo-400 shrink-0" />
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-medium text-zinc-100">{vid.name}</p>
                                <p className="text-[10px] text-zinc-500">{formatBytes(vid.size)}</p>
                              </div>
                            </button>
                          ))}

                        {drivePickerMode === 'subtitle' &&
                          driveMedia.subtitles.map((sub) => (
                            <button
                              key={sub.id}
                              onClick={() => attachDriveSubtitle(sub)}
                              className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-zinc-950/50 hover:bg-indigo-600/15 border border-zinc-800/60 text-left text-xs transition"
                            >
                              <Subtitles className="w-4 h-4 text-emerald-400 shrink-0" />
                              <span className="truncate font-medium text-zinc-100">{sub.name}</span>
                            </button>
                          ))}

                        {drivePickerMode === 'audio' &&
                          driveMedia.audios.map((aud) => (
                            <button
                              key={aud.id}
                              onClick={() => attachDriveAudio(aud)}
                              className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-zinc-950/50 hover:bg-indigo-600/15 border border-zinc-800/60 text-left text-xs transition"
                            >
                              <Music className="w-4 h-4 text-violet-400 shrink-0" />
                              <span className="truncate font-medium text-zinc-100">{aud.name}</span>
                            </button>
                          ))}

                        {driveMedia.folders.length === 0 &&
                          driveMedia.videos.length === 0 &&
                          driveMedia.subtitles.length === 0 &&
                          driveMedia.audios.length === 0 && (
                            <div className="text-center py-8 text-xs text-zinc-500">
                              No media files found in this folder.
                            </div>
                          )}
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </aside>
      </main>

      <DriveModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        initialTab={modalTab}
        clientId={clientId}
        onSaveClientId={handleSaveClientId}
        onConnectOAuth={handleConnectOAuth}
        onAddPublicLink={handleAddPublicLink}
        isConnecting={isConnecting}
        authError={authError}
      />
    </div>
  );
}
