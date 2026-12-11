import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AppModule } from '../app.module';
import { CategoriesService } from '../categories/categories.service';
import { toIsoDateString } from '../common/date.util';
import { computeFingerprint } from '../common/fingerprint.util';
import { Entry, EntryDocument } from '../entries/schemas/entry.schema';
import { Extract, ExtractDocument } from '../extracts/schemas/extract.schema';
import { GroupsService } from '../groups/groups.service';
import { UsersService } from '../users/users.service';

async function runSeed() {
  const logger = new Logger('Seed');
  const isDemo = process.argv.includes('--demo');

  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const usersService = app.get(UsersService);
    const categoriesService = app.get(CategoriesService);
    const groupsService = app.get(GroupsService);
    const entryModel = app.get<Model<EntryDocument>>(getModelToken(Entry.name));
    const extractModel = app.get<Model<ExtractDocument>>(getModelToken(Extract.name));

    await usersService.ensureDefaultAdmin();
    await usersService.ensureConfiguredAdmin();
    await categoriesService.ensureDefaultCategories();

    logger.log('Base seed verified (users, default categories).');

    if (isDemo) {
      const users = await usersService.findAll();
      const actorId = new Types.ObjectId(users.items[0].id);
      const categories = (await categoriesService.findAll(false)).items;

      let existingGroups = (await groupsService.findAll(true)).items;
      if (existingGroups.length === 0) {
        const createdGroup = await groupsService.create({
          name: 'dep-dec-2026 [dépenses décembre 2026]',
          amount: '6000.000',
        });
        existingGroups = [createdGroup];
      }
      const demoGroupId = new Types.ObjectId(existingGroups[0].id);

      const today = new Date();
      const demoEntries: Array<Partial<Entry>> = [];
      const demoExtracts: Array<Partial<Extract>> = [];

      const entryTemplates = [
        { desc: 'Recette ventes comptoir', min: 450000, max: 1850000 },
        { desc: 'Règlement facture client', min: 800000, max: 3200000 },
        { desc: 'Prestation de service', min: 300000, max: 1500000 },
      ];

      const extractTemplates = [
        { desc: 'Loyer mensuel bureau', cat: 'Loyer', grp: 'Charges fixes', amount: 1200000 },
        { desc: 'Salaires équipe', cat: 'Salaires', grp: 'Charges fixes', amount: 3500000 },
        {
          desc: 'Facture STEG / SONEDE',
          cat: 'Électricité/Eau',
          grp: 'Charges fixes',
          amount: 245500,
        },
        {
          desc: 'Abonnement Fibre & Téléphone',
          cat: 'Internet/Téléphone',
          grp: 'Charges fixes',
          amount: 115000,
        },
        {
          desc: 'Achat fournitures bureau',
          cat: 'Fournitures',
          grp: 'Charges variables',
          amount: 185750,
        },
        {
          desc: 'Carburant & déplacements',
          cat: 'Transport',
          grp: 'Charges variables',
          amount: 210000,
        },
        {
          desc: 'Intervention maintenance',
          cat: 'Maintenance',
          grp: 'Exceptionnel',
          amount: 320000,
        },
      ];

      const findCatId = (name: string) =>
        new Types.ObjectId((categories.find((c) => c.name === name) ?? categories[0]).id);

      for (let monthOffset = 0; monthOffset < 6; monthOffset++) {
        const year = today.getUTCFullYear();
        const month = today.getUTCMonth() - monthOffset;

        // 5 entries per month
        for (let i = 0; i < 5; i++) {
          const day = Math.min(2 + i * 5, 25);
          const d = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
          if (d.getTime() > today.getTime()) continue;
          const tpl = entryTemplates[(monthOffset + i) % entryTemplates.length];
          const amount = tpl.min + ((monthOffset * 137 + i * 251) % (tpl.max - tpl.min));
          const roundedAmount = Math.round(amount / 500) * 500;
          const description = `${tpl.desc} #${monthOffset + 1}-${i + 1}`;
          const iso = toIsoDateString(d);

          demoEntries.push({
            date: d,
            amount: roundedAmount,
            description,
            createdBy: actorId,
            importBatchId: null,
            fingerprint: computeFingerprint('entry', iso, roundedAmount, description),
            deletedAt: null,
          });
        }

        // Extracts per month
        for (let j = 0; j < extractTemplates.length; j++) {
          const day = Math.min(3 + j * 3, 27);
          const d = new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
          if (d.getTime() > today.getTime()) continue;
          const tpl = extractTemplates[j];
          const iso = toIsoDateString(d);

          demoExtracts.push({
            date: d,
            amount: tpl.amount,
            description: tpl.desc,
            categoryId: findCatId(tpl.cat),
            groupId: monthOffset === 0 ? demoGroupId : null,
            createdBy: actorId,
            importBatchId: null,
            fingerprint: computeFingerprint('extract', iso, tpl.amount, tpl.desc),
            deletedAt: null,
          });
        }
      }

      if (demoEntries.length > 0) {
        await entryModel.insertMany(demoEntries);
      }
      if (demoExtracts.length > 0) {
        await extractModel.insertMany(demoExtracts);
      }

      logger.log(
        `Inserted ${demoEntries.length} demo entries and ${demoExtracts.length} demo extracts across 6 months.`,
      );
    }
  } finally {
    await app.close();
  }
}

void runSeed();
