// Inventory CRUD. Linked to a Contract by contractNo.
// View/add/edit = any logged-in user. Delete = ADMIN only.
const express = require('express');
const prisma = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { ymd } = require('../util');

const router = express.Router();
router.use(requireAuth);

// Flatten the record + its parent contract into the shape the portal expects.
function serialize(r) {
  const c = r.contract || {};
  return {
    id: r.id,
    erpNo: r.erpNo,
    contractNo: c.contractNo || '',
    client: c.client || '',
    department: c.department || '',
    projectName: c.projectName || '',
    item: r.item,
    brand: r.brand || '',
    partNo: r.partNo || '',
    nrtcStoreCode: r.nrtcStoreCode || '',
    quantity: r.quantity,
    contractDate: ymd(c.contractDate),
    deliveryDate: ymd(c.deliveryDate),
  };
}

async function resolveContract(contractNo) {
  if (!contractNo) return null;
  return prisma.contract.findUnique({ where: { contractNo: contractNo.trim() } });
}

function readBody(b) {
  return {
    erpNo: (b.erpNo || '').trim(),
    item: (b.item || '').trim(),
    brand: (b.brand || '').trim() || null,
    partNo: (b.partNo || '').trim() || null,
    nrtcStoreCode: (b.nrtcStoreCode || '').trim() || null,
    quantity: Number(b.quantity) || 0,
  };
}

// GET /api/inventory
router.get('/', async (req, res) => {
  const rows = await prisma.inventory.findMany({ include: { contract: true }, orderBy: { id: 'asc' } });
  res.json(rows.map(serialize));
});

// POST /api/inventory  (expects contractNo)
router.post('/', async (req, res) => {
  const b = req.body || {};
  const data = readBody(b);
  if (!data.erpNo || !b.contractNo) {
    return res.status(400).json({ error: 'ERP No. and Contract No. are required.' });
  }
  const contract = await resolveContract(b.contractNo);
  if (!contract) return res.status(400).json({ error: `Contract "${b.contractNo}" does not exist. Add the contract first.` });

  const created = await prisma.inventory.create({
    data: { ...data, contractId: contract.id },
    include: { contract: true },
  });
  res.status(201).json(serialize(created));
});

// PUT /api/inventory/:id
router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const data = readBody(b);
  if (b.contractNo) {
    const contract = await resolveContract(b.contractNo);
    if (!contract) return res.status(400).json({ error: `Contract "${b.contractNo}" does not exist.` });
    data.contractId = contract.id;
  }
  try {
    const updated = await prisma.inventory.update({ where: { id }, data, include: { contract: true } });
    res.json(serialize(updated));
  } catch {
    res.status(404).json({ error: 'Inventory record not found.' });
  }
});

// DELETE /api/inventory/:id  (ADMIN only)
router.delete('/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  try {
    await prisma.inventory.delete({ where: { id } });
    res.json({ ok: true });
  } catch {
    res.status(404).json({ error: 'Inventory record not found.' });
  }
});

module.exports = router;
