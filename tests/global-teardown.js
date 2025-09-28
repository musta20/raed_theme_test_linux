function log(message) {
  console.log(`🎭 Teardown: ${message}`);
}

async function globalTeardown() {
  log('Starting global teardown...');

  // Clean up Salla process
  if (global.__SALLA_PROCESS__) {
    log('Stopping Salla dev server...');
    global.__SALLA_PROCESS__.kill('SIGTERM');
    await new Promise(resolve => setTimeout(resolve, 2000));
  }

  log('Global teardown completed');
}

module.exports = globalTeardown;