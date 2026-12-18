/** Socket.IO is behind this small injectable transport, not imported by rules. */
export class SocketTransport {
  #socket = null;
  #listeners = [];
  #generation = 0;

  constructor(createSocket) {
    this.createSocket = createSocket;
  }

  connect(url, options) {
    const generation = ++this.#generation;
    const previous = this.#socket,
      listeners = this.#listeners;
    this.#socket = null;
    this.#listeners = [];
    this.#closeDetached(previous, listeners);
    if (generation !== this.#generation) return this.#socket;
    const socket = this.createSocket(url, options);
    if (generation !== this.#generation) {
      // A reentrant factory owns the current candidate. Retire only this outer
      // factory's distinct, late result, without overwriting the new connection.
      if (socket !== this.#socket) this.#closeDetached(socket, []);
      return this.#socket;
    }
    this.#socket = socket;
    return this.#socket;
  }
  get socket() {
    return this.#socket;
  }
  get connected() {
    return Boolean(this.#socket?.connected);
  }

  send(event, ...args) {
    if (!this.#socket) throw new Error('Socket connection is not initialized');
    return this.#socket.emit(event, ...args);
  }
  on(event, listener) {
    if (!this.#socket) throw new Error('Socket connection is not initialized');
    this.#listeners.push({ event, listener });
    return this.#socket.on(event, listener);
  }
  disconnect() {
    this.#generation++;
    const socket = this.#socket,
      listeners = this.#listeners;
    this.#socket = null;
    this.#listeners = [];
    this.#closeDetached(socket, listeners);
  }

  #closeDetached(socket, listeners) {
    if (!socket) return;
    let firstError,
      failed = false;
    const attempt = (run) => {
      try {
        run();
      } catch (error) {
        if (!failed) {
          firstError = error;
          failed = true;
        }
      }
    };
    for (const { event, listener } of listeners) {
      // A custom factory may even readopt this same object during off().
      if (socket === this.#socket) break;
      attempt(() => socket.off(event, listener));
    }
    if (socket !== this.#socket) attempt(() => socket.disconnect());
    if (failed) throw firstError;
  }
}
