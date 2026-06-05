import { useEffect, useState } from 'react';
import { getSettings, updateSettings } from '../../api/client';
import { useUIStore } from '../../store/uiStore';
import { Settings } from '../../types';

interface Props {
  onClose: () => void;
}

export function SettingsModal({ onClose }: Props) {
  const { setTheme } = useUIStore();
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    getSettings().then(setSettings);
  }, []);

  const handleChange = async (updates: Partial<Settings>) => {
    if (!settings) return;
    const updated = { ...settings, ...updates };
    setSettings(updated);
    const saved = await updateSettings(updates);
    if (updates.theme) setTheme(updates.theme);
    setSettings(saved);
  };

  if (!settings) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-lg" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>

        <div className="form-group">
          <label>Theme</label>
          <select
            className="form-input"
            value={settings.theme}
            onChange={(e) => handleChange({ theme: e.target.value as Settings['theme'] })}
          >
            <option value="light">Light</option>
            <option value="dark">Dark</option>
            <option value="system">System</option>
          </select>
        </div>

        <div className="form-group">
          <label>Editor font</label>
          <select
            className="form-input"
            value={settings.editorFont}
            onChange={(e) => handleChange({ editorFont: e.target.value as Settings['editorFont'] })}
          >
            <option value="sans-serif">Sans-serif</option>
            <option value="serif">Serif</option>
            <option value="monospace">Monospace</option>
          </select>
        </div>

        <div className="form-group">
          <label>Auto-save interval</label>
          <select
            className="form-input"
            value={settings.autoSaveInterval}
            onChange={(e) => handleChange({ autoSaveInterval: Number(e.target.value) })}
          >
            <option value={1000}>1 second</option>
            <option value={2000}>2 seconds</option>
            <option value={5000}>5 seconds</option>
            <option value={0}>Off</option>
          </select>
        </div>

        <div className="form-group">
          <label>Storage folder</label>
          <div className="storage-path-row">
            <input className="form-input" value={settings.storagePath} readOnly />
            {window.electronAPI && (
              <button
                className="btn-secondary"
                onClick={() => window.electronAPI!.selectStorage()}
                title="Choose a different folder — the app will restart"
              >
                Change…
              </button>
            )}
          </div>
          {window.electronAPI && (
            <p className="form-hint">The app restarts automatically when you change folders.</p>
          )}
        </div>

        <div className="modal-actions">
          <button className="btn-primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
