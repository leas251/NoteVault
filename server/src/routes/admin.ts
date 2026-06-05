import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { readUsers, writeUsers } from '../services/fileService';
import { requireAuth } from '../middleware/requireAuth';
import { User } from '../types';

export const adminRouter = Router();

adminRouter.use(requireAuth);

// GET /admin/users
adminRouter.get('/users', (_req: Request, res: Response): void => {
  const users = readUsers();
  res.json(
    users.map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      isAdmin: u.isAdmin,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
    }))
  );
});

// POST /admin/users — create user
adminRouter.post('/users', async (req: Request, res: Response): Promise<void> => {
  const { username, displayName, password } = req.body as {
    username?: string;
    displayName?: string;
    password?: string;
  };

  if (!username || !displayName || !password) {
    res.status(400).json({ error: 'username, displayName, and password are required' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters' });
    return;
  }

  const users = readUsers();
  if (users.find((u) => u.username === username.toLowerCase().trim())) {
    res.status(409).json({ error: 'Username already taken' });
    return;
  }

  const now = new Date().toISOString();
  const newUser: User = {
    id: uuidv4(),
    username: username.toLowerCase().trim(),
    displayName,
    passwordHash: await bcrypt.hash(password, 12),
    isAdmin: false,
    createdAt: now,
    lastLoginAt: now,
  };

  users.push(newUser);
  writeUsers(users);

  res.status(201).json({
    id: newUser.id,
    username: newUser.username,
    displayName: newUser.displayName,
  });
});

// DELETE /admin/users/:id
adminRouter.delete('/users/:id', (req: Request, res: Response): void => {
  const users = readUsers();
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (req.params.id === req.userId) {
    res.status(400).json({ error: 'Cannot delete your own account' });
    return;
  }
  users.splice(idx, 1);
  writeUsers(users);
  res.status(204).send();
});
