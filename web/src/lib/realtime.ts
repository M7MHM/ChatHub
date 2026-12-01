import {
  HttpTransportType,
  HubConnectionBuilder,
  LogLevel,
  type HubConnection,
  type ILogger,
  type IRetryPolicy,
} from "@microsoft/signalr";
import { getAccessToken, refreshAccessToken } from "@/lib/session";
import type {
  ConversationListItem,
  ConversationUpdatedEvent,
  MemberAddedEvent,
  MemberRemovedEvent,
  MemberRoleChangedEvent,
  MessageDeletedEvent,
  MessageResponse,
  MessagesDeliveredEvent,
  MessagesReadEvent,
  PresenceChangedEvent,
  UserSummary,
  UserTypingEvent,
} from "@/types/api";

export type RealtimeState = "idle" | "connecting" | "connected" | "reconnecting";

export interface RealtimeEvents {
  MessageReceived: MessageResponse;
  MessageUpdated: MessageResponse;
  MessageDeleted: MessageDeletedEvent;
  MessagesRead: MessagesReadEvent;
  MessagesDelivered: MessagesDeliveredEvent;
  UserTyping: UserTypingEvent;
  PresenceChanged: PresenceChangedEvent;
  ProfileUpdated: UserSummary;
  ConversationCreated: ConversationListItem;
  ConversationUpdated: ConversationUpdatedEvent;
  MemberAdded: MemberAddedEvent;
  MemberRemoved: MemberRemovedEvent;
  MemberRoleChanged: MemberRoleChangedEvent;
}

export interface RealtimeMethods {
  Typing: [conversationId: string];
}

type EventName = keyof RealtimeEvents;
type Handler = (payload: unknown) => void;
type ConnectedListener = (reconnected: boolean) => void;

const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "");
const HUB_PATH = "/hubs/chat";
const RETRY_DELAYS_MS = [0, 1_000, 2_000, 5_000];
const MAX_RETRY_DELAY_MS = 10_000;
const STABLE_CONNECTION_MS = 5_000;
const FORCED_REFRESH_INTERVAL_MS = 60_000;
const debug = process.env.NODE_ENV !== "production";

let connection: HubConnection | null = null;
let state: RealtimeState = "idle";
let users = 0;
let releaseTimer: ReturnType<typeof setTimeout> | undefined;
let restartTimer: ReturnType<typeof setTimeout> | undefined;
let failures = 0;
let connectedAt = 0;
let hasConnected = false;
let lastToken: string | null = null;
let rejectedToken: string | null = null;
let lastForcedRefresh = 0;

const stateListeners = new Set<() => void>();
const connectedListeners = new Set<ConnectedListener>();
const handlers = new Map<EventName, Set<Handler>>();

const logger: ILogger = {
  log(level, message) {
    if (debug && level >= LogLevel.Warning) console.warn(`[realtime] ${message}`);
  },
};

function retryDelay(): number {
  return RETRY_DELAYS_MS[failures] ?? MAX_RETRY_DELAY_MS;
}

function noteDrop(): void {
  failures = Date.now() - connectedAt < STABLE_CONNECTION_MS ? failures + 1 : 0;
}

function noteFailure(): void {
  failures += 1;
  if (!lastToken || Date.now() - lastForcedRefresh < FORCED_REFRESH_INTERVAL_MS) return;
  lastForcedRefresh = Date.now();
  rejectedToken = lastToken;
}

const retryPolicy: IRetryPolicy = {
  nextRetryDelayInMilliseconds({ previousRetryCount }) {
    if (previousRetryCount === 0) noteDrop();
    else noteFailure();
    return retryDelay();
  },
};

async function accessToken(): Promise<string> {
  const rejected = rejectedToken;
  rejectedToken = null;
  const token = rejected ? await refreshAccessToken(rejected) : await getAccessToken();
  if (!token) throw new Error("There is no session.");
  lastToken = token;
  return token;
}

function setState(next: RealtimeState): void {
  if (next === state) return;
  state = next;
  for (const listener of [...stateListeners]) listener();
}

function dispatch(name: EventName, payload: unknown): void {
  for (const handler of [...(handlers.get(name) ?? [])]) {
    try {
      handler(payload);
    } catch (error) {
      if (debug) console.warn(`[realtime] A ${name} handler failed.`, error);
    }
  }
}

function listen(target: HubConnection, name: EventName): void {
  target.on(name, (payload: unknown) => dispatch(name, payload));
}

function markConnected(): void {
  const reconnected = hasConnected;
  hasConnected = true;
  connectedAt = Date.now();
  setState("connected");
  for (const listener of [...connectedListeners]) listener(reconnected);
}

function scheduleStart(target: HubConnection): void {
  setState(hasConnected ? "reconnecting" : "connecting");
  clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    if (connection === target) void begin(target);
  }, retryDelay());
}

async function begin(target: HubConnection): Promise<void> {
  setState(hasConnected ? "reconnecting" : "connecting");
  try {
    await target.start();
  } catch {
    if (connection !== target) return;
    noteFailure();
    scheduleStart(target);
    return;
  }
  if (connection === target) markConnected();
}

function build(): HubConnection {
  if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL is not set.");

  const built = new HubConnectionBuilder()
    .withUrl(`${API_URL}${HUB_PATH}`, {
      transport: HttpTransportType.WebSockets,
      skipNegotiation: true,
      accessTokenFactory: accessToken,
    })
    .withAutomaticReconnect(retryPolicy)
    .configureLogging(logger)
    .build();

  built.onreconnecting(() => {
    if (connection === built) setState("reconnecting");
  });
  built.onreconnected(() => {
    if (connection === built) markConnected();
  });
  built.onclose(() => {
    if (connection !== built) return;
    noteDrop();
    scheduleStart(built);
  });
  for (const name of handlers.keys()) listen(built, name);
  return built;
}

function close(): void {
  const current = connection;
  connection = null;
  clearTimeout(restartTimer);
  failures = 0;
  hasConnected = false;
  lastToken = null;
  rejectedToken = null;
  setState("idle");
  current?.stop().catch(() => undefined);
}

export function retainRealtime(): () => void {
  users += 1;
  clearTimeout(releaseTimer);
  if (!connection) {
    connection = build();
    void begin(connection);
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    users -= 1;
    if (users === 0) releaseTimer = setTimeout(close, 0);
  };
}

export function getRealtimeState(): RealtimeState {
  return state;
}

export function subscribeRealtimeState(listener: () => void): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

export function onRealtimeConnected(listener: ConnectedListener): () => void {
  connectedListeners.add(listener);
  return () => {
    connectedListeners.delete(listener);
  };
}

export function invokeRealtime<K extends keyof RealtimeMethods>(name: K, ...args: RealtimeMethods[K]): boolean {
  if (!connection || state !== "connected") return false;
  connection.invoke(name, ...args).catch((error: unknown) => {
    if (debug) console.warn(`[realtime] ${name} failed.`, error);
  });
  return true;
}

export function onRealtimeEvent<K extends EventName>(
  name: K,
  handler: (payload: RealtimeEvents[K]) => void,
): () => void {
  let set = handlers.get(name);
  if (!set) {
    set = new Set();
    handlers.set(name, set);
    if (connection) listen(connection, name);
  }
  const entry = handler as Handler;
  set.add(entry);
  return () => {
    set.delete(entry);
  };
}
