import { DataSource } from 'typeorm';
import { uuidv7 } from 'uuidv7';
import * as dotenv from 'dotenv';
import * as path from 'path';
import { SURAHS_DATA } from './quran/surahs.data';
import { HIZB_BOUNDARIES_DATA } from './quran/hizb_boundaries.data';
import { resolveDatabaseName } from '../src/database/database-name';

// Load environmental variables
dotenv.config({ path: path.join(__dirname, '../.env') });

const dbHost = process.env.DB_HOST ?? 'localhost';
const dbPort = parseInt(process.env.DB_PORT ?? '5432', 10);
const dbUser = process.env.DB_USER ?? 'irtaki';
const dbPass = process.env.DB_PASS ?? 'irtaki';
const dbName = resolveDatabaseName();
const referenceOnly = process.argv.includes('--reference-only');

async function seed() {
  // Production guard
  if (process.env.NODE_ENV === 'production' && !referenceOnly) {
    console.error(
      'CRITICAL: Seed script cannot be run in production environment!',
    );
    process.exit(1);
  }

  console.log(`Connecting to database ${dbName} on ${dbHost}:${dbPort}...`);
  const dataSource = new DataSource({
    type: 'postgres',
    host: dbHost,
    port: dbPort,
    username: dbUser,
    password: dbPass,
    database: dbName,
    synchronize: false,
    entities: [], // Using raw queries for seeding to avoid entity import complexities
  });

  await dataSource.initialize();
  console.log('Database connected successfully. Seeding data...');

  try {
    // 1. Seed Notification Categories (DBT-15)
    console.log('Seeding notification categories...');
    const categories = [
      {
        code: 'N-01',
        description: 'Daily report not yet submitted',
        is_mutable: true,
      },
      {
        code: 'N-02',
        description: 'Weekly report available',
        is_mutable: true,
      },
      { code: 'N-03', description: 'Join request accepted', is_mutable: false },
      { code: 'N-04', description: 'Join request rejected', is_mutable: false },
      {
        code: 'N-05',
        description: 'New join request received',
        is_mutable: true,
      },
      { code: 'N-06', description: 'Payment due soon', is_mutable: true },
      { code: 'N-07', description: 'Student at risk', is_mutable: true },
      { code: 'N-08', description: 'Removed from group', is_mutable: false },
    ];

    for (const cat of categories) {
      await dataSource.query(
        `
        INSERT INTO "notification_categories" ("code", "description", "is_mutable")
        VALUES ($1, $2, $3)
        ON CONFLICT ("code") DO UPDATE 
        SET "description" = EXCLUDED.description, "is_mutable" = EXCLUDED.is_mutable;
      `,
        [cat.code, cat.description, cat.is_mutable],
      );
    }

    if (!referenceOnly) {
      // 2. Seed Users (DBT-01)
      console.log('Seeding users (Admin, Teachers, Assistants)...');
      const users = [
        {
          id: uuidv7(),
          email: 'admin@irtaki.tn',
          firebase_uid: 'fixture:admin@irtaki.tn',
          role: 'Admin',
          full_name: 'System Admin',
          gender: 'Male',
          timezone: 'Africa/Tunis',
        },
        {
          id: uuidv7(),
          email: 'teacher1@irtaki.tn',
          firebase_uid: 'fixture:teacher1@irtaki.tn',
          role: 'Teacher',
          full_name: 'Teacher One',
          gender: 'Male',
          timezone: 'Africa/Tunis',
        },
        {
          id: uuidv7(),
          email: 'teacher2@irtaki.tn',
          firebase_uid: 'fixture:teacher2@irtaki.tn',
          role: 'Teacher',
          full_name: 'Teacher Two',
          gender: 'Female',
          timezone: 'Africa/Tunis',
        },
        {
          id: uuidv7(),
          email: 'assistant1@irtaki.tn',
          firebase_uid: 'fixture:assistant1@irtaki.tn',
          role: 'Assistant',
          full_name: 'Assistant One',
          gender: 'Male',
          timezone: 'Africa/Tunis',
        },
        {
          id: uuidv7(),
          email: 'assistant2@irtaki.tn',
          firebase_uid: 'fixture:assistant2@irtaki.tn',
          role: 'Assistant',
          full_name: 'Assistant Two',
          gender: 'Female',
          timezone: 'Africa/Tunis',
        },
      ];

      for (const u of users) {
        await dataSource.query(
          `
          INSERT INTO "users" ("id", "email", "firebase_uid", "role", "full_name", "gender", "timezone")
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          ON CONFLICT ("email") DO NOTHING;
        `,
          [
            u.id,
            u.email,
            u.firebase_uid,
            u.role,
            u.full_name,
            u.gender,
            u.timezone,
          ],
        );
      }

    }

    // 3. Seed Surahs (DBT-11)
    console.log('Seeding surahs reference data (Qālūn ʿan Nāfiʿ)...');
    for (const s of SURAHS_DATA) {
      await dataSource.query(
        `
        INSERT INTO "surahs" ("number", "name_ar", "ayah_count", "ordinal_offset")
        VALUES ($1, $2, $3, $4)
        ON CONFLICT ("number") DO UPDATE
        SET "name_ar" = EXCLUDED.name_ar,
            "ayah_count" = EXCLUDED.ayah_count,
            "ordinal_offset" = EXCLUDED.ordinal_offset;
      `,
        [s.number, s.name_ar, s.ayah_count, s.ordinal_offset],
      );
    }

    // 4. Seed Hizb Boundaries (DBT-12)
    console.log('Seeding hizb boundaries reference data (60 Hizbs)...');
    for (const h of HIZB_BOUNDARIES_DATA) {
      await dataSource.query(
        `
        INSERT INTO "hizb_boundaries" ("hizb_number", "start_ordinal", "end_ordinal", "start_surah", "start_ayah", "end_surah", "end_ayah")
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT ("hizb_number") DO UPDATE
        SET "start_ordinal" = EXCLUDED.start_ordinal,
            "end_ordinal" = EXCLUDED.end_ordinal,
            "start_surah" = EXCLUDED.start_surah,
            "start_ayah" = EXCLUDED.start_ayah,
            "end_surah" = EXCLUDED.end_surah,
            "end_ayah" = EXCLUDED.end_ayah;
      `,
        [
          h.hizb_number,
          h.start_ordinal,
          h.end_ordinal,
          h.start_surah,
          h.start_ayah,
          h.end_surah,
          h.end_ayah,
        ],
      );
    }

    // 5. Seed Reference Data Version (DBT-13)
    console.log('Seeding reference data version (qarun-nafi-v1.0)...');
    await dataSource.query(`
      INSERT INTO "reference_data_version" ("id", "dataset_version", "loaded_at")
      VALUES (true, 'qarun-nafi-v1.0', now())
      ON CONFLICT ("id") DO UPDATE
      SET "dataset_version" = EXCLUDED.dataset_version,
          "loaded_at" = now();
    `);

    console.log('Seeding completed successfully!');
  } catch (error) {
    console.error('Error during seeding:', error);
  } finally {
    await dataSource.destroy();
  }
}

void seed();
