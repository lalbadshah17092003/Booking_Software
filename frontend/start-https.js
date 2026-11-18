const fs = require('fs');
const path = require('path');

// Check if SSL certificates exist
const sslDir = path.join(__dirname, '../backend/ssl');
const certFile = path.join(sslDir, 'server.cert');
const keyFile = path.join(sslDir, 'server.key');

console.log('🔍 Checking SSL certificates...');

if (!fs.existsSync(certFile) || !fs.existsSync(keyFile)) {
  console.error('❌ SSL certificates not found!');
  console.log('Please run the following command in the backend directory:');
  console.log('npm run generate-ssl');
  process.exit(1);
}

console.log('✅ SSL certificates found');
console.log('🚀 Starting React app with HTTPS...');

// Set environment variables for HTTPS
process.env.HTTPS = 'true';
process.env.SSL_CRT_FILE = certFile;
process.env.SSL_KEY_FILE = keyFile;

// Start the React development server
const { spawn } = require('child_process');
const reactScripts = spawn('react-scripts', ['start'], {
  stdio: 'inherit',
  shell: true,
  env: process.env
});

reactScripts.on('close', (code) => {
  console.log(`React app exited with code ${code}`);
  process.exit(code);
}); 