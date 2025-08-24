import { Pool } from 'pg';
import { cfg } from './config.js';

export const pool = new Pool({ connectionString: cfg.dbUrl, max: 10 });

export async function migrate(){
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`
      create table if not exists capacites (
        id uuid default gen_random_uuid() primary key,
        date date,
        agence text,
        ville text,
        cp text,
        departement text,
        produit text,
        ml numeric,
        statut text,
        commentaire text,
        created_at timestamptz default now()
      );
    `);
    await client.query(`
      create table if not exists besoins (
        id uuid default gen_random_uuid() primary key,
        date date,
        agence text,
        ville text,
        cp text,
        departement text,
        produit text,
        ml numeric,
        statut text,
        commentaire text,
        created_at timestamptz default now()
      );
    `);
    await client.query(`
      create table if not exists agences (
        id uuid default gen_random_uuid() primary key,
        agence text,
        ville text,
        cp text,
        departement text,
        contact text,
        email text,
        telephone text,
        created_at timestamptz default now()
      );
    `);
    await client.query(`
      create table if not exists logs (
        id uuid default gen_random_uuid() primary key,
        horodatage timestamptz default now(),
        initiales text,
        action text,
        details text,
        ip text
      );
    `);
    // function gen_random_uuid may not exist (depends on pgcrypto); fallback
    await client.query(`
      do $$
      begin
        begin
          perform gen_random_uuid();
        exception when undefined_function then
          if not exists (select 1 from pg_extension where extname='pgcrypto') then
            create extension if not exists pgcrypto;
          end if;
        end;
      end$$;
    `);
    await client.query('COMMIT');
  } catch(e){
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export async function q(query, params){
  const { rows } = await pool.query(query, params);
  return rows;
}
