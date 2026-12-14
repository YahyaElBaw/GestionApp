import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

jest.setTimeout(120000);

describe('Users Management (e2e)', () => {
  let app: INestApplication;
  let replSet: MongoMemoryReplSet;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, name: 'rs0', storageEngine: 'wiredTiger' },
    });
    process.env.MONGO_URI = replSet.getUri('gestion_users_test');
    process.env.JWT_SECRET = 'e2e-users-jwt-secret';
    process.env.ADMIN_NAME = 'Configured Admin';
    process.env.ADMIN_EMAIL = 'configured-admin@gestion.local';
    process.env.ADMIN_PASSWORD = 'adminpassword';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    delete process.env.ADMIN_NAME;
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
    if (app) {
      await app.close();
    }
    if (replSet) {
      await replSet.stop();
    }
  });

  it('seeds configured admin, enforces admin role on /api/users, and supports full user CRUD', async () => {
    const adminAgent = request.agent(app.getHttpServer());

    // 1. Login with configured admin account
    const loginRes = await adminAgent
      .post('/api/auth/login')
      .send({
        email: 'configured-admin@gestion.local',
        password: 'adminpassword',
      })
      .expect(200);

    const adminId = loginRes.body.user.id as string;
    expect(loginRes.body.user.role).toBe('admin');

    // 2. List users -> both default admin and configured admin exist without passwordHash
    const listRes = await adminAgent.get('/api/users').expect(200);
    expect(listRes.body.total).toBe(2);
    expect(
      listRes.body.items.every((u: Record<string, unknown>) => u.passwordHash === undefined),
    ).toBe(true);

    // 3. Create standard user
    const createRes = await adminAgent
      .post('/api/users')
      .send({
        name: 'Employé Bureau',
        email: 'employe@gestion.local',
        password: 'userpass123',
        role: 'user',
      })
      .expect(201);

    const standardUserId = createRes.body.user.id as string;
    expect(createRes.body.user).toMatchObject({
      name: 'Employé Bureau',
      email: 'employe@gestion.local',
      role: 'user',
    });

    // 4. Duplicate email returns 409
    await adminAgent
      .post('/api/users')
      .send({
        name: 'Autre',
        email: 'EMPLOYE@gestion.local',
        password: 'userpass123',
        role: 'user',
      })
      .expect(409);

    // 5. Standard user can log in, but cannot access /api/users (403 Forbidden)
    const userAgent = request.agent(app.getHttpServer());
    await userAgent
      .post('/api/auth/login')
      .send({ email: 'employe@gestion.local', password: 'userpass123' })
      .expect(200);

    await userAgent.get('/api/users').expect(403);
    await userAgent.get('/api/imports').expect(403);
    await userAgent
      .post('/api/imports/000000000000000000000000/rollback')
      .send({ force: false })
      .expect(403);
    // Standard user cannot edit or delete any resource (403 Forbidden)
    const fakeId = '000000000000000000000000';
    await userAgent.patch(`/api/categories/${fakeId}`).send({ name: 'X' }).expect(403);
    await userAgent
      .patch(`/api/categories/${fakeId}/archive`)
      .send({ isArchived: true })
      .expect(403);
    await userAgent.delete(`/api/categories/${fakeId}`).expect(403);
    await userAgent.patch(`/api/entries/${fakeId}`).send({ description: 'X' }).expect(403);
    await userAgent.delete(`/api/entries/${fakeId}`).expect(403);
    await userAgent.patch(`/api/extracts/${fakeId}`).send({ description: 'X' }).expect(403);
    await userAgent.delete(`/api/extracts/${fakeId}`).expect(403);
    await userAgent.patch(`/api/groups/${fakeId}`).send({ name: 'X' }).expect(403);
    await userAgent.patch(`/api/groups/${fakeId}/close`).send({ isClosed: true }).expect(403);
    await userAgent.patch(`/api/groups/${fakeId}/archive`).send({ isArchived: true }).expect(403);
    await userAgent.delete(`/api/groups/${fakeId}`).expect(403);
    await userAgent.patch('/api/settings').send({ companyName: 'X' }).expect(403);
    await userAgent.post('/api/settings/logo').expect(403);
    await userAgent.get('/api/headers').expect(200);
    await userAgent.post('/api/headers').send({ name: 'H1', title: 'T1' }).expect(403);
    await userAgent.patch(`/api/headers/${fakeId}`).send({ title: 'T2' }).expect(403);
    await userAgent.delete(`/api/headers/${fakeId}`).expect(403);
    await userAgent
      .post(`/api/users/${standardUserId}/reveal-password`)
      .send({ adminPassword: 'userpass123' })
      .expect(403);

    // 5b. Admin can reveal standard user's password only with valid admin password
    await adminAgent
      .post(`/api/users/${standardUserId}/reveal-password`)
      .send({ adminPassword: 'wrong-password' })
      .expect(403);
    const revealRes = await adminAgent
      .post(`/api/users/${standardUserId}/reveal-password`)
      .send({ adminPassword: 'adminpassword' })
      .expect(200);
    expect(revealRes.body.password).toBe('userpass123');

    // 5c. Admin can reveal all users' passwords at once with valid admin password
    await userAgent
      .post('/api/users/reveal-passwords')
      .send({ adminPassword: 'userpass123' })
      .expect(403);
    await adminAgent
      .post('/api/users/reveal-passwords')
      .send({ adminPassword: 'wrong-password' })
      .expect(403);
    const revealAllRes = await adminAgent
      .post('/api/users/reveal-passwords')
      .send({ adminPassword: 'adminpassword' })
      .expect(200);
    expect(revealAllRes.body.passwords[standardUserId]).toBe('userpass123');

    // 6. Admin cannot delete own account (400)
    await adminAgent.delete(`/api/users/${adminId}`).expect(400);

    // 7. Admin updates standard user name & password, then deletes them
    const patchRes = await adminAgent
      .patch(`/api/users/${standardUserId}`)
      .send({ name: 'Employé Modifié', password: 'newpassword123' })
      .expect(200);
    expect(patchRes.body.user.name).toBe('Employé Modifié');

    await adminAgent.delete(`/api/users/${standardUserId}`).expect(200);

    // Deleted user session is invalidated on /api/auth/me
    await userAgent.get('/api/auth/me').expect(401);
  });
});
