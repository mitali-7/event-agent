import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { app } from './app.js';
import { startScheduler } from './services/scheduler.js';

await connectDb();
app.listen(env.port, () => console.log(`API running on http://localhost:${env.port}`));
startScheduler();
