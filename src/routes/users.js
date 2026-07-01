// User management — ADMIN only. (Admin creates users; no public sign-up.)
const express = require('express');
const bcrypt = require('bcryptjs');
const prisma = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// All routes here require a logged-in ADMIN.
router.use(requireAuth, requireAdmin);

const publicUser = { id: true, username: true, fullName: true, role: true, isActive: true, createdAt: true };
const VALID_ROLES = ['ADMIN', 'OPERATOR'];

// GET /api/users
router.get('/', async (req, res) => {
  const users = await prisma.user.findMany({ select: publicUser, orderBy: { id: 'asc' } });
  res.json(users);
});

// POST /api/users  { username, password, fullName, role }
router.post('/', async (req, res) => {
  const { username, password, fullName, role } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  }
  const finalRole = VALID_ROLES.includes(role) ? role : 'OPERATOR';

  const exists = await prisma.user.findUnique({ where: { username } });
  if (exists) return res.status(409).json({ error: 'That username already exists.' });

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { username, passwordHash, fullName: fullName || null, role: finalRole },
    select: publicUser,
  });
  res.status(201).json(user);
});

// PUT /api/users/:id  { fullName?, role?, isActive?, password? }
router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { fullName, role, isActive, password } = req.body || {};
  const data = {};
  if (fullName !== undefined) data.fullName = fullName || null;
  if (role !== undefined && VALID_ROLES.includes(role)) data.role = role;
  if (isActive !== undefined) data.isActive = !!isActive;
  if (password) {
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    data.passwordHash = await bcrypt.hash(password, 10);
  }

  // Safety: don't let an admin lock themselves out by demoting/disabling self.
  if (id === req.user.id && (data.role === 'OPERATOR' || data.isActive === false)) {
    return res.status(400).json({ error: 'You cannot demote or disable your own account.' });
  }

  try {
    const user = await prisma.user.update({ where: { id }, data, select: publicUser });
    res.json(user);
  } catch {
    res.status(404).json({ error: 'User not found.' });
  }
});

// DELETE /api/users/:id
router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own account.' });
  }
  try {
    await prisma.user.delete({ where: { id } });
    res.json({ ok: true });
  } catch {
    res.status(404).json({ error: 'User not found.' });
  }
});

module.exports = router;
