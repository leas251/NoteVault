import { Router } from 'express';
import { readSettings, writeSettings } from '../services/fileService';
import { Settings } from '../types';

export const settingsRouter = Router();

settingsRouter.get('/', (_req, res) => {
  res.json(readSettings());
});

settingsRouter.put('/', (req, res) => {
  const current = readSettings();
  const updated: Settings = { ...current, ...req.body, storagePath: current.storagePath };
  writeSettings(updated);
  res.json(updated);
});
