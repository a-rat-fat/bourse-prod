import 'dotenv/config';

export const cfg = {
  port: Number(process.env.PORT || 3000),
  allowExternal: process.env.ALLOW_EXTERNAL !== 'false',
  dbUrl: process.env.DATABASE_URL || '',
  keys: {
    read: process.env.READ_API_KEY || '',
    write: process.env.WRITE_API_KEY || ''
  }
};
