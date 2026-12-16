import 'dotenv/config';
import os from 'node:os';
import { createApp } from './app';

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';

function getLanAddresses(): string[] {
  const nets = os.networkInterfaces();
  const urls: string[] = [];
  for (const entries of Object.values(nets)) {
    if (!entries) continue;
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}/api`);
      }
    }
  }
  return urls;
}

const app = createApp();

app.listen(port, host, () => {
  console.log('============================================================');
  console.log(' FieldOps Resilience API — Backend Operativo');
  console.log('============================================================');
  console.log(` Local:             http://localhost:${port}/api/health`);
  console.log(` Emulador Android:  http://10.0.2.2:${port}/api`);
  const lanUrls = getLanAddresses();
  if (lanUrls.length > 0) {
    console.log(' Dispositivo Android físico (misma red Wi-Fi):');
    for (const url of lanUrls) {
      console.log(`   -> ${url}`);
    }
  }
  console.log('============================================================');
});
