import type { INestApplication } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { Server, ServerOptions } from 'socket.io';

export function applyApiPrefix(app: INestApplication, prefix?: string) {
  if (!prefix) return;

  app.setGlobalPrefix(prefix);
  // Engine.IO handles the transport before Nest routes HTTP requests.
  const path = `/${prefix}/socket.io`;
  class PrefixedIoAdapter extends IoAdapter {
    override createIOServer(
      port: number,
      options?: Partial<ServerOptions>,
    ): Server {
      return super.createIOServer(port, { ...options, path }) as Server;
    }
  }

  app.useWebSocketAdapter(new PrefixedIoAdapter(app));
}
