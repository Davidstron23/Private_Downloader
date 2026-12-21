import { startServer } from './server';

process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err.message);
});

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection:', reason);
});

startServer({ port: parseInt(process.env.PORT || '3007', 10) }).catch((err: Error) => {
  console.error('No se pudo arrancar el servidor:', err.message);
  process.exit(1);
});
