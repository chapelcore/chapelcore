// ports.mjs — ask whether something accepts connections on a local port.
// Why: the test stack's ports are fixed and its database is shared, so a script has to know that
// a port is taken before it starts a server there or empties the database.
// How it connects: prepare-api.mjs and run-contract.mjs import it; the port numbers themselves are
// in settings.mjs.
import { connect } from 'node:net';

/** @param {number} port @returns {Promise<boolean>} whether something accepts connections there */
export function isListening(port) {
  return new Promise((resolve) => {
    const socket = connect({ port, host: '127.0.0.1' });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}
