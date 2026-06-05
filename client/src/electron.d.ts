interface Window {
  electronAPI?: {
    selectStorage: () => Promise<void>;
    getStoragePath: () => Promise<string>;
  };
}
