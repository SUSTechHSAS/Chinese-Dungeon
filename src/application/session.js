import { ClientProtocol } from './protocol.js';
import { RevisionBuffer } from '../features/network/revision-buffer.js';
import { SESSION_RESUME_CAPABILITY, validateServerMessage } from '../features/network/server-messages.js';
import { STATE_BUNDLE_CAPABILITY, STATE_EVENTS } from '../features/network/state-messages.js';
import { COMPACT_MONSTERS_CAPABILITY } from '../features/network/compact-monster-state.js';
import { NATIVE_MOVE_WINDOW } from '../features/network/action-parity.js';
import { readSessionError } from '../features/network/session-errors.js';
import {
  cleanPlayerName,
  playerBirthName,
  NAME_RESUME_CAPABILITY,
} from '../features/network/player-identity.js';

const SNAPSHOT_EVENTS = new Set(['initGame', 'floorSwitch', 'resync', 'stateSnapshot']);
const LEGACY_STATE_EVENTS = new Set([
  'initGame',
  'floorSwitch',
  'resync',
  'worldUpdate',
  'selfUpdate',
  'forceClientFloorSwitch',
]);
const CONTROL_EVENTS = new Set([
  'connect',
  'connect_error',
  'disconnect',
  'sessionProgress',
  'characterCreation',
]);
const RECOVERY_EVENTS = new Set([
  'logging',
  'notification',
  'requestHostFloor',
  'actionAck',
  'actionRejected',
  'serverCapabilities',
  'resyncRequired',
]);
const UI_DATA_EVENTS = new Set([
  'openUI',
  'openConfirm',
  'startPlacement',
  'startUpgradePhase',
  'tradeRequest',
]);
const isRevision = (value) => Number.isSafeInteger(value) && value >= 0;
const matchesResumeName = (id, name) => Boolean(name) && (id === name || id === playerBirthName(name));

/** One connection-owned, validated and ordered delivery boundary for every game listener. */
export class GameSession {
  #subscriptions = new Map();
  #bindings = new Map();
  #active = false;
  #generation = 0;
  #connectionEpoch = 0;
  #recovering = false;
  #resyncMode = null;
  #resyncTarget = null;
  #buffer;
  #dispatching = false;
  #deferred = [];
  #hostRequest = null;
  #hostSent = false;
  #timers;
  #resyncTimer = null;
  #resyncAttempts = 0;
  #resyncTimeout;
  #resyncTimerToken = 0;
  #capabilities;
  #negotiated = new Set();
  #capabilitiesOffered = false;
  #stateFormat = false;
  #pendingDeadlines = new Map();
  #actionTimer = null;
  #actionTimerSeq = null;
  #actionTimerToken = 0;
  #actionAckTimeout;
  #resumeTickets = new Map();
  #resumeEndpoint = null;
  #resumeName = '';
  #namedWelcome = false;
  #namedPlayerId = null;
  #currentResumeToken = null;
  #resumeSubmission = null;
  #resumeAuthAttempt = 0;
  #resumeAuth = null;
  #welcomedEpoch = null;
  #invalidWelcome = false;
  #connectionErrorCode = null;
  #birthRetry = null;
  #birthRetryUsed = false;

