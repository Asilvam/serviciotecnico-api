import { Test } from '@nestjs/testing';
import { WebSocketGateway } from '@nestjs/websockets';
import { applyApiPrefix } from './api-prefix';
import { AppController } from '../app.controller';
import { AppService } from '../app.service';

@WebSocketGateway({ namespace: '/' })
class TestGateway {}

describe('HTTP and Socket.IO routing', () => {
  it.each([undefined, 'api-st-v2'])(
    'supports API_PREFIX=%s',
    async (prefix) => {
      const moduleRef = await Test.createTestingModule({
        controllers: [AppController],
        providers: [AppService, TestGateway],
      }).compile();
      const app = moduleRef.createNestApplication();
      applyApiPrefix(app, prefix);
      try {
        await app.listen(0, '127.0.0.1');
        const origin = await app.getUrl();
        const base = prefix ? `${origin}/${prefix}` : origin;
        const transport = '/socket.io/?EIO=4&transport=polling';
        const health = await fetch(base + '/health');
        expect(await health.json()).toMatchObject({ status: 'ok' });
        const handshake = await fetch(base + transport);
        expect(handshake.status).toBe(200);
        expect(await handshake.text()).toMatch(/^0\{"sid":/);
        if (prefix) {
          const unprefixed = await fetch(origin + transport);
          expect(unprefixed.status).toBe(404);
        }
      } finally {
        await app.close();
      }
    },
  );
});
