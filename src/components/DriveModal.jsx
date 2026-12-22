import React, { useState } from 'react';
import { X, Link as LinkIcon, HardDrive, KeyRound, CheckCircle2, AlertCircle, HelpCircle } from 'lucide-react';
import { extractDriveFileId } from '../utils/driveApi';

export default function DriveModal({
  isOpen,
  onClose,
  initialTab = 'link',
  clientId,
  onSaveClientId,
  onConnectOAuth,
  onAddPublicLink,
  isConnecting,
  authError,
}) {
  const [tab, setTab] = useState(initialTab);
  const [linkInput, setLinkInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [linkError, setLinkError] = useState('');
  const [localClientId, setLocalClientId] = useState(clientId || '');

  if (!isOpen) return null;

  const handleLinkSubmit = (e) => {
    e.preventDefault();
    const fileId = extractDriveFileId(linkInput);
    if (!fileId) {
      setLinkError('Invalid Google Drive URL or File ID. Example: https://drive.google.com/file/d/1A2B3C.../view');
      return;
    }
    setLinkError('');
    onAddPublicLink({
      fileId,
      title: titleInput.trim() || `Google Drive Video (${fileId.slice(0, 8)}...)`,
    });
    setLinkInput('');
    setTitleInput('');
    onClose();
  };

  const handleOAuthSubmit = (e) => {
    e.preventDefault();
    onSaveClientId(localClientId.trim());
    onConnectOAuth(localClientId.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">Connect Google Drive</h3>
              <p className="text-xs text-zinc-400">Stream private Drive files or paste a shared link</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-zinc-800 px-5 gap-4">
          <button
            onClick={() => setTab('link')}
            className={`py-3 text-sm font-medium border-b-2 transition ${
              tab === 'link'
                ? 'border-indigo-500 text-indigo-400'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Paste Drive Link
          </button>
          <button
            onClick={() => setTab('oauth')}
            className={`py-3 text-sm font-medium border-b-2 transition ${
              tab === 'oauth'
                ? 'border-indigo-500 text-indigo-400'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Sign in with Google Drive
          </button>
        </div>

        {/* Body */}
        <div className="p-5">
          {tab === 'link' ? (
            <form onSubmit={handleLinkSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Google Drive Video URL or File ID
                </label>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={linkInput}
                    onChange={(e) => setLinkInput(e.target.value)}
                    placeholder="https://drive.google.com/file/d/1AbC.../view"
                    className="w-full pl-9 pr-3 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Video Title (Optional)
                </label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="My Movie.mp4"
                  className="w-full px-3 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              {linkError && (
                <div className="flex items-start gap-2 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{linkError}</span>
                </div>
              )}

              <div className="flex items-start gap-2 text-xs text-zinc-400 bg-zinc-950/80 border border-zinc-800/80 rounded-xl p-3">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  For public links without signing in, set Drive sharing to{' '}
                  <strong className="text-zinc-200">"Anyone with the link"</strong>.
                </span>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition"
              >
                Open & Play Video
              </button>
            </form>
          ) : (
            <form onSubmit={handleOAuthSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Google OAuth 2.0 Client ID
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={localClientId}
                    onChange={(e) => setLocalClientId(e.target.value)}
                    placeholder="1234567890-abcdefg.apps.googleusercontent.com"
                    className="w-full pl-9 pr-3 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                    required
                  />
                </div>
              </div>

              {authError && (
                <div className="flex items-start gap-2 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="bg-zinc-950/90 border border-zinc-800/80 rounded-xl p-3.5 space-y-2 text-xs text-zinc-400">
                <div className="flex items-center gap-1.5 font-medium text-zinc-200">
                  <HelpCircle className="w-3.5 h-3.5 text-indigo-400" />
                  Quick 2-Minute Setup
                </div>
                <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                  <li>
                    Open <strong className="text-zinc-300">Google Cloud Console</strong> → APIs & Services → Enable{' '}
                    <strong className="text-zinc-300">Google Drive API</strong>.
                  </li>
                  <li>
                    Create Credentials → <strong className="text-zinc-300">OAuth client ID</strong> (Web application).
                  </li>
                  <li>
                    Add <code className="text-indigo-300 bg-zinc-900 px-1 rounded">{window.location.origin}</code> to
                    Authorized JavaScript origins.
                  </li>
                </ol>
              </div>

              <button
                type="submit"
                disabled={isConnecting}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-sm font-medium transition"
              >
                {isConnecting ? 'Connecting to Google...' : 'Sign in & Browse Drive'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
