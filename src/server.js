require('dotenv').config();
const path = require('path');
const os = require('os');
const express = require('express');
const cookieParser = require('cookie-parser');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(cookieParser());

// ── API routes ───────────────────────────────────────────────────────────
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/contracts', require('./routes/contracts'));
app.use('/api/inventory', require('./routes/inventory'));
app.use('/api/challans', require('./routes/challans'));

// ── Static portal (the HTML/CSS/JS) ──────────────────────────────────────
const publicDir = path.join(__dirname, '..', 'public');
app.use(express.static(publicDir));

// Anything not matched -> send the login page.
app.get('*', (req, res) => {
  res.sendFile(path.join(publicDir, 'login.html'));
});

// Print the address(es) other PCs on the LAN can use.
function lanAddresses() {
  const nets = os.networkInterfaces();
  const out = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) out.push(net.address);
    }
  }
  return out;
}

app.listen(PORT, '0.0.0.0', () => {
  console.log('\n  Intelligence Division - Material Management System');
  console.log('  ──────────────────────────────────────────────────');
  console.log(`  This PC (server):   http://localhost:${PORT}`);
  lanAddresses().forEach((ip) => console.log(`  Other PCs (LAN):    http://${ip}:${PORT}`));
  console.log('  ──────────────────────────────────────────────────\n');
});
