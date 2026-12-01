import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiServer } from './apiApp.js';
import { createStore } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const PORT = Number(process.env.PORT || 3333);
const store = createStore({
  dataDir: path.join(rootDir, 'data'),
  uploadsDir: path.join(rootDir, 'uploads'),
});

const server = createApiServer({
  store,
  distDir: path.join(rootDir, 'dist'),
});

function findLocalIpv4() {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return '127.0.0.1';
}

server.listen(PORT, '0.0.0.0', () => {
  const lanIp = findLocalIpv4();
  console.log(`\n==================================================`);
  console.log(`  BolsoFácil Web & Sync Server ativo!`);
  console.log(`  Computador (Web):   http://localhost:${PORT}`);
  console.log(`  Emulador Android:   http://10.0.2.2:${PORT}`);
  console.log(`  Celular no Wi-Fi:   http://${lanIp}:${PORT}`);
  console.log(`==================================================\n`);
});
