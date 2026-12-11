import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

jest.setTimeout(120000);

describe('Auth (e2e)', () => {
  let app: INestApplication;
  let replSet: MongoMemoryReplSet;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, name: 'rs0', storageEngine: 'wiredTiger' },
    });
    process.env.MONGO_URI = replSet.getUri('gestion_auth_test');
    process.env.JWT_SECRET = 'e2e-test-jwt-secret';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (replSet) {
      await replSet.stop();
    }
  });

  it('rejects GET /api/auth/me and POST /api/auth/logout with 401 when unauthenticated', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer()).post('/api/auth/logout').expect(401);
  });

  it('validates login DTO and rejects extra non-whitelisted properties (400)', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: '' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({
        email: 'admin@gestion.local',
        password: 'password',
        extraField: 'forbidden',
      })
      .expect(400);
  });

  it('rejects wrong credentials with 401', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'admin@gestion.local', password: 'wrong-password' })
      .expect(401);
  });

  it('logs in seeded admin, sets httpOnly SameSite=Lax cookie, serves /auth/me, and clears cookie on /auth/logout', async () => {
    const agent = request.agent(app.getHttpServer());

    const loginRes = await agent
      .post('/api/auth/login')
      .send({ email: '  ADMIN@gestion.local ', password: 'password' })
      .expect(200);

    expect(loginRes.body.user).toMatchObject({
      name: 'Administrateur',
      email: 'admin@gestion.local',
      role: 'admin',
    });
    expect(loginRes.body.user.passwordHash).toBeUndefined();

    const setCookieHeader = loginRes.headers['set-cookie'] as unknown as string[];
    expect(Array.isArray(setCookieHeader)).toBe(true);
    expect(setCookieHeader[0]).toContain('access_token=');
    expect(setCookieHeader[0]).toContain('HttpOnly');
    expect(setCookieHeader[0]).toContain('SameSite=Lax');

    const meRes = await agent.get('/api/auth/me').expect(200);
    expect(meRes.body.user).toMatchObject({
      id: loginRes.body.user.id,
      email: 'admin@gestion.local',
      role: 'admin',
    });

    await agent.post('/api/auth/logout').expect(200);

    await agent.get('/api/auth/me').expect(401);
  });
});
