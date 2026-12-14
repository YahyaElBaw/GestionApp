import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from './auth/auth.module';
import { BalanceModule } from './balance/balance.module';
import { CategoriesModule } from './categories/categories.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { DashboardModule } from './dashboard/dashboard.module';
import { EntriesModule } from './entries/entries.module';
import { ExtractsModule } from './extracts/extracts.module';
import { GroupsModule } from './groups/groups.module';
import { HeadersModule } from './headers/headers.module';
import { HealthController } from './health.controller';
import { ImportsModule } from './imports/imports.module';
import { ReportsModule } from './reports/reports.module';
import { SettingsModule } from './settings/settings.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
      ignoreEnvFile: process.env.NODE_ENV === 'test',
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>(
          'MONGO_URI',
          'mongodb://127.0.0.1:27017/gestion?replicaSet=rs0&directConnection=true',
        ),
      }),
    }),
    UsersModule,
    AuthModule,
    CategoriesModule,
    GroupsModule,
    EntriesModule,
    ExtractsModule,
    BalanceModule,
    ReportsModule,
    DashboardModule,
    SettingsModule,
    ImportsModule,
    HeadersModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
