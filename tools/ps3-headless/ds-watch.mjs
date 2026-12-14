/* global WebSocket -- Node 22+ has it built in */
/* Logs every state the scratch daemon sends, one JSON line each, until killed. */
const ws = new WebSocket(`ws://127.0.0.1:${process.argv[2]}/ws`);
ws.onmessage = e => {
  const msg = JSON.parse(String(e.data));
  if (typeof msg !== 'object' || msg === null || typeof msg.type !== 'string') return;
  if (msg.type === 'state:full' || msg.type === 'state:patch' || /error|unsupported|problem/i.test(msg.type))
    console.log(JSON.stringify({ at: new Date().toISOString(), type: msg.type, gameId: msg.gameId, state: msg.state ?? msg.patch ?? msg }));
};
ws.onclose = () => process.exit(0);
