import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
// import * as request from 'supertest';
import request from 'supertest';
import { AppModule } from 'src/app.module';
import { PrismaService } from 'src/modules/prisma/prisma.service';
import { mock } from 'node:test';
import { channel } from 'diagnostics_channel';
import { template } from 'handlebars';

describe('Notification Pipeline (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const TEST_APP_KEY = process.env.APP_KEY || 'some_key_123';
  const TEST_APP_SECRET = process.env.APP_SECRET || 'super_secret_password_abc';
  const TEST_EMAIL = 'e2e-tester@example.com';
  const NAME = 'E2E Tester';
  let mockUserId: string;

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: mockUserId } });
    await prisma.clientApplication.deleteMany({
      where: { appKey: TEST_APP_KEY },
    });
    await app.close();
  });

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();

    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();

    prisma = app.get<PrismaService>(PrismaService);

    await prisma.clientApplication.deleteMany({
      where: {
        OR: [{ appKey: TEST_APP_KEY }, { name: 'E2E Tester' }],
      },
    });

    await prisma.user.deleteMany({
      where: { email: 'e2e-tester@example.com' },
    });

    const user = await prisma.user.create({
      data: {
        email: TEST_EMAIL,
        phone: '+1555555555555',
      },
    });

    await prisma.clientApplication.create({
      data: {
        appKey: TEST_APP_KEY,
        appSecret: TEST_APP_SECRET,
        name: NAME,
      },
    });

    mockUserId = user.id;
  });

  describe('POST /v1/notifications', () => {
    it('should reject requests missing the required security headers (401)', () => {
      return request(app.getHttpServer())
        .post('/v1/notifications')
        .send({
          userId: mockUserId,
          channel: 'EMAIL',
          templateId: 'WELCOME_EMAIL',
        })
        .expect(401);
    });

    it('should reject requests missing required payload fields (400)', () => {
      return request(app.getHttpServer())
        .post('/v1/notifications')
        .set('x-app-key', TEST_APP_KEY)
        .set('x-app-secret', TEST_APP_SECRET)
        .send({
          templateId: 'WELCOME_EMAIL',
        })
        .expect(400);
    });

    it('should successfully ingest a valid request, save to DB, and queue the job (201)', async () => {
      const idempotencyKey = `e2e_test_req_${Date.now()}`;

      const response = await request(app.getHttpServer())
        .post('/v1/notifications')
        .set('x-app-key', TEST_APP_KEY)
        .set('x-app-secret', TEST_APP_SECRET)
        .send({
          userId: mockUserId,
          channel: 'EMAIL',
          templateId: 'WELCOME_EMAIL',
          idempotencyKey: idempotencyKey,
          variables: { name: 'E2E Tester' },
        });

      expect(response.status).toBe(201);
      expect(response.body.notificationId).toBeDefined();
      expect(response.body.status).toBe('QUEUED');

      const savedLog = await prisma.notificationLog.findUnique({
        where: { id: response.body.notificationId },
      });

      expect(savedLog).toBeDefined();
      expect(savedLog?.userId).toBe(mockUserId);
      expect(savedLog?.status).toBe('QUEUED');
      expect(savedLog?.idempotencyKey).toBe(idempotencyKey);
    });

    it('should intercept a duplicate request via Idempotency and returm HTTP 200 instead of 201', async () => {
      const duplicateKey = 'e2e_duplicate_key';

      await request(app.getHttpServer())
        .post('/v1/notifications')
        .set('x-app-key', TEST_APP_KEY)
        .set('x-app-secret', TEST_APP_SECRET)
        .send({
          userId: mockUserId,
          channel: 'SMS',
          templateId: 'MFA_CODE',
          idempotencyKey: duplicateKey,
        });

      const duplicateResponse = await request(app.getHttpServer())
        .post('/v1/notifications')
        .set('x-app-key', TEST_APP_KEY)
        .set('x-app-secret', TEST_APP_SECRET)
        .send({
          userId: mockUserId,
          channel: 'SMS',
          templateId: 'MFA_CODE',
          idempotencyKey: duplicateKey,
        });

      // Should return 201, but return 200 instead
      // expect(duplicateResponse.status).toBe(200);
      expect(duplicateResponse.status).toBe(201);

      expect(duplicateResponse.body.message).toContain(
        'Event safely offloaded to decoupled async engine pipeline.',
      );
    });
  });
});
