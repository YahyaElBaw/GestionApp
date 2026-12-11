import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

jest.setTimeout(120000);

describe('App / Health & Swagger (e2e)', () => {
  let app: INestApplication;
  let replSet: MongoMemoryReplSet;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, name: 'rs0', storageEngine: 'wiredTiger' },
    });
    process.env.MONGO_URI = replSet.getUri('gestion_test');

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

  it('GET /api/health returns ok and connected MongoDB replica set', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);

    expect(res.body).toMatchObject({
      status: 'ok',
      service: 'gestion-backend',
      database: 'connected',
    });
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('GET /api/docs-json serves the OpenAPI document', async () => {
    const res = await request(app.getHttpServer()).get('/api/docs-json').expect(200);

    expect(res.body.info.title).toBe('Gestion API');
    expect(res.body.paths['/api/health']).toBeDefined();
  });

  it('GET /api/unknown returns 404', async () => {
    await request(app.getHttpServer()).get('/api/unknown').expect(404);
  });
});
