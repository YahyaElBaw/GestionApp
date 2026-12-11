import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as fs from 'fs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import * as path from 'path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

jest.setTimeout(120000);

describe('Treasury, Reports, Settings & JSON Import (e2e)', () => {
  let app: INestApplication;
  let replSet: MongoMemoryReplSet;
  let agent: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      replSet: { count: 1, name: 'rs0', storageEngine: 'wiredTiger' },
    });
    process.env.MONGO_URI = replSet.getUri('gestion_full_e2e');
    process.env.JWT_SECRET = 'e2e-full-jwt-secret';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    agent = request.agent(app.getHttpServer());
    await agent
      .post('/api/auth/login')
      .send({ email: 'admin@gestion.local', password: 'password' })
      .expect(200);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (replSet) {
      await replSet.stop();
    }
  });

  it('supports standalone sorties (empty group), sortie groups with amount/spent/reste/close, Rule R6, and Reports/PDF/Dashboard/Settings', async () => {
    // 1. Default categories are seeded
    const catList = await agent.get('/api/categories').expect(200);
    expect(catList.body.total).toBeGreaterThanOrEqual(8);

    const customCat = await agent
      .post('/api/categories')
      .send({ name: 'Test Catégorie', color: '#123456' })
      .expect(201);
    const catId = customCat.body.category.id as string;

    // 2. Create a sortie group with budget amount, description, scope='both', createdDate, and auto-generated ref
    const customGrp = await agent
      .post('/api/groups')
      .send({
        name: 'Dépenses décembre 2026',
        description: 'Enveloppe mensuelle',
        scope: 'both',
        createdDate: '2026-12-01',
        amount: '1000.000',
      })
      .expect(201);
    const grpId = customGrp.body.group.id as string;
    expect(customGrp.body.group.ref).toMatch(/^grp-\d{4}-2026$/);
    expect(customGrp.body.group).toMatchObject({
      name: 'Dépenses décembre 2026',
      description: 'Enveloppe mensuelle',
      scope: 'both',
      isClosed: false,
      closedAt: null,
      amount: '1000.000',
      entriesAmount: '0.000',
      spentAmount: '0.000',
      remainingAmount: '1000.000',
    });

    // 3. Reject future date (Rule R8) and zero/negative amount (Rule R1)
    await agent
      .post('/api/entries')
      .send({ date: '2099-01-01', amount: '100.000', description: 'Futur' })
      .expect(400);

    await agent
      .post('/api/entries')
      .send({ date: '2026-10-15', amount: '0.000', description: 'Zéro' })
      .expect(400);

    // 4. Create entries before period & inside period
    await agent
      .post('/api/entries')
      .send({ date: '2026-10-15', amount: '1000.000', description: 'Solde initial' })
      .expect(201);

    const entryInPeriod = await agent
      .post('/api/entries')
      .send({ date: '2026-11-05', amount: '500.250', description: 'Vente nov' })
      .expect(201);

    // 5. Create a standalone sortie WITHOUT a group (empty groupId)
    const standaloneExtract = await agent
      .post('/api/extracts')
      .send({
        date: '2026-11-08',
        amount: '50.000',
        description: 'Sortie sans groupe',
        categoryId: catId,
      })
      .expect(201);
    expect(standaloneExtract.body.extract.groupId).toBeNull();

    // 6. Create an extract INSIDE the group -> updates spentAmount & remainingAmount (reste)
    const extractInGroup = await agent
      .post('/api/extracts')
      .send({
        date: '2026-11-10',
        amount: '200.125',
        description: 'Achat dans groupe',
        categoryId: catId,
        groupId: grpId,
      })
      .expect(201);

    const grpDetailRes = await agent.get(`/api/groups/${grpId}`).expect(200);
    expect(grpDetailRes.body.group).toMatchObject({
      amount: '1000.000',
      spentAmount: '200.125',
      remainingAmount: '799.875',
      extractsCount: 1,
    });
    expect(grpDetailRes.body.extracts).toHaveLength(1);

    // 7. Close group -> cannot add new sortie to closed group (400)
    const closedRes = await agent
      .patch(`/api/groups/${grpId}/close`)
      .send({ isClosed: true })
      .expect(200);
    expect(closedRes.body.group.isClosed).toBe(true);
    expect(closedRes.body.group.closedAt).not.toBeNull();

    await agent
      .post('/api/extracts')
      .send({
        date: '2026-11-11',
        amount: '10.000',
        description: 'Refusé car clôturé',
        categoryId: catId,
        groupId: grpId,
      })
      .expect(400);

    // Reopen group
    await agent.patch(`/api/groups/${grpId}/close`).send({ isClosed: false }).expect(200);

    // 8. Rule R6: Deleting category or group used by non-deleted extract returns 409 Conflict
    await agent.delete(`/api/categories/${catId}`).expect(409);
    await agent.delete(`/api/groups/${grpId}`).expect(409);

    // 9. Reports preview & opening/closing balance (Rule R4)
    const periodReportRes = await agent
      .get('/api/reports/preview?type=period&from=2026-11-01&to=2026-11-30')
      .expect(200);
    expect(periodReportRes.body.report.summary).toMatchObject({
      openingBalance: '1000.000',
      totalEntries: '500.250',
      totalExtracts: '250.125',
      closingBalance: '1250.125',
    });

    await agent.get(`/api/reports/preview?type=category&categoryId=${catId}`).expect(200);
    const groupReportRes = await agent
      .get(`/api/reports/preview?type=group&groupId=${grpId}`)
      .expect(200);
    expect(groupReportRes.body.report.group.remainingAmount).toBe('799.875');

    // PDF downloads work for period and group
    const pdfRes = await agent.get(`/api/reports/pdf?type=group&groupId=${grpId}`).expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.slice(0, 5).toString()).toBe('%PDF-');

    // 10. Dashboard & Settings
    const dashRes = await agent.get('/api/dashboard/summary').expect(200);
    expect(dashRes.body.currentBalance).toBe('1250.125');

    const settingsRes = await agent
      .patch('/api/settings')
      .send({ companyName: 'Bureau Test SARL', currency: 'TND' })
      .expect(200);
    expect(settingsRes.body.settings.companyName).toBe('Bureau Test SARL');

    // 11. Soft delete (Rule R5) unlocks category/group deletion
    await agent.delete(`/api/extracts/${standaloneExtract.body.extract.id as string}`).expect(200);
    await agent.delete(`/api/extracts/${extractInGroup.body.extract.id as string}`).expect(200);
    await agent.delete(`/api/entries/${entryInPeriod.body.entry.id as string}`).expect(200);

    await agent.delete(`/api/categories/${catId}`).expect(200);
    await agent.delete(`/api/groups/${grpId}`).expect(200);
  });

  it('imports JSON dépenses into a named Group, detects duplicates, and supports R12 rollback', async () => {
    const samplePath = path.resolve(__dirname, '..', '..', 'docs', 'sample-import.json');
    const sampleContent = JSON.parse(fs.readFileSync(samplePath, 'utf8')) as Record<
      string,
      unknown
    >;

    const previewRes = await agent
      .post('/api/imports/preview')
      .send({
        fileName: 'sample-import.json',
        sourceLabel: 'Test App',
        content: sampleContent,
      })
      .expect(201);

    const batchId = previewRes.body.batch.id as string;
    expect(previewRes.body.batch.suggestedGroupRef).toBe('dep-nov-2026');
    expect(previewRes.body.batch.suggestedGroupName).toBe('Dépenses novembre 2026');
    expect(previewRes.body.batch.unknownCategories).toEqual(['Marketing Digital']);

    const commitRes = await agent
      .post(`/api/imports/${batchId}/commit`)
      .send({
        categoryMapping: {
          'Marketing Digital': { action: 'create', color: '#ec4899' },
        },
        groupName: 'Dépenses novembre 2026',
        groupDescription: 'Lot importé de novembre',
        groupAmount: '2500.000',
        skipErrors: true,
        skipDuplicates: true,
      })
      .expect(200);

    expect(commitRes.body.importedEntries).toBe(2);
    expect(commitRes.body.importedExtracts).toBe(4);
    expect(commitRes.body.groupId).toBeTruthy();

    const groupDetail = await agent
      .get(`/api/groups/${commitRes.body.groupId as string}`)
      .expect(200);
    expect(groupDetail.body.group.ref).toBe('dep-nov-2026');
    expect(groupDetail.body.group.name).toBe('Dépenses novembre 2026');
    expect(groupDetail.body.group.description).toBe('Lot importé de novembre');
    expect(groupDetail.body.group.amount).toBe('2500.000');
    expect(groupDetail.body.group.spentAmount).toBe('1931.000');
    expect(groupDetail.body.group.remainingAmount).toBe('569.000');
    expect(groupDetail.body.extracts).toHaveLength(4);

    // Clean rollback
    const rollbackRes = await agent
      .post(`/api/imports/${batchId}/rollback`)
      .send({ force: false })
      .expect(200);
    expect(rollbackRes.body.rolledBackEntries).toBe(2);
    expect(rollbackRes.body.rolledBackExtracts).toBe(4);
    expect(rollbackRes.body.batch.status).toBe('rolled_back');

    // After rollback, group spentAmount returns to 0.000
    const afterRollbackGroup = await agent
      .get(`/api/groups/${commitRes.body.groupId as string}`)
      .expect(200);
    expect(afterRollbackGroup.body.group.spentAmount).toBe('0.000');
    expect(afterRollbackGroup.body.group.remainingAmount).toBe('2500.000');
  });
});
