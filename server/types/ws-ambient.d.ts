declare module "ws" {
  import { EventEmitter } from "node:events";

  import type { IncomingMessage, Server as HttpServer } from "node:http";
  import type { Duplex } from "node:stream";

  export class WebSocket extends EventEmitter {
    static readonly CONNECTING: 0;
    static readonly OPEN: 1;
    static readonly CLOSING: 2;
    static readonly CLOSED: 3;

    readonly readyState: number;
    send(data: any, cb?: (err?: Error) => void): void;
    close(code?: number, reason?: string): void;
    terminate(): void;
    on(
      event: "message",
      listener: (data: Buffer | string, isBinary: boolean) => void,
    ): this;
    on(event: "close", listener: (code: number, reason: Buffer) => void): this;
    on(event: "error", listener: (err: Error) => void): this;
    on(event: "open", listener: () => void): this;
    on(event: string, listener: (...args: any[]) => void): this;
    [key: string]: any;
  }

  export interface ServerOptions {
    noServer?: boolean;
    port?: number;
    server?: HttpServer;
    [key: string]: any;
  }

  export class WebSocketServer extends EventEmitter {
    constructor(options?: ServerOptions);
    handleUpgrade(
      req: IncomingMessage,
      socket: Duplex,
      head: Buffer,
      callback: (client: WebSocket, request: IncomingMessage) => void,
    ): void;
    close(cb?: (err?: Error) => void): void;
    [key: string]: any;
  }

  export default WebSocket;
}