  constructor({ transport, commands, events, protocolOptions, deliveryOptions, timers, capabilities = [] }) {
    this.transport = transport;
    this.commands = commands;
    this.events = events;
    this.protocol = new ClientProtocol(events, protocolOptions);
    this.#buffer = new RevisionBuffer(deliveryOptions);
    this.#timers = timers;
    this.#capabilities = new Set(capabilities);
    this.#resyncTimeout = deliveryOptions?.resyncTimeoutMs ?? 2000;
    if (!Number.isSafeInteger(this.#resyncTimeout) || this.#resyncTimeout < 1)
      throw new RangeError('Invalid resynchronization timeout');
    this.#actionAckTimeout = deliveryOptions?.actionAckTimeoutMs ?? 10000;
    if (
      !Number.isSafeInteger(this.#actionAckTimeout) ||
      this.#actionAckTimeout < 1 ||
      this.#actionAckTimeout > 2147483647
    )
      throw new RangeError('Invalid action acknowledgement timeout');
    commands.register('network.action', ({ action, extra = [] }) =>
      transport.send('playerAction', action, ...extra),
    );
    // Bind this before any state/capability packet, even while protocol remains v1.
    this.#subscriptions.set('sessionWelcome', { minimum: 1, listeners: [] });
    this.#subscriptions.set('sessionError', { minimum: 1, listeners: [] });
    this.#subscriptions.set('disconnect', { minimum: 1, listeners: [] });
    this.#subscriptions.set('actionAck', { minimum: 2, listeners: [] });
    this.#subscriptions.set('actionRejected', { minimum: 2, listeners: [] });
    this.#subscriptions.set('resyncRequired', { minimum: 2, listeners: [] });
    if (this.#capabilities.size) this.#subscriptions.set('serverCapabilities', { minimum: 2, listeners: [] });
    events.on('protocol:reset', () => {
      this.#connectionEpoch++;
      this.#buffer.clearBound();
      this.#clearActionTimer();
      this.#pendingDeadlines.clear();
    });
    events.on('protocol:enabled', () => {
      this.#bindAll();
      if (this.#recovering && !this.#resyncMode) {
        this.#resyncMode = 'full';
        this.#armResyncTimer();
      }
    });
  }

  get retainsListeners() {
    return true;
  }
  get validatesServerMessages() {
    return true;
  }
  get bufferedCount() {
    return this.#buffer.size;
  }
  get bufferedBytes() {
    return this.#buffer.bytes;
  }
  get ready() {
    return this.transport.connected !== false && !this.#recovering;
  }

  get connectionErrorCode() {
    return this.#connectionErrorCode;
  }

  get birthRetryPending() {
    return this.#birthRetry !== null;
  }

  hasCapability(name) {
    return this.#negotiated.has(name);
  }

  connect(url, options) {
    const recover = this.protocol.enabled || this.#recovering;
    this.#rememberSpentSequence();
    this.#active = false;
    const generation = ++this.#generation;
    try {
      this.#bindings.clear();
      // A cancelled-input listener may reconnect. Do not let the old reset's
      // sequence tail overwrite that newer connection after the callback.
      this.protocol.discardPending('connection');
      if (generation !== this.#generation) return this.transport.socket;
      this.#reset(recover, 'connection');
      if (generation !== this.#generation) return this.transport.socket;
      this.#birthRetry = null;
      this.#birthRetryUsed = false;
      this.#connectionErrorCode = null;
      const settings = { ...(options ?? {}) };
      if (generation !== this.#generation) return this.transport.socket;
      // Tickets belong to one server/path/nickname, never another character chosen in the menu.
      this.#resumeName = cleanPlayerName(settings.query?.name);
      this.#resumeEndpoint =
        typeof url === 'string' &&
        url.length > 0 &&
        url.length <= 2048 &&
        (settings.path === undefined || (typeof settings.path === 'string' && settings.path.length <= 512))
          ? JSON.stringify([url, settings.path ?? '/socket.io', this.#resumeName])
          : null;
      this.#resumeAuth = this.#makeResumeAuth(settings.auth, this.#resumeEndpoint, generation);
      const socket = this.transport.connect(url, { ...settings, auth: this.#resumeAuth, autoConnect: false });
      if (generation !== this.#generation) return this.transport.socket;
      this.#active = true;
      this.#bindAll();
      if (generation !== this.#generation) return this.transport.socket;
      // Socket.IO evaluates this provider on EVERY namespace handshake, including reconnects.
      if (socket && typeof socket === 'object') socket.auth = this.#resumeAuth;
      if (generation !== this.#generation) return this.transport.socket;
      if (settings.autoConnect !== false && typeof socket?.connect === 'function') socket.connect();
      if (generation !== this.#generation) return this.transport.socket;
      this.events.emit('session:connecting', { url });
      return socket;
    } catch (error) {
      try {
        this.#retireFailedConnect(generation);
      } catch {
        /* Retain the original failure. */
      }
      throw error;
    }
  }

  #retireFailedConnect(generation) {
    // A failing factory/start callback may have already opened another connection.
    // Never clean up that newer generation or turn a failed attempt into explicit leave.
    if (generation !== this.#generation) return;
    this.#rememberSpentSequence();
    this.#active = false;
    const retired = ++this.#generation;
    this.#bindings.clear();
    this.#recovering = true;
    const timers = [this.#actionTimer, this.#resyncTimer];
    this.#actionTimerToken++;
    this.#resyncTimerToken++;
    this.#actionTimer = null;
    this.#actionTimerSeq = null;
    this.#resyncTimer = null;
    this.#pendingDeadlines.clear();
    const current = () => retired === this.#generation && !this.#active;
    for (const timer of timers) {
      if (!current()) return;
      if (timer !== null) {
        try {
          this.#timers?.clearTimeout?.(timer);
        } catch {
          /* Preserve the original connect error. */
        }
      }
    }
    if (!current()) return;
    // Cancellation callbacks can reenter connect. Drain pending first, then check
    // ownership before reset's sequence/negotiation writes and transport cleanup.
    try {
      this.protocol.discardPending('connection-failed');
    } catch {
      /* Cleanup remains best-effort. */
    }
    if (!current()) return;
    try {
      this.#reset(true, 'connection-failed');
    } catch {
      /* Do not mask the initialization failure. */
    }
    if (!current()) return;
    try {
      this.transport.disconnect();
    } catch {
      /* The transport has already detached its old candidate. */
    }
  }

  #ticketFor(endpoint) {
    const ticket = endpoint === null ? null : this.#resumeTickets.get(endpoint);
    // The server owns the grace deadline. A local expiry must never silently turn a
    // same-endpoint reconnect into a fresh player; retain the ticket until explicit leave.
    return ticket ?? null;
  }

  #rememberSpentSequence() {
    const ticket = this.#resumeTickets.get(this.#resumeEndpoint);
    if (ticket && ticket.token === this.#currentResumeToken)
      ticket.spentSeq = Math.max(ticket.spentSeq, this.protocol.lastSeq);
  }

  #makeResumeAuth(originalAuth, endpoint, generation) {
    const resumeAuth = (callback, receiver) => {
      const connectionEpoch = this.#connectionEpoch;
      const attempt = ++this.#resumeAuthAttempt;
      let completed = false;
      const current = () =>
        generation === this.#generation &&
        endpoint === this.#resumeEndpoint &&
        connectionEpoch === this.#connectionEpoch &&
        attempt === this.#resumeAuthAttempt &&
        this.#active;
      const complete = (original) => {
        if (completed || !current()) return;
        const auth =
          original && typeof original === 'object' && !Array.isArray(original) ? { ...original } : {};
        if (!current()) return;
        // External options never import a ticket from a different URL or a previous session.
        delete auth.resumeToken;
        auth.sessionResume = SESSION_RESUME_CAPABILITY;
        auth.nameResume = NAME_RESUME_CAPABILITY;
        const ticket = this.#ticketFor(endpoint);
        if (!current()) return;
        if (ticket) {
          // These are birth-only intents, never a request to reconfigure or regrant on resume.
          delete auth.profession;
          delete auth.gameSetup;
          auth.resumeToken = ticket.token;
          if (ticket.worldId) auth.worldId = ticket.worldId;
        }
        this.#resumeSubmission = {
          endpoint,
          generation,
          connectionEpoch,
          attempt,
          token: ticket?.token ?? null,
          spentSeq: ticket?.spentSeq ?? 0,
          name: this.#resumeName,
          nameResume: NAME_RESUME_CAPABILITY,
        };
        // A connected namespace is not a playable birth. Do not let keys submit v1
        // actions while the native server is still generating or registering this body.
        if (
          ticket ||
          Object.hasOwn(auth, 'profession') ||
          Object.hasOwn(auth, 'gameSetup') ||
          auth.professionSelection
        )
          this.#recovering = true;
        completed = true;
        callback(auth);
      };
      try {
        if (typeof originalAuth === 'function') {
          const work = Reflect.apply(originalAuth, receiver, [complete]);
          if (work && typeof work.then === 'function')
            Promise.resolve(work).catch(() => {
              if (current())
                this.#reportDiagnostic('session:resume-error', { reason: 'AUTH_CALLBACK_FAILED' });
            });
        } else complete(originalAuth);
      } catch {
        if (current()) this.#reportDiagnostic('session:resume-error', { reason: 'AUTH_CALLBACK_FAILED' });
      }
    };
    return function (callback) {
      return resumeAuth(callback, this);
    };
  }

  #acceptWelcome(message) {
    if (this.#welcomedEpoch === this.#connectionEpoch) return;
    const data = message.args[0],
      submission = this.#resumeSubmission;
    const ticket = this.#resumeTickets.get(this.#resumeEndpoint);
    const currentSubmission =
      submission &&
      submission.endpoint === this.#resumeEndpoint &&
      submission.generation === this.#generation &&
      submission.connectionEpoch === this.#connectionEpoch &&
      submission.attempt === this.#resumeAuthAttempt;
    const byName = data.identityMode === 'name';
    const namedSubmission =
      currentSubmission &&
      submission.nameResume === NAME_RESUME_CAPABILITY &&
      typeof submission.name === 'string' &&
      submission.name.length > 0;
    const verifiedResume =
      data.resumed &&
      currentSubmission &&
      (byName
        ? namedSubmission && matchesResumeName(data.playerId, submission.name)
        : submission.token === data.resumeToken && ticket?.token === data.resumeToken) &&
      data.playerId !== null;
    if (
      (data.resumed && !verifiedResume) ||
      (!data.resumed &&
        (data.lastSeq !== 0 ||
          data.playerId !== null ||
          (byName ? !namedSubmission : currentSubmission && submission.token !== null)))
    )
      return this.#rejectWelcome(message, 'untrusted sessionWelcome sequence base');
    const generation = this.#generation,
      connectionEpoch = this.#connectionEpoch;
    this.#recovering = true;
    this.#invalidWelcome = false;
    this.#clearActionTimer();
    this.#pendingDeadlines.clear();
    if (
      verifiedResume &&
      !this.protocol.adoptSessionSequenceBase(
        Math.max(data.lastSeq, submission.spentSeq, ticket?.spentSeq ?? 0, this.protocol.lastSeq),
      )
    )
      return this.#rejectWelcome(message, 'invalid sessionWelcome sequence base');
    this.#welcomedEpoch = connectionEpoch;
    this.#namedWelcome = byName;
    this.#namedPlayerId = byName && data.resumed ? data.playerId : null;
    this.#currentResumeToken = data.resumeToken;
    if (this.#resumeEndpoint !== null) {
      this.#resumeTickets.delete(this.#resumeEndpoint);
      this.#resumeTickets.set(this.#resumeEndpoint, {
        token: data.resumeToken,
        ...(data.worldId ? { worldId: data.worldId } : {}),
        spentSeq: this.protocol.lastSeq,
        // A verified resume already proves that a real server body exists. A first
        // welcome is provisional until its complete state has actually been installed.
        confirmed: verifiedResume || (ticket?.worldId === data.worldId && ticket?.confirmed === true),
      });
      while (this.#resumeTickets.size > 32)
        this.#resumeTickets.delete(this.#resumeTickets.keys().next().value);
    }
    this.protocol.enable(2);
    if (generation !== this.#generation || connectionEpoch !== this.#connectionEpoch) return;
    // No resumeToken reaches diagnostics, outgoing events or public session subscriptions.
    const welcome = {
      protocol: 2,
      playerId: data.playerId,
      lastSeq: data.lastSeq,
      resumed: data.resumed,
      graceMs: data.graceMs,
      sequenceBase: this.protocol.lastSeq,
      ...(byName ? { identityMode: 'name' } : {}),
    };
    this.#reportDiagnostic('session:welcome', welcome);
    if (generation !== this.#generation || connectionEpoch !== this.#connectionEpoch) return;
    return this.#invoke({ ...message, args: [welcome] });
  }

  #rejectWelcome(message, problem) {
    if (message.generation !== this.#generation || message.connectionEpoch !== this.#connectionEpoch) return;
    if (this.#welcomedEpoch !== this.#connectionEpoch) {
      this.#invalidWelcome = true;
      this.#recovering = true;
      this.#clearActionTimer();
    }
    this.#reportDiagnostic('network:invalid', { event: 'sessionWelcome', problem });
  }

  #acceptSessionError(message) {
    const failure = readSessionError(message.args[0]);
    const socket = this.transport.socket;
    // The same Socket.IO object gets a NEW namespace id on reconnect. A late refusal
    // from its previous handshake must never clear the new handshake's ticket.
    if (!failure || failure.connectionId !== socket?.id) return;
    if (this.#birthRetry?.connectionId === failure.connectionId && failure.code === 'INVALID_SESSION') return;
    this.#connectionErrorCode = failure.code;
    const submission = this.#resumeSubmission;
    const ticket = this.#resumeTickets.get(this.#resumeEndpoint);
    const matchingTicketSubmission =
      !!ticket &&
      submission?.endpoint === this.#resumeEndpoint &&
      submission.generation === this.#generation &&
      submission.connectionEpoch === this.#connectionEpoch &&
      submission.attempt === this.#resumeAuthAttempt &&
      submission.token === ticket.token;
    if (
      matchingTicketSubmission &&
      ['SESSION_EXPIRED', 'SESSION_IN_USE', 'SESSION_GONE', 'RESUME_RATE_LIMITED'].includes(failure.code)
    )
      // These refusals prove an issued body/ticket existed. Keep that protection even
      // after server retirement turns a later claim into the generic INVALID_SESSION.
      ticket.confirmed = true;
    const mayRetryBirth =
      failure.code === 'INVALID_SESSION' &&
      !this.#birthRetryUsed &&
      ticket?.confirmed === false &&
      matchingTicketSubmission;
    if (mayRetryBirth) {
      // This is explicit server rejection of THIS unconfirmed ticket, not a timeout,
      // ordinary outage, wrong endpoint or permission to silently replace a real player.
      this.#resumeTickets.delete(this.#resumeEndpoint);
      this.#currentResumeToken = null;
      this.#birthRetryUsed = true;
      this.#birthRetry = {
        socket,
        generation: this.#generation,
        endpoint: this.#resumeEndpoint,
        connectionId: failure.connectionId,
        started: false,
      };
      this.#reportDiagnostic('session:birth-retry', { code: failure.code, once: true });
    } else {
      this.#birthRetry = null;
      this.#reportDiagnostic('session:connection-error', {
        code: failure.code,
        confirmedPlayer: ticket?.confirmed === true,
      });
    }
    return this.#invoke({ ...message, args: [failure] });
  }

  #retryBirthAfterDisconnect(retry) {
    if (!retry || retry.started) return;
    const connectionEpoch = this.#connectionEpoch;
    Promise.resolve().then(() => {
      if (
        !this.#active ||
        this.#birthRetry !== retry ||
        retry.generation !== this.#generation ||
        retry.endpoint !== this.#resumeEndpoint ||
        connectionEpoch !== this.#connectionEpoch ||
        this.transport.socket !== retry.socket ||
        this.transport.connected !== false
      )
        return;
      retry.started = true;
      try {
        // Socket.IO refreshes auth for each namespace connect. With only the rejected
        // provisional ticket removed, the original profession/rules are submitted again.
        if (typeof retry.socket.connect !== 'function') throw new Error('RETRY_UNAVAILABLE');
        retry.socket.connect();
      } catch {
        if (this.#birthRetry !== retry || retry.generation !== this.#generation) return;
        this.#birthRetry = null;
        this.#reportDiagnostic('session:resume-error', { reason: 'BIRTH_RETRY_FAILED' });
        try {
          this.#invoke({
            event: 'connect_error',
            args: [new Error('重新连接失败，请再次点击连接服务器。')],
            generation: this.#generation,
          });
        } catch {
          this.#reportDiagnostic('session:resume-error', { reason: 'BIRTH_RETRY_CALLBACK_FAILED' });
        }
      }
    });
  }

  send(event, ...args) {
    const generation = this.#generation;
    const connectionEpoch = this.#connectionEpoch;
    let stampedSeq = null;
    const offline = this.transport.connected === false;
    if (offline || (!this.ready && (event === 'playerAction' || event === 'playerRespawn'))) {
      this.events.emit('network:dropped', { event, args, reason: offline ? 'OFFLINE' : 'RESYNC_REQUIRED' });
      return false;
    }
    if (
      event === 'playerAction' &&
      this.protocol.enabled &&
      args[0]?.type === 'move' &&
      this.protocol.pendingTypeCount('move', NATIVE_MOVE_WINDOW) >= NATIVE_MOVE_WINDOW
    ) {
      this.events.emit('network:dropped', { event, args, reason: 'MOVE_PENDING' });
      return false;
    }
    if (event === 'playerAction' && this.protocol.enabled) {
      const stamped = this.protocol.stamp(args[0]);
      if (stamped === null) {
        this.events.emit('network:dropped', { event, args, reason: 'BACKPRESSURE' });
        return false;
      }
      args = [stamped, ...args.slice(1)];
      if (typeof stamped === 'object') stampedSeq = stamped.seq;
      // Seq remains spent even when an observer changes connection or send fails afterward.
      this.#rememberSpentSequence();
    }
    let result;
    try {
      this.events.emit('network:outgoing', { event, args });
      if (
        generation !== this.#generation ||
        connectionEpoch !== this.#connectionEpoch ||
        this.transport.connected === false ||
        (!this.ready && (event === 'playerAction' || event === 'playerRespawn'))
      ) {
        if (
          generation === this.#generation &&
          connectionEpoch === this.#connectionEpoch &&
          stampedSeq !== null
        ) {
          this.protocol.cancel(stampedSeq);
          this.#watchPendingActions();
        }
        this.events.emit('network:dropped', { event, args, reason: 'CONNECTION_CHANGED' });
        return false;
      }
      result =
        event === 'playerAction'
          ? this.commands.execute('network.action', { action: args[0], extra: args.slice(1) })
          : this.transport.send(event, ...args);
    } catch (error) {
      if (
        stampedSeq !== null &&
        this.protocol.enabled &&
        generation === this.#generation &&
        connectionEpoch === this.#connectionEpoch
      ) {
        this.protocol.cancel(stampedSeq);
        // A transport exception does not prove whether an irreversible intent left the socket.
        // Release its pending slot, but recover state before accepting a new attempt; never replay it.
        try {
          this.requestResync({ full: true, reason: 'SEND_FAILED' });
        } catch (recoveryError) {
          this.#reportResyncSendError(recoveryError);
        }
      }
      throw error;
    }
    if (stampedSeq !== null && generation === this.#generation && connectionEpoch === this.#connectionEpoch) {
      // A refused send never left the client. Its seq remains spent, but not its pending slot.
      if (result === false) this.protocol.cancel(stampedSeq);
      else if (this.protocol.isPending(stampedSeq))
        this.#pendingDeadlines.set(stampedSeq, { at: this.#actionNow() + this.#actionAckTimeout });
      this.#watchPendingActions();
    }
    if (
      event === 'hostFloor' &&
      result !== false &&
      this.#hostRequest &&
      args[0]?.requestId === this.#hostRequest.requestId
    )
      this.#hostSent = true;
    if (
      stampedSeq !== null && result !== false && generation === this.#generation &&
      connectionEpoch === this.#connectionEpoch && this.hasCapability(STATE_BUNDLE_CAPABILITY)
    )
      this.#reportDiagnostic('network:submitted', { action: args[0] });
    return result;
  }

  /** Subscriptions survive reconnects; v2-only listeners are not attached to a v1 socket. */
  on(event, listener, { protocol = 1 } = {}) {
    if (typeof listener !== 'function') throw new TypeError('Session listener must be a function');
    const entry = this.#subscriptions.get(event) ?? { minimum: protocol, listeners: [] };
    entry.minimum = Math.min(entry.minimum, protocol);
    entry.listeners.push({ listener, protocol });
    this.#subscriptions.set(event, entry);
    this.#bind(event, entry);
    return this.#bindings.get(event);
  }

  disconnect() {
    const recover = this.protocol.enabled || this.#recovering;
    const leave = this.#welcomedEpoch === this.#connectionEpoch && this.transport.connected !== false;
    this.#active = false;
    const generation = ++this.#generation;
    this.#bindings.clear();
    this.#resumeTickets.clear();
    this.#currentResumeToken = null;
    this.#birthRetry = null;
    this.#birthRetryUsed = false;
    this.#connectionErrorCode = null;
    if (leave) {
      try {
        this.transport.send('leaveSession', { protocol: 2 });
      } catch {
        this.#reportDiagnostic('session:resume-error', { reason: 'LEAVE_SEND_FAILED' });
      }
    }
    if (generation !== this.#generation) return;
    this.#reset(recover, 'disconnect');
    if (generation !== this.#generation) return;
    this.transport.disconnect();
    this.events.emit('session:disconnected');
  }

  #reset(recover, reason) {
    this.#rememberSpentSequence();
    this.#resumeSubmission = null;
    this.#currentResumeToken = null;
    this.#welcomedEpoch = null;
    this.#namedWelcome = false;
    this.#namedPlayerId = null;
    this.#invalidWelcome = false;
    this.#connectionEpoch++;
    this.#clearActionTimer();
    this.#pendingDeadlines.clear();
    this.#clearResyncTimer();
    this.#resyncAttempts = 0;
    this.#recovering = recover;
    this.#resyncMode = null;
    this.#resyncTarget = null;
    this.#buffer.clear();
    this.#deferred.length = 0;
    this.#hostRequest = null;
    this.#hostSent = false;
    this.#negotiated.clear();
    this.#capabilitiesOffered = false;
    this.#stateFormat = false;
    this.protocol.reset(reason);
  }

  #bindAll() {
    for (const [event, entry] of this.#subscriptions) this.#bind(event, entry);
  }

  #bind(event, entry) {
    if (!this.#active || entry.minimum > this.protocol.version || this.#bindings.has(event)) return;
    const generation = this.#generation;
    this.#bindings.set(
      event,
      this.transport.on(event, (...args) => {
        if (!this.#active || generation !== this.#generation) return;
        if (entry.minimum > this.protocol.version) return;
        return this.#receive({ event, args, generation, connectionEpoch: this.#connectionEpoch });
      }),
    );
  }

  #receive(message) {
    const { event, args } = message;
    const data = args[0];
    if (!CONTROL_EVENTS.has(event) && this.transport.connected === false) return;
    if (STATE_EVENTS.has(event) && !this.hasCapability(STATE_BUNDLE_CAPABILITY)) return;
    const acknowledgementOutsideConnection =
      (STATE_EVENTS.has(event) || (event === 'selfUpdate' && this.protocol.enabled)) &&
      data?.ackSeq > this.protocol.lastSeq;
    const problem =
      validateServerMessage(event, data, {
        allowMonsterReuse: this.hasCapability(COMPACT_MONSTERS_CAPABILITY),
        decodedJson: this.transport.decodedJson === true,
      }) ||
      (acknowledgementOutsideConnection
        ? `malformed ${event} acknowledgement: action was not sent on this connection`
        : null);
    if (problem) {
      if (event === 'sessionWelcome') return this.#rejectWelcome(message, problem);
      this.events.emit('network:invalid', { event, problem });
      if (
        this.protocol.enabled &&
        (acknowledgementOutsideConnection ||
          (isRevision(data?.rev) && data.rev > (this.protocol.revision ?? -1)))
      )
        this.requestResync({ full: true, reason: 'INVALID_MESSAGE' });
      return;
    }
    if (
      !this.#active ||
      message.generation !== this.#generation ||
      message.connectionEpoch !== this.#connectionEpoch
    )
      return;
    if (
      event !== 'sessionWelcome' &&
      event !== 'sessionError' &&
      !CONTROL_EVENTS.has(event) &&
      !this.protocol.enabled &&
      data &&
      typeof data === 'object'
    )
      this.protocol.enable(data.protocol);
    if (
      !this.#active ||
      message.generation !== this.#generation ||
      message.connectionEpoch !== this.#connectionEpoch
    )
      return;
    if (this.#dispatching) {
      if (this.#deferred.length >= this.#buffer.maxMessages) {
        this.requestResync({ full: true, reason: 'DELIVERY_LIMIT' });
        return;
      }
      this.#deferred.push(message);
      return;
    }
    this.#dispatching = true;
    try {
      let next = message;
      while (next) {
        if (next.generation === this.#generation && next.connectionEpoch === this.#connectionEpoch)
          this.#accept(next);
        next = this.#deferred.shift();
      }
    } finally {
      this.#dispatching = false;
    }
  }

  #accept(message) {
    const { event, args } = message;
    const data = args[0];
    if (event === 'sessionError') return this.#acceptSessionError(message);
    if (CONTROL_EVENTS.has(event)) {
      if (
        ['sessionProgress', 'characterCreation'].includes(event) &&
        data.connectionId !== this.transport.socket?.id
      )
        return;
      if (event === 'disconnect') {
        const retry = this.#birthRetry;
        this.#rememberSpentSequence();
        this.#reset(this.protocol.enabled || this.#recovering, 'transport-disconnect');
        try {
          return this.#invoke(message);
        } finally {
          // A failing popup/notification cannot cancel a separately authorized retry.
          this.#retryBirthAfterDisconnect(retry);
        }
      }
      if (event === 'connect_error') this.#birthRetry = null;
      return this.#invoke(message);
    }
    if (event === 'sessionWelcome') return this.#acceptWelcome(message);
    if (event === 'resyncRequired') {
      if (!this.protocol.enabled) return;
      return this.requestResync({ full: true, reason: data.reason });
    }
    if (event === 'serverCapabilities') {
      if (this.#capabilitiesOffered) return;
      this.#capabilitiesOffered = true;
      this.#negotiated = new Set(data.capabilities.filter((name) => this.#capabilities.has(name)));
      if (this.hasCapability(STATE_BUNDLE_CAPABILITY)) {
        this.#recovering = true;
        this.#resyncMode = 'full';
        this.#buffer.clear();
        this.#clearResyncTimer();
      }
      this.send('clientCapabilities', {
        protocol: 2,
        capabilities: [...this.#negotiated],
        ...(this.hasCapability(COMPACT_MONSTERS_CAPABILITY) ? { compactMonsters: true } : {}),
      });
      if (message.generation === this.#generation) this.#armResyncTimer();
      return;
    }
    if (event === 'stateUpdate' && !this.#stateFormat)
      return this.requestResync({ full: true, reason: 'STATE_SNAPSHOT_REQUIRED' });
    if (this.hasCapability(STATE_BUNDLE_CAPABILITY) && LEGACY_STATE_EVENTS.has(event))
      return this.requestResync({ full: true, reason: 'STATE_FORMAT_CHANGED' });
    if (event === 'requestHostFloor') this.#hostRequest = data ?? {};
    if (
      this.#recovering &&
      !this.hasCapability(STATE_BUNDLE_CAPABILITY) &&
      event === 'roster' &&
      this.#hostSent &&
      data.在线玩家.some(
        (player) => this.#hostRequest?.玩家ID == null || player.id === this.#hostRequest.玩家ID,
      )
    )
      this.#finishRecovery();
    if (SNAPSHOT_EVENTS.has(event)) return this.#snapshot(message);
    if (
      this.hasCapability(STATE_BUNDLE_CAPABILITY) &&
      !STATE_EVENTS.has(event) &&
      event !== 'actionAck' &&
      event !== 'actionRejected'
    )
      return this.#acceptBound(message);
    if (this.#recovering && !RECOVERY_EVENTS.has(event)) return;
    if (!this.protocol.enabled) return this.#invoke(message);
    if (event === 'actionAck' || event === 'actionRejected') {
      if (!this.protocol.knows(data.seq)) return;
      if (event === 'actionAck') {
        this.protocol.acknowledge(data);
        // An early ACK frees the send window. Its original deadline still covers the promised state.
        const deadline = this.#pendingDeadlines.get(data.seq);
        if (deadline && data.deferred === true) deadline.stateRev = data.rev;
        this.#watchPendingActions();
        if (data.deferred !== true && isRevision(data.rev) && data.rev > (this.protocol.revision ?? -1))
          this.requestResync({ target: data.rev });
      } else {
        if (!this.protocol.reject(data)) return;
        this.#watchPendingActions();
      }
      return this.#invoke(message);
    }
    if (!isRevision(data?.rev)) return this.#apply(message);
    const previous = this.protocol.revision;
    if (previous !== null && data.rev <= previous) return;
    if (previous !== null && data.rev > previous + 1) {
      if (!this.#buffer.add(data.rev, message))
        return this.requestResync({ full: true, reason: 'BUFFER_LIMIT' });
      return this.requestResync({ target: data.rev });
    }
    if (this.#apply(message)) this.#drain();
  }

  /** In bundle mode a side message names committed state; it never advances the state clock. */
  #acceptBound(message) {
    if (!this.protocol.enabled) return;
    const data = message.args[0],
      revision = data?.rev,
      previous = this.protocol.revision;
    if (!isRevision(revision) || message.event === 'requestHostFloor') {
      if (this.#recovering && !RECOVERY_EVENTS.has(message.event)) return;
      return this.#present(message);
    }
    if (isRevision(previous) && revision < previous) return;
    if (!this.#recovering && this.#stateFormat && revision === previous) return this.#present(message);
    if (!this.#recovering && (!this.#stateFormat || previous === null))
      this.requestResync({ full: true, reason: 'STATE_SNAPSHOT_REQUIRED' });
    if (message.generation !== this.#generation || this.transport.connected === false) return;
    if (!this.#buffer.addBound(revision, message))
      return this.requestResync({ full: true, reason: 'BUFFER_LIMIT' });
    if (!this.#recovering) this.requestResync({ target: revision });
  }

  #present(message) {
    try {
      return this.#invoke(message);
    } catch (error) {
      // The referenced state is already committed. A broken popup must not replay state or actions.
      this.events.emit('network:presentation-error', {
        event: message.event,
        rev: message.args[0]?.rev,
        error,
      });
    }
  }

  #invoke({ event, args, generation }) {
    if (generation !== this.#generation) return;
    const connectionEpoch = this.#connectionEpoch;
    this.events.emit('network:incoming', { event, args });
    let listenerArgs = args;
    const data = args[0];
    if (
      this.protocol.enabled &&
      UI_DATA_EVENTS.has(event) &&
      data &&
      typeof data === 'object' &&
      ['protocol', 'rev', 'ackSeq'].some((key) => Object.hasOwn(data, key))
    ) {
      const payload = { ...data };
      for (const key of ['protocol', 'rev', 'ackSeq']) delete payload[key];
      listenerArgs = [payload, ...args.slice(1)];
    }
    let result;
    for (const { listener, protocol } of [...(this.#subscriptions.get(event)?.listeners ?? [])]) {
      if (generation !== this.#generation || connectionEpoch !== this.#connectionEpoch) break;
      if (protocol <= this.protocol.version) result = listener(...listenerArgs);
    }
    return result;
  }

  #apply(message, snapshot = false) {
    const data = message.args[0];
    const generation = this.#generation;
    const connectionEpoch = this.#connectionEpoch;
    try {
      if (snapshot && message.event !== 'stateSnapshot')
        this.events.emit('protocol:snapshot', { event: message.event });
      if (generation !== this.#generation || connectionEpoch !== this.#connectionEpoch) return false;
      this.#invoke(message);
    } catch (error) {
      if (generation !== this.#generation || connectionEpoch !== this.#connectionEpoch) return false;
      if (!this.protocol.enabled) throw error;
      this.events.emit('protocol:apply-error', { event: message.event, rev: data?.rev, error });
      this.requestResync({ full: true, reason: 'APPLY_FAILED' });
      return false;
    }
    if (generation !== this.#generation || connectionEpoch !== this.#connectionEpoch) return false;
    if (snapshot && message.event === 'stateSnapshot')
      this.events.emit('protocol:snapshot', {
        event: message.event,
        continuous: data.continuationOf === this.protocol.revision && data.rev === this.protocol.revision + 1,
      });
    if (generation !== this.#generation || connectionEpoch !== this.#connectionEpoch) return false;
    if (this.protocol.enabled) {
      if (snapshot || isRevision(data?.rev))
        this.protocol.adoptRevision(isRevision(data?.rev) ? data.rev : null);
      if (message.event === 'selfUpdate' || STATE_EVENTS.has(message.event))
        this.protocol.acknowledgeThrough(data.ackSeq);
      this.#watchPendingActions();
    }
    if (STATE_EVENTS.has(message.event))
      this.#reportDiagnostic('protocol:state', {
        event: message.event,
        rev: data?.rev,
        ackSeq: data?.ackSeq,
        snapshot,
      });
    if (generation !== this.#generation || connectionEpoch !== this.#connectionEpoch) return false;
    if (!snapshot && this.#resyncMode === 'gap' && this.protocol.revision >= this.#resyncTarget) {
      this.#resyncMode = null;
      this.#resyncTarget = null;
      this.#clearResyncTimer();
      this.#resyncAttempts = 0;
      this.#reportDiagnostic('protocol:synchronized', { revision: this.protocol.revision });
    }
    return true;
  }

  #snapshot(message) {
    const generation = this.#generation;
    const connectionEpoch = this.#connectionEpoch;
    const revision = message.args[0]?.rev;
    const previous = this.protocol.revision;
    const playerId = message.args[0]?.玩家ID;
    if (
      this.#namedWelcome &&
      message.event === 'stateSnapshot' &&
      (this.#namedPlayerId !== null
        ? playerId !== this.#namedPlayerId
        : !matchesResumeName(playerId, this.#resumeName))
    ) {
      this.events.emit('network:invalid', {
        event: message.event,
        problem: 'snapshot belongs to another nickname',
      });
      this.requestResync({ full: true, reason: 'NAME_IDENTITY_MISMATCH' });
      return;
    }
    if (
      this.protocol.enabled &&
      isRevision(revision) &&
      previous !== null &&
      (revision < previous || (revision === previous && !this.#recovering && !this.#resyncMode))
    )
      return;
    const continuous =
      message.event === 'stateSnapshot' &&
      !this.#recovering &&
      !this.#resyncMode &&
      previous !== null &&
      message.args[0]?.continuationOf === previous &&
      revision === previous + 1;
    // Every v2 snapshot is a submission barrier, including legacy floor/resync snapshots.
    // Neither a typed listener nor a cancellation observer may create a request on half-replaced state.
    if (this.protocol.enabled) this.#recovering = true;
    if (!this.#apply(message, this.protocol.enabled)) return;
    if (generation !== this.#generation || connectionEpoch !== this.#connectionEpoch) return;
    if (this.#namedWelcome && message.event === 'stateSnapshot') this.#namedPlayerId = playerId;
    const ticket = this.#resumeTickets.get(this.#resumeEndpoint);
    const hasSnapshotHandler = this.#subscriptions
      .get(message.event)
      ?.listeners.some((entry) => entry.protocol <= this.protocol.version);
    if (!this.#invalidWelcome && hasSnapshotHandler && ticket?.token === this.#currentResumeToken)
      ticket.confirmed = true;
    this.#birthRetry = null;
    this.#connectionErrorCode = null;
    if (message.event === 'stateSnapshot') {
      if (!this.#stateFormat) this.#buffer.clearState();
      this.#stateFormat = true;
    }
    this.#hostRequest = null;
    this.#hostSent = false;
    try {
      if (!continuous) this.protocol.discardPending('snapshot');
    } catch (error) {
      // The state and pending cancellation have already committed; observer failure is presentation.
      this.#reportDiagnostic('network:presentation-error', {
        event: 'protocol:cancelled',
        rev: revision,
        error,
      });
    }
    if (generation !== this.#generation || connectionEpoch !== this.#connectionEpoch) return;
    this.#clearActionTimer();
    if (!continuous) this.#pendingDeadlines.clear();
    if (isRevision(revision)) {
      this.#buffer.discardThrough(revision);
      this.#buffer.discardBoundBefore(revision);
    } else this.#buffer.clear();
    this.#finishRecovery();
    if (generation !== this.#generation || connectionEpoch !== this.#connectionEpoch) return;
    this.#drain();
  }

  #drain() {
    const generation = this.#generation,
      connectionEpoch = this.#connectionEpoch;
    while (
      generation === this.#generation &&
      connectionEpoch === this.#connectionEpoch &&
      !this.#recovering &&
      this.protocol.revision !== null
    ) {
      this.#flushBound();
      if (
        generation !== this.#generation ||
        connectionEpoch !== this.#connectionEpoch ||
        this.#recovering ||
        this.protocol.revision === null
      )
        break;
      const next = this.#buffer.take(this.protocol.revision + 1);
      if (!next) break;
      if (!this.#apply(next)) break;
    }
    if (generation !== this.#generation || connectionEpoch !== this.#connectionEpoch) return;
    if (this.#buffer.size && !this.#resyncMode) this.requestResync({ target: this.#buffer.highestRevision });
  }

  #flushBound() {
    if (!this.protocol.enabled || !this.hasCapability(STATE_BUNDLE_CAPABILITY)) return;
    const generation = this.#generation,
      connectionEpoch = this.#connectionEpoch,
      revision = this.protocol.revision;
    this.#buffer.discardBoundBefore(revision);
    while (
      generation === this.#generation &&
      connectionEpoch === this.#connectionEpoch &&
      this.protocol.enabled &&
      !this.#recovering &&
      this.protocol.revision === revision
    ) {
      const next = this.#buffer.takeBound(revision);
      if (!next) break;
      this.#present(next);
    }
  }

  #finishRecovery() {
    if (this.#invalidWelcome) return;
    this.#recovering = false;
    this.#resyncMode = null;
    this.#resyncTarget = null;
    this.#clearResyncTimer();
    this.#resyncAttempts = 0;
    this.#reportDiagnostic('protocol:synchronized', { revision: this.protocol.revision });
    this.#watchPendingActions();
  }

  #actionNow() {
    const monotonic = this.#timers?.performance?.now?.();
    const value = Number.isFinite(monotonic) ? monotonic : this.#timers?.now?.();
    return Number.isFinite(value) ? value : Date.now();
  }

  #clearActionTimer() {
    this.#actionTimerToken++;
    if (this.#actionTimer !== null) this.#timers?.clearTimeout?.(this.#actionTimer);
    this.#actionTimer = null;
    this.#actionTimerSeq = null;
  }

  #reportDiagnostic(event, data) {
    try {
      this.events.emit(event, data);
    } catch {
      // Diagnostics must not replace the original action error or stop a scheduled recovery retry.
    }
  }

  #reportResyncSendError(error) {
    this.#reportDiagnostic('protocol:send-error', { event: 'requestResync', error });
  }

  #awaitingAction(seq, deadline) {
    return deadline !== undefined &&
      (this.protocol.isPending(seq) || deadline.stateRev > (this.protocol.revision ?? -1));
  }

  /** One earliest-deadline timer for the bounded pending window, not one timer per action. */
  #watchPendingActions() {
    let earliest = null;
    for (const [seq, deadline] of this.#pendingDeadlines) {
      if (!this.#awaitingAction(seq, deadline)) this.#pendingDeadlines.delete(seq);
      else if (earliest === null || deadline.at < earliest.at) earliest = { seq, at: deadline.at };
    }
    if (
      earliest === null ||
      !this.protocol.enabled ||
      !this.#active ||
      this.#recovering ||
      this.transport.connected === false ||
      typeof this.#timers?.setTimeout !== 'function' ||
      typeof this.#timers?.clearTimeout !== 'function'
    ) {
      this.#clearActionTimer();
      return;
    }
    if (this.#actionTimer !== null && this.#actionTimerSeq === earliest.seq) return;
    this.#clearActionTimer();
    const generation = this.#generation,
      connectionEpoch = this.#connectionEpoch,
      token = this.#actionTimerToken;
    this.#actionTimerSeq = earliest.seq;
    this.#actionTimer = this.#timers.setTimeout(
      () => {
        if (
          generation !== this.#generation ||
          connectionEpoch !== this.#connectionEpoch ||
          token !== this.#actionTimerToken
        )
          return;
        this.#actionTimer = null;
        this.#actionTimerSeq = null;
        if (
          !this.#awaitingAction(earliest.seq, this.#pendingDeadlines.get(earliest.seq)) ||
          this.#recovering ||
          this.transport.connected === false ||
          this.#actionNow() < earliest.at
        )
          return this.#watchPendingActions();
        try {
          this.requestResync({ full: true, reason: 'ACTION_TIMEOUT' });
        } catch (error) {
          this.#reportResyncSendError(error);
        }
      },
      Math.max(1, Math.min(2147483647, earliest.at - this.#actionNow())),
    );
  }

  #clearResyncTimer() {
    this.#resyncTimerToken++;
    if (this.#resyncTimer !== null) this.#timers?.clearTimeout?.(this.#resyncTimer);
    this.#resyncTimer = null;
  }

  #armResyncTimer() {
    if (
      this.#resyncTimer !== null ||
      !this.#resyncMode ||
      !this.#active ||
      this.transport.connected === false ||
      typeof this.#timers?.setTimeout !== 'function' ||
      typeof this.#timers?.clearTimeout !== 'function'
    )
      return;
    const generation = this.#generation;
    const token = this.#resyncTimerToken;
    const delay = Math.min(this.#resyncTimeout * 2 ** Math.min(this.#resyncAttempts, 8), 30000);
    this.#resyncTimer = this.#timers.setTimeout(() => {
      if (generation !== this.#generation || token !== this.#resyncTimerToken) return;
      this.#resyncTimer = null;
      if (
        generation !== this.#generation ||
        !this.#active ||
        !this.#resyncMode ||
        this.transport.connected === false
      )
        return;
      this.#resyncAttempts++;
      if (this.#resyncMode === 'gap') {
        try {
          this.requestResync({ full: true, reason: 'RESYNC_TIMEOUT' });
        } catch (error) {
          this.#reportResyncSendError(error);
        }
      } else {
        try {
          this.transport.send('requestResync', { fromRevision: null });
          if (generation === this.#generation && token === this.#resyncTimerToken && this.#resyncMode)
            this.events.emit('protocol:retry', { attempt: this.#resyncAttempts });
        } catch (error) {
          this.#reportResyncSendError(error);
        } finally {
          if (generation === this.#generation && token === this.#resyncTimerToken) this.#armResyncTimer();
        }
      }
    }, delay);
  }

  /** null deliberately asks for a full snapshot, including on older v2 server implementations. */
  requestResync({ full = false, reason = 'REVISION_GAP', target = null } = {}) {
    if (!this.protocol.enabled) return false;
    if (isRevision(target)) this.#resyncTarget = Math.max(this.#resyncTarget ?? 0, target);
    if (full) {
      this.#recovering = true;
      this.#clearActionTimer();
      this.#buffer.clear();
      this.#deferred.length = 0;
    }
    if (this.#resyncMode === 'full' || (!full && this.#resyncMode === 'gap')) return false;
    this.#clearResyncTimer();
    this.#resyncMode = full ? 'full' : 'gap';
    const fromRevision = full ? null : this.protocol.revision;
    const generation = this.#generation;
    const connectionEpoch = this.#connectionEpoch;
    try {
      this.events.emit('protocol:gap', { from: fromRevision, to: this.#resyncTarget, reason, full });
      if (
        generation !== this.#generation ||
        connectionEpoch !== this.#connectionEpoch ||
        this.transport.connected === false
      )
        return false;
      this.transport.send('requestResync', { fromRevision });
    } finally {
      if (generation === this.#generation && connectionEpoch === this.#connectionEpoch)
        this.#armResyncTimer();
    }
    return true;
  }
}
