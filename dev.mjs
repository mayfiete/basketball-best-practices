// The whole site on your own computer, with no settings: node dev.mjs
// Only this computer can open it. Clips go to a made-up bucket in memory and are gone when you stop it.
import { build } from './build.mjs';
import { createHomework } from './homework.mjs';
import { makeServer } from './server.mjs';
import { fakeBucket, listen } from './fake-bucket.mjs';

const PASSWORD = 'practice-only-1234'; // opens nothing but this practice copy
build();
const { env } = await fakeBucket(), port = Number(process.env.PORT) || 3000;
const url = await listen(makeServer(createHomework({ ...env, COACH_PASSWORD: PASSWORD })), port).catch(e => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.error(`Something else is using port ${port}. Close it, then run this again.`);
  process.exit(1);
});
console.log(`\n  The site:    ${url}\n  Coach page:  ${url}/coach   password: ${PASSWORD}\n  The look:    ${url}/style\n\nPress Ctrl+C to stop. Practice clips are forgotten when you do.`);
