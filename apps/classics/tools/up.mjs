// Keeps a whole Actionfleet up on this machine with the games on it, to play
// online here before anything is published. Ctrl-C stops it and drops its data.
//   node tools/up.mjs [chess …]         every game, if none is named
import { games } from './build.mjs';
import { host } from './host.mjs';

const asked = process.argv.slice(2);
const at = await host({ port: 8790 });
for (const id of asked.length ? asked : await games()) {
  await at.land(id);
  console.log(at.address(id));
}
console.log(`\nJoin as a player, on two devices or in two browsers: ${await at.invite()}`);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => at.stop().then(() => process.exit()));
await new Promise((resolve) => setInterval(resolve, 1 << 30));
