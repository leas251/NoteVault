import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { readUsers, writeUsers } from '../services/fileService';
import { getSetupToken, clearSetupToken } from '../services/authService';
import { requireAuth } from '../middleware/requireAuth';
import { User } from '../types';

export const authRouter = Router();

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

// GET /auth/me
authRouter.get('/me', (req: Request, res: Response): void => {
  if (process.env.AUTH_ENABLED !== 'true') {
    res.json({ id: 'local', username: 'local', displayName: 'Local User' });
    return;
  }

  const users = readUsers();
  if (users.length === 0) {
    res.status(401).json({ error: 'setup_required' });
    return;
  }

  let token: string | undefined;
  if (req.cookies?.token) {
    token = req.cookies.token as string;
  } else {
    const auth = req.headers.authorization;
    if (auth?.startsWith('Bearer ')) token = auth.slice(7);
  }

  if (!token) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    res.status(500).json({ error: 'Server misconfiguration' });
    return;
  }

  try {
    const payload = jwt.verify(token, secret) as { userId: string };
    const user = users.find((u) => u.id === payload.userId);
    if (!user) {
      res.status(401).json({ error: 'User not found' });
      return;
    }
    res.json({ id: user.id, username: user.username, displayName: user.displayName });
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
});

// POST /auth/login
authRouter.post('/login', async (req: Request, res: Response): Promise<void> => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username || !password) {
    res.status(400).json({ error: 'Username and password are required' });
    return;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    res.status(500).json({ error: 'Server misconfiguration' });
    return;
  }

  const users = readUsers();
  const user = users.find((u) => u.username === username.toLowerCase().trim());
  if (!user) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  user.lastLoginAt = new Date().toISOString();
  writeUsers(users);

  const token = jwt.sign({ userId: user.id }, secret, { expiresIn: '7d' });
  res.cookie('token', token, cookieOptions());
  res.json({ id: user.id, username: user.username, displayName: user.displayName });
});

// POST /auth/logout
authRouter.post('/logout', (_req: Request, res: Response): void => {
  res.clearCookie('token', { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' });
  res.json({ ok: true });
});

// PUT /auth/password
authRouter.put('/password', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const { currentPassword, newPassword } = req.body as {
    currentPassword?: string;
    newPassword?: string;
  };

  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: 'currentPassword and newPassword are required' });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'New password must be at least 8 characters' });
    return;
  }

  const users = readUsers();
  const user = users.find((u) => u.id === req.userId);
  if (!user) {
    res.status(401).json({ error: 'User not found' });
    return;
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Current password is incorrect' });
    return;
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  writeUsers(users);
  res.json({ ok: true });
});

// POST /auth/setup — first-run admin creation
authRouter.post('/setup', async (req: Request, res: Response): Promise<void> => {
  const users = readUsers();
  if (users.length > 0) {
    res.status(410).json({ error: 'Setup already complete' });
    return;
  }

  const { token, username, displayName, password } = req.body as {
    token?: string;
    username?: string;
    displayName?: string;
    password?: string;
  };

  const setupToken = getSetupToken();
  if (!setupToken || token !== setupToken) {
    res.status(401).json({ error: 'Invalid setup token' });
    return;
  }

  if (!username || !displayName || !password) {
    res.status(400).json({ error: 'username, displayName, and password are required' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters' });
    return;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    res.status(500).json({ error: 'Server misconfiguration' });
    return;
  }

  const now = new Date().toISOString();
  const newUser: User = {
    id: uuidv4(),
    username: username.toLowerCase().trim(),
    displayName,
    passwordHash: await bcrypt.hash(password, 12),
    isAdmin: true,
    createdAt: now,
    lastLoginAt: now,
  };

  writeUsers([newUser]);
  clearSetupToken();

  const jwtToken = jwt.sign({ userId: newUser.id }, secret, { expiresIn: '7d' });
  res.cookie('token', jwtToken, cookieOptions());
  res.status(201).json({ id: newUser.id, username: newUser.username, displayName: newUser.displayName });
});
