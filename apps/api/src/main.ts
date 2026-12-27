import 'reflect-metadata';
import { createApp } from './app.js';
import { loadConfig } from './platform/config.js';

const config = loadConfig(process.env);
const app = await createApp(config.TRUSTED_PROXIES);
await app.listen(config.PORT, '0.0.0.0');
