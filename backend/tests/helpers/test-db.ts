import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';

// A one-member replica set, because bookings and cancellations run in transactions (D2, D3),
// and MongoDB only supports transactions on replica sets.
let replSet: MongoMemoryReplSet | undefined;

export async function connectTestDb(): Promise<void> {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(replSet.getUri());
  // Build unique indexes before tests run, so duplicate-key rules are enforced from the first insert.
  await mongoose.connection.syncIndexes();
}

export async function clearTestDb(): Promise<void> {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

export async function closeTestDb(): Promise<void> {
  await mongoose.disconnect();
  await replSet?.stop();
  replSet = undefined;
}
