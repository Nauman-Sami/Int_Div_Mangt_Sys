// Contracts CRUD. View/add/edit = any logged-in user. Delete = ADMIN only.
const express = require('express');
const prisma = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { toDate, ymd } = require('../util');

const router = express.Router();
router.use(requireAuth);

function serialize(c) {
  return {
    id: c.id,
    contractNo: c.contractNo,
    client: c.client,
    department: c.department,
    projectName: c.projectName,
    numberOfContracts: c.numberOfContracts,
    contractDate: ymd(c.contractDate),
    deliveryDate: ymd(c.deliveryDate),
    totalQuantity: c.totalQuantity,
    totalValue: c.totalValue,
  };
}

function readBody(b) {
  return {
    contractNo: (b.contractNo || '').trim(),
    client: (b.client || '').trim(),
    department: (b.department || '').trim(),
    projectName: (b.projectName || '').trim(),
    numberOfContracts: Number(b.numberOfContracts) || 1,
    contractDate: toDate(b.contractDate),
    deliveryDate: toDate(b.deliveryDate),
    totalQuantity: Number(b.totalQuantity) || 0,
    totalValue: Number(b.totalValue) || 0,
  };
}

// GET /api/contracts
router.get('/', async (req, res) => {
  const rows = await prisma.contract.findMany({ orderBy: { id: 'asc' } });
  res.json(rows.map(serialize));
});

// POST /api/contracts
router.post('/', async (req, res) => {
  const data = readBody(req.body || {});
  if (!data.contractNo || !data.client) {
    return res.status(400).json({ error: 'Contract No. and Client are required.' });
  }
  if (!data.contractDate || !data.deliveryDate) {
    return res.status(400).json({ error: 'Valid contract and delivery dates are required.' });
  }
  const exists = await prisma.contract.findUnique({ where: { contractNo: data.contractNo } });
  if (exists) return res.status(409).json({ error: 'A contract with that number already exists.' });

  const created = await prisma.contract.create({ data });
  res.status(201).json(serialize(created));
});

// PUT /api/contracts/:id
router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const data = readBody(req.body || {});
  if (!data.contractNo || !data.client) {
    return res.status(400).json({ error: 'Contract No. and Client are required.' });
  }
  // Block changing to a contractNo that belongs to a different contract.
  const clash = await prisma.contract.findUnique({ where: { contractNo: data.contractNo } });
  if (clash && clash.id !== id) {
    return res.status(409).json({ error: 'Another contract already uses that number.' });
  }
  try {
    const updated = await prisma.contract.update({ where: { id }, data });
    res.json(serialize(updated));
  } catch {
    res.status(404).json({ error: 'Contract not found.' });
  }
});

// DELETE /api/contracts/:id  (ADMIN only) — cascades to its inventory & challans
router.delete('/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  try {
    await prisma.contract.delete({ where: { id } });
    res.json({ ok: true });
  } catch {
    res.status(404).json({ error: 'Contract not found.' });
  }
});

module.exports = router;
