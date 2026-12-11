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

  it('enforces Rule R6 (archive vs 409 delete), R1/R5/R8 on entries & extracts, and Balance/Reports/PDF/Dashboard/Settings', async () => {
    // 1. Default categories & groups are seeded
    const catList = await agent.get('/api/categories').expect(200);
    const grpList = await agent.get('/api/groups').expect(200);
    expect(catList.body.total).toBeGreaterThanOrEqual(8);
    expect(grpList.body.total).toBeGreaterThanOrEqual(3);

    // Create custom category & group
    const customCat = await agent
      .post('/api/categories')
      .send({ name: 'Test Catégorie', color: '#123456' })
      .expect(201);
    const catId = customCat.body.category.id as string;

    const customGrp = await agent.post('/api/groups').send({ name: 'Test Groupe' }).expect(201);
    const grpId = customGrp.body.group.id as string;

    // 2. Reject future date (Rule R8) and zero/negative amount (Rule R1)
    await agent
      .post('/api/entries')
      .send({ date: '2099-01-01', amount: '100.000', description: 'Futur' })
      .expect(400);

    await agent
      .post('/api/entries')
      .send({ date: '2026-10-15', amount: '0.000', description: 'Zéro' })
      .expect(400);

    // 3. Create entries before period & inside period
    await agent
      .post('/api/entries')
      .send({ date: '2026-10-15', amount: '1000.000', description: 'Solde initial' })
      .expect(201);

    const entryInPeriod = await agent
      .post('/api/entries')
      .send({ date: '2026-11-05', amount: '500.250', description: 'Vente nov' })
      .expect(201);

    // Create extract using customCat & customGrp
    const extractInPeriod = await agent
      .post('/api/extracts')
      .send({
        date: '2026-11-10',
        amount: '200.125',
        description: 'Achat test',
        categoryId: catId,
        groupId: grpId,
      })
      .expect(201);

    // 4. Rule R6: Deleting category or group used by non-deleted extract returns 409 Conflict
    await agent.delete(`/api/categories/${catId}`).expect(409);
    await agent.delete(`/api/groups/${grpId}`).expect(409);

    // Archiving works
    await agent.patch(`/api/categories/${catId}/archive`).send({ isArchived: true }).expect(200);

    // 5. Filtered list totals via Mongo aggregation
    const entriesRes = await agent.get('/api/entries?from=2026-11-01&to=2026-11-30').expect(200);
    expect(entriesRes.body.total).toBe(1);
    expect(entriesRes.body.sumAmount).toBe('500.250');

    // 6. Reports preview (Period, Category, Group) & Rule R4 opening/closing balance
    const periodReportRes = await agent
      .get('/api/reports/preview?type=period&from=2026-11-01&to=2026-11-30')
      .expect(200);
    expect(periodReportRes.body.report.summary).toMatchObject({
      openingBalance: '1000.000',
      totalEntries: '500.250',
      totalExtracts: '200.125',
      closingBalance: '1300.125',
    });

    await agent.get(`/api/reports/preview?type=category&categoryId=${catId}`).expect(200);
    await agent.get(`/api/reports/preview?type=group&groupId=${grpId}`).expect(200);

    // PDF download returns valid PDF binary
    const pdfRes = await agent
      .get('/api/reports/pdf?type=period&from=2026-11-01&to=2026-11-30')
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.slice(0, 5).toString()).toBe('%PDF-');

    // 7. Dashboard summary
    const dashRes = await agent.get('/api/dashboard/summary').expect(200);
    expect(dashRes.body.currentBalance).toBe('1300.125');
    expect(dashRes.body.last12Months).toHaveLength(12);

    // 8. Settings update
    const settingsRes = await agent
      .patch('/api/settings')
      .send({ companyName: 'Bureau Test SARL', currency: 'TND' })
      .expect(200);
    expect(settingsRes.body.settings.companyName).toBe('Bureau Test SARL');

    // 9. Soft delete (Rule R5) removes extract & entry from totals and unlocks category/group deletion
    await agent.delete(`/api/extracts/${extractInPeriod.body.extract.id as string}`).expect(200);
    await agent.delete(`/api/entries/${entryInPeriod.body.entry.id as string}`).expect(200);

    await agent.delete(`/api/categories/${catId}`).expect(200);
    await agent.delete(`/api/groups/${grpId}`).expect(200);
  });

  it('executes full JSON import lifecycle: sample preview, transactional commit, duplicate detection, and R12 rollback', async () => {
    const samplePath = path.resolve(__dirname, '..', '..', 'docs', 'sample-import.json');
    const sampleContent = JSON.parse(fs.readFileSync(samplePath, 'utf8')) as Record<
      string,
      unknown
    >;

    // 1. Download sample endpoint
    const sampleRes = await agent.get('/api/imports/sample').expect(200);
    expect(sampleRes.body.recettes).toBeDefined();

    // 2. Preview (nothing written to entries or extracts yet)
    const beforeEntries = await agent.get('/api/entries').expect(200);
    const beforeCount = beforeEntries.body.total as number;

    const previewRes = await agent
      .post('/api/imports/preview')
      .send({
        fileName: 'sample-import.json',
        sourceLabel: 'Test App',
        content: sampleContent,
      })
      .expect(201);

    const batchId = previewRes.body.batch.id as string;
    expect(previewRes.body.batch.status).toBe('preview');
    expect(previewRes.body.batch.stats).toMatchObject({
      entries: 4,
      extracts: 4,
      errors: 1,
      duplicates: 1,
    });
    expect(previewRes.body.batch.unknownCategories).toEqual(['Marketing Digital']);
    expect(previewRes.body.batch.unknownGroups).toEqual(['Communication']);

    // Verify DB unchanged during preview
    const duringPreviewEntries = await agent.get('/api/entries').expect(200);
    expect(duringPreviewEntries.body.total).toBe(beforeCount);

    // 3. Commit without skipErrors fails (400)
    await agent
      .post(`/api/imports/${batchId}/commit`)
      .send({ skipErrors: false, skipDuplicates: true })
      .expect(400);

    // 4. Commit with skipErrors=true, skipDuplicates=true, creating unknown category/group
    const commitRes = await agent
      .post(`/api/imports/${batchId}/commit`)
      .send({
        categoryMapping: {
          'Marketing Digital': { action: 'create', color: '#ec4899' },
        },
        groupMapping: {
          Communication: { action: 'create' },
        },
        skipErrors: true,
        skipDuplicates: true,
      })
      .expect(200);

    expect(commitRes.body.importedEntries).toBe(2);
    expect(commitRes.body.importedExtracts).toBe(4);
    expect(commitRes.body.batch.status).toBe('committed');

    // Imported rows appear in /entries with importBatchId
    const importedEntriesRes = await agent.get(`/api/entries?importBatchId=${batchId}`).expect(200);
    expect(importedEntriesRes.body.total).toBe(2);
    expect(importedEntriesRes.body.items[0].isImported).toBe(true);

    // 5. Re-previewing the same file detects DB duplicates
    const rePreview = await agent
      .post('/api/imports/preview')
      .send({
        fileName: 'sample-import.json',
        content: sampleContent,
      })
      .expect(201);
    expect(rePreview.body.batch.stats.duplicates).toBe(7);

    // 6. Rule R12: Edit one imported entry -> normal rollback returns 409 requiresConfirmation
    const editedId = importedEntriesRes.body.items[0].id as string;
    await agent
      .patch(`/api/entries/${editedId}`)
      .send({ description: 'Vente modifiée après import' })
      .expect(200);

    const conflictRollback = await agent
      .post(`/api/imports/${batchId}/rollback`)
      .send({ force: false })
      .expect(409);
    expect(conflictRollback.body.requiresConfirmation).toBe(true);
    expect(conflictRollback.body.editedRows).toHaveLength(1);

    // 7. Force rollback soft-deletes all rows of that batch
    const forcedRollback = await agent
      .post(`/api/imports/${batchId}/rollback`)
      .send({ force: true })
      .expect(200);
    expect(forcedRollback.body.rolledBackEntries).toBe(2);
    expect(forcedRollback.body.rolledBackExtracts).toBe(4);
    expect(forcedRollback.body.batch.status).toBe('rolled_back');

    const afterRollbackEntries = await agent
      .get(`/api/entries?importBatchId=${batchId}`)
      .expect(200);
    expect(afterRollbackEntries.body.total).toBe(0);
  });
});
