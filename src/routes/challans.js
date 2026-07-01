// Delivery Challans CRUD. Linked to a Contract by contractNo.
// View/add/edit = any logged-in user. Delete = ADMIN only.
const express = require('express');
const prisma = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { toDate, ymd } = require('../util');

const router = express.Router();
router.use(requireAuth);

function serialize(r) {
  const c = r.contract || {};
  return {
    id: r.id,
    contractNo: c.contractNo || '',
    client: c.client || '',
    projectName: c.projectName || '',
    contractDetails: r.contractDetails,
    product: r.product,
    erpAdvice: r.erpAdvice,
    materialGatePass: r.materialGatePass,
    vehicleMake: r.vehicleMake,
    vehicleModel: r.vehicleModel,
    challanDate: ymd(r.challanDate),
  };
}

async function resolveContract(contractNo) {
  if (!contractNo) return null;
  return prisma.contract.findUnique({ where: { contractNo: contractNo.trim() } });
}

function readBody(b) {
  return {
    contractDetails: (b.contractDetails || '').trim(),
    product: (b.product || '').trim(),
    erpAdvice: (b.erpAdvice || '').trim(),
    materialGatePass: (b.materialGatePass || '').trim(),
    vehicleMake: (b.vehicleMake || '').trim(),
    vehicleModel: (b.vehicleModel || '').trim(),
    challanDate: toDate(b.challanDate),
  };
}

// GET /api/challans
router.get('/', async (req, res) => {
  const rows = await prisma.challan.findMany({ include: { contract: true }, orderBy: { id: 'asc' } });
  res.json(rows.map(serialize));
});

// POST /api/challans  (expects contractNo)
router.post('/', async (req, res) => {
  const b = req.body || {};
  const data = readBody(b);
  if (!b.contractNo || !data.product) {
    return res.status(400).json({ error: 'Contract No. and Product are required.' });
  }
  const contract = await resolveContract(b.contractNo);
  if (!contract) return res.status(400).json({ error: `Contract "${b.contractNo}" does not exist. Add the contract first.` });

  const created = await prisma.challan.create({
    data: { ...data, contractId: contract.id },
    include: { contract: true },
  });
  res.status(201).json(serialize(created));
});

// PUT /api/challans/:id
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
    const updated = await prisma.challan.update({ where: { id }, data, include: { contract: true } });
    res.json(serialize(updated));
  } catch {
    res.status(404).json({ error: 'Challan not found.' });
  }
});

// DELETE /api/challans/:id  (ADMIN only)
router.delete('/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  try {
    await prisma.challan.delete({ where: { id } });
    res.json({ ok: true });
  } catch {
    res.status(404).json({ error: 'Challan not found.' });
  }
});

module.exports = router;
