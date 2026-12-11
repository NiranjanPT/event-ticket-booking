import 'dotenv/config';
import mongoose from 'mongoose';
import { createApp } from './app';
import { loadEnv } from './config/env';

const env = loadEnv();

await mongoose.connect(env.MONGODB_URI);

createApp({
  corsOrigin: env.CORS_ORIGIN,
  jwtSecret: env.JWT_SECRET,
  jwtExpiresIn: env.JWT_EXPIRES_IN,
}).listen(env.PORT, () => {
  // The single permitted log line in src/: confirms the process is up and on which port.
  // eslint-disable-next-line no-console
  console.log(`API listening on port ${env.PORT}`);
});
